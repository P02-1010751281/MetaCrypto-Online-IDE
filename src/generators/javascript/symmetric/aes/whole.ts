/**
 * AES 整块基元 JS 生成器（密钥扩展 / 单分组加密 / 单分组解密）
 *
 * 加密与解密复用 `modes/helpers` 里已经过 63 个 Demo 回归的 aesEncryptBlock /
 * aesDecryptBlock；密钥扩展在本文件独立实现，用 FIPS 197 附录 A.1 公布的
 * w[0..43] 逐字固定，避免与加密路径共用一份实现而无法交叉验证。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';
import {
  registerAesDecryptBlock,
  registerAesEncryptBlock,
} from '../modes/helpers';
import { registerAesSbox } from './sbox-table';

/** 把块输入归一成定长字节数组；非整数、越界、长度不符一律报错。 */
export function registerAesWholeInput(): string {
  return javascriptGenerator.provideFunction_('aesWholeInput', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value, len, label) {',
    '  if (typeof value === "string") value = Array.from(new TextEncoder().encode(value));',
    '  if (value instanceof Uint8Array) value = Array.from(value);',
    '  if (!Array.isArray(value)) throw new TypeError(label + " must be a byte array of integers from 0 to 255");',
    '  if (value.length !== len) throw new RangeError(label + " must contain exactly " + len + " bytes, got " + value.length);',
    '  for (var i = 0; i < len; i++) {',
    '    var b = value[i];',
    '    if (typeof b !== "number" || !Number.isInteger(b) || b < 0 || b > 255) throw new TypeError(label + " must be a byte array of integers from 0 to 255");',
    '  }',
    '  return Array.from(value);',
    '}',
  ]);
}

/** AES-128 密钥扩展：16 字节 key → 176 字节 w（FIPS 197 §5.2 Algorithm 2）。 */
export function registerAesKeyExpand(): string {
  const inputName = registerAesWholeInput();
  return javascriptGenerator.provideFunction_('aesKeyExpand', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(key) {',
    '  key = ' + inputName + '(key, 16, "AES key");',
    '  var sbox = ' + registerAesSbox() + ';',
    '  function xtime(x) { return ((x << 1) ^ (((x >> 7) & 1) * 0x1b)) & 0xFF; }',
    '  var w = key.slice();',
    '  var rcon = 1;',
    '  for (var i = 4; i < 44; i++) {',
    '    var t = [w[(i-1)*4], w[(i-1)*4+1], w[(i-1)*4+2], w[(i-1)*4+3]];',
    '    if (i % 4 === 0) {',
    '      t = [t[1], t[2], t[3], t[0]];',
    '      t = t.map(function (b) { return sbox[b]; });',
    '      t[0] ^= rcon;',
    '      rcon = xtime(rcon);',
    '    }',
    '    for (var j = 0; j < 4; j++) w[i*4+j] = w[(i-4)*4+j] ^ t[j];',
    '  }',
    '  return w;',
    '}',
  ]);
}

javascriptGenerator.forBlock['aes_key_expand'] = function (
  block: Block,
): [string, Order] {
  const key = javascriptGenerator.valueToCode(block, 'KEY', Order.ATOMIC) || '[]';
  const fn = registerAesKeyExpand();
  return ['Uint8Array.from(' + fn + '(' + key + '))', Order.ATOMIC];
};

javascriptGenerator.forBlock['aes_encrypt_block'] = function (
  block: Block,
): [string, Order] {
  const state = javascriptGenerator.valueToCode(block, 'STATE', Order.ATOMIC) || '[]';
  const key = javascriptGenerator.valueToCode(block, 'KEY', Order.ATOMIC) || '[]';
  const inputName = registerAesWholeInput();
  const fn = registerAesEncryptBlock();
  return [
    'Uint8Array.from(' + fn + '(' + inputName + '(' + state + ', 16, "AES state"), ' + inputName + '(' + key + ', 16, "AES key")))',
    Order.ATOMIC,
  ];
};

javascriptGenerator.forBlock['aes_decrypt_block'] = function (
  block: Block,
): [string, Order] {
  const state = javascriptGenerator.valueToCode(block, 'STATE', Order.ATOMIC) || '[]';
  const key = javascriptGenerator.valueToCode(block, 'KEY', Order.ATOMIC) || '[]';
  const inputName = registerAesWholeInput();
  const fn = registerAesDecryptBlock();
  return [
    'Uint8Array.from(' + fn + '(' + inputName + '(' + state + ', 16, "AES state"), ' + inputName + '(' + key + ', 16, "AES key")))',
    Order.ATOMIC,
  ];
};
