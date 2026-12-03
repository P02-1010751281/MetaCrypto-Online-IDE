/**
 * Argon2 原子块 JavaScript 代码生成器 (RFC 9106 v1.3)
 *
 * BLAKE2b 复用 hash/blake2b 的共享实现（RFC 7693，BigInt 64 位字）；H' 变长哈希、
 * G 压缩函数（BLAKE2b 轮 + 2·trunc 乘法）、索引函数（Argon2i/id 数据无关段 =
 * H0 派生预计算伪随机地址）仍在本文件。Demo 回归执行 RFC 9106 §5.1-5.3 最终 Tag 样例。
 *
 * 薄包装 `blake2bBytes` 只做一件事：把共享 `blake2bHash` 返回的 `Uint8Array` 转回
 * 普通数组。Argon2 的 `blake2bLong`/H0 组装用 `Array.prototype.concat`/`slice`，
 * 这是与通用 BLAKE2b 接口的参数差异（outLen 恒为 64、输入为字节数组），不是算法差异。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import { registerBlake2bHash } from '../hash/blake2b';
import type { Block } from 'blockly/core';

/** 完整 Argon2（BLAKE2b 复用共享实现），返回 tagLen 字节数组 */
function registerArgon2(): string {
  const blake2bShared = registerBlake2bHash();
  return javascriptGenerator.provideFunction_('argon2Hash', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(pwd, salt, secret, ad, mCost, tCost, lanes, tagLen, variant) {',
    '  var M64 = 0xFFFFFFFFFFFFFFFFn;',
    '  var M32 = 0xFFFFFFFFn;',
    '  function blake2bBytes(data, outLen) { return Array.from(' + blake2bShared + '(data, outLen)); }',
    '  function rotr64(x, n) { return ((x >> BigInt(n)) | (x << BigInt(64 - n))) & M64; }',
    '  function le32(x) { return [x & 0xFF, (x >>> 8) & 0xFF, (x >>> 16) & 0xFF, (x >>> 24) & 0xFF]; }',
    '  function blake2bLong(outLen, input) {',
    '    if (outLen <= 64) return blake2bBytes(le32(outLen).concat(input), outLen);',
    '    var r = Math.ceil(outLen / 32) - 2;',
    '    var v = blake2bBytes(le32(outLen).concat(input), 64);',
    '    var out = v.slice(0, 32);',
    '    for (var i = 2; i <= r; i++) { v = blake2bBytes(v, 64); out = out.concat(v.slice(0, 32)); }',
    '    v = blake2bBytes(v, 64);',
    '    out = out.concat(v.slice(0, outLen - 32 * r));',
    '    return out;',
    '  }',
    '  function loadBlock(data) {',
    '    var w = new Array(128);',
    '    for (var i = 0; i < 128; i++) { var x = 0n; for (var k = 7; k >= 0; k--) x = (x << 8n) | BigInt(data[i * 8 + k]); w[i] = x; }',
    '    return w;',
    '  }',
    '  function blamkaG(v, a, b, c, d) {',
    '    v[a] = (v[a] + v[b] + 2n * (v[a] & M32) * (v[b] & M32)) & M64; v[d] = rotr64(v[d] ^ v[a], 32);',
    '    v[c] = (v[c] + v[d] + 2n * (v[c] & M32) * (v[d] & M32)) & M64; v[b] = rotr64(v[b] ^ v[c], 24);',
    '    v[a] = (v[a] + v[b] + 2n * (v[a] & M32) * (v[b] & M32)) & M64; v[d] = rotr64(v[d] ^ v[a], 16);',
    '    v[c] = (v[c] + v[d] + 2n * (v[c] & M32) * (v[d] & M32)) & M64; v[b] = rotr64(v[b] ^ v[c], 63);',
    '  }',
    '  function blakeRoundNoMsg(w) {',
    '    blamkaG(w,0,4,8,12); blamkaG(w,1,5,9,13); blamkaG(w,2,6,10,14); blamkaG(w,3,7,11,15);',
    '    blamkaG(w,0,5,10,15); blamkaG(w,1,6,11,12); blamkaG(w,2,7,8,13); blamkaG(w,3,4,9,14);',
    '  }',
    '  function fillBlock(prev, ref, old) {',
    '    var R = new Array(128);',
    '    for (var i = 0; i < 128; i++) R[i] = prev[i] ^ ref[i];',
    '    var r0 = R.slice();',
    '    for (var i = 0; i < 8; i++) { var w = R.slice(16 * i, 16 * i + 16); blakeRoundNoMsg(w); for (var j = 0; j < 16; j++) R[16 * i + j] = w[j]; }',
    '    for (var i = 0; i < 8; i++) {',
    '      var w = new Array(16);',
    '      for (var k = 0; k < 8; k++) { w[2 * k] = R[2 * i + 16 * k]; w[2 * k + 1] = R[2 * i + 16 * k + 1]; }',
    '      blakeRoundNoMsg(w);',
    '      for (var k = 0; k < 8; k++) { R[2 * i + 16 * k] = w[2 * k]; R[2 * i + 16 * k + 1] = w[2 * k + 1]; }',
    '    }',
    '    var res = new Array(128);',
    '    for (var i = 0; i < 128; i++) res[i] = (r0[i] ^ R[i] ^ (old ? old[i] : 0n)) & M64;',
    '    return res;',
    '  }',
    '  function indexAlpha(passNum, sliceNum, index, sameLane, pseudoRand32, laneLength, segLen) {',
    '    var refArea;',
    '    if (passNum === 0) {',
    '      if (sliceNum === 0) refArea = index - 1;',
    '      else if (sameLane) refArea = sliceNum * segLen + index - 1;',
    '      else refArea = sliceNum * segLen + (index === 0 ? -1 : 0);',
    '    } else {',
    '      if (sameLane) refArea = laneLength - segLen + index - 1;',
    '      else refArea = laneLength - segLen + (index === 0 ? -1 : 0);',
    '    }',
    '    var rel = BigInt(pseudoRand32) * BigInt(pseudoRand32) >> 32n;',
    '    rel = BigInt(refArea) - 1n - ((BigInt(refArea) * rel) >> 32n);',
    '    var start = 0n;',
    '    if (passNum > 0) start = sliceNum === 3 ? 0n : BigInt((sliceNum + 1) * segLen);',
    '    return Number((start + rel) % BigInt(laneLength));',
    '  }',
    '  function fillSegment(memory, passNum, lane, sliceNum, lanes, laneLength, segLen, blockCount, tCost, y) {',
    '    var dia = y === 1 || (y === 2 && passNum === 0 && sliceNum < 2);',
    '    var withXor = passNum > 0;',
    '    var startIdx = (passNum === 0 && sliceNum === 0) ? 2 : 0;',
    '    var zero = new Array(128).fill(0n);',
    '    var inputBlock = null, addr = null;',
    '    if (dia) {',
    '      inputBlock = new Array(128).fill(0n);',
    '      inputBlock[0] = BigInt(passNum); inputBlock[1] = BigInt(lane); inputBlock[2] = BigInt(sliceNum);',
    '      inputBlock[3] = BigInt(blockCount); inputBlock[4] = BigInt(tCost); inputBlock[5] = BigInt(y);',
    '      if (passNum === 0 && sliceNum === 0) { inputBlock[6] = 1n; addr = fillBlock(zero, fillBlock(zero, inputBlock)); }',
    '    }',
    '    for (var i = startIdx; i < segLen; i++) {',
    '      var j = sliceNum * segLen + i;',
    '      var prev = memory[lane * laneLength + ((j - 1 + laneLength) % laneLength)];',
    '      var pseudo;',
    '      if (dia) {',
    '        if (i % 128 === 0) { inputBlock[6] += 1n; addr = fillBlock(zero, fillBlock(zero, inputBlock)); }',
    '        pseudo = addr[i % 128];',
    '      } else { pseudo = prev[0]; }',
    '      var refLane = Number(pseudo >> 32n) % lanes;',
    '      if (passNum === 0 && sliceNum === 0) refLane = lane;',
    '      var refIdx = indexAlpha(passNum, sliceNum, i, refLane === lane, Number(pseudo & M32), laneLength, segLen);',
    '      var ref = memory[refLane * laneLength + refIdx];',
    '      var cur = lane * laneLength + j;',
    '      var old = withXor ? memory[cur] : null;',
    '      memory[cur] = fillBlock(prev, ref, old);',
    '    }',
    '  }',
    '  function inputBytes(name, value) {',
    '    if (value == null) return [];',
    '    if (typeof value === "string") {',
    '      if (value.length > 0x100000) throw new RangeError("Argon2 " + name + " exceeds the 1 MiB project input limit");',
    '      for (var i = 0; i < value.length; i++) { var code = value.charCodeAt(i); if (code >= 0xD800 && code <= 0xDBFF) { var next = value.charCodeAt(i + 1); if (i + 1 >= value.length || next < 0xDC00 || next > 0xDFFF) throw new TypeError("Argon2 text must be well-formed Unicode"); i++; } else if (code >= 0xDC00 && code <= 0xDFFF) throw new TypeError("Argon2 text must be well-formed Unicode"); }',
    '      value = new TextEncoder().encode(value);',
    '    }',
    '    else if (!Array.isArray(value) && !(value instanceof Uint8Array)) throw new TypeError("Argon2 " + name + " must be bytes, text, or a byte array");',
    '    var length = value.length;',
    '    if (!Number.isSafeInteger(length) || length < 0 || length > 0x100000) throw new RangeError("Argon2 " + name + " exceeds the 1 MiB project input limit");',
    '    var bytes = new Array(length);',
    '    for (var i = 0; i < length; i++) { var byte = value[i]; if (!Number.isInteger(byte) || byte < 0 || byte > 255) throw new TypeError("Argon2 " + name + " must contain byte values"); bytes[i] = byte; }',
    '    return bytes;',
    '  }',
    '  pwd = inputBytes("password", pwd); salt = inputBytes("salt", salt);',
    '  secret = inputBytes("secret", secret); ad = inputBytes("associated data", ad);',
    '  function checkedInt(name, value, min, max) { if (!Number.isInteger(value) || value < min || value > max) throw new RangeError("Argon2 " + name + " is out of range"); return value; }',
    '  mCost = checkedInt("mCost", mCost, 1, 65536);',
    '  tCost = checkedInt("tCost", tCost, 1, 10);',
    '  lanes = checkedInt("lanes", lanes, 1, 16);',
    '  tagLen = checkedInt("tagLen", tagLen, 4, 1024);',
    '  variant = checkedInt("variant", variant, 0, 2);',
    '  if (mCost < 8 * lanes) throw new RangeError("Argon2 mCost must be at least 8 * lanes");',
    '  if (mCost * tCost > 65536) throw new RangeError("Argon2 memory/time budget exceeded");',
    '  var y = variant, version = 19;',
    '  var blockCount = 4 * lanes * Math.floor(mCost / (4 * lanes));',
    '  var laneLength = Math.floor(blockCount / lanes);',
    '  var segLen = Math.floor(laneLength / 4);',
    '  var h0 = blake2bBytes(le32(lanes).concat(le32(tagLen), le32(mCost), le32(tCost), le32(version), le32(y), le32(pwd.length), pwd, le32(salt.length), salt, le32(secret.length), secret, le32(ad.length), ad), 64);',
    '  var memory = new Array(blockCount);',
    '  for (var l = 0; l < lanes; l++) {',
    '    memory[l * laneLength + 0] = loadBlock(blake2bLong(1024, h0.concat(le32(0), le32(l))));',
    '    memory[l * laneLength + 1] = loadBlock(blake2bLong(1024, h0.concat(le32(1), le32(l))));',
    '  }',
    '  for (var r = 0; r < tCost; r++)',
    '    for (var s = 0; s < 4; s++)',
    '      for (var l = 0; l < lanes; l++)',
    '        fillSegment(memory, r, l, s, lanes, laneLength, segLen, blockCount, tCost, y);',
    '  var C = memory[laneLength - 1].slice();',
    '  for (var l = 1; l < lanes; l++) { var last = memory[l * laneLength + laneLength - 1]; for (var i = 0; i < 128; i++) C[i] ^= last[i]; }',
    '  var tagBytes = [];',
    '  for (var i = 0; i < 128; i++) for (var k = 0; k < 8; k++) tagBytes.push(Number((C[i] >> BigInt(8 * k)) & 0xFFn));',
    '  return blake2bLong(tagLen, tagBytes);',
    '}',
  ]);
}

