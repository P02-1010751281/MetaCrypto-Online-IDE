/**
 * AES 原子块 Python 代码生成器
 * FIPS 197
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';
import { registerAesSbox } from './sbox-table';

pythonGenerator.forBlock['aes_sub_bytes'] = function (block: Block): [string, number] {
  const state = pythonGenerator.valueToCode(block, 'STATE', Order.ATOMIC) || '[]';
  const sboxName = registerAesSbox();
  const fn = pythonGenerator.provideFunction_('aes_sub_bytes', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(s):',
    '    sbox = ' + sboxName + '()',
    '    for i in range(16):',
    '        s[i] = sbox[s[i]]',
    '    return s',
  ]);
  return [fn + '(' + state + ')', Order.ATOMIC];
};

pythonGenerator.forBlock['aes_shift_rows'] = function (block: Block): [string, number] {
  const state = pythonGenerator.valueToCode(block, 'STATE', Order.ATOMIC) || '[]';
  const fn = pythonGenerator.provideFunction_('aes_shift_rows', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(s):',
    '    t = list(s)',
    '    # Row 0: no shift',
    '    # Row 1: shift left 1',
    '    s[1]=t[5]; s[5]=t[9]; s[9]=t[13]; s[13]=t[1]',
    '    # Row 2: shift left 2',
    '    s[2]=t[10]; s[6]=t[14]; s[10]=t[2]; s[14]=t[6]',
    '    # Row 3: shift left 3',
    '    s[3]=t[15]; s[7]=t[3]; s[11]=t[7]; s[15]=t[11]',
    '    return s',
  ]);
  return [fn + '(' + state + ')', Order.ATOMIC];
};

pythonGenerator.forBlock['aes_mix_columns'] = function (block: Block): [string, number] {
  const state = pythonGenerator.valueToCode(block, 'STATE', Order.ATOMIC) || '[]';
  const fn = pythonGenerator.provideFunction_('aes_mix_columns', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(s):',
    '    def xtime(x):',
    '        return ((x << 1) ^ (((x >> 7) & 1) * 0x1b)) & 0xFF',
    '    def mix(c):',
    '        t = list(c)',
    '        c[0] = xtime(t[0]^t[1]) ^ t[1] ^ t[2] ^ t[3]',
    '        c[1] = xtime(t[1]^t[2]) ^ t[2] ^ t[3] ^ t[0]',
    '        c[2] = xtime(t[2]^t[3]) ^ t[3] ^ t[0] ^ t[1]',
    '        c[3] = xtime(t[3]^t[0]) ^ t[0] ^ t[1] ^ t[2]',
    '    for c in range(4):',
    '        i = 4 * c',
    '        col = [s[i], s[i+1], s[i+2], s[i+3]]',
    '        mix(col)',
    '        s[i]=col[0]; s[i+1]=col[1]; s[i+2]=col[2]; s[i+3]=col[3]',
    '    return s',
  ]);
  return [fn + '(' + state + ')', Order.ATOMIC];
};

pythonGenerator.forBlock['aes_add_round_key'] = function (block: Block): [string, number] {
  const state = pythonGenerator.valueToCode(block, 'STATE', Order.ATOMIC) || '[]';
  const rk = pythonGenerator.valueToCode(block, 'ROUND_KEY', Order.ATOMIC) || '[]';
  const fn = pythonGenerator.provideFunction_('aes_add_round_key', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(s, rk):',
    '    for i in range(16):',
    '        s[i] ^= rk[i]',
    '    return s',
  ]);
  return [fn + '(' + state + ', ' + rk + ')', Order.ATOMIC];
};
