/**
 * 32 位字节序加载 / 存储的 Python 生成器。
 *
 * 32 位值在 Python 里是任意精度 int，「32 位」靠掩码表达：读出的值 `& 0xFFFFFFFF`、
 * 写入前先 `value & 0xFFFFFFFF`（与 32 位族其余块同一口径）。越界不建模——越界读会在
 * 下标处抛 IndexError，写入会加长列表，与既有列表块一致。
 */

import type { Block } from 'blockly/core';
import { Order, pythonGenerator } from 'blockly/python';

import { uint32Expression } from '../bit/uint32';

const U32_MASK = '0xFFFFFFFF';

/** 读 4 个字节拼成 32 位无符号整数；元素先 `& 0xFF`，避免列表里混进更宽的值。 */
function loadHelper(order: string): string {
  if (order === 'LE') {
    return pythonGenerator.provideFunction_('crypto_load_u32_le', [
      'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(data, offset):',
      '    value = 0',
      '    for index in range(4):',
      '        value |= (data[offset + index] & 0xFF) << (8 * index)',
      `    return value & ${U32_MASK}`,
      '',
    ]);
  }
  return pythonGenerator.provideFunction_('crypto_load_u32_be', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(data, offset):',
    '    value = 0',
    '    for index in range(4):',
    '        value = ((value << 8) | (data[offset + index] & 0xFF)) & 0xFFFFFFFF',
    '    return value',
    '',
  ]);
}

/** 把 32 位值拆成 4 个字节原位写回；先归一到 `[0, 2^32)` 再取各字节。 */
function storeHelper(order: string): string {
  if (order === 'LE') {
    return pythonGenerator.provideFunction_('crypto_store_u32_le', [
      'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value, data, offset):',
      `    current = value & ${U32_MASK}`,
      '    for index in range(4):',
      '        data[offset + index] = (current >> (8 * index)) & 0xFF',
      '',
    ]);
  }
  return pythonGenerator.provideFunction_('crypto_store_u32_be', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value, data, offset):',
    `    current = value & ${U32_MASK}`,
    '    for index in range(4):',
    '        data[offset + index] = (current >> (8 * (3 - index))) & 0xFF',
    '',
  ]);
}

function orderOf(block: Block): string {
  return String(block.getFieldValue('ORDER') || 'BE') === 'LE' ? 'LE' : 'BE';
}

pythonGenerator.forBlock['u32_load'] = function (block: Block): [string, number] {
  const bytes = pythonGenerator.valueToCode(block, 'BYTES', Order.NONE) || '[]';
  const offset = uint32Expression(pythonGenerator.valueToCode(block, 'OFFSET', Order.NONE) || '0');
  return [`${loadHelper(orderOf(block))}(${bytes}, ${offset})`, Order.ATOMIC];
};

pythonGenerator.forBlock['u32_store'] = function (block: Block): string {
  const bytes = pythonGenerator.valueToCode(block, 'BYTES', Order.NONE) || '[]';
  const offset = uint32Expression(pythonGenerator.valueToCode(block, 'OFFSET', Order.NONE) || '0');
  const value = uint32Expression(pythonGenerator.valueToCode(block, 'VALUE', Order.NONE) || '0');
  return `${storeHelper(orderOf(block))}(${value}, ${bytes}, ${offset})\n`;
};
