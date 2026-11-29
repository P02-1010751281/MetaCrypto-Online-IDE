/**
 * Falcon LDL 分解积木块定义 — LDL⋆（Falcon Specification v1.2, Algorithm 8）
 * 与 ﬀLDL⋆（Algorithm 9）
 *
 * 依据原文 §3.8.3 与 `docs/standards/falcon-v1.2/08-ldl.md`、`09-ffldl.md`：
 *
 *   Algorithm 8 LDL⋆(G)
 *     1: D00 ← G00
 *     2: L10 ← G10 / G00
 *     3: D11 ← G11 − L10 ⊙ L10⋆ ⊙ G00          （⋆ 是逐点复共轭）
 *     4: L ← [[1, 0], [L10, 1]], D ← [[D00, 0], [0, D11]]
 *     5: return (L, D)
 *
 *   Algorithm 9 ﬀLDL⋆(G)
 *     1: (L, D) ← LDL⋆(G)
 *     2: T.value ← L10
 *     3: if n = 2 then T.leftchild ← D00; T.rightchild ← D11; return T
 *     7: else splitfft(D00) → (d00, d01)、splitfft(D11) → (d10, d11)
 *        G0 ← [[d00, d01], [d01⋆, d00]]、G1 ← [[d10, d11], [d11⋆, d10]]
 *        T.leftchild ← ﬀLDL⋆(G0)、T.rightchild ← ﬀLDL⋆(G1)
 *
 * ## 为什么一个块只出一个端口（三元组/树都要塞进线性数组）
 *
 * Blockly 一个块只有单个输出口，原文的 `return (L, D)` 是二元组、`return T` 是二叉树，
 * 直接照搬需要多输出口或新的元组/树类型，这两者都会给工具箱、序列化和
 * `TYPE_CONVERSION_RULES` 增加只为这两个算子存在的新概念。折中是按**固定规则**把结果
 * 展平成一条 `TYPE_FFT_POLY` 浮点数组，展开规则写进下面的块注释与 tooltip，不做隐式变化。
 *
 * ## 端口类型
 *
 * 三个输入与两个输出都是 `TYPE_FFT_POLY`：它的定义是「FFT 域的扁平实数数组
 * `[re0, im0, re1, im1, …]`」，标的是语义域而不是长度（见 `src/constants/block-types.ts`）。
 * 展平结果里全是 FFT 域浮点值，用 `IntList` 会与整数系数多项式混淆。
 * 设输入长度 `L = 2n`（即 n 个复数、n 为该环的次数），两个块的 n 必须同为 2 的幂。
 *
 * ## 展平布局（本块契约，生成器与测试逐位依赖）
 *
 * `falcon_ldl`：输出长度 `6n`
 *   `[ L10 的 2n 个实数 | D00 的 2n 个 | D11 的 2n 个 ]`
 *
 * `falcon_ffldl`：先序展平，输出长度 `n·(2·log₂n + 1)`
 *   - 内部节点（环次数 m > 2）：写 `L10` 的 **2m** 个实数（m 个复数），再递归左子树、右子树；
 *   - 基例节点（m = 2）：写 `L10` 的 4 个实数，再写 `D00` 的 1 个实数、`D11` 的 1 个实数，共 6 个。
 *   - 叶子数恒为 n；m = 2 时 `D00`、`D11` 在两根上取同一个实数值，故各写 1 个数无损。
 *
 * ## 这棵树**还不是** Falcon 树（不能直接喂 ffSampling）
 *
 * 原文把「算 LDL 树」与「归一化」分成两步，本块只做第一步：
 *
 *   - Keygen 第 5 行 `T ← ﬀLDL⋆(G)` 得到的是**未归一化**的 LDL 树，
 *     本块 `falcon_ffldl` 的输出正是这一步的结果；
 *   - Keygen 第 6–7 行才对每个叶子做 `leaf.value ← σ / √leaf.value`，
 *     得到真正可用的 Falcon 树。
 *
 * 两处差异是实质的，不是措辞问题：
 *
 *   1. 本块基例写的 `D00`、`D11` 是 Gram 矩阵的对角元（正实数，量级 ~σ²）；
 *      `ffSampling`（Algorithm 11）第 2 行要的 `σ′ = T.value` 必须是归一化后的标准差，
 *      原文明确要求 `σ′ ∈ [σmin, σmax]`（实测区间 `[1.277833697, 1.8205]`）。
 *   2. 本块内部节点写的 `L10` 是未缩放的 FFT 向量；归一化只作用于叶子，
 *      所以内部节点可以原样复用——但调用方必须知道**叶子需要一次额外变换**。
 *
 * 因此：直接把本块的输出接到未来的 `falcon_ffsampling` 会得到一个
 * 「σ′ 是 Gram 对角元而不是标准差」的错误采样器——它不会抛错，只会采出错误的分布。
 * 在 `ffSampling` 落地前，必须补上 Keygen 第 6–7 步（或把它并进 `ffSampling` 的输入处理）。
 *
 * 参考: Falcon: Fast-Fourier Lattice-based Compact Signatures over NTRU,
 *       Specification v1.2 (2020-10-01) — https://falcon-sign.info/falcon.pdf
 */
