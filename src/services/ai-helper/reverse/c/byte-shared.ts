/**
 * C 线 C3.28 / C3.29 / C3.30 / C3.33 共用的小判据：字节列表、16 / 32 / 64 位类型名、
 * 字面量与常量折叠。
 *
 * 循环写法与摊平写法（见 `byte-access.ts` / `byte-expanded.ts`）、三族宽度用的是同一套
 * 判据，抽到这里免得各写一遍、各自漂移。
 */

import type { MappingCtx } from './ir-ctx';
import type { CExpr } from './types';
import { normalizeType } from './wide';

export type Order = 'BE' | 'LE';

/** 一次加载 / 存储搬几个字节：64 位族 8 个、32 位族 4 个、16 位族 2 个。 */
export type Width = 2 | 4 | 8;

/** 8 位元素的可写列表：`uint8_t*` / `uint8_t[]` / `unsigned char` 同判。指针与数组都在 `arraySizes` 里。 */
export function isByteList(ctx: MappingCtx, name: string): boolean {
  if (!ctx.arraySizes.has(name)) return false;
  const type = normalizeType(ctx.declaredTypes.get(name));
  return type === 'uint8_t' || type === 'unsigned char';
}

/** 类型名恰好是无符号 64 位（`uint64_t` / `unsigned long long` / `unsigned long` 同判）。 */
export function isU64Name(type: string | null | undefined): boolean {
  const name = normalizeType(type);
  return name === 'uint64_t' || name === 'unsigned long long' || name === 'unsigned long';
}

/** 类型名恰好是无符号 16 位（`uint16_t` / `unsigned short`；`short` 与 `int16_t` 有符号，不认）。 */
export function isU16Name(type: string | null | undefined): boolean {
  const name = normalizeType(type);
  return name === 'uint16_t' || name === 'unsigned short';
}

/** 类型名恰好是无符号 32 位（`uint32_t` / `unsigned int` / `unsigned`；`unsigned long` 在 LP64 下是 64 位）。 */
export function isU32Name(type: string | null | undefined): boolean {
  const name = normalizeType(type);
  return name === 'uint32_t' || name === 'unsigned int' || name === 'unsigned';
}

/** 声明类型 → 宽度；三种宽度之外返回 null（不猜）。 */
export function widthOfName(type: string | null | undefined): Width | null {
  if (isU64Name(type)) return 8;
  if (isU32Name(type)) return 4;
  if (isU16Name(type)) return 2;
  return null;
}

/** 整数字面量等于 `value`（只看十进制原文）。 */
export function isIntLiteral(expr: CExpr | null | undefined, value: number): boolean {
  return expr?.kind === 'num' && expr.text.trim() === String(value);
}

/** 去掉 `(uint64_t)` / `(uint8_t)` 这类外圈转换。 */
export function uncast(expr: CExpr): CExpr {
  let inner = expr;
  while (inner.kind === 'cast') inner = inner.expr;
  return inner;
}

/** `uint8_t` / `unsigned char` 转换（或没有转换——C 的赋值转换同样截断到 8 位）。 */
export function isByteCast(expr: CExpr): boolean {
  if (expr.kind !== 'cast') return true;
  const type = normalizeType(expr.type);
  return type === 'uint8_t' || type === 'unsigned char' || type === 'char' || type === 'signed char';
}

/** 整数常量折叠：只认十进制字面量与 `+ - *`，算不出（或不是整数）返回 null。 */
export function constEval(expr: CExpr): number | null {
  if (expr.kind === 'num') {
    const text = expr.text.trim();
    const value = Number(text);
    return Number.isInteger(value) && String(value) === text ? value : null;
  }
  if (expr.kind !== 'bin') return null;
  const left = constEval(expr.left);
  const right = left == null ? null : constEval(expr.right);
  if (left == null || right == null) return null;
  if (expr.op === '+') return left + right;
  if (expr.op === '-') return left - right;
  if (expr.op === '*') return left * right;
  return null;
}

/** 摊平写法里第 k 条的下标：`p[k]` 或 `p[off + k]`（`off` 侧不能再折算出下标）。 */
export interface ByteIndex {
  list: string;
  /** 基址偏移；`p[k]` 为 null。 */
  offset: CExpr | null;
}

/** 摊平写法第 k 条搬的必须正好是 `p[k]` / `p[off + k]`；差一点返回 null。 */
export function indexSpec(expr: CExpr, k: number): ByteIndex | null {
  if (expr.kind !== 'index' || expr.base.kind !== 'ident') return null;
  const at = expr.index;
  if (constEval(at) === k) return { list: expr.base.name, offset: null };
  if (at.kind !== 'bin' || at.op !== '+') return null;
  if (constEval(at.right) === k) return { list: expr.base.name, offset: at.left };
  if (constEval(at.left) === k) return { list: expr.base.name, offset: at.right };
  return null;
}

/** 表达式同构（忽略行号）：摊平写法要求每条用同一个偏移。 */
export function shapeKey(expr: CExpr): string {
  return JSON.stringify(expr, (key, value) => (key === 'line' ? undefined : value));
}
