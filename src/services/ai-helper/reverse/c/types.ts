/**
 * C 子集解析器（reverse 的 C 线 C1 切片）的 AST 与公共类型。
 *
 * 词表与 `experiments/ai-helper-2026-11-14/p3/lib/c-parse.mjs` 逐字段一致：C1 的验收判据
 * 是「同一份输入，TS 版与 .mjs 原型的输出对象深相等」，所以这里不为「更漂亮的类型」改名、
 * 也不合并节点种类。节点的 `kind` 值就是 V1 构造计数的判据（见 `counts.ts`）。
 *
 * 本文件只是**公共入口**（barrel）：实现按层拆在 `types-expr.ts`（表达式/词法）、
 * `types-stmt.ts`（语句/函数/解析结果）、`types-decl.ts`（选项/变量表/结构体布局）。
 * 拆分的理由是 R-FILE-01（单文件 ≤500 行）；`export *` 保证 `from './types'` 的导入
 * 与拆分前完全等价，调用方不需要改。
 */

export * from './types-expr';
export * from './types-stmt';
export * from './types-decl';
