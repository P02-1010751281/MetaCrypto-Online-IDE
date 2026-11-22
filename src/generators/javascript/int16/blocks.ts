/**
 * 16 位字节序加载 / 存储的 JavaScript 生成器。
 *
 * 16 位值在 JS 里就是 Number，归一靠 `& 0xFFFF`（与 32 位族的 `>>> 0` 同一口径）：
 * 读出的值先按 `& 0xFF` 逐字节拼，再取低 16 位；写入前先 `Number(value) >>> 0` 去掉
 * 小数与负数，再 `& 0xFFFF` 取低 16 位，让经无类型变量槽混进来的 BigInt/字符串也走同一条路径。
 *
 * 越界不建模：读越界得 `NaN & 0xFF` → 0，写越界会加长数组，与既有列表块一致。
 */

import type { Block } from 'blockly/core';
import { Order, javascriptGenerator } from 'blockly/javascript';

/** 读 2 个字节拼成 16 位无符号整数。 */
function loadHelper(order: string): string {
  const placeholder = javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_;
  if (order === 'LE') {
    return javascriptGenerator.provideFunction_('crypto_load_u16_le', [
      'function ' + placeholder + '(data, offset) {',
      '  var value = 0;',
      '  for (var index = 0; index < 2; index += 1) {',
      '    value = (value | ((data[offset + index] & 0xFF) << (8 * index))) & 0xFFFF;',
      '  }',
      '  return value;',
      '}',
      '',
    ]);
  }
  return javascriptGenerator.provideFunction_('crypto_load_u16_be', [
    'function ' + placeholder + '(data, offset) {',
    '  var value = 0;',
    '  for (var index = 0; index < 2; index += 1) {',
      '    value = (((value << 8) | (data[offset + index] & 0xFF)) & 0xFFFF);',
    '  }',
    '  return value;',
    '}',
    '',
  ]);
}

/** 把 16 位值拆成 2 个字节原位写回；先归一到 `[0, 2^16)` 再取各字节。 */
function storeHelper(order: string): string {
  const placeholder = javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_;
  if (order === 'LE') {
    return javascriptGenerator.provideFunction_('crypto_store_u16_le', [
      'function ' + placeholder + '(value, data, offset) {',
      '  var current = (Number(value) >>> 0) & 0xFFFF;',
      '  for (var index = 0; index < 2; index += 1) {',
      '    data[offset + index] = (current >>> (8 * index)) & 0xFF;',
      '  }',
      '}',
      '',
    ]);
  }
  return javascriptGenerator.provideFunction_('crypto_store_u16_be', [
    'function ' + placeholder + '(value, data, offset) {',
    '  var current = (Number(value) >>> 0) & 0xFFFF;',
    '  for (var index = 0; index < 2; index += 1) {',
    '    data[offset + index] = (current >>> (8 * (1 - index))) & 0xFF;',
    '  }',
    '}',
    '',
  ]);
}

function orderOf(block: Block): string {
  return String(block.getFieldValue('ORDER') || 'BE') === 'LE' ? 'LE' : 'BE';
}

javascriptGenerator.forBlock['u16_load'] = function (block: Block): [string, number] {
  const bytes = javascriptGenerator.valueToCode(block, 'BYTES', Order.NONE) || '[]';
  const offset = javascriptGenerator.valueToCode(block, 'OFFSET', Order.NONE) || '0';
  return [`${loadHelper(orderOf(block))}(${bytes}, ${offset})`, Order.ATOMIC];
};

javascriptGenerator.forBlock['u16_store'] = function (block: Block): string {
  const bytes = javascriptGenerator.valueToCode(block, 'BYTES', Order.NONE) || '[]';
  const offset = javascriptGenerator.valueToCode(block, 'OFFSET', Order.NONE) || '0';
  const value = javascriptGenerator.valueToCode(block, 'VALUE', Order.NONE) || '0';
  return `${storeHelper(orderOf(block))}(${value}, ${bytes}, ${offset});\n`;
};
