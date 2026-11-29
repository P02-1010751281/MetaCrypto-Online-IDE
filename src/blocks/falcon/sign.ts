/**
 * Falcon Sign 积木块定义 — Algorithm 10（Falcon Specification v1.2 §3.9.1）
 *
 * 原文：
 *
 *   Algorithm 10 Sign(m, sk, ⌊β²⌋)
 *    1: r ← {0,1}^{320}                       （40 字节 nonce）
 *    2: c ← HashToPoint(r‖m, q, n)
 *    3: t ← (−(1/q)·FFT(c)⊙FFT(F), (1/q)·FFT(c)⊙FFT(f))
 *    4: do
 *    5:     do
 *    6:         z ← ffSampling_n(t, T)
 *    7:         s = (t − z)B̂
 *    8:     while ‖s‖² > ⌊β²⌋
 *    9:     (s1, s2) ← invFFT(s)
 *   10:     s ← Compress(s2, 8·sbytelen − 328)
 *   11: while (s = ⊥)
 *   12: return sig = (r, s)
 *
 * ## 端口与输出
 *
 * `n` 决定头字节（`0x30 | log2(n)`，Falcon-512 为 `0x39`）与输出总长
 * `1 + 40 + slen/8` 字节；`slen` 是 `s2` 的压缩位预算，按原文等于
 * `8·sbytelen − 328`（Falcon-512：`8·666 − 328 = 5000`）。要求 `slen` 是 8 的倍数，
 * 因为 `falcon_verify` 从「签名尾部字节数 × 8」反推 `slen`。
 *
 * ## 与外层 `falcon_ffsampling` 的分工
 *
 * 第 6 行的树必须是 Falcon 树：`falcon_ffsampling` 在入口按 `leaf ← σ/√leaf` 归一化，
 * 而本块把 `sigma` 原样传下去。原文假设归一化后的 `σ′` 恒在 `[σmin, σmax]`；
 * 实测单次 `falcon_keygen` 采样在 n=512 有叶子越界（见 `falcon_ffsampling` 的注释），
 * 那种密钥在这里会抛错而不是产出签名——这是有意的 fail-closed，不静默用越界 `σ′` 采样。
 *
 * ## 范数判据放在系数域
 *
 * 第 8 行的 `‖s‖²` 可以按 (3.8) 在 FFT 域算，也可以先 `invFFT` 再逐系数平方——两者代数等价。
 * 本块走后者：与 `falcon_verify` 的判据（整数系数逐项平方）完全一致，避免两处一处用
 * 浮点内积、一处用整数平方而在边界上分歧。`s1 = c − round(t0)` 不取模，与原文一致：
 * `(zB̂)₁` 的可信代表就是 `c` 附近的那个整数。
 */
import {
  TYPE_BIG_POLY,
  TYPE_BYTES,
  TYPE_FFT_POLY,
  TYPE_NUMBER,
  TYPE_RANDOM_STREAM,
  TYPE_STRING,
} from '@cc/constants/block-types';
import * as Blockly from 'blockly/core';

export const FALCON_SIGN_BLOCK_TYPES = ['falcon_sign'] as const;

export type FalconSignBlockType = (typeof FALCON_SIGN_BLOCK_TYPES)[number];

Blockly.Blocks['falcon_sign'] = {
  init: function () {
    this.appendValueInput('MSG')
      .setCheck([TYPE_STRING, TYPE_BYTES])
      .appendField('Falcon Sign(m =');
    this.appendValueInput('SK')
      .setCheck(TYPE_BIG_POLY)
      .appendField(', sk =');
    this.appendValueInput('TREE')
      .setCheck(TYPE_FFT_POLY)
      .appendField(', tree =');
    this.appendValueInput('SIGMA')
      .setCheck(TYPE_NUMBER)
      .appendField(', σ =');
    this.appendValueInput('BOUND')
      .setCheck(TYPE_NUMBER)
      .appendField(', ⌊β²⌋ =');
    this.appendValueInput('SLEN')
      .setCheck(TYPE_NUMBER)
      .appendField(', slen =');
    this.appendValueInput('Q')
      .setCheck(TYPE_NUMBER)
      .appendField(', q =');
    this.appendValueInput('N')
      .setCheck(TYPE_NUMBER)
      .appendField(', n =');
    this.appendValueInput('STREAM')
      .setCheck(TYPE_RANDOM_STREAM)
      .appendField(', stream =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(230);
    this.setTooltip(
      'Sign: produce a compressed Falcon signature (Falcon v1.2, Algorithm 10). Inputs: m String/Bytes, sk BigPoly of 5n coefficients [f|g|F|G|h] (from falcon_keygen), tree FftPoly from falcon_ffdl (or falcon_gram then falcon_ffdl), sigma Number (the parameter-set sigma, e.g. 165.736617183 for Falcon-512), bound Number (floor of beta squared, e.g. 34034726), slen Number (bit budget for the compressed s2, equal to 8*sbytelen - 328, e.g. 5000 for Falcon-512; must be a multiple of 8), q and n Numbers, stream RandomStream. Draws a 40-byte nonce from the stream, hashes r||m with HashToPoint, computes t = (-(1/q)*FFT(c)*FFT(F), (1/q)*FFT(c)*FFT(f)), samples z with ffSampling, forms s = (t-z)*Bhat, invFFTs it, rejects when ||s||^2 exceeds the bound (up to 64 inner draws) and retries with a fresh nonce when Compress fails (up to 64 nonces). Output: one Bytes value of 1 + 40 + slen/8 bytes: header byte 0x30 | log2(n), the 40-byte nonce, then the compressed s2. Throws instead of returning a signature that failed the norm or encoding check; also throws when the tree is inconsistent with sigma (see falcon_ffsampling).',
    );
    this.setCommentText(
      'Sign (Falcon v1.2, Alg. 10). Inputs: m, sk BigPoly [f|g|F|G|h], tree FftPoly, sigma Number, bound Number (floor(beta^2)), slen Number (8*sbytelen-328, multiple of 8), q, n, stream. Output: Bytes of 1+40+slen/8 bytes = header (0x30|logn) + 40-byte nonce + compressed s2. Inner loop: ffSampling then norm check in the coefficient domain; outer loop: fresh nonce when Compress returns the bottom symbol. 64 attempts each, then throws.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};
