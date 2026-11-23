import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';

function registerBytesXor(): string {
  return pythonGenerator.provideFunction_('crypto_bytes_xor', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(left, right):',
    '    for value in (left, right):',
    '        if not isinstance(value, (bytes, bytearray, list, tuple)): raise TypeError("both inputs must be byte sequences")',
    '    if len(left) != len(right): raise ValueError("both byte sequences must have the same length")',
    '    output = bytearray(len(left))',
    '    for index, (a, b) in enumerate(zip(left, right)):',
    '        for byte in (a, b):',
    '            if isinstance(byte, bool) or not isinstance(byte, (int, float)) or not 0 <= byte <= 255 or (isinstance(byte, float) and not byte.is_integer()):',
    '                raise ValueError("each byte must be an integer from 0 to 255")',
    '        output[index] = int(a) ^ int(b)',
    '    return bytes(output)',
    '',
  ]);
}

/** `data_bytes_xor`：等长逐字节异或，校验口径与 JS 侧一致。 */
pythonGenerator.forBlock['data_bytes_xor'] = function(block: Block): [string, Order] {
  const left = pythonGenerator.valueToCode(block, 'A', Order.ATOMIC) || 'b""';
  const right = pythonGenerator.valueToCode(block, 'B', Order.ATOMIC) || 'b""';
  const xor = registerBytesXor();
  return [`${xor}(${left}, ${right})`, Order.FUNCTION_CALL];
};
