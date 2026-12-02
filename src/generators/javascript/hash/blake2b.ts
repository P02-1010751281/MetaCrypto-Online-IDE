/**
 * BLAKE2b JavaScript 代码生成器 (RFC 7693)
 *
 * 生成同步实现：64 位加法、异或与循环移位全部用 BigInt，每步之后与 2^64-1
 * 掩码，避免 BigInt 无界增长。输入按仓库 shakeInputBytes 的约定归一：
 * UTF-8 文本、Uint8Array 或 0..255 整数数组。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

const BYTE_INPUT_ERROR =
  'BLAKE2b input must be UTF-8 text or a byte array of integers from 0 to 255';

function registerBlake2bInputBytes(): string {
  return javascriptGenerator.provideFunction_('blake2bInputBytes', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value) {',
    '  if (typeof value === "string") return new TextEncoder().encode(value);',
    '  if (value instanceof Uint8Array) return value;',
    '  if (!Array.isArray(value)) throw new TypeError("' +
      BYTE_INPUT_ERROR +
      '");',
    '  for (let i = 0; i < value.length; i++) { const byte = value[i]; if (typeof byte !== "number" || !Number.isInteger(byte) || byte < 0 || byte > 255) throw new TypeError("' +
      BYTE_INPUT_ERROR +
      '"); }',
    '  return Uint8Array.from(value);',
    '}',
  ]);
}

/**
 * 注册 BLAKE2b（unkeyed / keyed）：`outLen` 为 1..64 字节，`key` 为空或
 * 1..64 字节。返回输出 Uint8Array。
 */
export function registerBlake2bHash(): string {
  const inputBytesName = registerBlake2bInputBytes();
  return javascriptGenerator.provideFunction_('blake2bHash', [
    'function ' +
      javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ +
      '(msg, outLen, key) {',
    '  const MASK = 0xFFFFFFFFFFFFFFFFn;',
    '  const IV = [0x6a09e667f3bcc908n, 0xbb67ae8584caa73bn, 0x3c6ef372fe94f82bn, 0xa54ff53a5f1d36f1n,',
    '    0x510e527fade682d1n, 0x9b05688c2b3e6c1fn, 0x1f83d9abfb41bd6bn, 0x5be0cd19137e2179n];',
    '  const SIGMA = [',
    '    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],',
    '    [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3],',
    '    [11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4],',
    '    [7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8],',
    '    [9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13],',
    '    [2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9],',
    '    [12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11],',
    '    [13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10],',
    '    [6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5],',
    '    [10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0],',
    '    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],',
    '    [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3]',
    '  ];',
    '  function rotr(x, n) { const s = BigInt(n); return ((x >> s) | (x << (64n - s))) & MASK; }',
    '  function mix(v, a, b, c, d, x, y) {',
    '    v[a] = (v[a] + v[b] + x) & MASK;',
    '    v[d] = rotr(v[d] ^ v[a], 32);',
    '    v[c] = (v[c] + v[d]) & MASK;',
    '    v[b] = rotr(v[b] ^ v[c], 24);',
    '    v[a] = (v[a] + v[b] + y) & MASK;',
    '    v[d] = rotr(v[d] ^ v[a], 16);',
    '    v[c] = (v[c] + v[d]) & MASK;',
    '    v[b] = rotr(v[b] ^ v[c], 63);',
    '  }',
    '  function compress(h, block, t, last) {',
    '    const v = h.concat(IV);',
    '    v[12] = v[12] ^ (t & MASK);',
    '    v[13] = v[13] ^ ((t >> 64n) & MASK);',
    '    if (last) v[14] = v[14] ^ MASK;',
    '    const m = new Array(16);',
    '    for (let i = 0; i < 16; i++) {',
    '      let w = 0n;',
    '      for (let b = 0; b < 8; b++) w |= BigInt(block[i * 8 + b]) << BigInt(8 * b);',
    '      m[i] = w;',
    '    }',
    '    for (let r = 0; r < 12; r++) {',
    '      const s = SIGMA[r];',
    '      mix(v, 0, 4, 8, 12, m[s[0]], m[s[1]]);',
    '      mix(v, 1, 5, 9, 13, m[s[2]], m[s[3]]);',
    '      mix(v, 2, 6, 10, 14, m[s[4]], m[s[5]]);',
    '      mix(v, 3, 7, 11, 15, m[s[6]], m[s[7]]);',
    '      mix(v, 0, 5, 10, 15, m[s[8]], m[s[9]]);',
    '      mix(v, 1, 6, 11, 12, m[s[10]], m[s[11]]);',
    '      mix(v, 2, 7, 8, 13, m[s[12]], m[s[13]]);',
    '      mix(v, 3, 4, 9, 14, m[s[14]], m[s[15]]);',
    '    }',
    '    for (let i = 0; i < 8; i++) h[i] = h[i] ^ v[i] ^ v[i + 8];',
    '  }',
    '  if (typeof outLen !== "number" || !Number.isSafeInteger(outLen) || outLen < 1 || outLen > 64) throw new RangeError("BLAKE2b output length must be an integer from 1 to 64 bytes");',
    '  msg = ' + inputBytesName + '(msg);',
    '  key = key === undefined || key === null ? new Uint8Array(0) : ' + inputBytesName + '(key);',
    '  if (key.length > 64) throw new RangeError("BLAKE2b key length must be at most 64 bytes");',
    '  const h = IV.slice();',
    '  h[0] = h[0] ^ (0x01010000n ^ (BigInt(key.length) << 8n) ^ BigInt(outLen));',
    '  let data;',
    '  if (key.length > 0) {',
    '    data = new Uint8Array(128 + msg.length);',
    '    data.set(key);',
    '    data.set(msg, 128);',
    '  } else {',
    '    data = msg;',
    '  }',
    '  let t = 0n;',
    '  if (data.length === 0) {',
    '    compress(h, new Uint8Array(128), 0n, true);',
    '  } else {',
    '    for (let off = 0; off < data.length; off += 128) {',
    '      const len = Math.min(128, data.length - off);',
    '      const block = new Uint8Array(128);',
    '      block.set(data.subarray(off, off + len));',
    '      t += BigInt(len);',
    '      compress(h, block, t, off + len >= data.length);',
    '    }',
    '  }',
    '  const out = new Uint8Array(outLen);',
    '  let idx = 0;',
    '  for (let i = 0; i < 8 && idx < outLen; i++) {',
    '    for (let b = 0; b < 8 && idx < outLen; b++) {',
    '      out[idx++] = Number((h[i] >> BigInt(8 * b)) & 0xFFn);',
    '    }',
    '  }',
    '  return out;',
    '}',
  ]);
}

javascriptGenerator.forBlock['blake2b'] = function (
  block: Block,
): [string, number] {
  const msg = javascriptGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || '[]';
  const outLen =
    javascriptGenerator.valueToCode(block, 'OUTLEN', Order.ATOMIC) || '64';
  const key = javascriptGenerator.valueToCode(block, 'KEY', Order.ATOMIC) || '[]';
  const funcName = registerBlake2bHash();
  return [`${funcName}(${msg}, ${outLen}, ${key})`, Order.ATOMIC];
};
