/**
 * Miller–Rabin 素性测试积木块（独立基元块，供 rsa_keygen 拆解拼装）。
 *
 * 语义边界（tooltip 同步写明，勿简化）：
 *   - 确定性固定基底，不是概率版：第 i 轮用固定素基底 bases[i]，
 *     bases = [2,3,5,7,11,13,17,19,23,29,31,37]，ROUNDS 取前 ROUNDS 个。
 *   - 不是 FIPS 186-5 的完整素性判定流程：该标准要求先做试除、
 *     再按位长决定轮数与基底来源（附录 B.3/B.4），此处不实现那套流程。
 *   - 固定基底使 JS/Python 两侧与回归钉可复现；随机基底做不到这一点。
 *
 * N 的表示与 `bn_*` 一致：低位在前的无符号 32 位 limb 数组，
 * 每个 limb ∈ [0, 2^32−1]，空列表表示 0（见 docs/blocks/numtheory.md「大数运算」）。
 */
import * as Blockly from 'blockly/core';
import { TYPE_BOOLEAN, TYPE_INT_LIST, TYPE_NUMBER } from '@cc/constants/block-types';

export const MILLER_RABIN_BLOCK_TYPES = ['miller_rabin'] as const;

export type MillerRabinBlockType = typeof MILLER_RABIN_BLOCK_TYPES[number];

Blockly.Blocks['miller_rabin'] = {
  init: function () {
    this.appendValueInput('N')
      .setCheck(TYPE_INT_LIST)
      .appendField('MillerRabin(n =');
    this.appendValueInput('ROUNDS')
      .setCheck(TYPE_NUMBER)
      .appendField(', rounds =');
    this.appendDummyInput().appendField(') → Boolean');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BOOLEAN);
    this.setColour(190);
    this.setTooltip(
      'Miller–Rabin 素性测试（确定性固定基底）：第 i 轮用 bases[i]，' +
        'bases = [2,3,5,7,11,13,17,19,23,29,31,37]，rounds 取 1..12 的前 rounds 个。' +
        '这不是概率版 Miller–Rabin，也不是 FIPS 186-5 的完整素性判定流程。' +
        'n 为低位在前的无符号 32 位 limb 数组（与 bn_* 一致，空列表表示 0）；' +
        'n < 2 返回 false，越界 limb 或 rounds 超出 1..12 时报错。' +
        '注意：对同一合数，rounds 越大最多只会更严格；已知 3215031751 通过基底 2/3/5/7，' +
        'rounds = 4 返回 true、rounds = 5 加入基底 11 后返回 false。',
    );
    this.setHelpUrl('');
  },
};
