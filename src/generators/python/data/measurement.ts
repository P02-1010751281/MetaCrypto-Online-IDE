import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';

pythonGenerator.forBlock['data_bit_length'] = function(block: Block): [string, number] {
  const x = pythonGenerator.valueToCode(block, 'X', Order.ATOMIC) || '0';
  const code = `(lambda value: len(value.encode('utf-8')) * 8 if isinstance(value, str) else len(value) * 8 if isinstance(value, (bytes, list)) else 32 if isinstance(value, (int, float)) and not isinstance(value, bool) else 0)(${x})`;
  return [code, Order.ATOMIC];
};

pythonGenerator.forBlock['data_byte_length'] = function(block: Block): [string, number] {
  const x = pythonGenerator.valueToCode(block, 'X', Order.ATOMIC) || '0';
  const code = `(lambda value: len(value.encode('utf-8')) if isinstance(value, str) else len(value) if isinstance(value, (bytes, list)) else 4 if isinstance(value, (int, float)) and not isinstance(value, bool) else 0)(${x})`;
  return [code, Order.ATOMIC];
};

function registerBlockCount(): string {
  return pythonGenerator.provideFunction_('crypto_block_count', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value, size):',
    '    if not isinstance(value, (bytes, bytearray, list, tuple)):',
    '        raise TypeError("Block Count expects a byte sequence")',
    '    if isinstance(size, bool) or not isinstance(size, (int, float)) or size != int(size) or size <= 0:',
    '        raise ValueError("block size must be a positive integer")',
    '    return -(-len(value) // int(size))',
    '',
  ]);
}

/** `data_block_count`：⌈len(X)/SIZE⌉，与 JS 侧同口径（空输入得 0）。 */
pythonGenerator.forBlock['data_block_count'] = function(block: Block): [string, number] {
  const x = pythonGenerator.valueToCode(block, 'X', Order.ATOMIC) || 'b""';
  const size = pythonGenerator.valueToCode(block, 'SIZE', Order.ATOMIC) || '0';
  const count = registerBlockCount();
  return [`${count}(${x}, ${size})`, Order.ATOMIC];
};
