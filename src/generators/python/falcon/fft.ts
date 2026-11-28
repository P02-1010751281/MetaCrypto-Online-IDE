/**
 * Falcon FFT 拆分/合并生成器（Python）— Falcon Specification v1.2 §3.6，
 * Algorithm 1 (`splitfft`) / Algorithm 2 (`mergefft`)。
 *
 * ## 数据布局（与 `src/blocks/falcon/fft.ts`、JavaScript 生成器逐条对应）
 *
 * 输入/输出都是 `TYPE_FFT_POLY` 的扁平实数列表 `[re0, im0, re1, im1, …]`。
 * 设输入长度 `L`，则 `n = L/2`（f 的次数）、`m = n/2 = L/4`（f0、f1 的次数）：
 *
 *   - `splitfft`：输入长度 `L = 2n`，输出长度同样是 `L = 4m`；
 *     `[0, 2m)` 是 FFT(f0)，`[2m, 4m)` 是 FFT(f1)；
 *   - `mergefft`：输入是上面这个拼接数组（长度 `L`），输出长度 `L`。
 *
 * 输出长度不是输入的两倍：f0、f1 的次数各减半，两个 FFT 加起来正好与原来的长度相等。
 * 原文里的循环 `0 ≤ k < n/2` 只走输入的前半段，配对的 `−ζ_k` 固定落在 `k + m` 处，
 * 因为 `ζ_{k+m} = −ζ_k`、`ζ_k² = ζ′_k`。
 *
 * ## 两语言逐条对齐的实现约定
 *
 *   1. **ζ 只用同一个公式**：`angle = (2*k+1)*math.pi/n` 再取 `math.cos/math.sin`。
 *      不用 `cmath.exp`、不用查表、不用角度减半；JavaScript 侧写的是同一串运算
 *      （`(2*k+1)*Math.PI/n` + `Math.cos/Math.sin`）；
 *   2. **运算次序逐字相同**：不做 FMA、不重排、不改结合顺序，两边都统一写 `/ 2`；
 *   3. `1/(2ζ)` 按定义算成 `(d·conj ζ)/(2|ζ|²)`，即除以 `2*((c*c)+(s*s))`。
 *      **注意 `|ζ|²` 这一项在数值上恒为 1**（`c²+s²` 只差舍入），所以把分母写成
 *      常数 `2` 在双精度下几乎取同样的值，**现有用例抓不到这个差异**——实测把它
 *      改成 `2` 之后 6 条用例全绿。保留它是因为它是定义里的因子、不是可省的优化；
 *      不要为了「让它可测」去额外造一条断言，也不要把这条观察当成可以放宽写法的许可。
 *   4. 长度不是正的 4 倍数时抛 `ValueError`，元素不是有限实数时抛 `ValueError`
 *      （非数值抛 `TypeError`），不静默截断、不补零。
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';

/** 校验输入并转成 `list[float]`：扁平实数列表，长度为 4 的正整数倍。 */
export function registerFalconFftRealArray(): string {
  return pythonGenerator.provideFunction_('falcon_fft_real_array', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values, name):',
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
    '    if len(out) == 0 or len(out) % 4 != 0:',
    '        raise ValueError(name + ": length must be a positive multiple of 4 "',
    '                         + "(flat [re, im] pairs of an even-degree FFT), got %d" % len(out))',
    '    return out',
    '',
  ]);
}

/**
 * Algorithm 1：对 `k = 0..m−1` 计算
 *   `f0(ζ′_k) = (1/2)[f(ζ_k) + f(−ζ_k)]`、
 *   `f1(ζ′_k) = (1/(2ζ_k))[f(ζ_k) − f(−ζ_k)]`，
 * 其中 `ζ_k = exp(i(2k+1)π/n)`、`ζ′_k = ζ_k²`、`−ζ_k = ζ_{k+m}`。
 */
export function registerFalconSplitFft(): string {
  const realArray = registerFalconFftRealArray();
  return pythonGenerator.provideFunction_('falcon_split_fft', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values):',
    '    import math',
    '    fft = ' + realArray + '(values, "splitfft")',
    '    length = len(fft)',
    '    n = length // 2',
    '    m = n // 2',
    '    out = [0.0] * length',
    '    for k in range(m):',
    '        angle = (2 * k + 1) * math.pi / n',
    '        c = math.cos(angle)',
    '        s = math.sin(angle)',
    '        j = k + m',
    '        fr = fft[2 * k]',
    '        fi = fft[2 * k + 1]',
    '        gr = fft[2 * j]',
    '        gi = fft[2 * j + 1]',
    '        dr = fr - gr',
    '        di = fi - gi',
    '        den = 2 * ((c * c) + (s * s))',
    '        out[2 * k] = (fr + gr) / 2',
    '        out[2 * k + 1] = (fi + gi) / 2',
    '        out[2 * m + 2 * k] = ((dr * c) + (di * s)) / den',
    '        out[2 * m + 2 * k + 1] = ((di * c) - (dr * s)) / den',
    '    return out',
    '',
  ]);
}

/**
 * Algorithm 2：对 `k = 0..n−1` 计算 `f(ζ_k) = f0(ζ′_j) + ζ_k·f1(ζ′_j)`，
 * 其中 `j = k mod m`——前半段与后半段各自对应同一个 `ζ′_j`。
 */
export function registerFalconMergeFft(): string {
  const realArray = registerFalconFftRealArray();
  return pythonGenerator.provideFunction_('falcon_merge_fft', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(parts):',
    '    import math',
    '    halves = ' + realArray + '(parts, "mergefft")',
    '    length = len(halves)',
    '    n = length // 2',
    '    m = n // 2',
    '    out = [0.0] * length',
    '    for k in range(n):',
    '        angle = (2 * k + 1) * math.pi / n',
    '        c = math.cos(angle)',
    '        s = math.sin(angle)',
    '        j = k % m',
    '        f0r = halves[2 * j]',
    '        f0i = halves[2 * j + 1]',
    '        f1r = halves[2 * m + 2 * j]',
    '        f1i = halves[2 * m + 2 * j + 1]',
    '        out[2 * k] = f0r + ((c * f1r) - (s * f1i))',
    '        out[2 * k + 1] = f0i + ((c * f1i) + (s * f1r))',
    '    return out',
    '',
  ]);
}

pythonGenerator.forBlock['falcon_splitfft'] = function (
  block: Block,
): [string, Order] {
  const value = pythonGenerator.valueToCode(block, 'FFT', Order.ATOMIC) || '[]';
  const fn = registerFalconSplitFft();
  return [`${fn}(${value})`, Order.FUNCTION_CALL];
};

pythonGenerator.forBlock['falcon_mergefft'] = function (
  block: Block,
): [string, Order] {
  const value =
    pythonGenerator.valueToCode(block, 'PARTS', Order.ATOMIC) || '[]';
  const fn = registerFalconMergeFft();
  return [`${fn}(${value})`, Order.FUNCTION_CALL];
};
