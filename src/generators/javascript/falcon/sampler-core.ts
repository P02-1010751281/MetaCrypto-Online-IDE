/**
 * Falcon SamplerZ 共享核心（JavaScript）— Falcon Specification v1.2 §3.9.3，Algorithm 15。
 *
 * `falcon_samplerz`（随机字节入参）与 `falcon_samplerz_stream`（共享流游标）
 * 原先各内嵌一份等价的 SamplerZ：RCDT/COEF 表、ApproxExp、BerExp 与拒绝采样循环
 * 逐行相同，只差「字节从哪里来」。本模块保留其中一份数学与常量，两份调用方
 * 只提供各自的 `source()`：它先做入参类型校验，再返回一个 `next()` 取字节函数。
 *
 * 语义保持（合并前逐份 diff 的结论）：
 *   1. 核心先校验 μ/σ′，然后才调用 `source()`；这与原两份实现「先校验、后取字节」
 *      的顺序一致，双故障时抛出的仍是 μ/σ′ 错误。
 *   2. RCDT/COEF 数值、`x = (z − r)²/(2σ′²) − z₀²/(2σmax²)`、BerExp 自最高字节
 *      逐字节比较的次序都不变；BigInt 2^63 定点乘法与掩码都不变。
 *   3. `z0` 计数改用 `RCDT.length`（=18）。原 `blocks.ts` 版本硬编码 18，`stream.ts`
 *      版本已用 `RCDT.length`；两者对这张 18 项表逐项等价，合并后统一取后者写法。
 */
import { javascriptGenerator } from 'blockly/javascript';

/**
 * 注册 SamplerZ 共享核心：`falconSamplerZCore(mu, sigma, source)`。
 * `source()` 返回 `next()`，核心在 μ/σ′ 校验通过后才调用它。
 */
export function registerFalconSamplerZCore(): string {
  return javascriptGenerator.provideFunction_('falconSamplerZCore', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(mu, sigma, source) {',
    '  var RCDT = [3024686241123004913666n, 1564742784480091954050n, 636254429462080897535n,',
    '    199560484645026482916n, 47667343854657281903n, 8595902006365044063n,',
    '    1163297957344668388n, 117656387352093658n, 8867391802663976n,',
    '    496969357462633n, 20680885154299n, 638331848991n, 14602316184n,',
    '    247426747n, 3104126n, 28824n, 198n, 1n];',
    '  var COEF = [0x00000004741183A3n, 0x00000036548CFC06n, 0x0000024FDCBF140An,',
    '    0x0000171D939DE045n, 0x0000D00CF58F6F84n, 0x000680681CF796E3n,',
    '    0x002D82D8305B0FEAn, 0x011111110E066FD0n, 0x0555555555070F00n,',
    '    0x155555555581FF00n, 0x400000000002B400n, 0x7FFFFFFFFFFF4800n,',
    '    0x8000000000000000n];',
    '  var LN2 = 0.6931471805599453;',
    '  var SIGMA_MIN = 1.277833697;',
    '  var SIGMA_MAX = 1.8205;',
    '  var INV_2SIGMA2 = 1 / (2 * SIGMA_MAX * SIGMA_MAX);',
    '  if (typeof mu !== "number" || !isFinite(mu)) {',
    '    throw new RangeError("SamplerZ: mu must be a finite number");',
    '  }',
    '  if (!(sigma >= SIGMA_MIN && sigma <= SIGMA_MAX)) {',
    '    throw new RangeError("SamplerZ: sigma must lie in [1.277833697, 1.8205]");',
    '  }',
    '  var next = source();',
    '',
    '  function approxExp(x, ccs) {',
    '    var y = COEF[0];',
    '    var z = BigInt(Math.floor(x * 9223372036854775808));',
    '    for (var u = 1; u < COEF.length; u += 1) {',
    '      y = COEF[u] - ((z * y) >> 63n);',
    '    }',
    '    var zc = BigInt(Math.floor(ccs * 9223372036854775808)) << 1n;',
    '    return (zc * y) >> 63n;',
    '  }',
    '',
    '  function berExp(x, ccs) {',
    '    var s = Math.floor(x / LN2);',
    '    var r = x - s * LN2;',
    '    if (s > 63) s = 63;',
    '    var z = (approxExp(r, ccs) - 1n) >> BigInt(s);',
    '    for (var i = 56; i >= 0; i -= 8) {',
    '      var w = next() - Number((z >> BigInt(i)) & 255n);',
    '      if (w !== 0) return w < 0;',
    '    }',
    '    return false;',
    '  }',
    '',
    '  var base = Math.floor(mu);',
    '  var frac = mu - base;',
    '  var dss = 1 / (2 * sigma * sigma);',
    '  var ccs = SIGMA_MIN / sigma;',
    '  for (var iter = 0; iter < 1000; iter += 1) {',
    '    var u72 = 0n;',
    '    for (var k = 0; k < 9; k += 1) u72 = (u72 << 8n) | BigInt(next());',
    '    var z0 = 0;',
    '    for (var j = 0; j < RCDT.length; j += 1) if (u72 < RCDT[j]) z0 += 1;',
    '    var b = next() & 1;',
    '    var z = b + (2 * b - 1) * z0;',
    '    var x = (z - frac) * (z - frac) * dss - (z0 * z0) * INV_2SIGMA2;',
    '    if (x < 0) x = 0;',
    '    if (berExp(x, ccs)) return z + base;',
    '  }',
    '  throw new RangeError("SamplerZ: no acceptance within 1000 iterations");',
    '}',
  ]);
}
