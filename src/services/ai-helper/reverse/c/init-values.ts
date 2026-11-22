/**
 * 数组初值里的整数字面量（C3.19）：取原文的精确十进制，并按无符号窄类型取模。
 *
 * 三件事在这里一次做完，落块与「是否落块」的判据都只认这个结果：
 *   1. **精确**：用 `BigInt` 读原文（十进制 / `0x` / `0b`），不经过 `Number`；`uint64_t` 表
 *      的 `0xFFFFFFFFFFFFFFFF` 也能原样进 `data_int_list` 的单元格。
 *   2. **截断**：`uint8_t t[] = {300}` 在 C 里是 44——无符号窄类型按 2^宽度 取模，逐值等价。
 *   3. **有符号窄类型**：`int8_t` / `char` / `int16_t` / `short` 的超范围转换在 C 里是实现定义，
 *      不替它猜一个值：保留原值并给一条漂移说明。
 */

import { NARROW_CAST_MASKS } from './syntax';
import type { CExpr } from './types';
import { normalizeType } from './wide';

const DECIMAL_RE = /^[0-9]+$/;
const HEX_RE = /^0[xX][0-9a-fA-F]+$/;
const BINARY_RE = /^0[bB][01]+$/;

/** 有符号窄类型的取值范围（C 里超范围转换是实现定义，不建模）。 */
const SIGNED_RANGES: Record<string, [bigint, bigint]> = {
  int8_t: [-128n, 127n],
  char: [-128n, 127n],
  int16_t: [-32768n, 32767n],
  short: [-32768n, 32767n],
};

export interface ElementValue {
  /** 精确十进制文本（带符号），按 C 的整数常量值。 */
  decimal: string;
  /** 无符号窄类型取模后的十进制文本；其它类型与 `decimal` 相同。 */
  effective: string;
  /** 有符号窄类型超范围时的漂移说明；其余情况为 null。 */
  drift: string | null;
}

/** 读一个整数字面量（含一元负号）；不是字面量返回 null。 */
export function literalBigIntOf(element: CExpr): bigint | null {
  let negative = false;
  let expr: CExpr = element;
  if (expr.kind === 'un' && expr.op === '-' && expr.expr.kind === 'num') {
    negative = true;
    expr = expr.expr;
  }
  if (expr.kind !== 'num') return null;
  // 词法层把 `ULL` / `UL` / `L` 后缀留在原文里；先剥后缀再按进制精确读。
  const text = (expr.text || String(expr.value)).trim().replace(/[uUlL]+$/, '');
  let magnitude: bigint;
  if (DECIMAL_RE.test(text)) magnitude = BigInt(text);
  else if (HEX_RE.test(text)) magnitude = BigInt(text);
  else if (BINARY_RE.test(text)) magnitude = BigInt(text);
  else magnitude = BigInt(Math.trunc(expr.value));
  return negative ? -magnitude : magnitude;
}

export function elementValue(element: CExpr, declaredType: string): ElementValue | null {
  const value = literalBigIntOf(element);
  if (value === null) return null;
  const decimal = value.toString();
  // C3.26：`_Bool` 的初值转换是「与 0 比较」（`_Bool t[] = {5}` 是 1），不是按位取模。
  if (normalizeType(declaredType) === 'bool') {
    return { decimal, effective: value === 0n ? '0' : '1', drift: null };
  }
  const mask = NARROW_CAST_MASKS.get(declaredType);
  if (mask != null) {
    const modulus = BigInt(mask) + 1n;
    const masked = ((value % modulus) + modulus) % modulus;
    return { decimal, effective: masked.toString(), drift: null };
  }
  const range = SIGNED_RANGES[declaredType];
  if (range && (value < range[0] || value > range[1])) {
    return {
      decimal,
      effective: decimal,
      drift: `表元素 ${decimal} 超出 ${declaredType} 的范围，C 里是实现定义的窄化转换，块模型保留原值`,
    };
  }
  return { decimal, effective: decimal, drift: null };
}

export interface NormalizedInit {
  /** 元素（无符号窄化已按宽度取模后重写成 `num`）。 */
  exprs: CExpr[];
  /** 全部是整数字面量时的精确十进制文本；否则 null。 */
  values: string[] | null;
  /** 有符号窄类型超范围的漂移说明（去重）。 */
  drifts: string[];
}

export function normalizeInitElements(elements: CExpr[], declaredType: string): NormalizedInit {
  const exprs: CExpr[] = [];
  const values: string[] = [];
  const drifts = new Set<string>();
  let allLiteral = true;
  for (const element of elements) {
    const value = elementValue(element, declaredType);
    const big = literalBigIntOf(element);
    if (value === null || big === null) {
      allLiteral = false;
      exprs.push(element);
      continue;
    }
    values.push(value.effective);
    if (value.drift) drifts.add(value.drift);
    // 一律换成规范十进制（原文可能是十六进制或带前导零）：落块走 `text`，>2^53 也不丢精度。
    exprs.push(canonicalNum(BigInt(value.effective), element.line));
  }
  return { exprs, values: allLiteral ? values : null, drifts: [...drifts] };
}

/** `data_int_list` 的 `shape` 元数据：多维数组给各维，一维给长度。 */
export function shapeOfArray(decl: { arraySize: number | null; arrayDims?: number[] }): string {
  if (decl.arrayDims && decl.arrayDims.length > 0) return decl.arrayDims.join(',');
  return String(decl.arraySize ?? 0);
}

/** 规范十进制 `num`；负数落一元负号节点（与 C 的字面量形状一致）。 */
function canonicalNum(value: bigint, line: number): CExpr {
  if (value < 0n) {
    const magnitude = -value;
    return {
      kind: 'un',
      op: '-',
      expr: { kind: 'num', value: Number(magnitude), text: magnitude.toString(), line },
      line,
    };
  }
  return { kind: 'num', value: Number(value), text: value.toString(), line };
}
