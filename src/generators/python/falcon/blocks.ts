/**
 * Falcon SamplerZ 生成器（Python）
 *
 * 与 JavaScript 生成器逐条对齐的实现约定（同一组输入必须给出同一个整数）：
 *   1. UniformBits(72) 把 9 个随机字节按大端装配成 72 位无符号整数；
 *   2. 拒绝采样的指数是 x = (z − r)²/(2σ′²) − z₀²/(2σmax²)，第二项是 z₀²；
 *   3. 常量 LN2、σmin、σmax 与 JS 侧写成同一组字面量，避免两语言各算一遍；
 *   4. BerExp 从最高字节开始逐字节比较，相等才继续消费下一个字节；
 *   5. 先判 σ′ 范围与字节耗尽，再进入采样循环：越界输入抛错，不静默返回可疑值。
 */
import { pythonGenerator, Order } from 'blockly/python';
import { registerXofSha } from '../hash/shake';
import { registerFalconSamplerZCorePy } from './sampler-core';
import type { Block } from 'blockly/core';

/**
 * 随机字节版 SamplerZ：`falcon_sampler_z_bytes(mu, sigma, rb)`。
 *
 * 只保留与字节入参有关的取字节逻辑；RCDT/COEF、ApproxExp、BerExp 与拒绝采样
 * 循环都在 `sampler-core.ts` 的共享核心里（与流版同一份）。`source()` 在核心
 * 完成 μ/σ′ 校验后才被调用，保持原实现「先校验、后取字节」的报错次序。
 */
function registerFalcon(): string {
  const core = registerFalconSamplerZCorePy();
  return pythonGenerator.provideFunction_('falcon_sampler_z_bytes', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(mu, sigma, rb):',
    '    def source():',
    '        data = bytes(rb)',
    '        pos = 0',
    '',
    '        def nxt():',
    '            nonlocal pos',
    '            if pos >= len(data):',
    '                raise ValueError("SamplerZ: randombytes exhausted")',
    '            v = data[pos]',
    '            pos += 1',
    '            return v',
    '',
    '        return nxt',
    '',
    '    return ' + core + '(mu, sigma, source)',
    '',
  ]);
}

pythonGenerator.forBlock['falcon_samplerz'] = function (
  block: Block,
): [string, number] {
  const mu = pythonGenerator.valueToCode(block, 'MU', Order.ATOMIC) || '0';
  const sigma =
    pythonGenerator.valueToCode(block, 'SIGMA', Order.ATOMIC) || '1.8205';
  const rb =
    pythonGenerator.valueToCode(block, 'RANDOMBYTES', Order.ATOMIC) ||
    'bytes()';
  const fn = registerFalcon();
  return [
    fn + '(' + mu + ', ' + sigma + ', ' + rb + ')',
    Order.ATOMIC,
  ];
};

/**
 * Falcon Compress / Decompress（Algorithm 17 / 18，§3.11.2–§3.11.3）。
 *
 * 与 JavaScript 生成器逐条对齐的约定：
 *   1. 位串以 `bytes` 承载，位 i 落在字节 `i >> 3` 的 `7 - (i & 7)` 位（高位在前）；
 *   2. 失败统一返回 `None`（对应原文 ⊥），调用方必须判空，不静默截断或补零；
 *   3. 三条唯一性检查在 Decompress 内执行：固定位长、拒绝负零、拒绝尾部非零填充。
 *
 * 注意 Python 的 `>>` 对负数是算术右移，所以对 `abs(si)` 取位而不是直接对 `si` 取位；
 * JS 侧同理用 `Math.abs` 后再 `>>>`，两语言的位序才一致。
 */
export function registerFalconCompress(): string {
  return pythonGenerator.provideFunction_('falcon_compress', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(coeffs, slen, n):',
    '    if not isinstance(coeffs, (list, tuple)): raise TypeError("Falcon Compress: s must be a list")',
    '    if len(coeffs) != n: raise ValueError("Falcon Compress: expected %d coefficients, got %d" % (n, len(coeffs)))',
    '    if not isinstance(slen, int) or isinstance(slen, bool) or slen < 0: raise ValueError("Falcon Compress: slen must be a non-negative integer")',
    '    bits = []',
    '    for i, si in enumerate(coeffs):',
    '        if isinstance(si, bool) or not isinstance(si, int): raise TypeError("Falcon Compress: coefficient %d is not an integer" % i)',
    '        bits.append(1 if si < 0 else 0)',
    '        value = abs(si)',
    '        for j in range(6, -1, -1):',
    '            bits.append((value >> j) & 1)',
    '        k = value >> 7',
    '        bits.extend([0] * k)',
    '        bits.append(1)',
    '        if len(bits) > slen: return None',
    '    while len(bits) < slen: bits.append(0)',
    '    out = bytearray((slen + 7) // 8)',
    '    for b, bit in enumerate(bits):',
    '        if bit: out[b >> 3] |= 0x80 >> (b & 7)',
    '    return bytes(out)',
    '',
  ]);
}

