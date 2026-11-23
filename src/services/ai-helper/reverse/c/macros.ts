/**
 * 宏展开（C3.2）：`#define f(x) …` 的调用点、以及「单个整数字面量」的对象式宏，
 * 按 C 预处理语义做文本替换。
 *
 * 为什么要有这一层：tiny-AES-c 的 `KeyExpansion` 用 `getSBoxValue(tempa[0])` 读 S 盒，
 * 宏不展开时这 4 条 SubWord 赋值只能整条丢弃——块模型里没有「宏调用」这个概念，
 * 硬造一个过程调用块会让 Blockly 载入时把过程名回落到画布上第一个已定义过程
 * （§81 实测过 `getSBoxValue` 变 `KeyExpansion`），那是静默调用另一个函数。
 *
 * 边界（宁可留诊断，不猜）：
 *   - 函数式宏按调用点展开；对象式宏替换**整数字面量**（`#define Nk 4`）与
 *     **整数常量表达式**（`#define BUFLEN (ETA * N / 4)`，C3.40：求值后换成数字，
 *     不搬宏体原文，因此不必背优先级与括号）；单个浮点字面量（C3.60：可带正负号与
 *     `f` / `F` / `l` / `L` 后缀）原样替换以产生与直接书写同源的诊断，
 *     其余对象式宏（引用变量、浮点表达式、字符串）仍保留为变量名；
 *   - 宏体必须在一行内（含续行符的体直接跳过），展开不新增、不删除换行，行号与原文一一对应；
 *   - 参数按原文替换（不做括号包裹），与 C 预处理一致；参数个数不匹配、变参、`#`/`##`、
 *     递归自引用都只记一条诊断并保留原调用文本，交回解析器按未定义调用处理。
 */

import { evalIntegerConstantExpression } from './constant-expr';
import { lex } from './lexer';
import type { MacroRecord } from './preprocess';

export interface MacroExpansionDiagnostic {
  line: number;
  code: string;
  message: string;
}

export interface MacroExpansionResult {
  /** 行号对齐后的展开文本（换行数不变）。 */
  text: string;
  /** 实际展开过的宏名，按首次出现顺序去重。 */
  expanded: string[];
  diagnostics: MacroExpansionDiagnostic[];
}

/** 嵌套展开上限：真实宏链两三层的多，超过这个数说明输入异常。 */
const MAX_DEPTH = 16;

/** 可替换的对象式宏体：单个整数字面量（十进制/十六进制，允许正负号）。 */
const LITERAL_BODY_RE = /^[+-]?(?:0[xX][0-9a-fA-F]+|[0-9]+)$/;

/**
 * C3.60：宏体是不是**一个完整的浮点字面量**——可带正负号，可带 `f` / `F` / `l` / `L` 后缀。
 *
 * `-2.5` 在词法层是 `-` 与 `2.5` 两个 token（C 里符号是一元运算符，不属于常量），这里按
 * 「符号紧贴字面量」把原文拼回去再判定，词法层的 token 边界不动。多 token 表达式
 * （`2.5 + 1`、`(2.5)`）、`- 2.5` 这类符号与字面量之间带空格的写法与非法宏体都返回
 * false，交回原来的整数常量表达式判据（求不出来就保留变量名，不猜）。
 */
function isFloatLiteralBody(body: string): boolean {
  try {
    const tokens = lex(body).filter((token) => token.type !== 'eof');
    if (tokens.length === 1) return tokens[0].type === 'floatnum' && tokens[0].value === body;
    return tokens.length === 2
      && tokens[0].type === 'punct'
      && (tokens[0].value === '+' || tokens[0].value === '-')
      && tokens[1].type === 'floatnum'
      && `${tokens[0].value}${tokens[1].value}` === body;
  } catch {
    return false;
  }
}

interface Invocation {
  args: string[];
  /** `)` 之后的下标（右开）。 */
  end: number;
  /** 这次调用里被吃掉的换行数——展开后要原数补回，否则后续行号整体上移。 */
  newlines: number;
}

const IDENT_RE = /^[A-Za-z_][A-Za-z0-9_]*/;

/** 跳过字符串/字符字面量；未闭合时停在行尾，交给词法器报语法错误。 */
function skipLiteral(text: string, start: number): number {
  const quote = text[start];
  let i = start + 1;
  while (i < text.length) {
    if (text[i] === '\\') { i += 2; continue; }
    if (text[i] === quote) return i + 1;
    if (text[i] === '\n') return i;
    i += 1;
  }
  return text.length;
}

