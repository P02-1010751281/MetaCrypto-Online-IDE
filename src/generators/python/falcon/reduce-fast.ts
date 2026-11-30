/**
 * Falcon Reduce 生成器（Python）— `fast` 路径
 * Falcon Specification v1.2 §3.8.2 Algorithm 7 + §4.4「Babai's Reduction」。
 *
 * 与 `src/generators/javascript/falcon/reduce-fast.ts` 对等实现，逐条对应：
 *
 *   - `k` 在 FFT 域用 double 精度求（规格 §4.4 式 (4.6)），取整回系数域；
 *   - `kf`/`kg` 的减法用精确整数（规格：「this operation must be exact」）；
 *   - 终止判据是**最大幅值不再下降**（规格：「applied repeatedly as long as it works」），
 *     不是 `k = 0`；
 *   - 缩放用 2 的幂，只用移位与 `ldexp`。
 *
 * ## 跨语言口径
 *
 * 本路径**不承诺**与 JavaScript 逐位相等：`k` 走 `math.cos`/`math.sin`，CPython 与 V8
 * 的 libm 可差 1 ulp。逐位相等由 `exact` 路径的用例承担，本路径只断言不变量与范数。
 *
 * ## 与 exact 路径的两处差异
 *
 *   1. 舍入点。`adapt`/取整只用 `math.floor(x + 0.5)`（与 JS `Math.floor(x + 0.5)`
 *      同式），不用 Python 内置 `round()`——后者是银行家舍入。
 *   2. 循环上限。规格不设轮数；实现上限 4096 轮，超限抛错而不是挂住。64 轮不够：塔的
 *      最深层（n = 4 一类）会拿到系数大到 1e200 的未规约 (F, G)，而 Babai 每轮只削掉约
 *      两位十进制（近奇异方向上 k 的条件数差），需要上百轮才能收敛。实测 4096 轮足够。
 */
import { pythonGenerator } from 'blockly/python';

import { registerFalconRnsNegacyclicMul } from './rns';
import { registerFalconMergeFft, registerFalconSplitFft } from './fft';

/** 把整数列表按 `2^shift` 缩放到 double：只取高 53 位，避免大整数转 float 溢出。 */
export function registerFalconFastToFloat(): string {
  return pythonGenerator.provideFunction_('falcon_fast_to_float', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values, shift):',
    '    out = []',
    '    for v in values:',
    '        if v == 0:',
    '            out.append(0.0)',
    '            continue',
    '        if shift <= 0:',
    '            out.append(float(v) * (2.0 ** -shift))',
    '        else:',
    '            dropped = shift - 53',
    '            if dropped <= 0:',
    '                out.append(float(v) * (2.0 ** -shift))',
    '            else:',
    '                out.append(float(v >> dropped) * (2.0 ** -(shift - dropped)))',
    '    return out',
    '',
  ]);
}

/**
 * 把 double 还原成整数：`round_half_away(v · 2^shift)`，保留 `v` 的全部有效位。
 * 用 `math.frexp` 取 53 bit 尾数与指数，再移位；不用内置 `round()`。
 */
export function registerFalconFastFromFloat(): string {
  return pythonGenerator.provideFunction_('falcon_fast_from_float', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value, shift):',
    '    import math',
    '    if value == 0.0:',
    '        return 0',
    '    if not math.isfinite(value):',
    '        raise ValueError("falcon_reduce: non-finite k")',
    '    mant, exp = math.frexp(value)',
    '    mant_int = int(round(mant * (1 << 53)))',
    '    e2 = exp - 53 + shift',
    '    if e2 >= 0:',
    '        return mant_int << e2',
    // 低位必须四舍五入而不是丢弃：截断让 k 的每个系数系统性偏小（平均 −0.5），
    // 而 k·(f,g) 的误差方向固定、逐轮一致累加，最终把 (F,G) 抬到约 2 倍长度。
    '    neg = mant_int < 0',
    '    mag = -mant_int if neg else mant_int',
    '    drop = -e2',
    '    shifted = mag >> drop',
    '    if (mag - (shifted << drop)) >= (1 << (drop - 1)):',
    '        shifted += 1',
    '    return -shifted if neg else shifted',
    '',
  ]);
}

/** 最大幅值（终止判据与缩放指数）。 */
export function registerFalconFastMaxMag(): string {
  return pythonGenerator.provideFunction_('falcon_fast_max_mag', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b):',
    '    best = 0',
    '    for v in a:',
    '        if abs(v) > best:',
    '            best = abs(v)',
    '    for v in b:',
    '        if abs(v) > best:',
    '            best = abs(v)',
    '    return best',
    '',
  ]);
}

/** 正整数二进制位宽（0 记作 0）。 */
export function registerFalconFastBitLength(): string {
  const py = pythonGenerator.provideFunction_('falcon_fast_bit_length', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value):',
    '    if value == 0:',
    '        return 0',
    '    return value.bit_length()',
    '',
  ]);
  return py;
}

/**
 * 一维实数的递归 FFT，输出扁平 `[re0, im0, re1, im1, …]`，
 * `out[2k] + out[2k+1]·1j = f(ζ_k)`、`ζ_k = exp(1j(2k+1)π/n)`。
 * 复用 `falcon_merge_fft`，与 `falcon_fft` 块共用同一套 ζ 次序。
 */
export function registerFalconFastFft(): string {
  const mergeFft = registerFalconMergeFft();
  return pythonGenerator.provideFunction_('falcon_fast_fft', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values):',
    '    def rec(part):',
    '        if len(part) == 1:',
    '            return [part[0], 0.0]',
    '        even = part[0::2]',
    '        odd = part[1::2]',
    '        merged = ' + mergeFft + '(rec(even) + rec(odd))',
    '        return merged',
    '    return rec(values)',
    '',
  ]);
}

