/**
 * EdDSA (Ed25519, RFC 8032) 原子块 JavaScript 代码生成器
 *
 * SHA-512 复用 javascript/sha512/blocks.ts 的共享实现（FIPS 180-4，64 位字用 BigInt），本文件不再自带：
 *   - 曲线 edwards25519：p = 2^255-19, d = -121665/121666 mod p, L = 2^252+27742317777372353535851937790883648493
 *   - 扩展坐标点加/标量乘/编解码，sha512_modq = LE(sha512(x)) mod L
 *   - 签名 S = (r + h(R‖A‖msg)·a) mod L；验签 sB == R + h(R‖A‖msg)·A（含 s < L、解码失败检查）
 *
 * JS 坑（已踩）：BigInt `%` 保留被除数符号（与 Python 不同），负中间量会传播污染——
 *  pointAdd/recoverX/modPow 内所有模归约必须显式 `(x % P + P) % P`（或保证非负），
 *  否则小标量碰巧对、大标量（a 含位 254）错。官方向量（RFC 8032 §7.1 TEST 1-3）全 PASS。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';
import { registerSha512 } from '../sha512/blocks';

/**
 * Ed25519 内部实现（eddsaSign / eddsaVerify 共用，按行数组维护单份源）。
 * 注意 JS BigInt `%` 保留被除数符号：所有可能为负的中间量一律 `(x % P + P) % P`。
 */
const ED25519_INTERNALS: string[] = [
  '  var P = 0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffedn; // 2^255 - 19',
  '  var D = 37095705934669439343138083508754565189542113879843219016388785533085940283555n;',
  '  var Q = (1n << 252n) + 27742317777372353535851937790883648493n; // 组阶 L',
  '  var MODP_SQRT_M1 = 19681161376707505956807079304988542015446066515923890162744021073123829784752n;',
  '  function inv(x) {',
  '    x = ((x % P) + P) % P;',
  '    var old_r = x, r = P, old_s = 1n, s = 0n;',
  '    while (r !== 0n) {',
  '      var qq = old_r / r;',
  '      var tmp = r; r = old_r - qq * r; old_r = tmp;',
  '      tmp = s; s = old_s - qq * s; old_s = tmp;',
  '    }',
  '    if (old_r !== 1n) return 1n;',
  '    return ((old_s % P) + P) % P;',
  '  }',
  '  function modPow(base, exp) {',
  '    var result = 1n;',
  '    base = ((base % P) + P) % P;',
  '    while (exp > 0n) {',
  '      if (exp & 1n) result = result * base % P;',
  '      base = base * base % P;',
  '      exp >>= 1n;',
  '    }',
  '    return result;',
  '  }',
  '  // 恢复 x 坐标（y 奇偶 = sign）',
  '  function recoverX(y, sign) {',
  '    if (y >= P) return null;',
  '    var x2 = ((y * y - 1n) % P + P) % P;',
  '    x2 = x2 * inv((D * y * y + 1n) % P) % P;',
  '    if (x2 === 0n) { if (sign) return null; return 0n; }',
  '    var x = modPow(x2, (P + 3n) / 8n);',
  '    if ((x * x - x2) % P !== 0n) x = x * MODP_SQRT_M1 % P;',
  '    if ((x * x - x2) % P !== 0n) return null;',
  '    if ((x & 1n) !== (sign ? 1n : 0n)) x = P - x;',
  '    return x;',
  '  }',
  '  // 扩展坐标 (X, Y, Z, T)：x = X/Z, y = Y/Z, x*y = T/Z',
  '  function pointAdd(Pt, Qt) {',
  '    var A = ((Pt[1] - Pt[0]) * (Qt[1] - Qt[0]) % P + P) % P;',
  '    var B = ((Pt[1] + Pt[0]) * (Qt[1] + Qt[0]) % P + P) % P;',
  '    var C = (2n * Pt[3] * Qt[3] % P * D % P + P) % P;',
  '    var Dd = (2n * Pt[2] * Qt[2] % P + P) % P;',
  '    var E = (B - A + P) % P, F = (Dd - C + P) % P, G = (Dd + C) % P, H = (B + A) % P;',
  '    return [E * F % P, G * H % P, F * G % P, E * H % P];',
  '  }',
  '  function pointMul(s, Pt) {',
  '    var Qr = [0n, 1n, 1n, 0n]; // 单位元',
  '    while (s > 0n) {',
  '      if (s & 1n) Qr = pointAdd(Qr, Pt);',
  '      Pt = pointAdd(Pt, Pt);',
  '      s >>= 1n;',
  '    }',
  '    return Qr;',
  '  }',
  '  function pointCompress(Pt) {',
  '    var zinv = inv(Pt[2]);',
  '    var x = Pt[0] * zinv % P;',
  '    var y = Pt[1] * zinv % P;',
  '    var enc = y | ((x & 1n) << 255n);',
  '    var out = [];',
  '    for (var i = 0; i < 32; i++) { out.push(Number(enc & 0xffn)); enc >>= 8n; }',
  '    return out;',
  '  }',
  '  function pointDecompress(s) {',
  '    if (s.length !== 32) return null;',
  '    var y = 0n;',
  '    for (var i = 0; i < 32; i++) y |= BigInt(s[i]) << (8n * BigInt(i));',
  '    var sign = y >> 255n;',
  '    y &= (1n << 255n) - 1n;',
  '    var x = recoverX(y, sign === 1n);',
  '    if (x === null) return null;',
  '    return [x, y, 1n, x * y % P];',
  '  }',
  '  function pointEqual(Pt, Qt) {',
  '    return ((Pt[0] * Qt[2] - Qt[0] * Pt[2]) % P + P) % P === 0n &&',
  '           ((Pt[1] * Qt[2] - Qt[1] * Pt[2]) % P + P) % P === 0n;',
  '  }',
  '  function sha512Modq(bytes) {',
  '    var hh = sha512Hash(bytes, 512);',
  '    var v = 0n;',
  '    for (var i = 0; i < 64; i++) v |= BigInt(hh[i]) << (8n * BigInt(i));',
  '    return v % Q;',
  '  }',
  '  // 基点 G：y = 4/5 mod p, x = recover_x(y, 0)',
  '  var gy = 4n * inv(5n) % P;',
  '  var gx = recoverX(gy, false);',
  '  var G = [gx, gy, 1n, gx * gy % P];',
];