/** 跳过一次 `//` 行注释或块注释，返回停止下标。 */
function skipComment(text: string, start: number): number {
  if (text[start + 1] === '/') {
    const nl = text.indexOf('\n', start);
    return nl === -1 ? text.length : nl;
  }
  const close = text.indexOf('*/', start + 2);
  return close === -1 ? text.length : close + 2;
}

function countNewlines(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i += 1) if (s[i] === '\n') n += 1;
  return n;
}

function lineAt(text: string, index: number): number {
  return countNewlines(text.slice(0, index)) + 1;
}

/** 从 `(` 起读一次调用的实参；括号不配对返回 null。 */
function parseInvocation(text: string, open: number): Invocation | null {
  const args: string[] = [];
  let depth = 0;
  let argStart = open + 1;
  let newlines = 0;
  for (let i = open; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"' || ch === "'") {
      const stop = skipLiteral(text, i);
      newlines += countNewlines(text.slice(i, stop));
      i = stop - 1;
      continue;
    }
    if (ch === '/' && (text[i + 1] === '/' || text[i + 1] === '*')) {
      const stop = skipComment(text, i);
      newlines += countNewlines(text.slice(i, stop));
      i = stop - 1;
      continue;
    }
    if (ch === '\n') { newlines += 1; continue; }
    if (ch === '(') { depth += 1; continue; }
    if (ch === ')') {
      depth -= 1;
      if (depth === 0) {
        const last = text.slice(argStart, i).trim();
        if (last || args.length > 0) args.push(last);
        return { args, end: i + 1, newlines };
      }
      continue;
    }
    if (ch === ',' && depth === 1) {
      args.push(text.slice(argStart, i).trim());
      argStart = i + 1;
    }
  }
  return null;
}

