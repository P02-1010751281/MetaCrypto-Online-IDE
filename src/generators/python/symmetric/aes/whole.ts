/**
 * AES 整块基元 Python 生成器（密钥扩展 / 单分组加密 / 单分组解密）
 *
 * 加密与解密复用 `modes/helpers` 里已经过 Demo 回归的 aes_encrypt_block /
 * aes_decrypt_block；密钥扩展在本文件独立实现，用 FIPS 197 附录 A.1 公布的
 * w[0..43] 逐字固定。
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';
import {
  registerAesDecryptBlock,
  registerAesEncryptBlock,
} from '../modes/helpers';
import { registerAesSbox } from './sbox-table';

/** 把块输入归一成定长字节数组；非整数、越界、长度不符一律报错。 */
export function registerAesWholeInputPy(): string {
  return pythonGenerator.provideFunction_('aes_whole_input', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value, length, label):',
    '    if isinstance(value, str): value = list(value.encode("utf-8"))',
    '    elif isinstance(value, (bytes, bytearray)): value = list(value)',
    '    if not isinstance(value, list): raise TypeError(label + " must be a byte array of integers from 0 to 255")',
    '    if len(value) != length: raise ValueError(label + " must contain exactly " + str(length) + " bytes, got " + str(len(value)))',
    '    for b in value:',
    '        # 与 sm4_whole 及 JS 侧同口径：整值浮点归一，拒绝布尔、分数与越界。',
    '        if type(b) not in (int, float) or int(b) != b or b < 0 or b > 255: raise TypeError(label + " must be a byte array of integers from 0 to 255")',
    '    return [int(b) for b in value]',
  ]);
}

/** AES-128 密钥扩展：16 字节 key → 176 字节 w（FIPS 197 §5.2 Algorithm 2）。 */
export function registerAesKeyExpandPy(): string {
  const inputName = registerAesWholeInputPy();
  return pythonGenerator.provideFunction_('aes_key_expand', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(key):',
    '    key = ' + inputName + '(key, 16, "AES key")',
    '    SBOX = ' + registerAesSbox() + '()',
    '    RCON = [0x01,0x02,0x04,0x08,0x10,0x20,0x40,0x80,0x1b,0x36]',
    '    def xtime(x):',
    '        return ((x << 1) ^ (((x >> 7) & 1) * 0x1b)) & 0xFF',
    '    w = list(key)',
    '    for i in range(4, 44):',
    '        t = w[(i-1)*4:(i-1)*4+4]',
    '        if i % 4 == 0:',
    '            t = t[1:] + t[:1]',
    '            t = [SBOX[b] for b in t]',
    '            t[0] ^= RCON[(i // 4) - 1]',
    '        for j in range(4):',
    '            w.append(w[(i-4)*4 + j] ^ t[j])',
    '    return w',
  ]);
}

pythonGenerator.forBlock['aes_key_expand'] = function (block: Block): [string, Order] {
  const key = pythonGenerator.valueToCode(block, 'KEY', Order.ATOMIC) || '[]';
  const fn = registerAesKeyExpandPy();
  return ['bytes(' + fn + '(' + key + '))', Order.ATOMIC];
};

pythonGenerator.forBlock['aes_encrypt_block'] = function (block: Block): [string, Order] {
  const state = pythonGenerator.valueToCode(block, 'STATE', Order.ATOMIC) || '[]';
  const key = pythonGenerator.valueToCode(block, 'KEY', Order.ATOMIC) || '[]';
  const inputName = registerAesWholeInputPy();
  const fn = registerAesEncryptBlock();
  return [
    'bytes(' + fn + '(' + inputName + '(' + state + ', 16, "AES state"), ' + inputName + '(' + key + ', 16, "AES key")))',
    Order.ATOMIC,
  ];
};

pythonGenerator.forBlock['aes_decrypt_block'] = function (block: Block): [string, Order] {
  const state = pythonGenerator.valueToCode(block, 'STATE', Order.ATOMIC) || '[]';
  const key = pythonGenerator.valueToCode(block, 'KEY', Order.ATOMIC) || '[]';
  const inputName = registerAesWholeInputPy();
  const fn = registerAesDecryptBlock();
  return [
    'bytes(' + fn + '(' + inputName + '(' + state + ', 16, "AES state"), ' + inputName + '(' + key + ', 16, "AES key")))',
    Order.ATOMIC,
  ];
};
