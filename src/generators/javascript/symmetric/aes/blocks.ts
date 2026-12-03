/**
 * AES 原子块 JavaScript 代码生成器
 * FIPS 197
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';
import { registerAesSbox } from './sbox-table';

javascriptGenerator.forBlock['aes_sub_bytes'] = function (block: Block): [string, number] {
  const state = javascriptGenerator.valueToCode(block, 'STATE', Order.ATOMIC) || '[]';
  const sboxName = registerAesSbox();
  const fn = javascriptGenerator.provideFunction_('aesSubBytes', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(s) {',
    '  for (var i = 0; i < 16; i++) s[i] = ' + sboxName + '[s[i]];',
    '  return s;',
    '}',
  ]);
  return [fn + '(' + state + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['aes_shift_rows'] = function (block: Block): [string, number] {
  const state = javascriptGenerator.valueToCode(block, 'STATE', Order.ATOMIC) || '[]';
  const fn = javascriptGenerator.provideFunction_('aesShiftRows', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(s) {',
    '  var t = s.slice();',
    '  // Row 0: no shift',
    '  // Row 1: shift left 1',
    '  s[1]=t[5]; s[5]=t[9]; s[9]=t[13]; s[13]=t[1];',
    '  // Row 2: shift left 2',
    '  s[2]=t[10]; s[6]=t[14]; s[10]=t[2]; s[14]=t[6];',
    '  // Row 3: shift left 3',
    '  s[3]=t[15]; s[7]=t[3]; s[11]=t[7]; s[15]=t[11];',
    '  return s;',
    '}',
  ]);
  return [fn + '(' + state + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['aes_mix_columns'] = function (block: Block): [string, number] {
  const state = javascriptGenerator.valueToCode(block, 'STATE', Order.ATOMIC) || '[]';
  const fn = javascriptGenerator.provideFunction_('aesMixColumns', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(s) {',
    '  function xtime(x) { return ((x << 1) ^ (((x >> 7) & 1) * 0x1b)) & 0xFF; }',
    '  function mix(c) {',
    '    var t = c.slice();',
    '    c[0] = xtime(t[0]^t[1]) ^ t[1] ^ t[2] ^ t[3];',
    '    c[1] = xtime(t[1]^t[2]) ^ t[2] ^ t[3] ^ t[0];',
    '    c[2] = xtime(t[2]^t[3]) ^ t[3] ^ t[0] ^ t[1];',
    '    c[3] = xtime(t[3]^t[0]) ^ t[0] ^ t[1] ^ t[2];',
    '  }',
    '  for (var c = 0; c < 4; c++) {',
    '    var i = 4 * c;',
    '    var col = [s[i], s[i+1], s[i+2], s[i+3]];',
    '    mix(col);',
    '    s[i]=col[0]; s[i+1]=col[1]; s[i+2]=col[2]; s[i+3]=col[3];',
    '  }',
    '  return s;',
    '}',
  ]);
  return [fn + '(' + state + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['aes_add_round_key'] = function (block: Block): [string, number] {
  const state = javascriptGenerator.valueToCode(block, 'STATE', Order.ATOMIC) || '[]';
  const rk = javascriptGenerator.valueToCode(block, 'ROUND_KEY', Order.ATOMIC) || '[]';
  const fn = javascriptGenerator.provideFunction_('aesAddRoundKey', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(s, rk) {',
    '  for (var i = 0; i < 16; i++) s[i] ^= rk[i];',
    '  return s;',
    '}',
  ]);
  return [fn + '(' + state + ', ' + rk + ')', Order.ATOMIC];
};