/** 把宏体里的形参标识符换成实参文本；字面量里的同名串不动（不是形参）。 */
function substitute(body: string, params: string[], args: string[]): string {
  const values = new Map(params.map((param, index) => [param, args[index] ?? '']));
  let out = '';
  let i = 0;
  while (i < body.length) {
    const ch = body[i];
    if (ch === '"' || ch === "'") {
      const stop = skipLiteral(body, i);
      out += body.slice(i, stop);
      i = stop;
      continue;
    }
    if (IDENT_RE.test(ch)) {
      const name = (IDENT_RE.exec(body.slice(i)) as RegExpExecArray)[0];
      out += values.get(name) ?? name;
      i += name.length;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

/** 宏体里出现 `#`（字符串化/粘贴）：按「不支持」跳过，不猜预处理语义。 */
function hasUnsupportedOperator(body: string): boolean {
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (ch === '"' || ch === "'") { i = skipLiteral(body, i) - 1; continue; }
    if (ch === '#') return true;
  }
  return false;
}

interface ExpandContext {
  macros: ReadonlyMap<string, MacroRecord>;
  expanded: Set<string>;
  diagnostics: MacroExpansionDiagnostic[];
  /** 当前展开所处的原始行号；嵌套展开沿用外层调用的行号。 */
  lineOf: (index: number) => number;
  active: ReadonlySet<string>;
  depth: number;
}

function expandText(text: string, ctx: ExpandContext): string {
  if (ctx.depth > MAX_DEPTH) return text;
  let out = '';
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '/' && (text[i + 1] === '/' || text[i + 1] === '*')) {
      const stop = skipComment(text, i);
      out += text.slice(i, stop);
      i = stop;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const stop = skipLiteral(text, i);
      out += text.slice(i, stop);
      i = stop;
      continue;
    }
    if (ch === '#') {
      // 预处理指令行整行不展开：`#define ADD(a, b) …` 里的 `ADD(a, b)` 是定义不是调用。
      let before = i - 1;
      while (before >= 0 && (text[before] === ' ' || text[before] === '\t' || text[before] === '\r')) before -= 1;
      if (before < 0 || text[before] === '\n') {
        const nl = text.indexOf('\n', i);
        const stop = nl === -1 ? text.length : nl;
        out += text.slice(i, stop);
        i = stop;
        continue;
      }
    }
    if (!IDENT_RE.test(ch)) { out += ch; i += 1; continue; }

    const name = (IDENT_RE.exec(text.slice(i)) as RegExpExecArray)[0];
    const macro = ctx.macros.get(name);
    // 只「探测」宏名与 `(` 之间的空白，不消费：非宏标识符必须原样保留（否则空格被吃掉，
    // `static void KeyExpansion` 会连成 `staticvoidKeyExpansion`，词法器整段认不出）。
    let probe = i + name.length;
    while (probe < text.length && (text[probe] === ' ' || text[probe] === '\t' || text[probe] === '\r')) probe += 1;
    if (macro && !macro.functionLike) {
      // 对象式宏：字面量原样换（`Nk` → `4`、`0xFF` 保宽度写法），块模型里循环边界与数组
      // 长度因此是具体数，生成代码不再出现 `Nk = None` 这类没有初值的变量。
      const literal = macro.value.trim();
      // C3.59/C3.60：宏体是完整的浮点字面量时按原文替换，交给解析层报同一条
      // `float-literal`（带符号时 `-` 仍是一元运算符，与直接书写走同一条路径）。
      if (LITERAL_BODY_RE.test(literal) || isFloatLiteralBody(literal)) {
        out += literal;
        ctx.expanded.add(name);
        i += name.length;
        continue;
      }
      // C3.40：宏体是整数常量表达式（`#define BUFLEN (ETA * N / 4)`）时换成一个**数字**。
      // 换的不是宏体原文：原文替换要由这一层背优先级与括号，数字没有这个问题（求值器已经
      // 按 C 的优先级算过一遍）。守卫比 `#if` 严格——未定义标识符不按 0 算，宏体成环、
      // 引用变量、函数式宏都算「求不出来」，保留原名交回解析器，绝不静默造一个常数。
      const constant = evalIntegerConstantExpression(literal, ctx.macros);
      if (constant !== undefined) {
        out += String(constant);
        ctx.expanded.add(name);
        i += name.length;
        continue;
      }
      out += name;
      i += name.length;
      continue;
    }
    if (!macro || text[probe] !== '(') {
      out += name;
      i += name.length;
      continue;
    }

    const invocationLine = ctx.lineOf(i);
    const call = parseInvocation(text, probe);
    if (!call) {
      ctx.diagnostics.push({ line: invocationLine, code: 'macro-expand', message: `函数式宏 ${name} 的实参括号不配对，未展开` });
      out += name;
      i = probe;
      continue;
    }
    const skip = (reason: string): void => {
      ctx.diagnostics.push({ line: invocationLine, code: 'macro-expand', message: `函数式宏 ${name} ${reason}，未展开` });
      out += text.slice(i, call.end);
    };
    if (ctx.active.has(name)) {
      // C 的「蓝漆」规则：递归自引用不再展开，保留原文。这里同样保留并记一条诊断。
      skip('递归自引用');
      i = call.end;
      continue;
    }
    if (macro.params.some((param) => param === '...' || param.includes('...'))) {
      skip('是变参宏');
      i = call.end;
      continue;
    }
    if (hasUnsupportedOperator(macro.value)) {
      skip('的宏体含 #/##');
      i = call.end;
      continue;
    }
    if (macro.value.includes('\n') || macro.value.endsWith('\\')) {
      skip('的宏体跨行');
      i = call.end;
      continue;
    }
    if (call.args.length !== macro.params.length) {
      skip(`的实参个数不符（需要 ${macro.params.length}，给了 ${call.args.length}）`);
      i = call.end;
      continue;
    }

    const substituted = substitute(macro.value, macro.params, call.args);
    const nested = expandText(substituted, {
      ...ctx,
      depth: ctx.depth + 1,
      active: new Set([...ctx.active, name]),
      lineOf: () => invocationLine,
    });
    ctx.expanded.add(name);
    out += nested + '\n'.repeat(call.newlines);
    i = call.end;
  }
  return out;
}

/**
 * 展开源码里的函数式宏。`macros` 来自 `preprocessConditionals`（已裁掉非活动分支）。
 * 返回的文本换行数与输入相同，诊断行号指向原始源码。
 */
export function expandFunctionMacros(
  text: string,
  macros: ReadonlyMap<string, MacroRecord>,
): MacroExpansionResult {
  const expanded = new Set<string>();
  const ctx: ExpandContext = {
    macros,
    expanded,
    diagnostics: [],
    lineOf: (index) => lineAt(text, index),
    active: new Set<string>(),
    depth: 0,
  };
  const out = expandText(text, ctx);
  return { text: out, expanded: [...expanded], diagnostics: ctx.diagnostics };
}
