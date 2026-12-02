import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

/**
 * 字节序列归一 + 校验：Uint8Array / ArrayBuffer / 数组都接受，元素必须是 0..255 的整数值。
 *
 * 拼接、子串、补零与异或共用这一份口径：`Uint8Array` 构造器会把越界值静默截断，
 * 所以必须先逐元素校验再写入结果。
 */
function registerBytesNormalize(): string {
  return javascriptGenerator.provideFunction_('cryptoBytesNormalize', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value, name) {',
    '  if (typeof value === "string") throw new TypeError(name + " must be a byte sequence");',
    '  var bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : value;',
    '  if (!bytes || typeof bytes.length !== "number") throw new TypeError(name + " must be a byte sequence");',
    '  var output = new Uint8Array(bytes.length);',
    '  for (var i = 0; i < bytes.length; i++) {',
    '    var element = bytes[i];',
    '    if (typeof element === "boolean" || !Number.isInteger(element) || element < 0 || element > 255) {',
    '      throw new RangeError(name + " elements must be integers from 0 to 255");',
    '    }',
    '    output[i] = element;',
    '  }',
    '  return output;',
    '}',
  ]);
}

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

function registerBytesConcat(): string {
  const normalize = registerBytesNormalize();
  return javascriptGenerator.provideFunction_('cryptoBytesConcat', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(left, right) {',
    `  var a = ${normalize}(left, "left");`,
    `  var b = ${normalize}(right, "right");`,
    '  var output = new Uint8Array(a.length + b.length);',
    '  output.set(a, 0);',
    '  output.set(b, a.length);',
    '  return output;',
    '}',
  ]);
}

function registerBytesSlice(): string {
  const normalize = registerBytesNormalize();
  return javascriptGenerator.provideFunction_('cryptoBytesSlice', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value, start, length) {',
    `  var bytes = ${normalize}(value, "value");`,
    '  if (!Number.isSafeInteger(start) || start < 0) throw new RangeError("start must be a non-negative safe integer");',
    '  if (!Number.isSafeInteger(length) || length < 0) throw new RangeError("length must be a non-negative safe integer");',
    '  if (start > bytes.length) return new Uint8Array(0);',
    '  var end = Math.min(bytes.length, start + length);',
    '  return bytes.slice(start, end);',
    '}',
  ]);
}

function registerBytesPad(): string {
  const normalize = registerBytesNormalize();
  return javascriptGenerator.provideFunction_('cryptoBytesPad', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value, size) {',
    `  var bytes = ${normalize}(value, "value");`,
    '  if (!Number.isSafeInteger(size) || size < 0) throw new RangeError("size must be a non-negative safe integer");',
    '  if (bytes.length > size) throw new RangeError("input is longer than the requested size; padding never truncates");',
    '  if (bytes.length === size) return bytes;',
    '  var output = new Uint8Array(size);',
    '  output.set(bytes, 0);',
    '  return output;',
    '}',
  ]);
}

function registerBytesIncrement(): string {
  const normalize = registerBytesNormalize();
  return javascriptGenerator.provideFunction_('cryptoBytesIncrement', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value) {',
    `  var bytes = ${normalize}(value, "value");`,
    '  if (bytes.length === 0) throw new RangeError("increment needs at least one byte");',
    '  var output = new Uint8Array(bytes.length);',
    '  output.set(bytes, 0);',
    '  for (var i = output.length - 1; i >= 0; i--) {',
    '    output[i] = (output[i] + 1) & 0xFF;',
    '    if (output[i] !== 0) return output;',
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

/** `data_bytes_concat`：A‖B，结果长度等于两段之和。 */
javascriptGenerator.forBlock['data_bytes_concat'] = function(block: Block): [string, Order] {
  const left = javascriptGenerator.valueToCode(block, 'A', Order.ATOMIC) || '[]';
  const right = javascriptGenerator.valueToCode(block, 'B', Order.ATOMIC) || '[]';
  const concat = registerBytesConcat();
  return [`${concat}(${left}, ${right})`, Order.FUNCTION_CALL];
};

/** `data_bytes_slice`：从 START 起取 LENGTH 字节，越界截断。 */
javascriptGenerator.forBlock['data_bytes_slice'] = function(block: Block): [string, Order] {
  const value = javascriptGenerator.valueToCode(block, 'X', Order.ATOMIC) || '[]';
  const start = javascriptGenerator.valueToCode(block, 'START', Order.ATOMIC) || '0';
  const length = javascriptGenerator.valueToCode(block, 'LENGTH', Order.ATOMIC) || '0';
  const slice = registerBytesSlice();
  return [`${slice}(${value}, ${start}, ${length})`, Order.FUNCTION_CALL];
};

/** `data_bytes_pad`：右补 0x00 到 SIZE 字节；已超长报错，不截断。 */
javascriptGenerator.forBlock['data_bytes_pad'] = function(block: Block): [string, Order] {
  const value = javascriptGenerator.valueToCode(block, 'X', Order.ATOMIC) || '[]';
  const size = javascriptGenerator.valueToCode(block, 'SIZE', Order.ATOMIC) || '0';
  const pad = registerBytesPad();
  return [`${pad}(${value}, ${size})`, Order.FUNCTION_CALL];
};

/** `data_bytes_equal`：逐字节比较，长度不等为 false。 */
function registerBytesEqual(): string {
  const normalize = registerBytesNormalize();
  return javascriptGenerator.provideFunction_('cryptoBytesEqual', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(left, right) {',
    `  var a = ${normalize}(left, "left");`,
    `  var b = ${normalize}(right, "right");`,
    '  if (a.length !== b.length) return false;',
    '  for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;',
    '  return true;',
    '}',
  ]);
}

javascriptGenerator.forBlock['data_bytes_equal'] = function(block: Block): [string, Order] {
  const left = javascriptGenerator.valueToCode(block, 'A', Order.ATOMIC) || '[]';
  const right = javascriptGenerator.valueToCode(block, 'B', Order.ATOMIC) || '[]';
  const equal = registerBytesEqual();
  return [`${equal}(${left}, ${right})`, Order.FUNCTION_CALL];
};

/** `data_bytes_increment`：大端加一（计数器块推进）。 */
javascriptGenerator.forBlock['data_bytes_increment'] = function(block: Block): [string, Order] {
  const value = javascriptGenerator.valueToCode(block, 'X', Order.ATOMIC) || '[]';
  const increment = registerBytesIncrement();
  return [`${increment}(${value})`, Order.FUNCTION_CALL];
};
