import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

function registerBytesXor(): string {
  return javascriptGenerator.provideFunction_('cryptoBytesXor', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(left, right) {',
    '  var a = left instanceof ArrayBuffer ? new Uint8Array(left) : left;',
    '  var b = right instanceof ArrayBuffer ? new Uint8Array(right) : right;',
    '  if (!a || !b || typeof a.length !== "number" || typeof b.length !== "number") throw new TypeError("both inputs must be byte sequences");',
    '  if (a.length !== b.length) throw new RangeError("both byte sequences must have the same length");',
    '  var output = new Uint8Array(a.length);',
    '  for (var i = 0; i < a.length; i++) {',
    '    var x = a[i], y = b[i];',
    '    if (typeof x === "boolean" || !Number.isInteger(x) || x < 0 || x > 255) throw new RangeError("each byte must be an integer from 0 to 255");',
    '    if (typeof y === "boolean" || !Number.isInteger(y) || y < 0 || y > 255) throw new RangeError("each byte must be an integer from 0 to 255");',
    '    output[i] = x ^ y;',
    '  }',
    '  return output;',
    '}',
  ]);
}

/**
 * `data_bytes_xor`：等长逐字节异或。
 *
 * 长度不等直接报错——CMAC 最后块掩码与 CCM 标签掩码都是等长的 16 字节异或，
 * 静默补零或按短的一侧截断会把错误藏进结果里。
 */
javascriptGenerator.forBlock['data_bytes_xor'] = function(block: Block): [string, Order] {
  const left = javascriptGenerator.valueToCode(block, 'A', Order.ATOMIC) || '[]';
  const right = javascriptGenerator.valueToCode(block, 'B', Order.ATOMIC) || '[]';
  const xor = registerBytesXor();
  return [`${xor}(${left}, ${right})`, Order.FUNCTION_CALL];
};
