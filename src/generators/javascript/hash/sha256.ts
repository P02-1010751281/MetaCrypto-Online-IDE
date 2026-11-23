import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly';
import { registerHexToBytes, registerUtf8ToBytes } from '../data/helpers';

function getSha256PadFn(): string {
  const utf8ToBytes = registerUtf8ToBytes();
  return javascriptGenerator.provideFunction_('sha256Pad', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(msg) {',
    '  if (typeof msg === "string") msg = ' + utf8ToBytes + '(msg);',
    '  else if (Array.isArray(msg)) {',
    '    for (var i = 0; i < msg.length; i++) if (!Number.isSafeInteger(msg[i]) || msg[i] < 0 || msg[i] > 255) throw new TypeError("SHA-256 input must contain byte integers from 0 to 255");',
    '    msg = Uint8Array.from(msg);',
    '  } else if (!(msg instanceof Uint8Array)) {',
    '    throw new TypeError("SHA-256 input must be UTF-8 text or bytes");',
    '  }',
    '  var mLen = msg.length;',
    '  var mLenBits = mLen * 8;',
    '  var k = (448 - mLenBits - 1) % 512;',
    '  if (k < 0) k += 512;',
    '  var padded = new Uint8Array(mLen + 1 + Math.floor(k / 8) + 8);',
    '  padded.set(msg);',
    '  padded[mLen] = 0x80;',
    '  for (var i = 0; i < 8; i++) {',
    '    padded[padded.length - 1 - i] = Math.floor(mLenBits / Math.pow(2, 8 * i)) & 0xFF;',
    '  }',
    '  return padded;',
    '}',
  ]);
}

