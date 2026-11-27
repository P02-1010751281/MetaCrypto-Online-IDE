import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';
import { requireVariableName } from '@cc/generators/assignment-target';

function registerConvertToInt(): string {
  return javascriptGenerator.provideFunction_('cryptoConvertToInt', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value) {',
    '  var number, integer;',
    '  if (value instanceof ArrayBuffer) value = new Uint8Array(value);',
    '  if (value instanceof Uint8Array) {',
    '    integer = 0n;',
    '    for (var i = 0; i < value.length; i++) integer = (integer << 8n) | BigInt(value[i]);',
    '    if (integer > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError("integer exceeds JavaScript safe range");',
    '    return Number(integer);',
    '  }',
    '  if (typeof value === "string") {',
    '    var hex = value.trim(), negative = hex.charAt(0) === "-";',
    '    if (negative || hex.charAt(0) === "+") hex = hex.slice(1);',
    '    hex = hex.replace(/^0x/i, "");',
    '    if (!/^[0-9a-f]+$/i.test(hex)) throw new TypeError("string must contain hexadecimal digits");',
    '    integer = BigInt("0x" + hex) * (negative ? -1n : 1n);',
    '    if (integer > BigInt(Number.MAX_SAFE_INTEGER) || integer < -BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError("integer exceeds JavaScript safe range");',
    '    return Number(integer);',
    '  }',
    '  if (typeof value === "number") {',
    '    if (!Number.isFinite(value)) throw new TypeError("value must be finite");',
    '    number = Math.trunc(value);',
    '  } else if (typeof value === "bigint") {',
    '    if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < -BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError("integer exceeds JavaScript safe range");',
    '    return Number(value);',
    '  } else {',
    '    throw new TypeError("value must be bytes, a hexadecimal string, or a number");',
    '  }',
    '  if (!Number.isSafeInteger(number)) throw new RangeError("integer exceeds JavaScript safe range");',
    '  return number;',
    '}',
  ]);
}

javascriptGenerator.forBlock['data_convert_to_int'] = function(block: Block): string {
  const variable = requireVariableName(javascriptGenerator.valueToCode(block, 'VAR', Order.ATOMIC), 'javascript', block.type, 'VAR');
  const convert = registerConvertToInt();
  return `${variable} = ${convert}(${variable});\n`;
};

javascriptGenerator.forBlock['data_convert_bits_to_bytes'] = function(block: Block): string {
  const bytes = requireVariableName(javascriptGenerator.valueToCode(block, 'BYTES', Order.ATOMIC), 'javascript', block.type, 'BYTES');
  const bits = javascriptGenerator.valueToCode(block, 'BITS', Order.ATOMIC) || 'bits';
  const convert = javascriptGenerator.provideFunction_('cryptoBitsToBytes', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(bits) {',
    '  var value = String(bits);',
    '  if (!/^[01]*$/.test(value)) throw new TypeError("bit string may contain only 0 and 1");',
    '  var output = new Uint8Array(Math.ceil(value.length / 8));',
    '  for (var i = 0; i < output.length; i++) output[i] = parseInt(value.slice(i * 8, (i + 1) * 8).padStart(8, "0"), 2);',
    '  return output;',
    '}',
  ]);
  return `${bytes} = ${convert}(${bits});\n`;
};

javascriptGenerator.forBlock['data_convert_bytes_to_bits'] = function(block: Block): string {
  const bits = requireVariableName(javascriptGenerator.valueToCode(block, 'BITS', Order.ATOMIC), 'javascript', block.type, 'BITS');
  const bytes = javascriptGenerator.valueToCode(block, 'BYTES', Order.ATOMIC) || 'bytes';
  const convert = javascriptGenerator.provideFunction_('cryptoBytesToBits', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value) {',
    '  var bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : value;',
    '  if (!(bytes instanceof Uint8Array) && !Array.isArray(bytes)) throw new TypeError("value must be a byte sequence");',
    '  return Array.from(bytes, function(byte) {',
    '    if (!Number.isInteger(byte) || byte < 0 || byte > 255) throw new RangeError("byte must be an integer from 0 to 255");',
    '    return byte.toString(2).padStart(8, "0");',
    '  }).join("");',
    '}',
  ]);
  return `${bits} = ${convert}(${bytes});\n`;
};

