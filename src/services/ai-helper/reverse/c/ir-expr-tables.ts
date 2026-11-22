/**
 * C 运算符 → IR 运算名的**纯粹查表**（不含任何映射逻辑）。
 *
 * 拆自 `ir-expr.ts`（R-FILE-01：单文件 ≤500 行）；公共入口仍是 `ir-expr.ts`。
 */

import type { IrBinOp, IrCompareOp } from '../ast/ir';

/** 算术与位运算：C 运算符 → IR 二元运算。比较与逻辑单列。 */
export const ARITH: Record<string, IrBinOp> = {
  '+': 'ADD', '-': 'MINUS', '*': 'MULTIPLY', '/': 'DIVIDE', '%': 'MOD',
  '&': 'BIT_AND', '|': 'BIT_OR', '^': 'BIT_XOR', '<<': 'SHL', '>>': 'SHR',
};

export const COMPARE: Record<string, IrCompareOp> = {
  '==': 'EQ', '!=': 'NEQ', '<': 'LT', '>': 'GT', '<=': 'LTE', '>=': 'GTE',
};

/** C 的复合赋值 → IR 二元运算（下标目标用它合成 `a[i] = a[i] op x`）。 */
export const AUGMENT: Record<string, IrBinOp> = {
  '+=': 'ADD', '-=': 'MINUS', '*=': 'MULTIPLY', '/=': 'DIVIDE', '%=': 'MOD',
  '&=': 'BIT_AND', '|=': 'BIT_OR', '^=': 'BIT_XOR', '<<=': 'SHL', '>>=': 'SHR',
};

/** C 运算符 → 64 位运算块的 `OP` 字段值（块字段与 32 位族的命名不同，不能复用 `ARITH`）。 */
export const WIDE_OPS: Record<string, string> = {
  '+': 'ADD', '-': 'SUB', '*': 'MUL', '/': 'DIV', '%': 'MOD',
  '&': 'AND', '|': 'OR', '^': 'XOR', '<<': 'SHL', '>>': 'SHR',
};

/**
 * 输出类型是 `Number` 的 IR 节点对应的块（`math_number` / `math_arithmetic` / `bit_operation` /
 * `bit_not32` / `math_round` …）。块模型的连接检查按输出类型拦，这些块接不进布尔口——
 * C 的 `while (1)`、`if (x & 1)` 都要先在映射层转成 `≠ 0`。
 */
export const NUMBER_VALUE_KINDS = new Set<string>([
  'num', 'binop', 'neg', 'bitnot', 'floor', 'length', 'constrain', 'int32load', 'int16load',
]);