export function registerFalconDecompress(): string {
  return pythonGenerator.provideFunction_('falcon_decompress', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(str_in, slen, n):',
    '    if not isinstance(str_in, (bytes, bytearray)): raise TypeError("Falcon Decompress: str must be bytes")',
    '    if not isinstance(slen, int) or isinstance(slen, bool) or slen < 0: raise ValueError("Falcon Decompress: slen must be a non-negative integer")',
    '    if len(str_in) != (slen + 7) // 8: return None',
    '    def at(pos):',
    '        return (str_in[pos >> 3] >> (7 - (pos & 7))) & 1',
    '    pos = 0',
    '    out = []',
    '    for _ in range(n):',
    '        if pos + 8 > slen: return None',
    '        sign = at(pos)',
    '        low = 0',
    '        for j in range(7):',
    '            low = (low << 1) | at(pos + 1 + j)',
    '        pos += 8',
    '        k = 0',
    '        while pos < slen and at(pos) == 0:',
    '            k += 1',
    '            pos += 1',
    '        if pos >= slen: return None',
    '        pos += 1',
    '        value = low + 128 * k',
    '        if value == 0 and sign == 1: return None',
    '        out.append(-value if sign == 1 else value)',
    '    while pos < slen:',
    '        if at(pos) != 0: return None',
    '        pos += 1',
    '    return out',
    '',
  ]);
}

pythonGenerator.forBlock['falcon_compress'] = function (
  block: Block,
): [string, Order] {
  const coeffs =
    pythonGenerator.valueToCode(block, 'COEFFS', Order.ATOMIC) || '[]';
  const slen = pythonGenerator.valueToCode(block, 'SLEN', Order.ATOMIC) || '0';
  const n = pythonGenerator.valueToCode(block, 'N', Order.ATOMIC) || '0';
  const fn = registerFalconCompress();
  return [`${fn}(${coeffs}, ${slen}, ${n})`, Order.FUNCTION_CALL];
};

pythonGenerator.forBlock['falcon_decompress'] = function (
  block: Block,
): [string, Order] {
  const str = pythonGenerator.valueToCode(block, 'STR', Order.ATOMIC) || 'bytes()';
  const slen = pythonGenerator.valueToCode(block, 'SLEN', Order.ATOMIC) || '0';
  const n = pythonGenerator.valueToCode(block, 'N', Order.ATOMIC) || '0';
  const fn = registerFalconDecompress();
  return [`${fn}(${str}, ${slen}, ${n})`, Order.FUNCTION_CALL];
};

// HashToPoint (Algorithm 3)：SHAKE-256 拒绝采样到 Zq[x]/(x^n+1)。
// 位序按原文 §3.7「big-endian convention」：先取到的 8 位权重更高，t = (b0 << 8) | b1。
// Python 侧用 hashlib.shake_256 的 digest(n)：SHAKE 输出前缀一致，因此「一次多取、不够翻倍重取」
// 与逐轮抽取等价，已收下的系数不会被更长的输出改写。
export function registerFalconHashToPoint(): string {
  const shakeName = registerXofSha('256');
  return pythonGenerator.provideFunction_('falcon_hash_to_point', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(s, q, n):',
    '    if isinstance(q, bool) or not isinstance(q, int) or q < 1 or q > 65536: raise ValueError("HashToPoint: q must be an integer in [1, 65536]")',
    '    if isinstance(n, bool) or not isinstance(n, int) or n < 1: raise ValueError("HashToPoint: n must be a positive integer")',
    '    limit = (65536 // q) * q',
    '    need = 2 * n',
    '    for _ in range(64):',
    '        buf = ' + shakeName + '(s, out_len=need)',
    '        out = []',
    '        for i in range(0, need - 1, 2):',
    '            t = (buf[i] << 8) | buf[i + 1]',
    '            if t < limit:',
    '                out.append(t % q)',
    '                if len(out) == n: return out',
    '        need *= 2',
    '    raise RuntimeError("HashToPoint: failed to collect n coefficients from SHAKE-256")',
  ]);
}

pythonGenerator.forBlock['falcon_hash_to_point'] = function (
  block: Block,
): [string, number] {
  const str = pythonGenerator.valueToCode(block, 'STR', Order.ATOMIC) || '""';
  const q = pythonGenerator.valueToCode(block, 'Q', Order.ATOMIC) || '12289';
  const n = pythonGenerator.valueToCode(block, 'N', Order.ATOMIC) || '512';
  const fn = registerFalconHashToPoint();
  return [fn + '(' + str + ', ' + q + ', ' + n + ')', Order.ATOMIC];
};
