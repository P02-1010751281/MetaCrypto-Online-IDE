/**
 * 同步 SHA-256 / HMAC-SHA256 生成器共享模块
 *
 * WebCrypto 的 crypto.subtle 是异步的，不适合内嵌进 HKDF/PBKDF2 等组合原语；
 * 这里提供同步实现的 provideFunction_ 注册（provideFunction_ 按名去重，多块共用只生成一份）。
 *
 * SHA-256 本体的填充与压缩复用 hash/sha256.ts 的 sha256Pad + sha256Compress 分解版，
 * 本文件只保留「一次性哈希」的胶水，不再自带第二份 K 表与消息调度。
 */
import { javascriptGenerator } from 'blockly/javascript';
import { registerSha256Compress, registerSha256Pad } from './sha256';
import { registerHmacInputBytes } from './sm3';

/** 完整同步 SHA-256（输入 bytes/数组/字符串 → 32 字节数组） */
export function registerSha256Hash(): string {
  const padFn = registerSha256Pad();
  const compressFn = registerSha256Compress();
  return javascriptGenerator.provideFunction_('sha256Hash', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(input) {',
    '  var padded = ' + padFn + '(input);',
    '  var state = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];',
    '  for (var off = 0; off < padded.length; off += 64) state = ' + compressFn + '(state, padded.subarray(off, off + 64));',
    '  var out = [];',
    '  for (var i = 0; i < 8; i++) out.push((state[i]>>>24)&0xFF,(state[i]>>>16)&0xFF,(state[i]>>>8)&0xFF,state[i]&0xFF);',
    '  return out;',
    '}',
  ]);
}

/** 同步 HMAC-SHA256（key/msg 为字节数组，返回 32 字节数组） */
export function registerHmacSha256(): string {
  registerSha256Hash();
  // 输入规约与 Python 侧 hmac_input_bytes 对齐：UTF-8 文本 / Uint8Array / 字节数组；
  // 此前 JS 直接 Array.from(key)，字符串会被拆成字符后与 0x36 异或成 NaN。
  const inputBytes = registerHmacInputBytes();
  return javascriptGenerator.provideFunction_('hmacSha256', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(key, msg) {',
    '  key = ' + inputBytes + '(key);',
    '  msg = ' + inputBytes + '(msg);',
    '  var kk = Array.from(key);',
    '  if (kk.length > 64) kk = sha256Hash(kk);',
    '  while (kk.length < 64) kk.push(0);',
    '  var ipad = kk.map(function (x) { return x ^ 0x36; });',
    '  var opad = kk.map(function (x) { return x ^ 0x5c; });',
    '  return sha256Hash(opad.concat(sha256Hash(ipad.concat(Array.from(msg)))));',
    '}',
  ]);
}
