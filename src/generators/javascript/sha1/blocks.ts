/**
 * SHA-1 JavaScript 生成器（FIPS 180-4 §6.1，32 位字，80 轮）
 *
 * 内嵌 sha1Pad / sha1Schedule / sha1CompressWords / sha1Hash，供生成的代码与 demo driver 直接调用。
 * 状态是 5 个 32-bit 字（160 bit），与 SHA-2 的 8 字不同。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

function registerSha1(): string {
  return javascriptGenerator.provideFunction_('sha1_core', [
    'function sha1Pad(msg) {',
    '  if (typeof msg === "string") msg = new TextEncoder().encode(msg);',
    '  else if (Array.isArray(msg)) {',
    '    for (var i = 0; i < msg.length; i++) if (!Number.isSafeInteger(msg[i]) || msg[i] < 0 || msg[i] > 255) throw new TypeError("SHA-1 input must contain byte integers from 0 to 255");',
    '    msg = Uint8Array.from(msg);',
    '  } else if (!(msg instanceof Uint8Array)) {',
    '    throw new TypeError("SHA-1 input must be UTF-8 text or bytes");',
    '  }',
    '  var mLen = msg.length;',
    '  var mLenBits = mLen * 8;',
    '  var k = (448 - mLenBits - 1) % 512;',
    '  if (k < 0) k += 512;',
    '  var padded = new Uint8Array(mLen + 1 + Math.floor(k / 8) + 8);',
    '  padded.set(msg);',
    '  padded[mLen] = 0x80;',
    '  for (var i = 0; i < 8; i++) padded[padded.length - 1 - i] = Math.floor(mLenBits / Math.pow(2, 8 * i)) & 0xff;',
    '  return padded;',
    '}',
    'function sha1Schedule(block) {',
    '  if (!(Array.isArray(block) || block instanceof Uint8Array) || block.length !== 64) throw new RangeError("SHA-1 schedule input must be a 512-bit block of 64 bytes");',
    '  for (var i = 0; i < 64; i++) if (!Number.isSafeInteger(block[i]) || block[i] < 0 || block[i] > 255) throw new RangeError("SHA-1 block bytes must be integers from 0 to 255");',
    '  var W = new Array(80);',
    '  for (var i = 0; i < 16; i++) W[i] = (((block[i * 4] || 0) << 24) | ((block[i * 4 + 1] || 0) << 16) | ((block[i * 4 + 2] || 0) << 8) | (block[i * 4 + 3] || 0)) | 0;',
    '  for (var i = 16; i < 80; i++) {',
    '    var x = W[i - 3] ^ W[i - 8] ^ W[i - 14] ^ W[i - 16];',
    '    W[i] = ((x << 1) | (x >>> 31)) | 0;',
    '  }',
    '  return W;',
    '}',
    'function sha1CompressWords(v, w) {',
    '  if (!Array.isArray(v) || v.length !== 5) throw new RangeError("SHA-1 state must contain 5 words");',
    '  for (var i = 0; i < 5; i++) if (!Number.isSafeInteger(v[i]) || v[i] < 0 || v[i] > 0xffffffff) throw new RangeError("SHA-1 state words must be unsigned 32-bit integers");',
    '  if (!Array.isArray(w) || w.length !== 80) throw new RangeError("SHA-1 message schedule must contain 80 words");',
    '  for (var i = 0; i < 80; i++) if (!Number.isSafeInteger(w[i]) || w[i] < -0x80000000 || w[i] > 0xffffffff) throw new RangeError("SHA-1 message schedule words must be 32-bit integers");',
    '  var a = v[0] | 0, b = v[1] | 0, c = v[2] | 0, d = v[3] | 0, e = v[4] | 0;',
    '  for (var t = 0; t < 80; t++) {',
    '    var f, k;',
    '    if (t < 20) { f = (b & c) | (~b & d); k = 0x5a827999; }',
    '    else if (t < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }',
    '    else if (t < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc; }',
    '    else { f = b ^ c ^ d; k = 0xca62c1d6; }',
    '    var temp = ((((a << 5) | (a >>> 27)) | 0) + (f | 0) + e + (k | 0) + (w[t] | 0)) | 0;',
    '    e = d; d = c; c = ((b << 30) | (b >>> 2)) | 0; b = a; a = temp;',
    '  }',
    '  return [(a + (v[0] | 0)) >>> 0, (b + (v[1] | 0)) >>> 0, (c + (v[2] | 0)) >>> 0, (d + (v[3] | 0)) >>> 0, (e + (v[4] | 0)) >>> 0];',
    '}',
    'function sha1Compress(v, block) {',
    '  return sha1CompressWords(v, sha1Schedule(block));',
    '}',
    'function sha1Hash(msg) {',
    '  var data = sha1Pad(msg);',
    '  var state = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];',
    '  for (var off = 0; off < data.length; off += 64) state = sha1Compress(state, data.subarray(off, off + 64));',
    '  var out = new Uint8Array(20);',
    '  for (var i = 0; i < 5; i++) { var x = state[i]; out[i * 4] = (x >>> 24) & 0xff; out[i * 4 + 1] = (x >>> 16) & 0xff; out[i * 4 + 2] = (x >>> 8) & 0xff; out[i * 4 + 3] = x & 0xff; }',
    '  return out;',
    '}',
  ]);
}

javascriptGenerator.forBlock['hash_sha1_schedule'] = function (
  block: Block,
): [string, number] {
  const input =
    javascriptGenerator.valueToCode(block, 'BLOCK', Order.ATOMIC) || '[]';
  registerSha1();
  return ['sha1Schedule(' + input + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['hash_sha1_compress_w'] = function (
  block: Block,
): [string, number] {
  const v = javascriptGenerator.valueToCode(block, 'V', Order.ATOMIC) || '[]';
  const w = javascriptGenerator.valueToCode(block, 'W', Order.ATOMIC) || '[]';
  registerSha1();
  return ['sha1CompressWords(' + v + ', ' + w + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['hash_sha1_hash'] = function (
  block: Block,
): [string, number] {
  const msg =
    javascriptGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || "''";
  registerSha1();
  return ['sha1Hash(' + msg + ')', Order.ATOMIC];
};