function registerBytesToIntList(): string {
  return javascriptGenerator.provideFunction_('cryptoBytesToIntList', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value) {',
    '  var bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : value;',
    '  if (!(bytes instanceof Uint8Array) && !Array.isArray(bytes)) throw new TypeError("value must be a byte sequence");',
    '  return Array.from(bytes, function(byte) {',
    '    if (!Number.isInteger(byte) || byte < 0 || byte > 255) throw new RangeError("byte must be an integer from 0 to 255");',
    '    return byte;',
    '  });',
    '}',
  ]);
}

/**
 * `data_bytes_to_int_list`：显式 Bytes → IntList。
 *
 * 与 `data_convert_bytes_to_bits` 共用同一套入口校验（ArrayBuffer / Uint8Array / 数组，
 * 逐元素 0..255），区别只在输出是整数列表而不是比特串。校验必须发生在生成代码里：
 * 单测里能过、用户手里传个字符串就静默截断，是这条线反复否掉的形态。
 */
javascriptGenerator.forBlock['data_bytes_to_int_list'] = function(block: Block): [string, Order] {
  const input = javascriptGenerator.valueToCode(block, 'BYTES', Order.ATOMIC) || '[]';
  const convert = registerBytesToIntList();
  return [`${convert}(${input})`, Order.FUNCTION_CALL];
};

function registerIntListToBytes(): string {
  return javascriptGenerator.provideFunction_('cryptoIntListToBytes', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value) {',
    '  if (value instanceof ArrayBuffer) value = new Uint8Array(value);',
    '  if (!Array.isArray(value) && !(value instanceof Uint8Array)) throw new TypeError("value must be a list of byte values");',
    '  var output = new Uint8Array(value.length);',
    '  for (var i = 0; i < value.length; i++) {',
    '    var byte = value[i];',
    '    if (typeof byte === "boolean" || !Number.isInteger(byte) || byte < 0 || byte > 255) throw new RangeError("each element must be an integer from 0 to 255");',
    '    output[i] = byte;',
    '  }',
    '  return output;',
    '}',
  ]);
}

/**
 * `data_int_list_to_bytes`：显式 IntList → Bytes（`data_bytes_to_int_list` 的反向）。
 *
 * 只接受逐元素的 0..255 整数：与 `pq_byte_encode`（固定 256 系数、d 位打包）和
 * `hash_state_to_bytes`（32/64 位字串接）不同，这里不做任何打包与字宽解释。
 */
javascriptGenerator.forBlock['data_int_list_to_bytes'] = function(block: Block): [string, Order] {
  const input = javascriptGenerator.valueToCode(block, 'INT_LIST', Order.ATOMIC) || '[]';
  const convert = registerIntListToBytes();
  return [`${convert}(${input})`, Order.FUNCTION_CALL];
};

/**
 * `data_int_list_to_words32`：显式 IntList → Words32。
 *
 * 与 Python 侧同口径：长度必须为 8；每个元素为整数，约到 mod 2^32 的规范代表元。
 * JS 侧用 `x >>> 0`（ToUint32）实现约减，对负值同样按补码回绕，与 Python 的
 * `x & 0xFFFFFFFF` 结果一致。
 */
function registerIntListToWords32(): string {
  return javascriptGenerator.provideFunction_('crypto_int_list_to_words32', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value) {',
    '  if (!Array.isArray(value)) throw new TypeError("Words32 expects an array of 8 unsigned 32-bit words");',
    '  if (value.length !== 8) throw new RangeError("Words32 must contain exactly 8 words, got " + value.length);',
    '  var out = new Array(8);',
    '  for (var i = 0; i < 8; i++) {',
    '    var word = value[i];',
    '    if (!Number.isSafeInteger(word)) throw new TypeError("Words32 elements must be integers, got " + word);',
    '    out[i] = word >>> 0;',
    '  }',
    '  return out;',
    '}',
  ]);
}

/** `data_int_list_to_words32`：显式 IntList → Words32，约减语义与 Python / C 侧一致。 */
javascriptGenerator.forBlock['data_int_list_to_words32'] = function(block: Block): [string, Order] {
  const input = javascriptGenerator.valueToCode(block, 'INT_LIST', Order.ATOMIC) || '[]';
  const convert = registerIntListToWords32();
  return [`${convert}(${input})`, Order.FUNCTION_CALL];
};
