/**
 * Falcon FFT 拆分/合并积木块定义 — splitfft / mergefft
 * （Falcon Specification v1.2 §3.6，Algorithm 1 / Algorithm 2）
 *
 * 依据原文 §3.6 与 `docs/standards/falcon-v1.2/01-splitfft.md`、`02-mergefft.md`：
 *
 *   Algorithm 1 splitfft(FFT(f))
 *     1: for ζ such that ϕ(ζ) = 0 and Im(ζ) > 0 do     ▷ 0 ≤ k < n/2
 *     2:     ζ′ ← ζ²
 *     3:     f0(ζ′) ← (1/2)[f(ζ) + f(−ζ)]
 *     4:     f1(ζ′) ← (1/2ζ)[f(ζ) − f(−ζ)]
 *     5: return (FFT(f0), FFT(f1))
 *
 *   Algorithm 2 mergefft(f0, f1)
 *     1: for ζ such that ϕ(ζ) = 0 do
 *     2:     ζ′ ← ζ²
 *     3:     f(ζ) ← f0(ζ′) + ζ·f1(ζ′)
 *     4: return FFT(f)
 *
 * ## 为什么 splitfft 只出一个端口而不是两个
 *
 * Blockly 一个块只有一个输出口。原文的 `return (FFT(f0), FFT(f1))` 是二元组，
 * 直接照搬需要两个输出口或一个「元组」类型，两者都会给工具箱、序列化和
 * `TYPE_CONVERSION_RULES` 增加一个只为这一对算子存在的新概念。
 *
 * 这里的折中是：把两个 FFT 向量**首尾拼接**进一个 `FftPoly` 槽位，
 * `mergefft` 接同样布局的 `FftPoly`。两个端口都是 `TYPE_FFT_POLY` 而不是
 * `IntList`——长度不是这个类型的定义，语义域才是：拼接结果里全是 FFT 域的
 * 浮点值，用 `IntList` 会与整数系数多项式混淆。
 *
 * ## 长度（两种数法差一个因子 2，必须说清用的是哪一个）
 *
 * 设输入 FFT(f) 的浮点长度为 `L = 2n`（`TYPE_FFT_POLY` 的约定：复数向量压平
 * `[re0, im0, re1, im1, …]`，长度是 4 的倍数即 n 为偶数）。则
 *
 *   - `n = L/2` 是 f 的次数；
 *   - `m = n/2 = L/4` 是 f0、f1 的次数（原文 `ϕ(x) = ϕ′(x²)`，`ϕ′` 的次数减半）；
 *   - splitfft 的输出长度是 `L = 4m`（前半段 `FFT(f0)` 的 `2m` 个浮点 +
 *     后半段 `FFT(f1)` 的 `2m` 个浮点），**不是输入的两倍**；
 *   - mergefft 的输入是同一个 `L`，输出也是 `L`，正好回到 splitfft 的输入。
 *
 * 所以「splitfft 输出 4n、mergefft 输入 4n 输出 2n」这种说法只在
 * **n 指 f0 的次数**时成立；若 n 指 f 的次数（也就是输入 FFT 的长度的一半），
 * 正确说法是「输出 2n、输入 2n 输出 2n」。本块统一按输入 `L = 2n`、输出 `L` 记，
 * 以免同一串里 n 换义。
 *
 * ## 布局
 *
 *   - 前半段 `[0, 2m)` 是 FFT(f0)，按 `ζ′_j = exp(i(2j+1)π/m)` 的 `j = 0..m−1` 排列；
 *   - 后半段 `[2m, 4m)` 是 FFT(f1)，同样按 `j = 0..m−1` 排列。
 *
 * 输入的第 `k` 与第 `k+m` 个复数就是原文那一对 `(ζ_k, −ζ_k)`：因为
 * `ζ_{k+m} = exp(i(2k+n+1)π/n) = −ζ_k`，而 `ζ_k² = ζ′_k`。所以原文的循环
 * `0 ≤ k < n/2` 正好覆盖输入的前半段，配对项落在固定偏移 `m` 上，不需要查找。
 *
 * ## ζ 的算法约定
 *
 * 两侧都只允许用同一个公式算角度再取三角函数的 double 值：
 * JS `angle = (2*k+1)*Math.PI/n`、Python `angle = (2*k+1)*math.pi/n`。
 * 不要改用 `exp`、`cmath.rect`、查表或角度减半等其它路径——它们会让两侧在低位分叉。
 *
 * 参考: Falcon: Fast-Fourier Lattice-based Compact Signatures over NTRU,
 *       Specification v1.2 (2020-10-01) — https://falcon-sign.info/falcon.pdf
 */
import { TYPE_FFT_POLY } from '@cc/constants/block-types';
import * as Blockly from 'blockly/core';

export const FALCON_FFT_BLOCK_TYPES = [
  'falcon_splitfft',
  'falcon_mergefft',
] as const;

export type FalconFftBlockType = (typeof FALCON_FFT_BLOCK_TYPES)[number];

// splitfft (Algorithm 1)：FFT(f) → [FFT(f0) 全部, FFT(f1) 全部] 拼接，两端都是 FftPoly。
// 输入/输出长度都等于 L（= 2n = 4m）；前半段是偶系数子多项式、后半段是奇系数子多项式。
// 注意：本块的数值路径与 `ldl.ts` 不同。本块用 `cos/sin` 直接求 ζ，精度约 1.6e-16，
// 但 JS 与 Python 的 libm 有 1 ulp 差异，跨语言只保证数值等价（≤8ε·scale）；
// `ldl.ts` 用半角递推 + Newton，跨语言可逐位相等但精度约 1e-12。两者不能逐位组合。
Blockly.Blocks['falcon_splitfft'] = {
  init: function () {
    this.appendValueInput('FFT')
      .setCheck(TYPE_FFT_POLY)
      .appendField('Falcon splitfft(FFT(f) =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_FFT_POLY);
    this.setColour(230);
    this.setTooltip(
      'splitfft: split FFT(f) into FFT(f0) and FFT(f1) (Falcon v1.2, Algorithm 1). Input is a flat real array [re0, im0, re1, im1, ...] of length L = 2n (n even); output is one FftPoly of the same length L laid out as FFT(f0) (first half, m = n/2 values) then FFT(f1) (second half), so the two halves can be fed straight into mergefft. Uses zeta_k = exp(i(2k+1)pi/n) with angle = (2k+1)*pi/n on both targets; a length that is not a positive multiple of 4, or any non-finite element, throws instead of returning a partial result.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};

// mergefft (Algorithm 2)：同布局的拼接 FftPoly → FFT(f)，长度与输入相同。
// 对每个 k < n 取 ζ′_(k mod m)，f(ζ_k) = f0(ζ′_j) + ζ_k·f1(ζ′_j)，与 splitfft 互逆。
Blockly.Blocks['falcon_mergefft'] = {
  init: function () {
    this.appendValueInput('PARTS')
      .setCheck(TYPE_FFT_POLY)
      .appendField('Falcon mergefft([FFT(f0), FFT(f1)] =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_FFT_POLY);
    this.setColour(230);
    this.setTooltip(
      'mergefft: rebuild FFT(f) from the concatenated FFT(f0) and FFT(f1) produced by splitfft (Falcon v1.2, Algorithm 2). Input is one FftPoly of length L holding FFT(f0) then FFT(f1); output is a flat real array of the same length L, i.e. exactly the vector splitfft started from. Each value is f(zeta_k) = f0(zeta_k^2) + zeta_k*f1(zeta_k^2) with angle = (2k+1)*pi/n on both targets; wrong length or non-finite elements throw.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};
