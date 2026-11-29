/**
 * Falcon Keygen 积木块定义 — Algorithm 4（Falcon Specification v1.2 §3.8.1）
 *
 * 原文：
 *
 *   Algorithm 4 Keygen(ϕ, q)
 *   Require: A monic polynomial ϕ ∈ Z[x], a modulus q
 *   Ensure: A secret key sk, a public key pk
 *    1: f, g, F, G ← NTRUGen(ϕ, q)
 *    2: B ← [[g, −f], [G, −F]]
 *    3: B̂ ← FFT(B)
 *    4: G ← B̂ × B̂*
 *    5: T ← ﬀLDL*(G)
 *    6: for each leaf of T do
 *    7:     leaf.value ← σ/√leaf.value
 *    8: sk ← (B̂, T)
 *    9: h ← g f^{-1} mod q
 *   10: pk ← h
 *   11: return sk, pk
 *
 * ## 为什么拆成两个块
 *
 * 原文的 `sk` 是 `(B̂, T)`：既有整数多项式（f、g、F、G），又有 FFT 域的浮点树。
 * Blockly 的值只有一个输出口，且 `BigPoly`（任意精度整数）与 `FftPoly`（浮点）是两种
 * 互不兼容的类型，硬塞进一条数组会让调用方分不清哪一段是整数、哪一段是浮点。
 * 因此按原文的行拆开：
 *
 *   - `falcon_keygen`：第 1、9、10 行 + 第 2 行的矩阵元素，输出一条 `BigPoly`，长度 `5n`，
 *     布局 `[f | g | F | G | h]`（`h` 的系数在 `[0, q)`）；
 *   - `falcon_gram`：第 2–4 行，从同一条 `BigPoly` 的前 `4n` 个系数取 f、g、F、G，
 *     做 FFT 与 `G = B̂ × B̂*`，输出一条 `FftPoly`，长度 `6n`，布局 `[G00 | G10 | G11]`；
 *   - 第 5 行由既有 `falcon_ffldl` 完成，第 6–7 行由 `falcon_ffsampling` 在入口处完成
 *     （见 `src/generators/javascript/falcon/ffsampling.ts` 的头注释）。三块串起来
 *     就是完整的 Keygen，没有隐藏的等价改写。
 *
 * ## 与原文的已知边界
 *
 * 1. **不产生规范里的编码字节**。原文 §3.11 的私钥/公钥编码不在本块范围内；
 *    `h` 以整数多项式给出，编码如需请另接编码块。
 * 2. **`falcon_gram` 要求约化后的 sk**。`F`、`G` 必须已经过 Algorithm 7 的规约
 *    （`falcon_ntrusolve` 的 `fast` 路径做了这一步），系数才能放进双精度 FFT。
 *    系数绝对值超过 2^53 时块抛错而不是静默截断。
 * 3. **`h` 用扩展欧几里得求逆**，不依赖 `q ≡ 1 mod 2n`，因此对任意素数 `q` 都成立
 *    （`falcon_ntrugen` 已保证 `f` 可逆）。
 */
import {
  TYPE_BIG_POLY,
  TYPE_FFT_POLY,
  TYPE_NUMBER,
  TYPE_RANDOM_STREAM,
} from '@cc/constants/block-types';
import * as Blockly from 'blockly/core';

export const FALCON_KEYGEN_BLOCK_TYPES = ['falcon_keygen', 'falcon_gram'] as const;

export type FalconKeyGenBlockType = (typeof FALCON_KEYGEN_BLOCK_TYPES)[number];

Blockly.Blocks['falcon_keygen'] = {
  init: function () {
    this.appendValueInput('N')
      .setCheck(TYPE_NUMBER)
      .appendField('Falcon Keygen(n =');
    this.appendValueInput('Q')
      .setCheck(TYPE_NUMBER)
      .appendField(', q =');
    this.appendValueInput('STREAM')
      .setCheck(TYPE_RANDOM_STREAM)
      .appendField(', stream =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BIG_POLY);
    this.setColour(230);
    this.setTooltip(
      'Keygen: secret key material plus the public key (Falcon v1.2, Algorithm 4 lines 1, 9, 10). Inputs: n Number (power of two in [2, 4096]), q Number (prime; sigma* = 1.17*sqrt(q/8192) must be in [1.277833697, 1.8205]), stream RandomStream. Calls NTRUGen for f, g, F, G, then computes h = g*f^-1 mod q with an extended Euclid over Z_q[x]/(x^n+1) (no requirement that q = 1 mod 2n). The single output is one BigPoly of length 5n laid out as [f | g | F | G | h], with h in [0, q). The LDL tree (Algorithm 4 lines 2-7) is built by falcon_gram + falcon_ffldl; normalization happens inside falcon_ffsampling. This block does not emit the spec key encodings.',
    );
    this.setCommentText(
      'Keygen (Falcon v1.2, Alg. 4, lines 1/9/10). Inputs: n Number, q Number, stream RandomStream. Output: one BigPoly of length 5n = [f | g | F | G | h]. h = g*f^-1 mod q, computed by extended Euclid in Z_q[x]/(x^n+1) and then reduced to [0, q). Pair with falcon_gram -> falcon_ffldl to obtain the LDL tree, and with falcon_ffsampling (which normalizes the leaves) for signing.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};

Blockly.Blocks['falcon_gram'] = {
  init: function () {
    this.appendValueInput('SK')
      .setCheck(TYPE_BIG_POLY)
      .appendField('Falcon Gram(sk =');
    this.appendValueInput('N')
      .setCheck(TYPE_NUMBER)
      .appendField(', n =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_FFT_POLY);
    this.setColour(230);
    this.setTooltip(
      'Gram matrix G = B*B^T in the FFT domain (Falcon v1.2, Algorithm 4 lines 2-4). Inputs: sk BigPoly of at least 4n coefficients laid out as [f | g | F | G | h] (the output of falcon_keygen; a 4n falcon_ntrugen output also works), n Number (power of two >= 2). FFTs each of the four components (B = [[g, -f], [G, -F]]) and returns one FftPoly of length 6n laid out as [G00 (2n) | G10 (2n) | G11 (2n)], where G00 = |g|^2 + |f|^2, G10 = G*conj(g) + F*conj(f) and G11 = |G|^2 + |F|^2. Coefficient magnitudes above 2^53 are rejected instead of being silently rounded, so F and G must be reduced (Algorithm 7), as falcon_ntrusolve already does. Feed the result to falcon_ffldl.',
    );
    this.setCommentText(
      'Gram matrix (Falcon v1.2, Alg. 4, lines 2-4). Inputs: sk BigPoly [f|g|F|G|h] (>= 4n coefficients), n Number. Output: one FftPoly of length 6n = [G00 | G10 | G11], with B = [[g, -f], [G, -F]] and G = B*B^T. Rejects coefficients whose magnitude exceeds 2^53.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};
