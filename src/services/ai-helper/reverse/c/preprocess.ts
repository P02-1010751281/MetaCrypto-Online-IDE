/**
 * 预处理层：只处理「影响结构」的两件事——条件编译分支与对象/函数式宏的取值登记。
 *
 * 为什么必须有这一层：上游 tiny-AES-c 的 KeyExpansion 体尾挂着
 * `#if defined(AES256) && (AES256 == 1) ... #endif` 的 AES-256 分支。不过这一层，
 * 解析器会把该分支当成默认配置读进结构骨架，V1/V2 的读数就是错的；默认构建
 * （不定义 AES256/AES192）应取 `#else` 的 Nk=4 / Nr=10。
 *
 * 条件表达式按 C 的**整数常量表达式**求值：`defined(X)`、整数与字符常量、对象式宏名
 * （未定义按 0，宏体递归展开）、`?:` 与全部一元/二元算术、位移、关系、相等、位、逻辑
 * 运算、括号。求值用 BigInt（C 的 `#if` 在 `intmax_t` 上算），除法与取模按 C 向零截断。
 *
 * 求不出来时**不整份放弃**：记一条 `unsupported` 诊断，该分支按假处理，后面的代码照常
 * 解析。判据与解析器「一条坏语句只丢它自己」同一把尺子——真实参考实现（Kyber ref 的
 * `poly.c` / `polyvec.c` / `indcpa.c`）就是卡在 `#if (A != B/8)` 上整份零块，与文档里
 * 「个别构造超出子集不再让整份解析失败」的承诺相反。结构错误（孤立的 `#endif`、未闭合
 * 的 `#if`）同样降级成诊断。
 *
 * 边界：按行评估 `#if/#ifdef/#ifndef/#elif/#else/#endif`；不展开 `#include`，不做宏替换
 * （宏调用在结构里保留为 call，由 V2 判是否有块承接），也不处理注释里的「伪指令」。
 * 函数式宏不能静态求值（含参数），出现在条件里时按「求不出来」处理。被裁掉的行用空行
 * 占位，行号与上游一一对应。
 */

import { evalConditional, stripComments } from './constant-expr';
import type { ConditionalRecord, DefineRecord } from './types';

export interface MacroRecord extends DefineRecord {
  /** 宏体原文（去掉注释后的 trim 结果），条件求值时按整数表达式递归求值。 */
  value: string;
}

/** 条件求值降级时留下的一条诊断（行号是原文件行号；被裁掉的分支已按假处理）。 */
export interface PreprocessDiagnostic {
  line: number;
  code: string;
  message: string;
}

export interface PreprocessResult {
  /** 行号对齐后的源码：被裁掉的行是空串。 */
  text: string;
  macros: Map<string, MacroRecord>;
  conditionals: ConditionalRecord[];
  /** 求不出来的条件、结构错误的指令：不抛异常，逐条带行号交出。 */
  diagnostics: PreprocessDiagnostic[];
}

const CONDITIONAL_RE = /^\s*#\s*(ifdef|ifndef|if|elif|else|endif)\b(.*)$/;
const DEFINE_RE = /^\s*#\s*define\s+([A-Za-z_]\w*)(\()?/;

export function isDefineDirective(text: string): boolean {
  return /^\s*#\s*define\b/.test(text);
}



interface Frame {
  line: number;
  kind: 'if' | 'ifdef' | 'ifndef';
  expr: string;
  parentActive: boolean;
  active: boolean;
  taken: boolean;
}


/**
 * 返回行号对齐后的源码（被裁分支留空行）、宏表/条件记录与降级诊断。
 * 宏表既用于条件评估，也作为 V1 读数（Nk=4 / Nr=10 / Nb=4 与函数式宏 getSBoxValue）。
 */