javascriptGenerator.forBlock['argon2_hash'] = function (block: Block): [string, number] {
  const pwd = javascriptGenerator.valueToCode(block, 'PASSWORD', Order.ATOMIC) || '[]';
  const salt = javascriptGenerator.valueToCode(block, 'SALT', Order.ATOMIC) || '[]';
  const secret = javascriptGenerator.valueToCode(block, 'SECRET', Order.ATOMIC) || '[]';
  const ad = javascriptGenerator.valueToCode(block, 'AD', Order.ATOMIC) || '[]';
  const mCost = javascriptGenerator.valueToCode(block, 'M_COST', Order.ATOMIC) || '32';
  const tCost = javascriptGenerator.valueToCode(block, 'T_COST', Order.ATOMIC) || '3';
  const lanes = javascriptGenerator.valueToCode(block, 'LANES', Order.ATOMIC) || '4';
  const tagLen = javascriptGenerator.valueToCode(block, 'TAGLEN', Order.ATOMIC) || '32';
  const variant = block.getFieldValue('VARIANT') || '2';
  const fn = registerArgon2();
  return [
    'Uint8Array.from(' + fn + '(' + pwd + ', ' + salt + ', ' + secret + ', ' + ad + ', ' + mCost + ', ' + tCost + ', ' + lanes + ', ' + tagLen + ', ' + variant + '))',
    Order.ATOMIC,
  ];
};