/** Ed25519 签名：secret 32 字节 → 64 字节签名 R‖S（RFC 8032 §5.1.6） */
function registerEddsaSign(): string {
  return javascriptGenerator.provideFunction_('eddsaSign', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(secret, msg) {',
    ...ED25519_INTERNALS,
    '  if (secret.length !== 32) throw new Error("Ed25519 secret key must be 32 bytes");',
    '  var h = Array.from(sha512Hash(secret, 512));',
    '  var a = 0n;',
    '  for (var i = 0; i < 32; i++) a |= BigInt(h[i]) << (8n * BigInt(i));',
    '  a &= (1n << 254n) - 8n; // clamp：位 0-2 清 0',
    '  a |= 1n << 254n;         // 位 254 置 1',
    '  // msg 可能是 Uint8Array：Array.prototype.concat 会把它当成单个元素塞进去，后续取元素得 0；先规约成字节数组。',
    '  var m = Array.isArray(msg) ? msg : Array.from(msg);',
    '  var prefix = h.slice(32, 64);',
    '  var A = pointCompress(pointMul(a, G));',
    '  var r = sha512Modq(prefix.concat(m));',
    '  var R = pointCompress(pointMul(r, G));',
    '  var hh = sha512Modq(R.concat(A).concat(m));',
    '  var s = (r + hh * a) % Q;',
    '  var out = R.slice();',
    '  for (var i = 0; i < 32; i++) { out.push(Number(s & 0xffn)); s >>= 8n; }',
    '  return out;',
    '}',
  ]);
}

/** Ed25519 验签：pk 32 字节 + msg + sig 64 字节 → Boolean（RFC 8032 §5.1.7） */
function registerEddsaVerify(): string {
  return javascriptGenerator.provideFunction_('eddsaVerify', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(publicKey, msg, signature) {',
    ...ED25519_INTERNALS,
    '  if (publicKey.length !== 32 || signature.length !== 64) return false;',
    '  var A = pointDecompress(publicKey);',
    '  if (A === null) return false;',
    '  var R = pointDecompress(signature.slice(0, 32));',
    '  if (R === null) return false;',
    '  var s = 0n;',
    '  for (var i = 32; i < 64; i++) s |= BigInt(signature[i]) << (8n * BigInt(i - 32));',
    '  if (s >= Q) return false;',
    '  var mv = Array.isArray(msg) ? msg : Array.from(msg);',
    '  var hh = sha512Modq(signature.slice(0, 32).concat(publicKey).concat(mv));',
    '  var sB = pointMul(s, G);',
    '  var hA = pointMul(hh, A);',
    '  return pointEqual(sB, pointAdd(R, hA));',
    '}',
  ]);
}

javascriptGenerator.forBlock['eddsa_sign'] = function (block: Block): [string, number] {
  const secret = javascriptGenerator.valueToCode(block, 'SECRET', Order.ATOMIC) || '[]';
  const msg = javascriptGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || '[]';
  registerSha512();
  const fn = registerEddsaSign();
  return ['Uint8Array.from(' + fn + '(' + secret + ', ' + msg + '))', Order.ATOMIC];
};

javascriptGenerator.forBlock['eddsa_verify'] = function (block: Block): [string, number] {
  const publicKey = javascriptGenerator.valueToCode(block, 'PUBLIC', Order.ATOMIC) || '[]';
  const msg = javascriptGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || '[]';
  const signature = javascriptGenerator.valueToCode(block, 'SIGNATURE', Order.ATOMIC) || '[]';
  registerSha512();
  const fn = registerEddsaVerify();
  return [fn + '(' + publicKey + ', ' + msg + ', ' + signature + ')', Order.ATOMIC];
};
