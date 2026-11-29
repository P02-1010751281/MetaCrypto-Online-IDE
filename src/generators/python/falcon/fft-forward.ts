/**
 * Falcon 系数域 ↔ FFT 域 生成器（Python）— Falcon Specification v1.2 §3.5
 * 式 (3.18)/(3.19)；递归路径 §3.6 Algorithm 1/2；取整 §3.8.2 Algorithm 7。
 *
 * ## 数据布局（与 `src/blocks/falcon/fft-forward.ts`、JavaScript 生成器逐条对应）
 *
 *   - `falcon_fft`：输入 n 个系数（n = 2 的幂，n ≥ 1），输出长度为 2n 的浮点列表
 *     `[re0, im0, re1, im1, …]`，`out[2k] + out[2k+1]·1j = f(ζ_k)`、
 *     `ζ_k = exp(i(2k+1)π/n)`；
 *   - `falcon_invfft`：输入长度 2n（即上一层 `falcon_fft` 的输出），输出 n 个**整数**。
 *     长度是「2n → n」，不要与 `splitfft`/`mergefft` 的「L → L」混淆。
 *
 * ## 递归构造（不直接按 (3.18) 求和）
 *
 * 原文 §3.6 建议「implementing splitfft as part of invFFT, and mergefft as part of the FFT」
 * （`docs/standards/falcon-v1.2/00-Standard-Source.md` 第 1221–1223 行），本文件直接调用
 * 既有的 mergefft / splitfft 生成器函数，两边共用**同一套 ζ 与索引**：
 *
 *   fft:    基例 `[a0] → [a0, 0.0]`；否则 `mergefft(rec(偶系数), rec(奇系数))`；
 *   invfft: 基例 `[re, im] → [re]`（n = 1 时 ζ = −1，f(ζ) = a0）；否则
 *           `splitfft(v)` 拆出 `(FFT(f0), FFT(f1))`，各自递归，再按奇偶交错。
 *
 * 递归合并在数值上等于直接求和，只差舍入（n=64 随机整数系数实测 5.6e-13）：
 * mergefft 在第 k ≥ m 个点用的是 `ζ_k = −ζ_{k−m}`、`ζ_k² = ζ_{k−m}²`，
 * 所以它的输出恰好就是 (3.19) 全部 n 个根上的取值。
 *
 * ## invFFT 的输出为什么是整数
 *
 * **这不是 invFFT 天然返回整数。** 本函数把 §3.5 的 invFFT 与 §3.8.2 Algorithm 7
 * 第 2 行的逐系数 `⌊·⌉`（`k ∈ Z[x]/(ϕ)`，语义见 Reduce）合并成一个块，因为下游 `Reduce`
 * 要的就是整数 k，而仓库没有独立的逐元素取整块。块头注释与 tooltip 都写明了这一点。
 *
 * 取整约定（两语言逐字相同，测试依赖）：
 *
 *   - 只在**最外层**取整一次，递归内部保留 float。递归的重建只是对已算好的值做
 *     奇偶交错（纯置换、无算术），所以「最外层取整」与「每层取整」得到同一组整数；
 *     写一次使取整点唯一，便于核对。
 *   - 式子固定 `math.floor(x + 0.5)`，与 JavaScript 侧 `Math.floor(x + 0.5)` 逐字对应。
 *     不用内置 `round()`（银行家舍入：`round(2.5) == 2`）——只有同式才能保证两语言
 *     在 .5 边界上同值（朝 +∞）。对整数系数向量，待取整值与整数相差 ~1e-14，
 *     边界实际不触发，`invFFT(fft(a))` 因此精确回到 a。
 *   - `math.floor` 返回 Python `int`，所以输出是整数列表（`JSON.dumps` 后仍是整数）。
 *
 * ## 两语言逐条对齐的实现约定
 *
 *   1. **ζ 只用同一公式**：mergefft / splitfft 内部是 `(2*k+1)*math.pi/n` 再取
 *      `math.cos/math.sin`（本文件不再另算 ζ，只调那两个函数）；
 *   2. **运算次序逐字相同**：不做 FMA、不重排、不合并公共子表达式；
 *   3. **已知限制：跨语言不是逐位相等。** Python 与 JS 的 libm 在部分角度上差 1 ulp，
 *      本组块的跨语言差本机实测最坏 0.86ε·scale（ε = 2.220446049250313e-16，
 *      scale = 结果最大幅值），因此测试断言数值上界（8ε·scale），不写 `==`。
 *      这与 `fft.ts` 的口径一致，也不能与 `ldl.ts` 的逐位路径混用；
 *   4. 校验失败抛错而不是返回部分结果：非数值、bool、bytes/str 抛 `TypeError`；
 *      `NaN`/`±Infinity` 或长度不是 2 的幂抛 `ValueError`。
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';

import { registerFalconMergeFft, registerFalconSplitFft } from './fft';

/**
 * 校验输入并转成 `list[float]`：有限实数，长度为 2 的幂且不小于 `min_length`。
 * `falcon_fft` 传 1（系数个数 n ≥ 1）、`falcon_invfft` 传 2（2n ≥ 2）。
 */
