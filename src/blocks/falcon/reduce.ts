/**
 * Falcon Reduce 积木块定义 — Algorithm 7（Falcon Specification v1.2 §3.8.2）
 *
 * 原文：
 *
 *   Algorithm 7 Reduce(f, g, F, G)
 *   Require: Polynomials f, g, F, G ∈ Z[x]/(ϕ)
 *   Ensure: (F, G) is reduced with respect to (f, g)
 *    1: do
 *    2:     k ← ⌊ (Ff⋆ + Gg⋆) / (ff⋆ + gg⋆) ⌉      ▷ 在 Q[x]/(ϕ) 中，k ∈ Z[x]/(ϕ)
 *    3:     F ← F − kf
 *    4:     G ← G − kg
 *    5: while k ≠ 0
 *
 * 伴随（Hermitian adjoint）按原文式 (3.6)：
 *   `a⋆ = a0 − Σ_{i=1}^{n−1} ai x^{n−i}`，即 `adj[0] = a[0]`、`adj[i] = −a[n−i]`（i ≥ 1）。
 *
 * ## 端口顺序
 *
 * 原文签名是 `Reduce(f, g, F, G)`。块上按 **F, G, f, g** 排：被规约的对象（F、G）
 * 在前，规约参照物（f、g）在后。tooltip 里写明了映射，避免读者把两对多项式接反。
 *
 * ## 单个输出口与拼接布局
 *
 * Blockly 一个块只有一个输出口，而原文规约的是一**对** (F, G)。与同族
 * `falcon_splitfft` / `falcon_ldl` 的既有折中一致，输出是一条 `BigPoly`，
 * 长度 **2n**：前半段 `[0, n)` 是规约后的 `F`，后半段 `[n, 2n)` 是规约后的 `G`。
 *
 * ## 为什么必须用精确有理数
 *
 * 系数规模可达几千位，浮点只有 53 位尾数；用 `number` 算 `k` 会给出错误结果
 * 且**不报错**。生成器因此在 JavaScript 侧用 `BigInt` 分子/分母自建小有理数
 * （每次运算除以 gcd 归一化），Python 侧用 `fractions.Fraction`；
 * `ff⋆ + gg⋆` 的逆用扩展欧几里得在 Q[x] 上求，并跟踪 **den 的系数**。
 *
 * 舍入采用 **round-half-away-from-zero**（正数 `floor(x + 1/2)`、负数对称）。
 * 收敛上限 64 轮；`ff⋆ + gg⋆` 在 Q[x]/(x^n+1) 中不可逆时抛错，不返回未规约结果。
 */
import { TYPE_BIG_POLY } from '@cc/constants/block-types';
import * as Blockly from 'blockly/core';

export const FALCON_REDUCE_BLOCK_TYPES = ['falcon_reduce'] as const;

export type FalconReduceBlockType = (typeof FALCON_REDUCE_BLOCK_TYPES)[number];

// Reduce (Algorithm 7)：F, G 被 f, g 规约；输出 2n 长 BigPoly，前半 F、后半 G。
Blockly.Blocks['falcon_reduce'] = {
  init: function () {
    this.appendValueInput('F')
      .setCheck(TYPE_BIG_POLY)
      .appendField('Falcon Reduce(F =');
    this.appendValueInput('G')
      .setCheck(TYPE_BIG_POLY)
      .appendField(', G =');
    this.appendValueInput('f')
      .setCheck(TYPE_BIG_POLY)
      .appendField(', f =');
    this.appendValueInput('g')
      .setCheck(TYPE_BIG_POLY)
      .appendField(', g =');
    this.appendDummyInput()
      .appendField(')')
      .appendField(
        new Blockly.FieldDropdown([
          ['exact (slow, cross-language bit-exact)', 'exact'],
          ['fast (spec §4.4 float k, RNS/NTT)', 'fast'],
        ]),
        'MODE',
      );
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BIG_POLY);
    this.setColour(230);
    this.setTooltip(
      'Reduce (F, G) with respect to (f, g), Falcon v1.2 Algorithm 7. The spec states the form Reduce(f, g, F, G); this block takes F, G first because those are the two polynomials being reduced. All four inputs are BigPoly (arbitrary-precision integer coefficient arrays of the same length n). The single output is one BigPoly of length 2n: the first n coefficients are the reduced F and the last n are the reduced G. Two modes: exact computes k with exact rational arithmetic (Q[x] inverse by extended Euclid, one round, JavaScript and Python agree bit for bit, but the Q[x] inverse dominates cost so n>=64 is impractical); fast follows spec §4.4, computing k in the FFT domain with double precision and stopping when the largest coefficient stops decreasing, as the spec allows low-precision k. Both modes subtract kf and kg with exact integer arithmetic, as the spec requires. Throws instead of returning a partial result when the denominator is not invertible or when the reduction does not converge within 64 rounds.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};