/**
 * Falcon SamplerZ 生成器（JavaScript）
 *
 * 依据 Falcon Specification v1.2 §3.9.3 实现 Algorithm 15 及其子过程
 * （BaseSampler / ApproxExp / BerExp）。实现约定与原文 Table 3.2 的 16 组 KAT 逐条一致：
 *
 *   1. UniformBits(72) 把 9 个随机字节按大端装配成 72 位无符号整数；
 *   2. 拒绝采样的指数是 x = (z − r)²/(2σ′²) − z₀²/(2σmax²)，
 *      第二项是 z₀² 而不是 z²（用 z² 会让 x 变负，走进不该出现的负数移位分支）；
 *   3. ApproxExp/BerExp 的 2^63 定点乘加必须用 BigInt，double 会在低位丢精度；
 *   4. BerExp 从最高字节开始逐字节比较，相等才继续消费下一个字节，
 *      因此每轮随机字节的消耗量依赖比较结果，不能用固定长度一次性读取；
 *   5. 常量 LN2 写成字面量，保证 JS 与 Python 两个生成器用同一个 double。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

function registerFalcon(): string {
  return javascriptGenerator.provideFunction_('falconSamplerZ', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '() {',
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
    '  function berExp(x, ccs, next) {',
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
    '  function samplerZ(mu, sigma, rb) {',
    '    if (typeof mu !== "number" || !isFinite(mu)) {',
    '      throw new RangeError("SamplerZ: mu must be a finite number");',
    '    }',
    '    if (!(sigma >= SIGMA_MIN && sigma <= SIGMA_MAX)) {',
    '      throw new RangeError("SamplerZ: sigma must lie in [1.277833697, 1.8205]");',
    '    }',
    '    var bytes = rb instanceof Uint8Array ? rb : Uint8Array.from(rb);',
    '    var pos = 0;',
    '    function next() {',
    '      if (pos >= bytes.length) throw new RangeError("SamplerZ: randombytes exhausted");',
    '      var v = bytes[pos];',
    '      pos += 1;',
    '      return v;',
    '    }',
    '    var base = Math.floor(mu);',
    '    var frac = mu - base;',
    '    var dss = 1 / (2 * sigma * sigma);',
    '    var ccs = SIGMA_MIN / sigma;',
    '    for (var iter = 0; iter < 1000; iter += 1) {',
    '      var u = 0n;',
    '      for (var k = 0; k < 9; k += 1) u = (u << 8n) | BigInt(next());',
    '      var z0 = 0;',
    '      for (var j = 0; j < 18; j += 1) if (u < RCDT[j]) z0 += 1;',
    '      var b = next() & 1;',
    '      var z = b + (2 * b - 1) * z0;',
    '      var x = (z - frac) * (z - frac) * dss - (z0 * z0) * INV_2SIGMA2;',
    '      if (x < 0) x = 0;',
    '      if (berExp(x, ccs, next)) return z + base;',
    '    }',
    '    throw new RangeError("SamplerZ: no acceptance within 1000 iterations");',
    '  }',
    '',
    '  return { samplerZ: samplerZ };',
    '}',
  ]);
}

javascriptGenerator.forBlock['falcon_samplerz'] = function (
  block: Block,
): [string, number] {
  const mu = javascriptGenerator.valueToCode(block, 'MU', Order.ATOMIC) || '0';
  const sigma =
    javascriptGenerator.valueToCode(block, 'SIGMA', Order.ATOMIC) || '1.8205';
  const rb =
    javascriptGenerator.valueToCode(block, 'RANDOMBYTES', Order.ATOMIC) ||
    'new Uint8Array(0)';
  const fn = registerFalcon();
  return [fn + '().samplerZ(' + mu + ', ' + sigma + ', ' + rb + ')', Order.ATOMIC];
};
