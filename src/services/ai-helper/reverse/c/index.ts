/**
 * C 线（AI Helper 的「参考实现代码 → 工作区」）子集解析入口。
 *
 * C1 切片只做「解析并给出读数」，不落块：`parseC` 返回 C AST、V1 结构计数、
 * 调用点与预处理读数。C2 再把 AST 映射到 `reverse/ast` 的 IR，C3 才接进面板。
 *
 * 与 `experiments/ai-helper-2026-11-14/p3/lib/c-parse.mjs` 的关系：那份 `.mjs` 是原型，
 * 这里是进产品构建的 TS 版；`tests/unit/ai-helper-reverse-c-parity.test.ts` 用同一批样本
 * 逐字段比对两者输出，防止移植时静默漂移。
 */

import { collectCallSites, countConstructs } from './counts';
import { DiagnosticBag } from './diagnostics';
import { lex } from './lexer';
import { expandFunctionMacros } from './macros';
import { CParser } from './parser';
import { preprocessConditionals } from './preprocess';
import type { CParseResult, ParseOptions } from './types';

/**
 * 解析一份 C 子集源码。
 *
 * 条件编译先按行裁掉非活动分支（保留行号），再走词法/语法分析；宏表随读数返回。
 * `expandMacros` 打开时，函数式宏的调用点先按预处理语义展开（C3.2）；诊断袋仍用展开前的
 * 文本，面板里的源码片段显示用户原文，行号两侧一一对应。
 * 子集外的构造按 `unsupported` / `semantic-drift` 逐条带行号记录，不静默吞。
 */
export function parseC(sourceText: string, options: ParseOptions = {}): CParseResult {
  const preprocessor = preprocessConditionals(sourceText);
  const diagnostics = new DiagnosticBag(preprocessor.text);
  // C3.37：条件编译求不出来 / 指令结构错误不再抛异常整份放弃，逐条带行号落成诊断。
  for (const diag of preprocessor.diagnostics) {
    diagnostics.unsupported(diag.line, diag.code, diag.message);
  }
  let parseText = preprocessor.text;
  if (options.expandMacros) {
    const expansion = expandFunctionMacros(parseText, preprocessor.macros);
    parseText = expansion.text;
    for (const diag of expansion.diagnostics) {
      diagnostics.unsupported(diag.line, diag.code, diag.message);
    }
  }
  const tokens = lex(parseText);
  // C3.38：结构体字段长度可以写成对象式宏名（`int16_t c[KYBER_N]`），宏表随选项带进解析器；
  // 其余数组声明不读这张表（口径不变）。
  const parser = new CParser(tokens, diagnostics, { ...options, macroTable: preprocessor.macros });
  const program = parser.parseTranslationUnit();
  return {
    ...program,
    diagnostics: diagnostics.items,
    constructCounts: countConstructs(program),
    callSites: collectCallSites(program),
    preprocessor: {
      conditionals: preprocessor.conditionals,
      defines: [...preprocessor.macros.values()].map((m) => ({
        name: m.name,
        line: m.line,
        value: m.value,
        functionLike: m.functionLike,
        params: m.params,
      })),
    },
  };
}

export { collectCallSites, countConstructs } from './counts';
export { preprocessConditionals, isDefineDirective } from './preprocess';
export { evalConditional, evalIntegerConstantExpression, evalIntegerExpression } from './constant-expr';
export { lex } from './lexer';
export { CParser } from './parser';
export { DiagnosticBag } from './diagnostics';
export type * from './types';
