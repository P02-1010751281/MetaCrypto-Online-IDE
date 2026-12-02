/**
 * BLAKE2b Python 代码生成器 (RFC 7693)
 *
 * 生成纯 Python 实现：64 位运算用原生 int，每步之后与 0xFFFFFFFFFFFFFFFF
 * 掩码。输入按仓库 shake_input_bytes 的约定归一：UTF-8 文本、bytes /
 * bytearray 或 0..255 整数序列。
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';

const BYTE_INPUT_ERROR =
  'BLAKE2b input must be UTF-8 text or a byte array of integers from 0 to 255';

function registerBlake2bInputBytes(): string {
  return pythonGenerator.provideFunction_('blake2b_input_bytes', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value):',
    '    if isinstance(value, str): return value.encode("utf-8")',
    '    if isinstance(value, (bytes, bytearray)): return bytes(value)',
    '    if not isinstance(value, (list, tuple)) or any(isinstance(byte, bool) or not isinstance(byte, (int, float)) or not 0 <= byte <= 255 or int(byte) != byte for byte in value): raise ValueError("' +
      BYTE_INPUT_ERROR +
      '")',
    '    return bytes(int(byte) for byte in value)',
  ]);
}

/**
 * 注册 BLAKE2b（unkeyed / keyed）：`out_len` 为 1..64 字节，`key` 为空或
 * 1..64 字节。返回 bytes。
 */
export function registerBlake2bHashPy(): string {
  const inputBytesName = registerBlake2bInputBytes();
  return pythonGenerator.provideFunction_('blake2b_hash', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(msg, out_len=64, key=b""):',
    '    if isinstance(out_len, bool) or not isinstance(out_len, (int, float)) or int(out_len) != out_len or not 1 <= out_len <= 64:',
    '        raise ValueError("BLAKE2b output length must be an integer from 1 to 64 bytes")',
    '    out_len = int(out_len)',
    '    M = 0xFFFFFFFFFFFFFFFF',
    '    IV = [0x6a09e667f3bcc908, 0xbb67ae8584caa73b, 0x3c6ef372fe94f82b, 0xa54ff53a5f1d36f1,',
    '        0x510e527fade682d1, 0x9b05688c2b3e6c1f, 0x1f83d9abfb41bd6b, 0x5be0cd19137e2179]',
    '    SIGMA = [',
    '        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],',
    '        [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3],',
    '        [11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4],',
    '        [7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8],',
    '        [9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13],',
    '        [2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9],',
    '        [12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11],',
    '        [13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10],',
    '        [6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5],',
    '        [10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0],',
    '        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],',
    '        [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3]',
    '    ]',
    '    def rotr(x, n): return ((x >> n) | (x << (64 - n))) & M',
    '    def compress(h, block, t, last):',
    '        v = h[:] + IV[:]',
    '        v[12] ^= t & M',
    '        v[13] ^= (t >> 64) & M',
    '        if last: v[14] ^= M',
    '        m = [int.from_bytes(block[i * 8:(i + 1) * 8], "little") for i in range(16)]',
    '        def mix(a, b, c, d, x, y):',
    '            v[a] = (v[a] + v[b] + x) & M',
    '            v[d] = rotr(v[d] ^ v[a], 32)',
    '            v[c] = (v[c] + v[d]) & M',
    '            v[b] = rotr(v[b] ^ v[c], 24)',
    '            v[a] = (v[a] + v[b] + y) & M',
    '            v[d] = rotr(v[d] ^ v[a], 16)',
    '            v[c] = (v[c] + v[d]) & M',
    '            v[b] = rotr(v[b] ^ v[c], 63)',
    '        for r in range(12):',
    '            s = SIGMA[r]',
    '            mix(0, 4, 8, 12, m[s[0]], m[s[1]])',
    '            mix(1, 5, 9, 13, m[s[2]], m[s[3]])',
    '            mix(2, 6, 10, 14, m[s[4]], m[s[5]])',
    '            mix(3, 7, 11, 15, m[s[6]], m[s[7]])',
    '            mix(0, 5, 10, 15, m[s[8]], m[s[9]])',
    '            mix(1, 6, 11, 12, m[s[10]], m[s[11]])',
    '            mix(2, 7, 8, 13, m[s[12]], m[s[13]])',
    '            mix(3, 4, 9, 14, m[s[14]], m[s[15]])',
    '        for i in range(8): h[i] ^= v[i] ^ v[i + 8]',
    '    msg = ' + inputBytesName + '(msg)',
    '    key = b"" if key is None else ' + inputBytesName + '(key)',
    '    if len(key) > 64: raise ValueError("BLAKE2b key length must be at most 64 bytes")',
    '    h = IV[:]',
    '    h[0] ^= 0x01010000 ^ (len(key) << 8) ^ out_len',
    '    data = (key + bytes(128 - len(key)) + bytes(msg)) if key else bytes(msg)',
    '    t = 0',
    '    if len(data) == 0:',
    '        compress(h, bytes(128), 0, True)',
    '    else:',
    '        for off in range(0, len(data), 128):',
    '            chunk = data[off:off + 128]',
    '            block = bytes(chunk) + bytes(128 - len(chunk))',
    '            t += len(chunk)',
    '            compress(h, block, t, off + len(chunk) >= len(data))',
    '    return b"".join(h[i].to_bytes(8, "little") for i in range(8))[:out_len]',
  ]);
}

pythonGenerator.forBlock['blake2b'] = function (
  block: Block,
): [string, number] {
  const msg = pythonGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || "b''";
  const outLen =
    pythonGenerator.valueToCode(block, 'OUTLEN', Order.ATOMIC) || '64';
  const key = pythonGenerator.valueToCode(block, 'KEY', Order.ATOMIC) || "b''";
  const funcName = registerBlake2bHashPy();
  return [funcName + '(' + msg + ', out_len=' + outLen + ', key=' + key + ')', Order.ATOMIC];
};
