/**
 * IR 值层小工具：字面量原文、布尔值转换、64 位运算块字段。
 *
 * 从 `ir-expr.ts` 拆出来只为守住单文件 500 行上限（C3.26 加完 `_Bool` 归一后那个文件顶到
 * 上限）。这一层只做**已映射 IR 值**的纯变换，不碰 C AST、不递归调用 `cexprToIr`；因此
 * `ir-expr.ts`、`ir-stmt.ts`、`ir-decl.ts` 都能安全导入，不产生环。
 */

import type { IrBinOp, IrExpr } from '../ast/ir';
import type { MappingCtx } from './ir-ctx';
import { signedNarrowOf } from './syntax';
import type { CExpr } from './types';
import { normalizeType } from './wide';
import type { Wide } from './wide';

/** IR 二元运算 → 64 位运算块的 `OP` 字段值（复合赋值、自增自减合成 64 位运算时用）。 */
export const WIDE_FROM_IR: Partial<Record<IrBinOp, string>> = {
  ADD: 'ADD', MINUS: 'SUB', MULTIPLY: 'MUL', DIVIDE: 'DIV', MOD: 'MOD',
  BIT_AND: 'AND', BIT_OR: 'OR', BIT_XOR: 'XOR', SHL: 'SHL', SHR: 'SHR',
};

/** 复合赋值/自增自减在 64 位目标上的运算块 `OP`；不认识时返回 null。 */
export function wideOpOf(op: IrBinOp): string | null {
  return WIDE_FROM_IR[op] ?? null;
}

/**
 * 这个 IR 节点的块是不是**布尔输出**（能直接接进 `controls_if` 的 IF / `logic_ternary`
 * 的 IF 口）。
 *
 * 块模型的连接检查按输出类型拦：`logic_compare` 一族是 `Boolean`，而 `math_number`
 * （`Number`）接不进布尔口。判断「能不能当条件用」只看这里，不看值域。
 */
export function isBooleanIr(value: IrExpr): boolean {
  return value.kind === 'compare' || value.kind === 'int64compare'
    || value.kind === 'boolop' || value.kind === 'not';
}

/**
 * 布尔值 → 0/1：C 的转换把它当整数（`return s < 0;` 在 `int64_t` 函数里是 0 或 1），
 * 但块模型里 Boolean 输出接不进 `Number` 输入的转换块。用条件块表达这一步，值语义相同。
 */
export function asNumber(value: IrExpr, line: number): IrExpr {
  if (!isBooleanIr(value)) return value;
  return {
    kind: 'ifexp',
    test: value,
    then: { kind: 'num', value: '1', line },
    otherwise: { kind: 'num', value: '0', line },
    line,
  };
}

/**
 * 32 位值 → `_Bool`（C3.26）：`value != 0 ? 1 : 0`。
 *
 * 已经是布尔输出的值直接当条件（`1 if a < b else 0` 与 C 的 `_Bool` 逐值相同）；其余值落
 * `≠ 0` 比较——不能把 `math_number` 直接接到 `logic_ternary` 的 IF 口（连接检查会拒绝），
 * 也不能靠 Python 的真值语义（打印出来是 `True` 而不是 C 的 1）。
 *
 * 合成出来的比较块 C 里没有，记进 `synthCompares`（V1 归一要减掉）；`ifexp` 换成
 * `logic_ternary` 块，C 的构造计数同样不算它，归一表里两行都按这个数扣。
 */
export function boolFromIr(value: IrExpr, line: number, ctx: MappingCtx): IrExpr {
  let test: IrExpr;
  if (isBooleanIr(value)) {
    test = value;
  } else {
    ctx.synthCompares += 1;
    test = {
      kind: 'compare',
      op: 'NEQ',
      left: value,
      right: { kind: 'num', value: '0', line },
      line,
    };
  }
  return {
    kind: 'ifexp',
    test,
    then: { kind: 'num', value: '1', line },
    otherwise: { kind: 'num', value: '0', line },
    line,
  };
}

/**
 * 64 位值的「是否非零」比较：`value != 0`，有符号 / 无符号各用各的块。
 *
 * 不能先截到 32 位再判真假（`0x100000000` 截完是 0，C 里却是真）。合成出来的比较块 C 里
 * 没有，`synthCompares` 的计数由调用方加——这一层只搭节点。
 */
export function wideBoolTest(value: IrExpr, wide: Wide, line: number): IrExpr {
  return {
    kind: 'int64compare',
    op: 'NEQ',
    signed: wide === 'i64',
    left: value,
    right: { kind: 'int64', value: '0', signed: wide === 'i64', line },
    line,
  };
}

/**
 * C3.25：有符号窄化的显式转换——`(int8_t)` / `(char)` / `(short)` …
 *
 * gcc 的语义是「取低 n 位，再按第 n 位符号扩展」。两步都能用既有 32 位块表达：
 * `((x & mask) ^ sign) - sign`（8 位：255 / 128；16 位：65535 / 32768）。块模型的位运算
 * 与加减都是 32 位二补数，负值与越界值逐值相同；三处合成运算记进 `signCasts`，V1 归一
 * 与无符号掩码同一口径。
 *
 * 不在表里时原样传回 `inner`：32 位类型与 `_Bool` 的差异仍由解析层那条漂移解释，不在这里猜。
 */
export function signedNarrowCast(
  type: string,
  line: number,
  inner: IrExpr,
  ctx: MappingCtx,
): IrExpr | null {
  const signed = signedNarrowOf(normalizeType(type));
  if (!signed) return inner;
  ctx.signCasts += 1;
  // 与无符号掩码同一份「证据」：只有真落了块的行，入口层才认领那条截断漂移。
  ctx.maskedLines.add(line);
  const masked: IrExpr = {
    kind: 'binop',
    op: 'BIT_AND',
    left: inner,
    right: { kind: 'num', value: signed.mask, line },
    line,
  };
  const flipped: IrExpr = {
    kind: 'binop',
    op: 'BIT_XOR',
    left: masked,
    right: { kind: 'num', value: signed.sign, line },
    line,
  };
  return {
    kind: 'binop',
    op: 'MINUS',
    left: flipped,
    right: { kind: 'num', value: signed.sign, line },
    line,
  };
}

/** 字面量原文 → 规范十进制（去 `u`/`U`/`l`/`L` 后缀并精确换算）；不是整数字面量时回落 `value`。 */
export function canonicalIntText(expr: Extract<CExpr, { kind: 'num' }>): string {
  const text = (expr.text ?? '').trim().replace(/[uUlL]+$/, '');
  if (/^-?(?:0[xX][0-9a-fA-F]+|[0-9]+)$/.test(text)) return BigInt(text).toString();
  return String(expr.value);
}

/** `NumExpr` 的规范十进制原文（`0` 或非零开头、无前导零）；其它写法回落 `value`。 */
export function helperText(expr: Extract<CExpr, { kind: 'num' }>): string {
  const text = (expr.text ?? '').trim();
  return /^(0|[1-9][0-9]*)$/.test(text) ? text : String(expr.value);
}