const ARGON2_G_CORE = [
  '  var M64 = 0xFFFFFFFFFFFFFFFFn, M32 = 0xFFFFFFFFn;',
  '  function rotr64(x, n) { return ((x >> BigInt(n)) | (x << BigInt(64 - n))) & M64; }',
  '  function blamkaG(v, a, b, c, d) {',
  '    v[a] = (v[a] + v[b] + 2n * (v[a] & M32) * (v[b] & M32)) & M64; v[d] = rotr64(v[d] ^ v[a], 32);',
  '    v[c] = (v[c] + v[d] + 2n * (v[c] & M32) * (v[d] & M32)) & M64; v[b] = rotr64(v[b] ^ v[c], 24);',
  '    v[a] = (v[a] + v[b] + 2n * (v[a] & M32) * (v[b] & M32)) & M64; v[d] = rotr64(v[d] ^ v[a], 16);',
  '    v[c] = (v[c] + v[d] + 2n * (v[c] & M32) * (v[d] & M32)) & M64; v[b] = rotr64(v[b] ^ v[c], 63);',
  '  }',
  '  function pRound(w) {',
  '    blamkaG(w,0,4,8,12); blamkaG(w,1,5,9,13); blamkaG(w,2,6,10,14); blamkaG(w,3,7,11,15);',
  '    blamkaG(w,0,5,10,15); blamkaG(w,1,6,11,12); blamkaG(w,2,7,8,13); blamkaG(w,3,4,9,14);',
  '  }',
  '  function loadBlockBytes(data) {',
  '    if (data.length !== 1024) throw new RangeError("Argon2 G block must be 1024 bytes");',
  '    var w = new Array(128);',
  '    for (var i = 0; i < 128; i++) { var x = 0n; for (var k = 7; k >= 0; k--) x = (x << 8n) | BigInt(data[i * 8 + k]); w[i] = x; }',
  '    return w;',
  '  }',
];

