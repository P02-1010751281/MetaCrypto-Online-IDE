/**
 * Falcon 系数域 ↔ FFT 域 转换积木块定义 — fft / invfft
 * （Falcon Specification v1.2 §3.5 式 (3.18)/(3.19)；递归路径见 §3.6 Algorithm 1/2，
 *  取整见 §3.8.2 Algorithm 7）
 *
 * 原文 §3.5：
 *
 *   FFT_ϕ(f) = (f(ζ))_{ζ∈Ω_ϕ}                                  (3.18)
 *   Ω_ϕ = { exp(i(2k+1)π/n) : 0 ≤ k < n }                       (3.19)
 *
 * 即 n 个系数 → n 个复数值。仓库用扁平实数数组表示复数（`[re0, im0, re1, im1, …]`），
 * 所以 n 个系数 ↔ 长度 2n 的浮点数组；这正是 `TYPE_FFT_POLY` 的定义。
 *
 * ## 两个块
 *
 *   - `falcon_fft`：`COEFFS`（`IntList`，n 个系数）→ `FftPoly`（长度 2n）；
 *   - `falcon_invfft`：`FFT`（`FftPoly`，长度 2n）→ `IntList`（n 个整数）。
 *
 * n 必须是 2 的幂且 n ≥ 1。因此 FFT 侧接受的系数长度是 1、2、4、…；invFFT 侧的输入
 * 长度是 2n，即 2、4、8、…（2n 恒为 2 的幂且 ≥ 2）。两个块都不做隐式长度适配。
 *
 * ## 为什么用递归 mergefft / splitfft 构造，而不是直接 DFT 求和
 *
 * 原文 §3.6 在讨论 FFT/mergefft 的求值顺序时明确给了这条实现建议
 * （`docs/standards/falcon-v1.2/00-Standard-Source.md` 第 1221–1223 行）：
 *
 *   "Since the FFT and invFFT need to implemented anyway, this unique convention can be
 *    achieved e.g. by implementing splitfft as part of invFFT, and mergefft as part of the FFT."
 *
 * 本块就是这句话的落点，有三条独立理由：
 *
 *   1. **与既有块结构一致**：`falcon_splitfft` / `falcon_mergefft` 已按同一套索引与同一个
 *      ζ 公式实现（见 `src/blocks/falcon/fft.ts`）。三个块共用一份约定，工作区里
 *      `splitfft(fft(a))` 的前后半段才恰好等于 `fft(a 的偶系数)` / `fft(a 的奇系数)`，
 *      这一条由测试逐条断言；
 *   2. **复杂度**：递归合并是 O(n log n)；直接按 (3.18) 求和是 O(n²)；
 *   3. **不重复实现**：生成器直接调用（并因此一并生成）既有的 mergefft / splitfft
 *      函数，两处不会各自演化出不同的 ζ 次序。
 *
 * 构造（n 为当前次数，`a` 是系数向量）：
 *
 *   FFT_1([a0]) = [a0, 0]
 *   FFT_n(a)    = mergefft(FFT_{n/2}(a 的偶系数), FFT_{n/2}(a 的奇系数))
 *
 *   invFFT_1([re, im]) = [re]                       ▷ n = 1 时 ζ = −1，f(ζ) = a0 ∈ Q
 *   invFFT_n(v)        = 按奇偶交错 (invFFT_{n/2}(f0), invFFT_{n/2}(f1))，
 *                        其中 (FFT_{n/2}(f0), FFT_{n/2}(f1)) = splitfft(v)
 *
 * 递归构造与直接 DFT 是**同一个向量**，只在舍入上不同：n=64 随机整数系数时两者的
 * 最大差 5.6e-13（同一向量的参考侧误差界 1.8e-11），这在测试里用「独立 cmath 参考实现」
 * 逐元素断言。
 *
 * ## invFFT 的输出为什么是整数（本块把原文的两步合并了）
 *
 * **这不是「invFFT 天然返回整数」。** 原文 §3.5 的 invFFT 是 FFT 的逆，输入 Q[x]/(ϕ)
 * 的 FFT 表示、输出 Q[x]/(ϕ) 的**有理系数**；整数是另一处的要求——§3.8.2 Algorithm 7
 * 第 2 行：
 *
 *   k ← ⌊(Ff* + Gg*) / (ff* + gg*)⌉，该分式 ∈ Q[x]/(ϕ)，而 k ∈ Z[x]/(ϕ)
 *
 * 这里的 ⌊·⌉ 是**逐系数**取整，作用在「先做 invFFT 回到系数域」之后。本块把
 * §3.5 的 invFFT 与 §3.8.2 的逐系数取整合并成一个块，理由只有一个：下游 `Reduce`
 * 要的就是整数 k，而仓库里没有独立的「逐元素取整」块；不合并，教学路径会在
 * 「invFFT 输出有理系数 → Reduce 要整数」这一步断开。
 *
 * 取整的三条实现约定（生成器与测试逐条依赖）：
 *
 *   - **只在最外层取整一次**，递归内部保留 double。递归的重建步骤只对已经算好的
 *     值做奇偶交错（纯置换，不做任何算术），所以「最外层取整」与「每一层取整」
 *     得到同一组整数——每个系数只被取整一次，既不会漏也不会重复。写成一次的好处
 *     是取整点只有一个，读代码时不必逐层确认。
 *   - **式子固定为 `⌊x + 1/2⌋`**（JS `Math.floor(x + 0.5)`、Python `math.floor(x + 0.5)`）。
 *     不用 Python 的 `round()`（银行家舍入，`round(2.5) == 2`）也不用 JS 的 `Math.round`
 *     （对 −0.5 返回 −0，且与 Python 的负数 .5 语义不同）：逐字相同的式子才能保证
 *     两语言在 .5 边界上同值。边界语义 = 朝 +∞ 取整。
 *   - 对**整数**系数向量，`invFFT(FFT(a))` 待取整的值与整数相差 ~1e-14 量级，
 *     .5 边界实际永不触发，往返因此精确回到原整数向量（n ≤ 512 实测）。
 *     对非整数输入或任意谱，取整就是有损的——那正是 Reduce 需要的语义，不是缺陷。
 *
 * ## 长度记法（n 指什么，避免同一串里换义）
 *
 *   - `COEFFS` 长度 = n（环 Z[x]/(x^n+1) 的次数）；`falcon_fft` 输出长度 = 2n；
 *   - `falcon_invfft` 输入长度 = 2n（即上一层 `falcon_fft` 的输出），输出长度 = n；
 *   - `splitfft` / `mergefft` 的输入输出长度都是 2n，中间量 m = n/2 是子多项式的次数。
 *
 * 所以「FFT 输出是输入的两倍」只在按系数个数数时成立；按浮点数组长度数则是
 * 「2n → 2n → n」的往返，不要与 splitfft 的「L → L」混为一谈。
 *
 * ## ζ 的算法约定与跨语言等价
 *
 * 两侧都只允许用同一个公式算角度再取三角函数的 double 值：
 * JS `angle = (2*k+1)*Math.PI/n`、Python `angle = (2*k+1)*math.pi/n`。
 * 不用 `exp`、不用查表、不用角度减半（`ldl.ts` 的半角递推是另一条路径，不要与本块混用）。
 * 两语言的 libm 在部分角度上差 1 ulp，因此跨语言是**数值等价而不是逐位相等**：
 * 本机实测最坏 0.86ε·scale（含 n=512），测试断言上界取 8ε·scale，不写 `===`。
 * 这一条与 `fft.ts` 的口径相同。
 *
 * ## 输入校验（两侧同款，报错不静默）
 *
 *   - 长度：`falcon_fft` 的 n = 输入长度、`falcon_invfft` 的 n = 输入长度/2，必须为 2 的幂
 *     且 ≥ 1；否则抛错（JS `RangeError` / Python `ValueError`）。
 *   - 元素：必须是有限实数；非数值抛类型错（JS `TypeError` / Python `TypeError`），
 *     `NaN` / `±Infinity` 抛值错（JS `RangeError` / Python `ValueError`）。
 *   - 不静默截断、不补零、不把长度圆整到 2 的幂。
 *   - 系数**不要求整值**：`IntList` 标签给的是语义域（整数系数多项式），运行时只校验
 *     「有限实数」。原文 (3.18) 对 Q[x]/(ϕ) 的元素定义，强行要求整值会拒绝合法的
 *     实验向量（例如把取整前的有理系数再喂回去验证恒等），也会把类型标签变成
 *     第二套运行时校验。
 *
 * 参考: Falcon: Fast-Fourier Lattice-based Compact Signatures over NTRU,
 *       Specification v1.2 (2020-10-01) — https://falcon-sign.info/falcon.pdf
 */
