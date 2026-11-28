/**
 * Falcon 拒绝采样积木块 — ApproxExp（Algorithm 13）与 BerExp（Algorithm 14）
 *
 * 依据 Falcon Specification v1.2 §3.9.3：
 *   - ApproxExp(x, ccs) 用 13 项定长系数表在 [0, ln2] 上逼近 2^63 · ccs · exp(−x)，
 *     全过程只做整数乘、减与 63 位右移，输出是 64 位无符号整数；
 *   - BerExp(x, ccs, randombytes) 把 x 分解成 x = s·ln2 + r，用 ApproxExp(r, ccs) 得到
 *     z ≈ 2^64 · ccs · exp(−x)，再从 z 的最高字节开始与随机字节逐字节比较，返回 0/1。
 *
 * 两个块的共同约定：
 *   1. 随机字节是**显式输入**，块内部不生成随机数，同一组输入必得同一个输出；
 *   2. 输出类型固定：ApproxExp 是 `U64`（与 `u64_*` 族同一表示，JavaScript 为 BigInt、
 *      Python 为按 64 位掩码归一的 int），BerExp 是 `Number` 且只能取 0 或 1；
 *   3. 输入越界或字节流不足时抛错，不静默返回可疑结果。
 *
 * 参考: Falcon: Fast-Fourier Lattice-based Compact Signatures over NTRU,
 *       Specification v1.2 (2020-10-01) — https://falcon-sign.info/falcon.pdf
 */
import * as Blockly from 'blockly/core';

import {
  TYPE_BYTES,
  TYPE_NUMBER,
  TYPE_U64,
} from '@cc/constants/block-types';

export const FALCON_BEREXP_BLOCK_TYPES = [
  'falcon_approx_exp',
  'falcon_ber_exp',
] as const;

export type FalconBerExpBlockType = (typeof FALCON_BEREXP_BLOCK_TYPES)[number];

// ApproxExp (Algorithm 13)：x ∈ [0, ln2]、ccs ∈ [0, 1] → ⌊2^63 · ccs · exp(−x)⌋ 的定点近似。
// 输出用 U64：中间量 y 在 x = 0 时恰好等于 2^63，超出 Number 的 53 位有效位，
// 只有 BigInt / 任意精度 int 能无损承载，所以不能复用 Number 输出口。
Blockly.Blocks['falcon_approx_exp'] = {
  init: function () {
    this.appendValueInput('X')
      .setCheck(TYPE_NUMBER)
      .appendField('ApproxExp(x =');
    this.appendValueInput('CCS')
      .setCheck(TYPE_NUMBER)
      .appendField(', ccs =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_U64);
    this.setColour(230);
    this.setTooltip(
      'ApproxExp: fixed-point approximation of 2^63 * ccs * exp(-x) (Falcon v1.2, Algorithm 13). Requires x in [0, ln2] and ccs in [0, 1]; the 13-entry coefficient table and the 63-bit shifts are done in exact integer arithmetic and the result is a U64 value (BigInt in JavaScript, int in Python).',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};

// BerExp (Algorithm 14)：x ≥ 0、ccs ∈ [0, 1]，返回 1 的概率约为 ccs · exp(−x)。
// 随机字节按「z 的最高字节 → 最低字节」顺序逐个消费，字节相等才继续；
// 字节流不足时抛错（JS RangeError / Python ValueError），不复用或补零。
Blockly.Blocks['falcon_ber_exp'] = {
  init: function () {
    this.appendValueInput('X')
      .setCheck(TYPE_NUMBER)
      .appendField('BerExp(x =');
    this.appendValueInput('CCS')
      .setCheck(TYPE_NUMBER)
      .appendField(', ccs =');
    this.appendValueInput('RANDOMBYTES')
      .setCheck(TYPE_BYTES)
      .appendField(', randombytes =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_NUMBER);
    this.setColour(230);
    this.setTooltip(
      'BerExp: rejection test equal to 1 with probability ~ ccs * exp(-x) (Falcon v1.2, Algorithm 14). Requires x >= 0 and ccs in [0, 1]; consumes randombytes one byte per comparison, starting from the highest byte of z, and throws when the stream runs out. Returns the bit 0 or 1.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};
