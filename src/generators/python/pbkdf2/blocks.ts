/**
 * PBKDF2 原子块 Python 代码生成器
 * RFC 8018 / SP 800-132（SM3 路径 = GM/T 0091 同构）
 *
 * SHA-256 用 hashlib.pbkdf2_hmac（stdlib）；SM3 的 HMAC 由 hash/sm3.ts 的
 * registerSm3Hmac() 统一提供。
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';
import { registerSm3Hmac } from '../hash/sm3';

/** 完整 PBKDF2（PRF 作为参数，返回派生密钥字节列表） */
function registerPbkdf2(): string {
  return pythonGenerator.provideFunction_('pbkdf2', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(pw, salt, iter, dklen, prf):',
    '    if isinstance(iter, bool) or not isinstance(iter, (int, float)) or (isinstance(iter, float) and not iter.is_integer()): raise ValueError("PBKDF2 iteration count must be a positive integer")',
    '    iter = int(iter)',
    '    if not 1 <= iter <= 9007199254740991: raise ValueError("PBKDF2 iteration count must be a positive integer")',
    '    if isinstance(dklen, bool) or not isinstance(dklen, (int, float)) or (isinstance(dklen, float) and not dklen.is_integer()): raise ValueError("PBKDF2 derived-key length must be a positive integer within the RFC limit")',
    '    dklen = int(dklen)',
    '    if not 1 <= dklen <= 137438953440: raise ValueError("PBKDF2 derived-key length must be a positive integer within the RFC limit")',
    '    out = bytearray()',
    '    block = 1',
    '    while len(out) < dklen:',
    '        u = list(prf(pw, list(salt) + [(block >> 24) & 0xFF, (block >> 16) & 0xFF, (block >> 8) & 0xFF, block & 0xFF]))',
    '        T = list(u)',
    '        for _ in range(iter - 1):',
    '            u = list(prf(pw, u))',
    '            for j in range(len(T)):',
    '                T[j] ^= u[j]',
    '        for j in range(len(T)):',
    '            if len(out) >= dklen:',
    '                break',
    '            out.append(T[j])',
    '        block += 1',
    '    return list(out)',
  ]);
}

/** 单块函数 F（RFC 8018 §5.2），返回 hLen 字节 */
function registerPbkdf2F(): string {
  return pythonGenerator.provideFunction_('pbkdf2_f', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(pw, salt, iter_count, index, prf):',
    '    if isinstance(iter_count, bool) or not isinstance(iter_count, (int, float)) or (isinstance(iter_count, float) and not iter_count.is_integer()) or iter_count < 1:',
    '        raise ValueError("PBKDF2 iteration count must be a positive integer")',
    '    if isinstance(index, bool) or not isinstance(index, (int, float)) or (isinstance(index, float) and not index.is_integer()) or not 1 <= index <= 4294967295:',
    '        raise ValueError("PBKDF2 block index must be an integer from 1 to 2^32-1")',
    '    u = prf(bytes(pw), bytes(salt) + int(index).to_bytes(4, "big"))',
    '    t = bytearray(u)',
    '    for _ in range(int(iter_count) - 1):',
    '        u = prf(bytes(pw), u)',
    '        for j in range(len(t)):',
    '            t[j] ^= u[j]',
    '    return list(t)',
  ]);
}

/** HMAC-SHA256 PRF（Python 标准库） */
function registerPbkdf2HmacSha256(): string {
  return pythonGenerator.provideFunction_('pbkdf2_hmac_sha256', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(key, msg):',
    '    import hashlib, hmac',
    '    return list(hmac.new(bytes(key), bytes(msg), hashlib.sha256).digest())',
  ]);
}

pythonGenerator.forBlock['pbkdf2'] = function (block: Block): [string, number] {
  const pw = pythonGenerator.valueToCode(block, 'PASSWORD', Order.ATOMIC) || '[]';
  const salt = pythonGenerator.valueToCode(block, 'SALT', Order.ATOMIC) || '[]';
  const iter = pythonGenerator.valueToCode(block, 'ITER', Order.ATOMIC) || '1000';
  const keylen = pythonGenerator.valueToCode(block, 'KEYLEN', Order.ATOMIC) || '32';
  const hash = block.getFieldValue('HASH') || 'sha256';
  const fn = registerPbkdf2();
  if (hash === 'sm3') {
    const hmac = registerSm3Hmac();
    return ['bytes(' + fn + '(' + pw + ', ' + salt + ', ' + iter + ', ' + keylen + ', ' + hmac + '))', Order.ATOMIC];
  }
  const hmac = registerPbkdf2HmacSha256();
  return ['bytes(' + fn + '(' + pw + ', ' + salt + ', ' + iter + ', ' + keylen + ', ' + hmac + '))', Order.ATOMIC];
};

pythonGenerator.forBlock['pbkdf2_f'] = function (block: Block): [string, number] {
  const pw = pythonGenerator.valueToCode(block, 'PASSWORD', Order.ATOMIC) || '[]';
  const salt = pythonGenerator.valueToCode(block, 'SALT', Order.ATOMIC) || '[]';
  const iter = pythonGenerator.valueToCode(block, 'ITER', Order.ATOMIC) || '1';
  const index = pythonGenerator.valueToCode(block, 'INDEX', Order.ATOMIC) || '1';
  const hash = block.getFieldValue('HASH') || 'sha256';
  const fn = registerPbkdf2F();
  if (hash === 'sm3') {
    const hmac = registerSm3Hmac();
    return ['bytes(' + fn + '(' + pw + ', ' + salt + ', ' + iter + ', ' + index + ', ' + hmac + '))', Order.ATOMIC];
  }
  const hmac = registerPbkdf2HmacSha256();
  return ['bytes(' + fn + '(' + pw + ', ' + salt + ', ' + iter + ', ' + index + ', ' + hmac + '))', Order.ATOMIC];
};