/** 逆 FFT：输入扁平复数谱，输出 `n` 个实部（不取整）。 */
export function registerFalconFastInvFft(): string {
  const splitFft = registerFalconSplitFft();
  return pythonGenerator.provideFunction_('falcon_fast_inv_fft', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(spectrum):',
    '    def rec(part):',
    '        if len(part) == 2:',
    '            return [part[0]]',
    '        halves = ' + splitFft + '(part)',
    '        half = len(part) // 2',
    '        f0 = rec(halves[:half])',
    '        f1 = rec(halves[half:])',
    '        out = [0.0] * (len(f0) * 2)',
    '        for i in range(len(f0)):',
    '            out[2 * i] = f0[i]',
    '            out[2 * i + 1] = f1[i]',
    '        return out',
    '    return rec(spectrum)',
    '',
  ]);
}

/** Algorithm 7 的 `fast` 实现：浮点 `k` + 精确整数减法 + 幅值终止判据。 */
export function registerFalconBigReduceFast(): string {
  // §4.4「At high degree (i.e. low recursion depth), RNS and NTT are used」：
  // 结构条件成立时走多素数 + NTT，否则在 rns.ts 内回落到朴素 O(n²)，结果逐位相同。
  const negacyclic = registerFalconRnsNegacyclicMul();
  const toFloat = registerFalconFastToFloat();
  const fromFloat = registerFalconFastFromFloat();
  const maxMag = registerFalconFastMaxMag();
  const bitLength = registerFalconFastBitLength();
  const fftFn = registerFalconFastFft();
  const invFftFn = registerFalconFastInvFft();
  return pythonGenerator.provideFunction_('falcon_big_reduce_fast', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(F, G, f, g):',
    '    Fb = [int(value) for value in F]',
    '    Gb = [int(value) for value in G]',
    '    fb = [int(value) for value in f]',
    '    gb = [int(value) for value in g]',
    '    n = len(fb)',
    '    if n < 1:',
    '        raise ValueError("falcon_reduce: polynomials must be non-empty")',
    '    if len(Fb) != n or len(Gb) != n or len(gb) != n:',
    '        raise ValueError("falcon_reduce: all four polynomials must have the same length n")',
    '    rounds = 0',
    '    while True:',
    '        if rounds >= 4096:',
    '            raise ValueError("falcon_reduce: reduction did not converge within 4096 rounds")',
    '        magF = ' + maxMag + '(Fb, Gb)',
    '        magf = ' + maxMag + '(fb, gb)',
    '        if magF == 0:',
    '            return Fb + Gb',
    '        if magf == 0:',
    '            raise ValueError("falcon_reduce: f and g are both zero, so k is undefined")',
    '        shiftF = ' + bitLength + '(magf) - 1',
    '        shiftBig = ' + bitLength + '(magF) - 1 - 30',
    '        fs = ' + toFloat + '(fb, shiftF)',
    '        gs = ' + toFloat + '(gb, shiftF)',
    '        Fs = ' + toFloat + '(Fb, shiftBig)',
    '        Gs = ' + toFloat + '(Gb, shiftBig)',
    '        fh = ' + fftFn + '(fs)',
    '        gh = ' + fftFn + '(gs)',
    '        Fh = ' + fftFn + '(Fs)',
    '        Gh = ' + fftFn + '(Gs)',
    '        den = [0.0] * (2 * n)',
    '        num = [0.0] * (2 * n)',
    '        den_zero = True',
    '        for i in range(n):',
    '            fr = fh[2 * i]',
    '            fi = fh[2 * i + 1]',
    '            gr = gh[2 * i]',
    '            gi = gh[2 * i + 1]',
    '            d = fr * fr + fi * fi + gr * gr + gi * gi',
    '            if d != 0.0:',
    '                den_zero = False',
    '            den[2 * i] = d',
    '            den[2 * i + 1] = 0.0',
    '            Fr = Fh[2 * i]',
    '            Fi = Fh[2 * i + 1]',
    '            Gr = Gh[2 * i]',
    '            Gi = Gh[2 * i + 1]',
    '            num[2 * i] = Fr * fr + Fi * fi + Gr * gr + Gi * gi',
    '            num[2 * i + 1] = Fi * fr - Fr * fi + Gi * gr - Gr * gi',
    '        if den_zero:',
    '            raise ValueError("falcon_reduce: ff* + gg* is zero, so it is not invertible")',
    '        quo = [0.0] * (2 * n)',
    '        for i in range(n):',
    '            quo[2 * i] = num[2 * i] / den[2 * i]',
    '            quo[2 * i + 1] = num[2 * i + 1] / den[2 * i]',
    '        k_real = ' + invFftFn + '(quo)',
    '        shiftK = shiftBig - shiftF',
    '        k = []',
    '        k_zero = True',
    '        for i in range(n):',
    '            value = ' + fromFloat + '(k_real[i], shiftK)',
    '            if value != 0:',
    '                k_zero = False',
    '            k.append(value)',
    '        if k_zero:',
    '            return Fb + Gb',
    '        kf = ' + negacyclic + '(k, fb)',
    '        kg = ' + negacyclic + '(k, gb)',
    '        nextF = [Fb[i] - kf[i] for i in range(n)]',
    '        nextG = [Gb[i] - kg[i] for i in range(n)]',
    '        nextMag = ' + maxMag + '(nextF, nextG)',
    '        if nextMag >= magF:',
    '            return nextF + nextG',
    '        Fb = nextF',
    '        Gb = nextG',
    '        rounds += 1',
    '',
  ]);
}
