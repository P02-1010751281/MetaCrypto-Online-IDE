/**
 * SHA-1 Python 生成器（FIPS 180-4 §6.1，32 位字，80 轮）
 *
 * 内嵌 sha1_pad / sha1_schedule / sha1_compress_w / sha1_hash，供生成的代码与 demo driver 直接调用。
 * 状态是 5 个 32-bit 字（160 bit），与 SHA-2 的 8 字不同。
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';

function registerSha1(): string {
  return pythonGenerator.provideFunction_('sha1_core', [
    'def sha1_pad(msg):',
    '    if isinstance(msg, str):',
    '        msg = msg.encode("utf-8")',
    '    elif isinstance(msg, (bytes, bytearray)):',
    '        msg = bytes(msg)',
    '    elif isinstance(msg, (list, tuple)):',
    '        if any(isinstance(value, bool) or not isinstance(value, (int, float)) or not 0 <= value <= 255 or int(value) != value for value in msg): raise ValueError("SHA-1 input must contain byte integers from 0 to 255")',
    '        msg = bytes(int(value) for value in msg)',
    '    else:',
    '        raise TypeError("SHA-1 input must be UTF-8 text or bytes")',
    '    mlen = len(msg) * 8',
    '    msg += bytes((0x80,))',
    '    while (len(msg) * 8) % 512 != 448:',
    '        msg += bytes(1)',
    '    msg += mlen.to_bytes(8, "big")',
    '    return msg',
    'def sha1_schedule(block):',
    '    if isinstance(block, (bytes, bytearray)): block = list(block)',
    '    if not isinstance(block, (list, tuple)) or len(block) != 64 or any(isinstance(x, bool) or not isinstance(x, (int, float)) or not 0 <= x <= 255 or int(x) != x for x in block): raise ValueError("SHA-1 schedule input must be a 512-bit block of 64 bytes")',
    '    block = [int(x) for x in block]',
    '    w = [0] * 80',
    '    for i in range(16):',
    '        w[i] = ((block[4 * i] << 24) | (block[4 * i + 1] << 16) | (block[4 * i + 2] << 8) | block[4 * i + 3]) & 0xFFFFFFFF',
    '    for i in range(16, 80):',
    '        x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]',
    '        w[i] = ((x << 1) | (x >> 31)) & 0xFFFFFFFF',
    '    return w',
    'def sha1_compress_w(v, w):',
    '    if not isinstance(v, (list, tuple)) or len(v) != 5 or any(isinstance(x, bool) or not isinstance(x, int) or not 0 <= x <= 0xFFFFFFFF for x in v): raise ValueError("SHA-1 state must contain 5 unsigned 32-bit words")',
    '    if not isinstance(w, (list, tuple)) or len(w) != 80 or any(isinstance(x, bool) or not isinstance(x, int) or not 0 <= x <= 0xFFFFFFFF for x in w): raise ValueError("SHA-1 message schedule must contain 80 unsigned 32-bit words")',
    '    a, b, c, d, e = [int(x) for x in v]',
    '    W = [int(x) for x in w]',
    '    for t in range(80):',
    '        if t < 20:',
    '            f = (b & c) | ((~b) & d)',
    '            k = 0x5A827999',
    '        elif t < 40:',
    '            f = b ^ c ^ d',
    '            k = 0x6ED9EBA1',
    '        elif t < 60:',
    '            f = (b & c) | (b & d) | (c & d)',
    '            k = 0x8F1BBCDC',
    '        else:',
    '            f = b ^ c ^ d',
    '            k = 0xCA62C1D6',
    '        temp = ((((a << 5) | (a >> 27)) & 0xFFFFFFFF) + (f & 0xFFFFFFFF) + e + k + W[t]) & 0xFFFFFFFF',
    '        e = d',
    '        d = c',
    '        c = ((b << 30) | (b >> 2)) & 0xFFFFFFFF',
    '        b = a',
    '        a = temp',
    '    return [(a + v[0]) & 0xFFFFFFFF, (b + v[1]) & 0xFFFFFFFF, (c + v[2]) & 0xFFFFFFFF, (d + v[3]) & 0xFFFFFFFF, (e + v[4]) & 0xFFFFFFFF]',
    'def sha1_compress(v, block):',
    '    return sha1_compress_w(v, sha1_schedule(block))',
    'def sha1_hash(msg):',
    '    data = sha1_pad(msg)',
    '    state = [0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476, 0xC3D2E1F0]',
    '    for off in range(0, len(data), 64):',
    '        state = sha1_compress(state, data[off:off + 64])',
    '    return b"".join(x.to_bytes(4, "big") for x in state)',
  ]);
}

pythonGenerator.forBlock['hash_sha1_schedule'] = function (
  block: Block,
): [string, number] {
  const input =
    pythonGenerator.valueToCode(block, 'BLOCK', Order.ATOMIC) || "b''";
  registerSha1();
  return ['sha1_schedule(' + input + ')', Order.ATOMIC];
};

pythonGenerator.forBlock['hash_sha1_compress_w'] = function (
  block: Block,
): [string, number] {
  const v = pythonGenerator.valueToCode(block, 'V', Order.ATOMIC) || '[]';
  const w = pythonGenerator.valueToCode(block, 'W', Order.ATOMIC) || '[]';
  registerSha1();
  return ['sha1_compress_w(' + v + ', ' + w + ')', Order.ATOMIC];
};

pythonGenerator.forBlock['hash_sha1_hash'] = function (
  block: Block,
): [string, number] {
  const msg =
    pythonGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || "''";
  registerSha1();
  return ['sha1_hash(' + msg + ')', Order.ATOMIC];
};
