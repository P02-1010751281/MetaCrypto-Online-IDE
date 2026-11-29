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
import { registerShakeXOF } from '../hash/shake';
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

/**
 * Falcon Compress / Decompress（Algorithm 17 / 18，§3.11.2–§3.11.3）。
 *
 * 位串以 `Uint8Array` 承载：位 i 落在字节 `i >> 3` 的 `7 - (i & 7)` 位（高位在前），
 * 这样 `slen` 不必是 8 的倍数，尾部未用位保持 0。
 *
 * 失败语义按原文返回 ⊥：JS 侧用 `null` 表示（与 Python 侧 `None` 对应），调用方必须判空；
 * 不静默截断或补零，否则唯一编码检查会被绕过。
 */
export function registerFalconCompress(): string {
  return javascriptGenerator.provideFunction_('falconCompress', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(coeffs, slen, n) {',
    '  if (!Array.isArray(coeffs)) throw new TypeError("Falcon Compress: s must be an array");',
    '  if (coeffs.length !== n) throw new RangeError("Falcon Compress: expected " + n + " coefficients, got " + coeffs.length);',
    '  if (!Number.isSafeInteger(slen) || slen < 0) throw new RangeError("Falcon Compress: slen must be a non-negative integer");',
    '  var bits = [];',
    '  function push(bit) { bits.push(bit); }',
    '  for (var i = 0; i < n; i += 1) {',
    '    var si = coeffs[i];',
    '    if (!Number.isSafeInteger(si)) throw new TypeError("Falcon Compress: coefficient " + i + " is not an integer");',
    '    push(si < 0 ? 1 : 0);',
    '    var abs = Math.abs(si);',
    '    for (var j = 6; j >= 0; j -= 1) push((abs >>> j) & 1);',
    '    var k = Math.floor(abs / 128);',
    '    for (var t = 0; t < k; t += 1) push(0);',
    '    push(1);',
    '    if (bits.length > slen) return null;',
    '  }',
    '  while (bits.length < slen) push(0);',
    '  var out = new Uint8Array(Math.ceil(slen / 8));',
    '  for (var b = 0; b < bits.length; b += 1) {',
    '    if (bits[b]) out[b >> 3] |= 0x80 >> (b & 7);',
    '  }',
    '  return out;',
    '}',
  ]);
}

export function registerFalconDecompress(): string {
  return javascriptGenerator.provideFunction_('falconDecompress', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(str, slen, n) {',
    '  if (!(str instanceof Uint8Array)) throw new TypeError("Falcon Decompress: str must be a Uint8Array");',
    '  if (!Number.isSafeInteger(slen) || slen < 0) throw new RangeError("Falcon Decompress: slen must be a non-negative integer");',
    '  if (str.length !== Math.ceil(slen / 8)) return null;',
    '  var at = function (pos) { return (str[pos >> 3] >>> (7 - (pos & 7))) & 1; };',
    '  var pos = 0;',
    '  var out = [];',
    '  for (var i = 0; i < n; i += 1) {',
    '    if (pos + 8 > slen) return null;',
    '    var sign = at(pos);',
    '    var low = 0;',
    '    for (var j = 0; j < 7; j += 1) low = (low << 1) | at(pos + 1 + j);',
    '    pos += 8;',
    '    var k = 0;',
    '    while (pos < slen && at(pos) === 0) { k += 1; pos += 1; }',
    '    if (pos >= slen) return null;',
    '    pos += 1;',
    '    var value = low + 128 * k;',
    '    if (value === 0 && sign === 1) return null;',
    '    out.push(sign === 1 ? -value : value);',
    '  }',
    '  while (pos < slen) { if (at(pos) !== 0) return null; pos += 1; }',
    '  return out;',
    '}',
  ]);
}

javascriptGenerator.forBlock['falcon_compress'] = function (
  block: Block,
): [string, number] {
  const coeffs =
    javascriptGenerator.valueToCode(block, 'COEFFS', Order.ATOMIC) || '[]';
  const slen = javascriptGenerator.valueToCode(block, 'SLEN', Order.ATOMIC) || '0';
  const n = javascriptGenerator.valueToCode(block, 'N', Order.ATOMIC) || '0';
  const fn = registerFalconCompress();
  return [fn + '(' + coeffs + ', ' + slen + ', ' + n + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['falcon_decompress'] = function (
  block: Block,
): [string, number] {
  const str =
    javascriptGenerator.valueToCode(block, 'STR', Order.ATOMIC) ||
    'new Uint8Array(0)';
  const slen = javascriptGenerator.valueToCode(block, 'SLEN', Order.ATOMIC) || '0';
  const n = javascriptGenerator.valueToCode(block, 'N', Order.ATOMIC) || '0';
  const fn = registerFalconDecompress();
  return [fn + '(' + str + ', ' + slen + ', ' + n + ')', Order.ATOMIC];
};

// HashToPoint (Algorithm 3)：SHAKE-256 拒绝采样到 Zq[x]/(x^n+1)。
// 位序按原文 §3.7「big-endian convention」：先取到的 8 位权重更高，t = (b0 << 8) | b1。
// 每轮只要 16 位，但 SHAKE-256 的输出是前缀一致的流，所以「一次多取若干字节、不够再翻倍重取」
// 与逐轮抽取等价——已收下的系数不会被后续更长的输出改写。
export function registerFalconHashToPoint(): string {
  const shakeName = registerShakeXOF();
  return javascriptGenerator.provideFunction_('falconHashToPoint', [
    'function ' +
      javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ +
      '(str, q, n) {',
    '  if (typeof q !== "number" || !Number.isInteger(q) || q < 1 || q > 65536) {',
    '    throw new RangeError("HashToPoint: q must be an integer in [1, 65536]");',
    '  }',
    '  if (typeof n !== "number" || !Number.isInteger(n) || n < 1) {',
    '    throw new RangeError("HashToPoint: n must be a positive integer");',
    '  }',
    '  var limit = Math.floor(65536 / q) * q;',
    '  var need = 2 * n;',
    '  for (var round = 0; round < 64; round += 1) {',
    '    var bytes = ' + shakeName + '(str, need, 136);',
    '    var out = [];',
    '    for (var i = 0; i + 1 < need; i += 2) {',
    '      var t = (bytes[i] << 8) | bytes[i + 1];',
    '      if (t < limit) {',
    '        out.push(t % q);',
    '        if (out.length === n) return out;',
    '      }',
    '    }',
    '    need *= 2;',
    '  }',
    '  throw new RangeError("HashToPoint: failed to collect n coefficients from SHAKE-256");',
    '}',
  ]);
}

javascriptGenerator.forBlock['falcon_hash_to_point'] = function (
  block: Block,
): [string, number] {
  const str = javascriptGenerator.valueToCode(block, 'STR', Order.ATOMIC) || '""';
  const q = javascriptGenerator.valueToCode(block, 'Q', Order.ATOMIC) || '12289';
  const n = javascriptGenerator.valueToCode(block, 'N', Order.ATOMIC) || '512';
  const fn = registerFalconHashToPoint();
  return [fn + '(' + str + ', ' + q + ', ' + n + ')', Order.ATOMIC];
};
