/**
 * Falcon ffSampling 积木块定义 — Algorithm 11（Falcon Specification v1.2 §3.9.2）
 *
 * 原文：
 *
 *   Algorithm 11 ffSampling_n(t, T)
 *   Require: t = (t0, t1) ∈ FFT(Q[x]/(x^n+1))², a Falcon tree T
 *   Ensure:  z = (z0, z1) ∈ FFT(Z[x]/(x^n+1))²
 *    1: if n = 1 then
 *    2:     σ′ ← T.value
 *    3:     z0 ← SamplerZ(t0, σ′)
 *    4:     z1 ← SamplerZ(t1, σ′)
 *    5:     return z = (z0, z1)
 *    6: (ℓ, T0, T1) ← (T.value, T.leftchild, T.rightchild)
 *    7: t1 ← splitfft(t1)
 *    8: z1 ← ffSampling_{n/2}(t1, T1)
 *    9: z1 ← mergefft(z1)
 *   10: t′0 ← t0 + (t1 − z1) ⊙ ℓ
 *   11: t0 ← splitfft(t′0)
 *   12: z0 ← ffSampling_{n/2}(t0, T0)
 *   13: z0 ← mergefft(z0)
 *   14: return z = (z0, z1)
 *
 * ## 端口
 *
 * `tree`（`FftPoly`，`falcon_ffldl` 的展平输出）、`t0`、`t1`（`FftPoly`，FFT 域、
 * 长度都是 `2n`）、`sigma`（`Number`，Keygen 的全局 σ）、`stream`（`RandomStream`）。
 *
 * ## 为什么还需要 `sigma`
 *
 * `falcon_ffldl` 的输出是 Keygen 第 5 行的 **未归一化** LDL 树：叶子位置存的是 Gram 矩阵
 * 对角元（量级 ~σ²/σ′²），而 Algorithm 11 第 2 行要的 `T.value` 必须是归一化后的标准差
 * `σ′ ∈ [σmin, σmax]`。Keygen 第 6–7 行的 `leaf.value ← σ/√leaf.value` 本块在入口处完成，
 * 所以必须知道 σ。缺了它，采样器不会报错，只会采出错误的分布——这是静默错误，
 * 因此把 σ 显式提升为端口，而不是让块猜一个默认值。
 *
 * Falcon-512 的 σ = 165.7366171829776。σ 与树不匹配时（归一化后的叶子值落在
 * `[1.277833697, 1.8205]` 之外）块抛错，不静默继续。
 *
 * ## 输出布局
 *
 * 一个输出口返回**一条** `FftPoly`，长度 `4n`：`[0, 2n)` 是 `z0`，`[2n, 4n)` 是 `z1`
 * （与 `falcon_splitfft`/`falcon_ldl` 的「一个口装一对」折中一致）。
 *
 * ## 与其他块的关系
 *
 * 树由 `falcon_ffldl` 产生；`splitfft`/`mergefft` 复用 `falcon_splitfft`/`falcon_mergefft`
 * 的同一套闭包；逐点采样复用流版 `SamplerZ`（与 `falcon_samplerz_stream` 同一闭包），
 * 因此一次调用的所有采样共享同一条流的游标，按原文顺序消费。
 */
import {
  TYPE_FFT_POLY,
  TYPE_NUMBER,
  TYPE_RANDOM_STREAM,
} from '@cc/constants/block-types';
import * as Blockly from 'blockly/core';

export const FALCON_FFSAMPLING_BLOCK_TYPES = ['falcon_ffsampling'] as const;

export type FalconFfSamplingBlockType =
  (typeof FALCON_FFSAMPLING_BLOCK_TYPES)[number];

Blockly.Blocks['falcon_ffsampling'] = {
  init: function () {
    this.appendValueInput('TREE')
      .setCheck(TYPE_FFT_POLY)
      .appendField('ffSampling(tree =');
    this.appendValueInput('T0')
      .setCheck(TYPE_FFT_POLY)
      .appendField(', t0 =');
    this.appendValueInput('T1')
      .setCheck(TYPE_FFT_POLY)
      .appendField(', t1 =');
    this.appendValueInput('SIGMA')
      .setCheck(TYPE_NUMBER)
      .appendField(', σ =');
    this.appendValueInput('STREAM')
      .setCheck(TYPE_RANDOM_STREAM)
      .appendField(', stream =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_FFT_POLY);
    this.setColour(230);
    this.setTooltip(
      'ffSampling(tree, t0, t1, sigma, stream): fast Fourier sampling (Falcon v1.2, Algorithm 11). tree is the flat fflDL* output of length n*(2*log2(n)+1), which stores unnormalized Gram values at the leaves; sigma is the keygen sigma, used to normalize each leaf as leaf.value = sigma / sqrt(leaf.value) (Keygen lines 6-7) before sampling, so a mismatched sigma throws instead of sampling a wrong distribution. t0, t1 are FftPoly of length 2n (n a power of two >= 2). Every SamplerZ draw consumes the shared random stream in spec order. The single output is one FftPoly of length 4n: [z0 (2n) | z1 (2n)].',
    );
    this.setCommentText(
      'ffSampling (Falcon v1.2, Alg. 11). Inputs: tree FftPoly (from falcon_ffldl, length n*(2*log2 n+1)), t0, t1 FftPoly (length 2n each), sigma Number (keygen sigma, Falcon-512: 165.7366171829776), stream RandomStream. Output: one FftPoly of length 4n = [z0 | z1]. Leaves are normalized at entry (sigma/sqrt(Gram value)) into [1.277833697, 1.8205]; recursion splits t1, samples the right subtree, merges, shifts t0 by (t1 - z1)*l, splits again and samples the left subtree.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};