import { TYPE_FFT_POLY, TYPE_INT_LIST } from '@cc/constants/block-types';
import * as Blockly from 'blockly/core';

export const FALCON_FFT_FORWARD_BLOCK_TYPES = [
  'falcon_fft',
  'falcon_invfft',
] as const;

export type FalconFftForwardBlockType =
  (typeof FALCON_FFT_FORWARD_BLOCK_TYPES)[number];

// fft (§3.5 eq. 3.18/3.19)：n 个整数系数 → 长度 2n 的 FFT 向量。
// 语义由递归 mergefft 构造给出（§3.6 的建议），与 falcon_mergefft 共用同一套 ζ 与索引。
Blockly.Blocks['falcon_fft'] = {
  init: function () {
    this.appendValueInput('COEFFS')
      .setCheck(TYPE_INT_LIST)
      .appendField('Falcon FFT(f =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_FFT_POLY);
    this.setColour(230);
    this.setTooltip(
      'fft: FFT of a polynomial f in Z[x]/(x^n+1) (Falcon v1.2, eq. 3.18/3.19). Input is n coefficients (IntList, n a power of two >= 1); output is a FftPoly flat real array [re0, im0, re1, im1, ...] of length 2n holding f(zeta_k) for zeta_k = exp(i(2k+1)pi/n), k = 0..n-1. Built recursively as mergefft(fft(even coeffs), fft(odd coeffs)) with base case fft([a0]) = [a0, 0], i.e. the same zeta order as the existing splitfft/mergefft blocks, O(n log n) instead of a direct sum. A length that is not a power of two, or any non-finite element, throws instead of returning a partial result.',
    );
    this.setCommentText(
      'FFT (Falcon v1.2, eq. 3.18/3.19). Input: n coefficients, n a power of two >= 1. Output: FftPoly flat [re,im,...] of length 2n, with f(zeta_k) at zeta_k = exp(i(2k+1)pi/n). Recursion: fft([a0]) = [a0, 0]; fft_n(a) = mergefft(fft(even a), fft(odd a)).',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};

// invfft：长度 2n 的 FFT 向量 → n 个整数系数（§3.5 invFFT + §3.8.2 Reduce 的 ⌊·⌉）。
// 递归 splitfft 构造；取整只在最外层做一次，式子是 ⌊x + 1/2⌋（两语言同式）。
Blockly.Blocks['falcon_invfft'] = {
  init: function () {
    this.appendValueInput('FFT')
      .setCheck(TYPE_FFT_POLY)
      .appendField('Falcon invFFT(FFT(f) =');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_INT_LIST);
    this.setColour(230);
    this.setTooltip(
      'invFFT: inverse FFT back to coefficients (Falcon v1.2, eq. 3.18) MERGED with the coefficient-wise rounding of Algorithm 7 (Reduce), so the output is n INTEGERS, not the rational coefficients of plain invFFT. Input is a FftPoly flat real array [re0, im0, re1, im1, ...] of length 2n (n a power of two >= 1); output is IntList of length n, each value floor(x + 1/2). Built recursively from splitfft: split into FFT(f0)/FFT(f1), recurse to n=1 taking the real part, then interleave even/odd coefficients; rounding happens once at the top, so invFFT(fft(a)) returns a exactly for integer a (up to ~1e-14, far from any .5 boundary). Wrong length or non-finite elements throw.',
    );
    this.setCommentText(
      'invFFT + Reduce rounding (Falcon v1.2, eq. 3.18 and Alg. 7). Input: FftPoly of length 2n. Output: n integers, each floor(x + 1/2). Recursion: splitfft, base n=1 takes the real part, then interleave even/odd. Rounding once at the top; plain invFFT would return rationals.',
    );
    this.setHelpUrl('https://falcon-sign.info/falcon.pdf');
  },
};