import { TYPE_FFT_POLY } from '@cc/constants/block-types';
import * as Blockly from 'blockly/core';

export const FALCON_LDL_BLOCK_TYPES = ['falcon_ldl', 'falcon_ffldl'] as const;

export type FalconLdlBlockType = (typeof FALCON_LDL_BLOCK_TYPES)[number];

// LDL⋆ (Algorithm 8)：自伴矩阵 G = [[G00, G10⋆], [G10, G11]] 的 LDL⋆ 分解。
// 输出按 [L10 全量, D00 全量, D11 全量] 拼接，长度 6n（n = 输入长度/2）。
Blockly.Blocks['falcon_ldl'] = {
  init: function () {
    this.appendValueInput('G00')
      .setCheck(TYPE_FFT_POLY)
      .appendField('Falcon LDL⋆(G00 =');
    this.appendValueInput('G10')
      .setCheck(TYPE_FFT_POLY)
      .appendField(', G10 =');
    this.appendValueInput('G11')
      .setCheck(TYPE_FFT_POLY)
      .appendField(', G11 =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_FFT_POLY);
    this.setColour(230);
    this.setTooltip(
      'LDL* decomposition of a self-adjoint 2x2 matrix (Falcon v1.2, Algorithm 8): D00 = G00, L10 = G10/G00, D11 = G11 - L10*conj(L10)*G00. All three inputs and the output are FftPoly flat real arrays [re0, im0, re1, im1, ...] of the same length 2n (n a power of two >= 2). The single output port carries the triple flattened as [L10 (2n values) | D00 (2n) | D11 (2n)], total 6n values, because a Blockly block has only one output socket. Throws instead of returning NaN when any element is not finite, when the three lengths differ, or when G00 is zero at some point.',
    );
    this.setCommentText(
      'LDL* (Falcon v1.2, Alg. 8). Inputs G00, G10, G11: FftPoly flat [re,im,...] of length 2n, n a power of two >= 2. Output: one FftPoly of length 6n laid out as [L10 (2n) | D00 (2n) | D11 (2n)]. L = [[1,0],[L10,1]], D = diag(D00, D11), and G = L*D*L*.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};

// ﬀLDL⋆ (Algorithm 9)：对 G 递归做 LDL⋆ 分解，按先序把二叉树展平成一条浮点数组。
// 内部节点写 L10 的 2m 个数；基例 m = 2 写 4 个 L10 再加 D00、D11 各 1 个（共 6）。
Blockly.Blocks['falcon_ffldl'] = {
  init: function () {
    this.appendValueInput('G00')
      .setCheck(TYPE_FFT_POLY)
      .appendField('Falcon ﬀLDL⋆(G00 =');
    this.appendValueInput('G10')
      .setCheck(TYPE_FFT_POLY)
      .appendField(', G10 =');
    this.appendValueInput('G11')
      .setCheck(TYPE_FFT_POLY)
      .appendField(', G11 =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_FFT_POLY);
    this.setColour(230);
    this.setTooltip(
      'ffLDL*: recursive LDL* tree of a full-rank Gram matrix, flattened in preorder (Falcon v1.2, Algorithm 9). Inputs are three FftPoly flat real arrays [re0, im0, re1, im1, ...] of the same length 2n (n a power of two >= 2). The tree is written into one FftPoly: an internal node of ring degree m (> 2) writes its L10 as 2m values, then the left subtree, then the right; a base node (m = 2) writes its L10 as 4 values, then one real value for D00 and one for D11. Total length n*(2*log2(n)+1), with exactly n leaves. This is the UNNORMALIZED LDL tree (Keygen line 5): Falcon tree normalization (Keygen lines 6-7) is not applied, so the leaves hold Gram-matrix diagonal entries rather than standard deviations in [sigma_min, sigma_max]; normalize the leaves before feeding ffSampling. Throws instead of returning partial results on non-finite elements, mismatched lengths, a degree that is not a power of two, or a zero in G00.',
    );
    this.setCommentText(
      'ffLDL* (Falcon v1.2, Alg. 9), preorder flattening. Inputs: three FftPoly flat [re,im,...] of length 2n each (n a power of two >= 2). Output: one FftPoly of length n*(2*log2(n)+1). Per node of degree m: L10 (2m values), then left, then right; base case m = 2 adds L10 (4) plus D00 (1) and D11 (1). Leaf count is exactly n. NOTE: this is the UNNORMALIZED LDL tree (Keygen line 5). Falcon tree normalization (Keygen lines 6-7, leaf.value <- sigma/sqrt(leaf.value)) is NOT applied, so the leaves hold Gram-matrix diagonal entries, not standard deviations in [sigma_min, sigma_max]. Do not feed this straight into ffSampling without normalizing the leaves first.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};