/** RFC 9106 §3.5 压缩函数 G（自包含实现，与 argon2_hash 内的同一算法） */
function registerArgon2G(): string {
  return javascriptGenerator.provideFunction_('argon2G', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(xBytes, yBytes) {',
    ...ARGON2_G_CORE,
    '  var X = loadBlockBytes(Array.from(xBytes));',
    '  var Y = loadBlockBytes(Array.from(yBytes));',
    '  var R = new Array(128);',
    '  for (var i = 0; i < 128; i++) R[i] = X[i] ^ Y[i];',
    '  var r0 = R.slice();',
    '  for (var i = 0; i < 8; i++) { var w = R.slice(16 * i, 16 * i + 16); pRound(w); for (var j = 0; j < 16; j++) R[16 * i + j] = w[j]; }',
    '  for (var i = 0; i < 8; i++) {',
    '    var w2 = new Array(16);',
    '    for (var k = 0; k < 8; k++) { w2[2 * k] = R[2 * i + 16 * k]; w2[2 * k + 1] = R[2 * i + 16 * k + 1]; }',
    '    pRound(w2);',
    '    for (var k2 = 0; k2 < 8; k2++) { R[2 * i + 16 * k2] = w2[2 * k2]; R[2 * i + 16 * k2 + 1] = w2[2 * k2 + 1]; }',
    '  }',
    '  var out = [];',
    '  for (var i = 0; i < 128; i++) { var z = (r0[i] ^ R[i]) & M64; for (var k = 0; k < 8; k++) out.push(Number((z >> BigInt(8 * k)) & 0xFFn)); }',
    '  return out;',
    '}',
  ]);
}

javascriptGenerator.forBlock['argon2_g'] = function (block: Block): [string, number] {
  const x = javascriptGenerator.valueToCode(block, 'X', Order.ATOMIC) || '[]';
  const y = javascriptGenerator.valueToCode(block, 'Y', Order.ATOMIC) || '[]';
  const fn = registerArgon2G();
  return ['Uint8Array.from(' + fn + '(' + x + ', ' + y + '))', Order.ATOMIC];
};
