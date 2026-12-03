/**
 * Falcon SamplerZ 共享核心（Python）— Falcon Specification v1.2 §3.9.3，Algorithm 15。
 *
 * `falcon_samplerz`（随机字节入参）与 `falcon_samplerz_stream`（共享流游标）
 * 原先各内嵌一份等价的 SamplerZ：RCDT/COEF 表、ApproxExp、BerExp 与拒绝采样循环
 * 逐行相同，只差「字节从哪里来」。本模块保留其中一份数学与常量，两份调用方
 * 只提供各自的 `source()`：它先做入参类型校验，再返回一个 `take()` 取字节函数。
 *
 * 语义保持（合并前逐份 diff 的结论）：
 *   1. 核心先校验 μ/σ′，然后才调用 `source()`；这与原两份实现「先校验、后取字节」
 *      的顺序一致，双故障时抛出的仍是 μ/σ′ 错误。
 *   2. RCDT/COEF 数值、`x = (z − r)²/(2σ′²) − z₀²/(2σmax²)`、BerExp 自最高字节
 *      逐字节比较的次序都不变；字节耗尽错误仍由调用方的 `take()` 抛出，
 *      两块的文案（randombytes / random stream exhausted）各自保留。
 *   3. `z0` 的计数遍历整张 RCDT（18 项），与原 Python 两份实现的 `for e in RCDT` 相同。
 */
import { pythonGenerator } from 'blockly/python';

/**
 * 注册 SamplerZ 共享核心：`falcon_sampler_z_core(mu, sigma, source)`。
 * `source()` 返回 `take()`，核心在 μ/σ′ 校验通过后才调用它。
 */
export function registerFalconSamplerZCorePy(): string {
  return pythonGenerator.provideFunction_('falcon_sampler_z_core', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(mu, sigma, source):',
    '    RCDT = [3024686241123004913666, 1564742784480091954050, 636254429462080897535,',
    '        199560484645026482916, 47667343854657281903, 8595902006365044063,',
    '        1163297957344668388, 117656387352093658, 8867391802663976,',
    '        496969357462633, 20680885154299, 638331848991, 14602316184,',
    '        247426747, 3104126, 28824, 198, 1]',
    '    COEF = [0x00000004741183A3, 0x00000036548CFC06, 0x0000024FDCBF140A,',
    '        0x0000171D939DE045, 0x0000D00CF58F6F84, 0x000680681CF796E3,',
    '        0x002D82D8305B0FEA, 0x011111110E066FD0, 0x0555555555070F00,',
    '        0x155555555581FF00, 0x400000000002B400, 0x7FFFFFFFFFFF4800,',
    '        0x8000000000000000]',
    '    LN2 = 0.6931471805599453',
    '    SIGMA_MIN = 1.277833697',
    '    SIGMA_MAX = 1.8205',
    '    INV_2SIGMA2 = 1 / (2 * SIGMA_MAX * SIGMA_MAX)',
    '    if isinstance(mu, bool) or not isinstance(mu, (int, float)):',
    '        raise TypeError("SamplerZ: mu must be a number")',
    '    if mu != mu or mu in (float("inf"), float("-inf")):',
    '        raise ValueError("SamplerZ: mu must be finite")',
    '    if not (SIGMA_MIN <= sigma <= SIGMA_MAX):',
    '        raise ValueError("SamplerZ: sigma must lie in [1.277833697, 1.8205]")',
    '    take = source()',
    '',
    '    def approx_exp(x, ccs):',
    '        y = COEF[0]',
    '        z = int(x * 9223372036854775808)',
    '        for c in COEF[1:]:',
    '            y = c - ((z * y) >> 63)',
    '        zc = int(ccs * 9223372036854775808) << 1',
    '        return (zc * y) >> 63',
    '',
    '    def ber_exp(x, ccs):',
    '        s = int(x / LN2)',
    '        r = x - s * LN2',
    '        if s > 63:',
    '            s = 63',
    '        z = (approx_exp(r, ccs) - 1) >> s',
    '        for i in range(56, -8, -8):',
    '            w = take() - ((z >> i) & 0xFF)',
    '            if w != 0:',
    '                return w < 0',
    '        return False',
    '',
    '    base = int(mu // 1)',
    '    frac = mu - base',
    '    dss = 1 / (2 * sigma * sigma)',
    '    ccs = SIGMA_MIN / sigma',
    '    for _ in range(1000):',
    '        u = 0',
    '        for _k in range(9):',
    '            u = (u << 8) | take()',
    '        z0 = 0',
    '        for e in RCDT:',
    '            if u < e:',
    '                z0 += 1',
    '        b = take() & 1',
    '        z = b + (2 * b - 1) * z0',
    '        x = (z - frac) * (z - frac) * dss - (z0 * z0) * INV_2SIGMA2',
    '        if x < 0:',
    '            x = 0.0',
    '        if ber_exp(x, ccs):',
    '            return z + base',
    '    raise ValueError("SamplerZ: no acceptance within 1000 iterations")',
    '',
  ]);
}