export function preprocessConditionals(sourceText: string): PreprocessResult {
  const lines = sourceText.split(/\r?\n/);
  const out = lines.slice();
  const macros = new Map<string, MacroRecord>();
  const conditionals: ConditionalRecord[] = [];
  const diagnostics: PreprocessDiagnostic[] = [];
  const stack: Frame[] = [];
  const active = (): boolean => stack.length === 0 || stack[stack.length - 1].active;
  const degrade = (line: number, code: string, message: string): void => {
    diagnostics.push({ line, code, message });
  };
  /** 求条件；求不出来记诊断并按假处理（`#else` 分支因此会被保留）。 */
  const conditionAt = (expr: string, line: number): boolean => {
    const result = evalConditional(expr, macros);
    if (result !== undefined) return result;
    degrade(line, 'conditional-unresolved', `条件编译表达式求不出来，该分支按假处理：${expr.trim()}`);
    return false;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const m = CONDITIONAL_RE.exec(line);
    if (m) {
      const kw = m[1];
      const rest = m[2].trim();
      if (kw === 'if' || kw === 'ifdef' || kw === 'ifndef') {
        const parentActive = active();
        let cond = false;
        if (parentActive) {
          if (kw === 'if') {
            cond = conditionAt(rest, i + 1);
          } else {
            const name = (/^([A-Za-z_]\w*)/.exec(rest) || [])[1];
            if (!name) {
              degrade(i + 1, 'conditional-no-macro', `#${kw} 后面没有宏名，按假处理`);
            } else {
              cond = kw === 'ifdef' ? macros.has(name) : !macros.has(name);
            }
          }
        }
        const frame: Frame = {
          line: i + 1,
          kind: kw,
          expr: rest,
          parentActive,
          active: parentActive && cond,
          taken: parentActive && cond,
        };
        stack.push(frame);
        conditionals.push({ line: i + 1, kind: kw, expr: rest, branchActive: frame.active });
      } else if (kw === 'elif') {
        const frame = stack[stack.length - 1];
        if (!frame) {
          degrade(i + 1, 'conditional-stray-elif', '#elif 没有对应的 #if，忽略');
        } else {
          const cond = frame.parentActive && !frame.taken ? conditionAt(rest, i + 1) : false;
          frame.active = !frame.taken && cond;
          frame.taken = frame.taken || frame.active;
          conditionals.push({ line: i + 1, kind: 'elif', expr: rest, branchActive: frame.active });
        }
      } else if (kw === 'else') {
        const frame = stack[stack.length - 1];
        if (!frame) {
          degrade(i + 1, 'conditional-stray-else', '#else 没有对应的 #if，忽略');
        } else {
          frame.active = frame.parentActive && !frame.taken;
          frame.taken = true;
          conditionals.push({ line: i + 1, kind: 'else', expr: '', branchActive: frame.active });
        }
      } else if (stack.length === 0) {
        degrade(i + 1, 'conditional-stray-endif', '#endif 没有对应的 #if，忽略');
      } else {
        stack.pop();
        conditionals.push({ line: i + 1, kind: 'endif', expr: '', branchActive: active() });
      }
      out[i] = '';
      continue;
    }
    if (!active()) { out[i] = ''; continue; }
    const d = DEFINE_RE.exec(line);
    if (d) {
      const functionLike = Boolean(d[2]);
      let params: string[] = [];
      let value: string;
      if (functionLike) {
        const pm = /^\s*#\s*define\s+[A-Za-z_]\w*\(([^)]*)\)\s*(.*)$/.exec(line);
        params = (pm?.[1] || '').split(',').map((x) => x.trim()).filter(Boolean);
        value = stripComments(pm?.[2] || '');
      } else {
        value = stripComments(line.replace(/^\s*#\s*define\s+[A-Za-z_]\w*\s*/, ''));
      }
      macros.set(d[1], { name: d[1], line: i + 1, value, functionLike, params });
    }
  }
  for (const frame of stack) {
    degrade(frame.line, 'conditional-unclosed', `#if 未闭合，按到文件末尾结束：第 ${frame.line} 行起`);
  }
  return { text: out.join('\n'), macros, conditionals, diagnostics };
}
