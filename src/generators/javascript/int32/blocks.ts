/**
 * 32 位字节序加载 / 存储的 JavaScript 生成器。
 *
 * 32 位值在 JS 里就是 Number，归一靠 `>>> 0`（与 32 位族其余块同一口径）：`&`/`|`/`<<`
 * 本身按 32 位运算，高位为 1 时会得到负数，读出后 `>>> 0` 转回 `[0, 2^32)`；写入前先
 * `Number(value) >>> 0`，让经无类型变量槽混进来的 BigInt/字符串也走同一条 32 位路径。
 *
 * 越界不建模：读越界得 `NaN & 0xFF` → 0，写越界会加长数组，与既有列表块一致。
 */

import type { Block } from 'blockly/core';
import { Order, javascriptGenerator } from 'blockly/javascript';

/** 读 4 个字节拼成 32 位无符号整数。 */
function loadHelper(order: string): string {
  const placeholder = javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_;
  if (order === 'LE') {
    return javascriptGenerator.provideFunction_('crypto_load_u32_le', [
      'function ' + placeholder + '(data, offset) {',
      '  var value = 0;',
      '  for (var index = 0; index < 4; index += 1) {',
      '    value = (value | ((data[offset + index] & 0xFF) << (8 * index))) >>> 0;',
      '  }',
      '  return value;',
      '}',
      '',
    ]);
  }
  return javascriptGenerator.provideFunction_('crypto_load_u32_be', [
    'function ' + placeholder + '(data, offset) {',
    '  var value = 0;',
    '  for (var index = 0; index < 4; index += 1) {',
    '    value = (((value << 8) | (data[offset + index] & 0xFF)) >>> 0);',
    '  }',
    '  return value;',
    '}',
    '',
  ]);
}

/** 把 32 位值拆成 4 个字节原位写回；先归一到 `[0, 2^32)` 再取各字节。 */
function storeHelper(order: string): string {
  const placeholder = javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_;
  if (order === 'LE') {
    return javascriptGenerator.provideFunction_('crypto_store_u32_le', [
      'function ' + placeholder + '(value, data, offset) {',
      '  var current = Number(value) >>> 0;',
      '  for (var index = 0; index < 4; index += 1) {',
      '    data[offset + index] = (current >>> (8 * index)) & 0xFF;',
      '  }',
      '}',
      '',
    ]);
  }
  return javascriptGenerator.provideFunction_('crypto_store_u32_be', [
    'function ' + placeholder + '(value, data, offset) {',
    '  var current = Number(value) >>> 0;',
    '  for (var index = 0; index < 4; index += 1) {',
    '    data[offset + index] = (current >>> (8 * (3 - index))) & 0xFF;',
    '  }',
    '}',
    '',
  ]);
}

function orderOf(block: Block): string {
  return String(block.getFieldValue('ORDER') || 'BE') === 'LE' ? 'LE' : 'BE';
}

javascriptGenerator.forBlock['u32_load'] = function (block: Block): [string, number] {
  const bytes = javascriptGenerator.valueToCode(block, 'BYTES', Order.NONE) || '[]';
  const offset = javascriptGenerator.valueToCode(block, 'OFFSET', Order.NONE) || '0';
  return [`${loadHelper(orderOf(block))}(${bytes}, ${offset})`, Order.ATOMIC];
};

javascriptGenerator.forBlock['u32_store'] = function (block: Block): string {
  const bytes = javascriptGenerator.valueToCode(block, 'BYTES', Order.NONE) || '[]';
  const offset = javascriptGenerator.valueToCode(block, 'OFFSET', Order.NONE) || '0';
  const value = javascriptGenerator.valueToCode(block, 'VALUE', Order.NONE) || '0';
  return `${storeHelper(orderOf(block))}(${value}, ${bytes}, ${offset});\n`;
};
