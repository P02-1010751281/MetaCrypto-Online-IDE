/**
 * CMAC 原子块 Python 代码生成器
 * NIST SP 800-38B
 *
 * CMAC = 子密钥生成（E(0) + GF(2^128) 加倍 K1/K2）+ CBC-MAC（最后块 K1/K2 选择）。
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';
import { registerAesEcb } from '../symmetric/modes/helpers';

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

/** SM4 完整加密（GB/T 32907）——供 CMAC-SM4 使用 */
function registerSm4Encrypt(): string {
  return pythonGenerator.provideFunction_('sm4_encrypt_block', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(block, key):',
    '    sb = [' +
      '0xd6,0x90,0xe9,0xfe,0xcc,0xe1,0x3d,0xb7,0x16,0xb6,0x14,0xc2,0x28,0xfb,0x2c,0x05,' +
      '0x2b,0x67,0x9a,0x76,0x2a,0xbe,0x04,0xc3,0xaa,0x44,0x13,0x26,0x49,0x86,0x06,0x99,' +
      '0x9c,0x42,0x50,0xf4,0x91,0xef,0x98,0x7a,0x33,0x54,0x0b,0x43,0xed,0xcf,0xac,0x62,' +
      '0xe4,0xb3,0x1c,0xa9,0xc9,0x08,0xe8,0x95,0x80,0xdf,0x94,0xfa,0x75,0x8f,0x3f,0xa6,' +
      '0x47,0x07,0xa7,0xfc,0xf3,0x73,0x17,0xba,0x83,0x59,0x3c,0x19,0xe6,0x85,0x4f,0xa8,' +
      '0x68,0x6b,0x81,0xb2,0x71,0x64,0xda,0x8b,0xf8,0xeb,0x0f,0x4b,0x70,0x56,0x9d,0x35,' +
      '0x1e,0x24,0x0e,0x5e,0x63,0x58,0xd1,0xa2,0x25,0x22,0x7c,0x3b,0x01,0x21,0x78,0x87,' +
      '0xd4,0x00,0x46,0x57,0x9f,0xd3,0x27,0x52,0x4c,0x36,0x02,0xe7,0xa0,0xc4,0xc8,0x9e,' +
      '0xea,0xbf,0x8a,0xd2,0x40,0xc7,0x38,0xb5,0xa3,0xf7,0xf2,0xce,0xf9,0x61,0x15,0xa1,' +
      '0xe0,0xae,0x5d,0xa4,0x9b,0x34,0x1a,0x55,0xad,0x93,0x32,0x30,0xf5,0x8c,0xb1,0xe3,' +
      '0x1d,0xf6,0xe2,0x2e,0x82,0x66,0xca,0x60,0xc0,0x29,0x23,0xab,0x0d,0x53,0x4e,0x6f,' +
      '0xd5,0xdb,0x37,0x45,0xde,0xfd,0x8e,0x2f,0x03,0xff,0x6a,0x72,0x6d,0x6c,0x5b,0x51,' +
      '0x8d,0x1b,0xaf,0x92,0xbb,0xdd,0xbc,0x7f,0x11,0xd9,0x5c,0x41,0x1f,0x10,0x5a,0xd8,' +
      '0x0a,0xc1,0x31,0x88,0xa5,0xcd,0x7b,0xbd,0x2d,0x74,0xd0,0x12,0xb8,0xe5,0xb4,0xb0,' +
      '0x89,0x69,0x97,0x4a,0x0c,0x96,0x77,0x7e,0x65,0xb9,0xf1,0x09,0xc5,0x6e,0xc6,0x84,' +
      '0x18,0xf0,0x7d,0xec,0x3a,0xdc,0x4d,0x20,0x79,0xee,0x5f,0x3e,0xd7,0xcb,0x39,0x48]',
    '    def rotl(x, k):',
    '        return ((x << k) | (x >> (32 - k))) & 0xFFFFFFFF',
    '    def L(b):',
    '        return b ^ rotl(b, 2) ^ rotl(b, 10) ^ rotl(b, 18) ^ rotl(b, 24)',
    '    def Lp(b):',
    '        return b ^ rotl(b, 13) ^ rotl(b, 23)',
    '    def tau(a):',
    '        return ((sb[(a >> 24) & 0xFF] << 24) | (sb[(a >> 16) & 0xFF] << 16) | (sb[(a >> 8) & 0xFF] << 8) | sb[a & 0xFF]) & 0xFFFFFFFF',
    '    def T(x):',
    '        return L(tau(x))',
    '    def Tp(x):',
    '        return Lp(tau(x))',
    '    FK = [0xa3b1bac6, 0x56aa3350, 0x677d9197, 0xb27022dc]',
    '    CK = [' +
      '0x00070e15,0x1c232a31,0x383f464d,0x545b6269,0x70777e85,0x8c939aa1,0xa8afb6bd,0xc4cbd2d9,' +
      '0xe0e7eef5,0xfc030a11,0x181f262d,0x343b4249,0x50575e65,0x6c737a81,0x888f969d,0xa4abb2b9,' +
      '0xc0c7ced5,0xdce3eaf1,0xf8ff060d,0x141b2229,0x30373e45,0x4c535a61,0x686f767d,0x848b9299,' +
      '0xa0a7aeb5,0xbcc3cad1,0xd8dfe6ed,0xf4fb0209,0x10171e25,0x2c333a41,0x484f565d,0x646b7279]',
    '    K = [((key[4*i] << 24) | (key[4*i+1] << 16) | (key[4*i+2] << 8) | key[4*i+3]) & 0xFFFFFFFF for i in range(4)]',
    '    K = [K[0] ^ FK[0], K[1] ^ FK[1], K[2] ^ FK[2], K[3] ^ FK[3]]',
    '    rk = []',
    '    for r in range(32):',
    '        t = (K[r+1] ^ K[r+2] ^ K[r+3] ^ CK[r]) & 0xFFFFFFFF',
    '        K.append((K[r] ^ Tp(t)) & 0xFFFFFFFF)',
    '        rk.append(K[r+4])',
    '    x = [((block[4*i] << 24) | (block[4*i+1] << 16) | (block[4*i+2] << 8) | block[4*i+3]) & 0xFFFFFFFF for i in range(4)]',
    '    for r in range(32):',
    '        nxt = (x[0] ^ T((x[1] ^ x[2] ^ x[3] ^ rk[r]) & 0xFFFFFFFF)) & 0xFFFFFFFF',
    '        x = [x[1], x[2], x[3], nxt]',
    '    out = []',
    '    for i in range(4):',
    '        w = x[3-i]',
    '        out.extend([(w >> 24) & 0xFF, (w >> 16) & 0xFF, (w >> 8) & 0xFF, w & 0xFF])',
    '    return bytes(out)',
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
  const sm4 = registerSm4Encrypt();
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
