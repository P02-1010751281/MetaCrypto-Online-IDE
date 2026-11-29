/**
 * Falcon 大整数多项式载体积木块定义 — `BigPoly` 的显式提升/降回
 *
 * Falcon Specification v1.2 §3.8.1 自陈 NTRUSolve 递归底层的系数规模为
 * 「a few thousands of bits per coefficient」；实测 n = 32 时已有 191 位。
 * JavaScript 的 `number` 只有 53 位尾数，用它装这些系数会**静默丢精度**，
 * 因此 `BigPoly` 与 `IntList` 是两个独立类型（见 `src/constants/block-types.ts`），
 * 二者之间只允许显式转换，不提供任何隐式提升/截断。
 *
 * 本文件只定义两个方向的转换块：
 *
 *   - `falcon_bigpoly_from_intlist`：`IntList → BigPoly`，唯一合法提升入口。
 *     逐个检查元素是落在 ±(2^53−1) 内的整数；越界抛错，不做取模或截断。
 *   - `falcon_bigpoly_to_intlist`：`BigPoly → IntList`，降回安全整数。
 *     任一系数超出 ±(2^53−1) 抛错（JavaScript `RangeError`、
 *     Python `OverflowError`），绝不静默丢精度。
 *
 * 降回块存在的唯一理由是「让大整数结果可被既有 IntList 块消费」；
 * 它的核心契约就是**宁可报错也不截断**。若调用方拿到 `OverflowError`，
 * 正确做法是继续在 BigPoly 上运算，而不是缩小数据。
 */
import { TYPE_BIG_POLY, TYPE_INT_LIST } from '@cc/constants/block-types';
import * as Blockly from 'blockly/core';

export const FALCON_BIGPOLY_BLOCK_TYPES = [
  'falcon_bigpoly_from_intlist',
  'falcon_bigpoly_to_intlist',
] as const;

export type FalconBigPolyBlockType = (typeof FALCON_BIGPOLY_BLOCK_TYPES)[number];

// IntList → BigPoly：安全整数逐项显式提升。这是进入 BigPoly 的唯一入口。
Blockly.Blocks['falcon_bigpoly_from_intlist'] = {
  init: function () {
    this.appendValueInput('VALUES')
      .setCheck(TYPE_INT_LIST)
      .appendField('BigPoly from IntList(');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BIG_POLY);
    this.setColour(230);
    this.setTooltip(
      'Lift an IntList into a BigPoly (arbitrary-precision integer coefficients). This is the only explicit promotion into BigPoly; there is no implicit IntList -> BigPoly conversion. Every element must be an integer in +/-(2^53-1); a non-integer, a non-number, or an out-of-range value throws instead of being truncated or reduced modulo anything.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};

// BigPoly → IntList：逐项检查可表示性，越界抛错而不是截断。
Blockly.Blocks['falcon_bigpoly_to_intlist'] = {
  init: function () {
    this.appendValueInput('POLY')
      .setCheck(TYPE_BIG_POLY)
      .appendField('IntList from BigPoly(');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_INT_LIST);
    this.setColour(230);
    this.setTooltip(
      'Demote a BigPoly back to an IntList of safe integers. Every coefficient must lie in +/-(2^53-1); otherwise this block throws (JavaScript RangeError, Python OverflowError) and never silently truncates, rounds or wraps. Use it only when the coefficients really are small enough for the existing IntList blocks.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};