javascriptGenerator.forBlock['hash_sha256_pad'] = function (
  block: Block,
): [string, number] {
  const input =
    javascriptGenerator.valueToCode(block, 'INPUT', Order.ATOMIC) || '[]';
  return [getSha256PadFn() + '(' + input + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['hash_sha256_pad_text'] = function (
  block: Block,
): [string, number] {
  const input =
    javascriptGenerator.valueToCode(block, 'INPUT', Order.ATOMIC) || '\'\'';
  const utf8ToBytes = registerUtf8ToBytes();
  return [getSha256PadFn() + '(' + utf8ToBytes + '(' + input + '))', Order.ATOMIC];
};

javascriptGenerator.forBlock['hash_sha256_pad_hex'] = function (
  block: Block,
): [string, number] {
  const input =
    javascriptGenerator.valueToCode(block, 'INPUT', Order.ATOMIC) || '\'\'';
  const hexFn = registerHexToBytes();
  return [getSha256PadFn() + '(' + hexFn + '(' + input + '))', Order.ATOMIC];
};

javascriptGenerator.forBlock['hash_sha256_compress'] = function (
  block: Block,
): [string, number] {
  const v = javascriptGenerator.valueToCode(block, 'V', Order.ATOMIC) || '[]';
  const w = javascriptGenerator.valueToCode(block, 'W', Order.ATOMIC) || '[]';

  const compressFn = javascriptGenerator.provideFunction_('sha256Compress', [
    'function ' +
      javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ +
      '(state, block) {',
    '  if (!Array.isArray(state) || state.length !== 8) throw new RangeError("SHA-256 compression state must contain 8 words");',
    '  for (var i = 0; i < 8; i++) if (!Number.isSafeInteger(state[i]) || state[i] < 0 || state[i] > 0xFFFFFFFF) throw new RangeError("SHA-256 state words must be unsigned 32-bit integers");',
    '  if (!(Array.isArray(block) || block instanceof Uint8Array) || block.length !== 64) throw new RangeError("SHA-256 compression block must contain 64 bytes");',
    '  for (var i = 0; i < 64; i++) if (!Number.isSafeInteger(block[i]) || block[i] < 0 || block[i] > 255) throw new RangeError("SHA-256 block bytes must be integers from 0 to 255");',
    '  var K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,',
    '           0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,',
    '           0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,',
    '           0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,',
    '           0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,',
    '           0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,',
    '           0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,',
    '           0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];',
    '  var a=state[0],b=state[1],c=state[2],d=state[3],e=state[4],f=state[5],g=state[6],h=state[7];',
    '  var w = new Array(64);',
    '  for (var i=0;i<16;i++) w[i] = ((block[i*4]||0)<<24 | (block[i*4+1]||0)<<16 | (block[i*4+2]||0)<<8 | (block[i*4+3]||0)) | 0;',
    '  for (var i=16;i<64;i++) {',
    '    var s0 = ((w[i-15]>>>7)|(w[i-15]<<25)) ^ ((w[i-15]>>>18)|(w[i-15]<<14)) ^ (w[i-15]>>>3);',
    '    var s1 = ((w[i-2]>>>17)|(w[i-2]<<15)) ^ ((w[i-2]>>>19)|(w[i-2]<<13)) ^ (w[i-2]>>>10);',
    '    w[i] = (w[i-16] + s0 + w[i-7] + s1) | 0;',
    '  }',
    '  for (var i=0;i<64;i++) {',
    '    var S1 = ((e>>>6)|(e<<26)) ^ ((e>>>11)|(e<<21)) ^ ((e>>>25)|(e<<7));',
    '    var ch = (e & f) ^ (~e & g);',
    '    var t1 = (h + S1 + ch + K[i] + w[i]) | 0;',
    '    var S0 = ((a>>>2)|(a<<30)) ^ ((a>>>13)|(a<<19)) ^ ((a>>>22)|(a<<10));',
    '    var maj = (a & b) ^ (a & c) ^ (b & c);',
    '    var t2 = (S0 + maj) | 0;',
    '    h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;',
    '  }',
    '  return [a,b,c,d,e,f,g,h].map(function(x, i) { return (x + state[i]) >>> 0; });',
    '}',
  ]);

  return [compressFn + '(' + v + ', ' + w + ')', Order.ATOMIC];
};

/**
 * FIPS 180-4 §6.2.2 步骤 1 与步骤 2–4 的独立实现：
 * - sha256Schedule(block)：512-bit 分组 → W[0..63]（步骤 1）
 * - sha256CompressWords(state, W)：给定已展开调度做初始化/64 轮/加回（步骤 2–4）
 * 与 sha256Compress（步骤 1–4 一步到位）并存，是为了让标准里的两步在画布上各自可见。
 * 用独立定义名注册，避免与 sha256Compress 的 provideFunction_ 去重互相覆盖。
 */
function registerSha256Schedule(): string {
  return javascriptGenerator.provideFunction_('sha256Schedule', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(block) {',
    '  if (!(Array.isArray(block) || block instanceof Uint8Array) || block.length !== 64) throw new RangeError("SHA-256 schedule input must be a 512-bit block of 64 bytes");',
    '  for (var i = 0; i < 64; i++) if (!Number.isSafeInteger(block[i]) || block[i] < 0 || block[i] > 255) throw new RangeError("SHA-256 block bytes must be integers from 0 to 255");',
    '  var W = new Array(64);',
    '  for (var i = 0; i < 16; i++) W[i] = (((block[i*4]||0) << 24) | ((block[i*4+1]||0) << 16) | ((block[i*4+2]||0) << 8) | (block[i*4+3]||0)) | 0;',
    '  for (var i = 16; i < 64; i++) {',
    '    var s0 = ((W[i-15]>>>7)|(W[i-15]<<25)) ^ ((W[i-15]>>>18)|(W[i-15]<<14)) ^ (W[i-15]>>>3);',
    '    var s1 = ((W[i-2]>>>17)|(W[i-2]<<15)) ^ ((W[i-2]>>>19)|(W[i-2]<<13)) ^ (W[i-2]>>>10);',
    '    W[i] = (W[i-16] + s0 + W[i-7] + s1) | 0;',
    '  }',
    '  return W;',
    '}',
  ]);
}

function registerSha256CompressWords(): string {
  return javascriptGenerator.provideFunction_('sha256CompressWords', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(state, W) {',
    '  if (!Array.isArray(state) || state.length !== 8) throw new RangeError("SHA-256 compression state must contain 8 words");',
    '  for (var i = 0; i < 8; i++) if (!Number.isSafeInteger(state[i]) || state[i] < 0 || state[i] > 0xFFFFFFFF) throw new RangeError("SHA-256 state words must be unsigned 32-bit integers");',
    '  if (!Array.isArray(W) || W.length !== 64) throw new RangeError("SHA-256 message schedule must contain 64 words");',
    '  for (var i = 0; i < 64; i++) if (!Number.isSafeInteger(W[i]) || W[i] < -0x80000000 || W[i] > 0xFFFFFFFF) throw new RangeError("SHA-256 message schedule words must be 32-bit integers");',
    '  var K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,',
    '           0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,',
    '           0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,',
    '           0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,',
    '           0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,',
    '           0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,',
    '           0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,',
    '           0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];',
    '  var a=state[0]|0,b=state[1]|0,c=state[2]|0,d=state[3]|0,e=state[4]|0,f=state[5]|0,g=state[6]|0,h=state[7]|0;',
    '  for (var i=0;i<64;i++) {',
    '    var S1 = ((e>>>6)|(e<<26)) ^ ((e>>>11)|(e<<21)) ^ ((e>>>25)|(e<<7));',
    '    var ch = (e & f) ^ (~e & g);',
    '    var t1 = (h + S1 + ch + K[i] + (W[i]|0)) | 0;',
    '    var S0 = ((a>>>2)|(a<<30)) ^ ((a>>>13)|(a<<19)) ^ ((a>>>22)|(a<<10));',
    '    var maj = (a & b) ^ (a & c) ^ (b & c);',
    '    var t2 = (S0 + maj) | 0;',
    '    h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;',
    '  }',
    '  return [a,b,c,d,e,f,g,h].map(function(x, i) { return (x + (state[i]|0)) >>> 0; });',
    '}',
  ]);
}

javascriptGenerator.forBlock['hash_sha256_schedule'] = function (
  block: Block,
): [string, number] {
  const input =
    javascriptGenerator.valueToCode(block, 'BLOCK', Order.ATOMIC) || '[]';
  return [registerSha256Schedule() + '(' + input + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['hash_sha256_compress_w'] = function (
  block: Block,
): [string, number] {
  const v = javascriptGenerator.valueToCode(block, 'V', Order.ATOMIC) || '[]';
  const w = javascriptGenerator.valueToCode(block, 'W', Order.ATOMIC) || '[]';
  return [registerSha256CompressWords() + '(' + v + ', ' + w + ')', Order.ATOMIC];
};

// SHA-224 一键哈希：复用 sha256 pad/compress，SHA-224 初值 IV，输出截断 28 字节
javascriptGenerator.forBlock['hash_sha224_hash'] = function (
  block: Block,
): [string, number] {
  const msg =
    javascriptGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || "''";

  const padFn = getSha256PadFn();
  const compressFn = javascriptGenerator.provideFunction_('sha256Compress', [
    'function ' +
      javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ +
      '(state, block) {',
    '  if (!Array.isArray(state) || state.length !== 8) throw new RangeError("SHA-256 compression state must contain 8 words");',
    '  for (var i = 0; i < 8; i++) if (!Number.isSafeInteger(state[i]) || state[i] < 0 || state[i] > 0xFFFFFFFF) throw new RangeError("SHA-256 state words must be unsigned 32-bit integers");',
    '  if (!(Array.isArray(block) || block instanceof Uint8Array) || block.length !== 64) throw new RangeError("SHA-256 compression block must contain 64 bytes");',
    '  for (var i = 0; i < 64; i++) if (!Number.isSafeInteger(block[i]) || block[i] < 0 || block[i] > 255) throw new RangeError("SHA-256 block bytes must be integers from 0 to 255");',
    '  var K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,',
    '           0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,',
    '           0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,',
    '           0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,',
    '           0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,',
    '           0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,',
    '           0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,',
    '           0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];',
    '  var a=state[0],b=state[1],c=state[2],d=state[3],e=state[4],f=state[5],g=state[6],h=state[7];',
    '  var w = new Array(64);',
    '  for (var i=0;i<16;i++) w[i] = ((block[i*4]||0)<<24 | (block[i*4+1]||0)<<16 | (block[i*4+2]||0)<<8 | (block[i*4+3]||0)) | 0;',
    '  for (var i=16;i<64;i++) {',
    '    var s0 = ((w[i-15]>>>7)|(w[i-15]<<25)) ^ ((w[i-15]>>>18)|(w[i-15]<<14)) ^ (w[i-15]>>>3);',
    '    var s1 = ((w[i-2]>>>17)|(w[i-2]<<15)) ^ ((w[i-2]>>>19)|(w[i-2]<<13)) ^ (w[i-2]>>>10);',
    '    w[i] = (w[i-16] + s0 + w[i-7] + s1) | 0;',
    '  }',
    '  for (var i=0;i<64;i++) {',
    '    var S1 = ((e>>>6)|(e<<26)) ^ ((e>>>11)|(e<<21)) ^ ((e>>>25)|(e<<7));',
    '    var ch = (e & f) ^ (~e & g);',
    '    var t1 = (h + S1 + ch + K[i] + w[i]) | 0;',
    '    var S0 = ((a>>>2)|(a<<30)) ^ ((a>>>13)|(a<<19)) ^ ((a>>>22)|(a<<10));',
    '    var maj = (a & b) ^ (a & c) ^ (b & c);',
    '    var t2 = (S0 + maj) | 0;',
    '    h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;',
    '  }',
    '  return [a,b,c,d,e,f,g,h].map(function(x, i) { return (x + state[i]) >>> 0; });',
    '}',
  ]);

  const sha224Fn = javascriptGenerator.provideFunction_('sha224Hash', [
    'function ' +
      javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ +
      '(msg) {',
    '  var IV = [0xc1059ed8,0x367cd507,0x3070dd17,0xf70e5939,0xffc00b31,0x68581511,0x64f98fa7,0xbefa4fa4];',
    '  var padded = ' + padFn + '(msg);',
    '  var state = IV.slice();',
    '  for (var off = 0; off < padded.length; off += 64) {',
    '    state = ' + compressFn + '(state, padded.subarray(off, off + 64));',
    '  }',
    '  var out = new Uint8Array(28);',
    '  for (var i = 0; i < 7; i++) {',
    '    var x = state[i] | 0;',
    '    out[i*4] = (x >>> 24) & 0xFF; out[i*4+1] = (x >>> 16) & 0xFF;',
    '    out[i*4+2] = (x >>> 8) & 0xFF; out[i*4+3] = x & 0xFF;',
    '  }',
    '  return out;',
    '}',
  ]);

  return [sha224Fn + '(' + msg + ')', Order.ATOMIC];
};
