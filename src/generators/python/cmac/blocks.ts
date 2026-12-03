/**
 * CMAC 原子块 Python 代码生成器
 * NIST SP 800-38B
 *
 * CMAC = 子密钥生成（E(0) + GF(2^128) 加倍 K1/K2）+ CBC-MAC（最后块 K1/K2 选择）。
 *
 * 分组加密不入本文件：AES-128 复用 `symmetric/modes/helpers` 的 aes_encrypt_block，
 * SM4 复用 `symmetric/sm4/whole` 的 sm4_whole_encrypt_block（GB/T 32907 整块入口）。
 * 两者按同一签名 `enc_block(state, key)` 传进 cmac_cbc，CIPHER 分派仍留在本文件的 forBlock。
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';
import { registerAesEcb } from '../symmetric/modes/helpers';
import { registerSm4EncryptBlock } from '../symmetric/sm4/whole';

/** GF(2^128) 左移加倍 */
function registerCmacDouble(): string {
  return pythonGenerator.provideFunction_('cmac_double', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(block):',
    '    msb = block[0] & 0x80',
    '    out = []',
    '    for i in range(15):',
    '        out.append(((block[i] << 1) | (block[i + 1] >> 7)) & 0xFF)',
    '    out.append((block[15] << 1) & 0xFF)',
    '    if msb:',
    '        out[15] ^= 0x87',
    '    return out',
  ]);
}

/** 子密钥生成 */
function registerCmacSubkeys(): string {
  return pythonGenerator.provideFunction_('cmac_subkeys', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(key, enc_block, double_fn):',
    '    zero = [0] * 16',
    '    L = enc_block(zero, key)',
    '    K1 = double_fn(L)',
    '    K2 = double_fn(K1)',
    '    return K1, K2',
  ]);
}

/** CBC-MAC 通用（块加密器作为参数传入） */
function registerCmacCbc(): string {
  return pythonGenerator.provideFunction_('cmac_cbc', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(msg, key, enc_block, double_fn):',
    '    if len(key) != 16: raise ValueError("CMAC key must be 16 bytes")',
    '    K1, K2 = ' + registerCmacSubkeys() + '(key, enc_block, double_fn)',
    '    blocks = [msg[i:i + 16] for i in range(0, len(msg), 16)]',
    '    if not blocks:',
    '        blocks = [b""]',
    '    if len(msg) > 0 and len(msg) % 16 == 0:',
    '        last = bytearray(blocks[-1])',
    '        for j in range(16):',
    '            last[j] ^= K1[j]',
    '        blocks[-1] = bytes(last)',
    '    else:',
    '        # 10* padding：原数据 + 0x80 + 补零到 16 字节',
    '        padded = bytearray(blocks[-1])',
    '        padded.append(0x80)',
    '        padded += bytearray(16 - len(padded))',
    '        for j in range(16):',
    '            padded[j] ^= K2[j]',
    '        blocks[-1] = bytes(padded)',
    '    X = bytes(16)',
    '    for b in blocks:',
    '        inp = bytes([(X[i] ^ b[i]) & 0xFF for i in range(16)])',
    '        X = enc_block(inp, key)',
    '    return list(X)',
  ]);
}

/** CMAC 块生成器 */
pythonGenerator.forBlock['cmac_mac'] = function (block: Block): [string, number] {
  const key = pythonGenerator.valueToCode(block, 'KEY', Order.ATOMIC) || '[]';
  const msg = pythonGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || '[]';
  const cipher = block.getFieldValue('CIPHER') || 'aes';
  const doubleFn = registerCmacDouble();
  const cbc = registerCmacCbc();

  if (cipher === 'aes') {
    // 复用 modes/helpers 的 registerAesEcb（内部注册 aes_encrypt_block）
    registerAesEcb();
    return ['bytes(' + cbc + '(' + msg + ', ' + key + ', aes_encrypt_block, ' + doubleFn + '))', Order.ATOMIC];
  }
  const sm4 = registerSm4EncryptBlock();
  return ['bytes(' + cbc + '(' + msg + ', ' + key + ', ' + sm4 + ', ' + doubleFn + '))', Order.ATOMIC];
};

/** AES-128 子密钥 K1‖K2（SP 800-38B §6.1） */
function registerCmacSubkeysAes(): string {
  const doubling = registerCmacDouble();
  registerAesEcb();
  return pythonGenerator.provideFunction_('cmac_subkeys_aes', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(key):',
    '    if len(key) != 16:',
    '        raise ValueError("CMAC-AES key must be 16 bytes")',
    '    L = aes_encrypt_block([0] * 16, key)',
    '    K1 = ' + doubling + '(L)',
    '    K2 = ' + doubling + '(K1)',
    '    return K1 + K2',
  ]);
}

pythonGenerator.forBlock['cmac_double'] = function (block: Block): [string, number] {
  const x = pythonGenerator.valueToCode(block, 'X', Order.ATOMIC) || '[]';
  const fn = registerCmacDouble();
  return [fn + '(' + x + ')', Order.ATOMIC];
};

pythonGenerator.forBlock['cmac_subkeys'] = function (block: Block): [string, number] {
  const key = pythonGenerator.valueToCode(block, 'KEY', Order.ATOMIC) || '[]';
  const fn = registerCmacSubkeysAes();
  return ['bytes(' + fn + '(' + key + '))', Order.ATOMIC];
};

/** 最后块掩码（SP 800-38B §6.2 步骤 2–4）：整块 ⊕K1；不完整块（含空消息）先补 10^j 再 ⊕K2。 */
function registerCmacLastMask(): string {
  return pythonGenerator.provideFunction_('cmac_last_mask', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(last, k1, k2):',
    '    if isinstance(last, (bytes, bytearray)):',
    '        last = bytes(last)',
    '    elif isinstance(last, list):',
    '        last = bytes(last)',
    '    else:',
    '        raise TypeError("CMAC last block must be a byte sequence")',
    '    if not isinstance(k1, (bytes, bytearray)) or not isinstance(k2, (bytes, bytearray)):',
    '        raise TypeError("CMAC subkeys must be byte sequences")',
    '    if len(k1) != 16 or len(k2) != 16:',
    '        raise ValueError("CMAC subkeys must be 16 bytes")',
    '    if len(last) > 16:',
    '        raise ValueError("CMAC last block must be at most 16 bytes")',
    '    if len(last) == 16:',
    '        return bytes(a ^ b for a, b in zip(last, k1))',
    '    padded = bytearray(last) + b"\\x80" + bytes(15 - len(last))',
    '    return bytes(a ^ b for a, b in zip(padded, k2))',
  ]);
}

pythonGenerator.forBlock['cmac_last_mask'] = function (block: Block): [string, number] {
  const last = pythonGenerator.valueToCode(block, 'LAST', Order.ATOMIC) || "b''";
  const k1 = pythonGenerator.valueToCode(block, 'K1', Order.ATOMIC) || "b''";
  const k2 = pythonGenerator.valueToCode(block, 'K2', Order.ATOMIC) || "b''";
  const fn = registerCmacLastMask();
  return ['bytes(' + fn + '(' + last + ', ' + k1 + ', ' + k2 + '))', Order.ATOMIC];
};