export function registerFalconFftReals(): string {
  return pythonGenerator.provideFunction_('falcon_fft_reals', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values, name, min_length):',
    '    import math',
    '    if isinstance(values, (bytes, bytearray, str)) or not isinstance(values, (list, tuple)):',
    '        raise TypeError(name + ": expected a flat real list [re0, im0, re1, im1, ...]")',
    '    out = []',
    '    for index, value in enumerate(values):',
    '        if isinstance(value, bool) or not isinstance(value, (int, float)):',
    '            raise TypeError(name + ": element %d is not a number" % index)',
    '        try:',
    '            item = float(value)',
    '        except OverflowError:',
    '            raise ValueError(name + ": element %d is out of range" % index)',
    '        if not math.isfinite(item):',
    '            raise ValueError(name + ": element %d is not a finite real number" % index)',
    '        out.append(item)',
    '    rest = len(out)',
    '    while rest > 1:',
    '        if rest % 2 != 0:',
    '            rest = -1',
    '            break',
    '        rest = rest // 2',
    '    if rest != 1 or len(out) < min_length:',
    '        raise ValueError(name + ": length must be a power of two >= %d, got %d"',
    '                         % (min_length, len(out)))',
    '    return out',
    '',
  ]);
}

/**
 * `falcon_fft`：§3.5 (3.18)/(3.19) 的递归实现。
 * `rec` 对当前次数做一次奇偶拆分并调用 `falcon_merge_fft`，基例 n = 1 返回 `[a0, 0.0]`。
 */
export function registerFalconFftForward(): string {
  const reals = registerFalconFftReals();
  const mergeFft = registerFalconMergeFft();
  return pythonGenerator.provideFunction_('falcon_fft_forward', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values):',
    '    coeffs = ' + reals + '(values, "fft", 1)',
    '    def rec(part):',
    '        if len(part) == 1:',
    '            return [part[0], 0.0]',
    '        even = part[0::2]',
    '        odd = part[1::2]',
    '        return ' + mergeFft + '(rec(even) + rec(odd))',
    '    return rec(coeffs)',
    '',
  ]);
}

/**
 * `falcon_invfft`：§3.5 invFFT 的递归 splitfft 实现，末尾做一次 §3.8.2 的逐系数
 * `floor(x + 0.5)`。基例 n = 1 取实部（n = 1 时 ζ = −1，f(ζ) 是实数，虚部按定义丢弃）。
 */
export function registerFalconInvFftForward(): string {
  const reals = registerFalconFftReals();
  const splitFft = registerFalconSplitFft();
  return pythonGenerator.provideFunction_('falcon_inv_fft_forward', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values):',
    '    import math',
    '    spectrum = ' + reals + '(values, "invfft", 2)',
    '    def rec(part):',
    '        if len(part) == 2:',
    '            return [part[0]]',
    '        halves = ' + splitFft + '(part)',
    '        half = len(part) // 2',
    '        f0 = rec(halves[0:half])',
    '        f1 = rec(halves[half:])',
    '        out = [0.0] * (2 * len(f0))',
    '        for i in range(len(f0)):',
    '            out[2 * i] = f0[i]',
    '            out[2 * i + 1] = f1[i]',
    '        return out',
    '    coeffs = rec(spectrum)',
    '    out = []',
    '    for value in coeffs:',
    '        out.append(math.floor(value + 0.5))',
    '    return out',
    '',
  ]);
}

pythonGenerator.forBlock['falcon_fft'] = function (
  block: Block,
): [string, Order] {
  const value =
    pythonGenerator.valueToCode(block, 'COEFFS', Order.ATOMIC) || '[]';
  const fn = registerFalconFftForward();
  return [`${fn}(${value})`, Order.FUNCTION_CALL];
};

pythonGenerator.forBlock['falcon_invfft'] = function (
  block: Block,
): [string, Order] {
  const value = pythonGenerator.valueToCode(block, 'FFT', Order.ATOMIC) || '[]';
  const fn = registerFalconInvFftForward();
  return [`${fn}(${value})`, Order.FUNCTION_CALL];
};
