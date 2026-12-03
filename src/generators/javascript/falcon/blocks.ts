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
import { registerFalconSamplerZCore } from './sampler-core';
import type { Block } from 'blockly/core';

/**
 * 随机字节版 SamplerZ：`falconSamplerZ(mu, sigma, rb)`。
 *
 * 只保留与字节入参有关的取字节逻辑；RCDT/COEF、ApproxExp、BerExp 与拒绝采样
 * 循环都在 `sampler-core.ts` 的共享核心里（与流版同一份）。`source()` 在核心
 * 完成 μ/σ′ 校验后才被调用，保持原实现「先校验、后取字节」的报错次序。
 */
function registerFalcon(): string {
  const core = registerFalconSamplerZCore();
  return javascriptGenerator.provideFunction_('falconSamplerZ', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(mu, sigma, rb) {',
    '  function source() {',
    '    var bytes = rb instanceof Uint8Array ? rb : Uint8Array.from(rb);',
    '    var pos = 0;',
    '',
    '    function next() {',
    '      if (pos >= bytes.length) throw new RangeError("SamplerZ: randombytes exhausted");',
    '      var v = bytes[pos];',
    '      pos += 1;',
    '      return v;',
    '    }',
    '',
    '    return next;',
    '  }',
    '  return ' + core + '(mu, sigma, source);',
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
  return [fn + '(' + mu + ', ' + sigma + ', ' + rb + ')', Order.ATOMIC];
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
