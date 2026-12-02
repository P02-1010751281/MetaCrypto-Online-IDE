/**
 * PBKDF2 原子块 JavaScript 代码生成器
 * RFC 8018 / SP 800-132（SM3 路径 = GM/T 0091 同构）
 *
 * SHA-256 复用 hash/hmac-sha256 共享模块（同步）；SM3 的 HMAC 由 hash/sm3.ts 的
 * registerSm3Hmac() 统一提供。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';
import { registerSm3Hmac } from '../hash/sm3';
import { registerHmacSha256 } from '../hash/hmac-sha256';

/** 完整 PBKDF2（PRF 作为参数，返回派生密钥字节数组） */
/** 单块函数 F（RFC 8018 §5.2），返回 hLen 字节 */
function registerPbkdf2F(): string {
  return javascriptGenerator.provideFunction_('pbkdf2F', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(pw, salt, iter, index, prf) {',
    '  if (!Number.isSafeInteger(iter) || iter < 1) throw new Error("PBKDF2 iteration count must be a positive integer");',
    '  if (!Number.isSafeInteger(index) || index < 1 || index > 4294967295) throw new Error("PBKDF2 block index must be an integer from 1 to 2^32-1");',
    '  var u = prf(pw, Array.from(salt).concat([Math.floor(index / 16777216) & 0xFF, (index >>> 16) & 0xFF, (index >>> 8) & 0xFF, index & 0xFF]));',
    '  var T = u.slice();',
    '  for (var i = 1; i < iter; i++) {',
    '    u = prf(pw, u);',
    '    for (var j = 0; j < T.length; j++) T[j] ^= u[j];',
    '  }',
    '  return T;',
    '}',
  ]);
}

function registerPbkdf2(): string {
  return javascriptGenerator.provideFunction_('pbkdf2', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(pw, salt, iter, dklen, prf) {',
    '  if (!Number.isSafeInteger(iter) || iter < 1) throw new Error("PBKDF2 iteration count must be a positive integer");',
    '  if (!Number.isSafeInteger(dklen) || dklen < 1 || dklen > 137438953440) throw new Error("PBKDF2 derived-key length must be a positive integer within the RFC limit");',
    '  var out = [], block = 1;',
    '  while (out.length < dklen) {',
    '    var u = prf(pw, Array.from(salt).concat([Math.floor(block / 16777216) & 0xFF, (block >>> 16) & 0xFF, (block >>> 8) & 0xFF, block & 0xFF]));',
    '    var T = u.slice();',
    '    for (var i = 1; i < iter; i++) {',
    '      u = prf(pw, u);',
    '      for (var j = 0; j < T.length; j++) T[j] ^= u[j];',
    '    }',
    '    for (var j = 0; j < T.length && out.length < dklen; j++) out.push(T[j]);',
    '    block++;',
    '  }',
    '  return out;',
    '}',
  ]);
}

javascriptGenerator.forBlock['pbkdf2'] = function (block: Block): [string, number] {
  const pw = javascriptGenerator.valueToCode(block, 'PASSWORD', Order.ATOMIC) || '[]';
  const salt = javascriptGenerator.valueToCode(block, 'SALT', Order.ATOMIC) || '[]';
  const iter = javascriptGenerator.valueToCode(block, 'ITER', Order.ATOMIC) || '1000';
  const keylen = javascriptGenerator.valueToCode(block, 'KEYLEN', Order.ATOMIC) || '32';
  const hash = block.getFieldValue('HASH') || 'sha256';
  const fn = registerPbkdf2();
  if (hash === 'sm3') {
    const hmac = registerSm3Hmac();
    return ['Uint8Array.from(' + fn + '(' + pw + ', ' + salt + ', ' + iter + ', ' + keylen + ', ' + hmac + '))', Order.ATOMIC];
  }
  registerHmacSha256();
  return ['Uint8Array.from(' + fn + '(' + pw + ', ' + salt + ', ' + iter + ', ' + keylen + ', hmacSha256))', Order.ATOMIC];
};

javascriptGenerator.forBlock['pbkdf2_f'] = function (block: Block): [string, number] {
  const pw = javascriptGenerator.valueToCode(block, 'PASSWORD', Order.ATOMIC) || '[]';
  const salt = javascriptGenerator.valueToCode(block, 'SALT', Order.ATOMIC) || '[]';
  const iter = javascriptGenerator.valueToCode(block, 'ITER', Order.ATOMIC) || '1';
  const index = javascriptGenerator.valueToCode(block, 'INDEX', Order.ATOMIC) || '1';
  const hash = block.getFieldValue('HASH') || 'sha256';
  const fn = registerPbkdf2F();
  if (hash === 'sm3') {
    const hmac = registerSm3Hmac();
    return ['Uint8Array.from(' + fn + '(' + pw + ', ' + salt + ', ' + iter + ', ' + index + ', ' + hmac + '))', Order.ATOMIC];
  }
  registerHmacSha256();
  return ['Uint8Array.from(' + fn + '(' + pw + ', ' + salt + ', ' + iter + ', ' + index + ', hmacSha256))', Order.ATOMIC];
};
