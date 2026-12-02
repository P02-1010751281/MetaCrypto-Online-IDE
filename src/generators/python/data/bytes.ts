import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';

/**
 * 字节序列归一 + 校验：bytes/bytearray/list/tuple 都接受，元素必须是 0..255 的整数值。
 * 与 JS 侧 `cryptoBytesNormalize` 同口径。
 */
function registerBytesNormalize(): string {
  return pythonGenerator.provideFunction_('crypto_bytes_normalize', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value, name):',
    '    if isinstance(value, (bytes, bytearray)):',
    '        value = list(value)',
    '    if not isinstance(value, (list, tuple)):',
    '        raise TypeError(name + " must be a byte sequence")',
    '    output = bytearray(len(value))',
    '    for index, element in enumerate(value):',
    '        if isinstance(element, bool) or not isinstance(element, (int, float)) or not 0 <= element <= 255 or (isinstance(element, float) and not element.is_integer()):',
    '            raise ValueError(name + " elements must be integers from 0 to 255")',
    '        output[index] = int(element)',
    '    return bytes(output)',
    '',
  ]);
}

/** 非负整数量校验：int 或整值 float 都接受（与 JS 的 `Number.isSafeInteger` 对齐）。 */
function registerBytesIndex(): string {
  return pythonGenerator.provideFunction_('crypto_bytes_index', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value, name):',
    '    if isinstance(value, bool) or not isinstance(value, (int, float)) or value != int(value) or value < 0:',
    '        raise ValueError(name + " must be a non-negative integer")',
    '    return int(value)',
    '',
  ]);
}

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

function registerBytesConcat(): string {
  const normalize = registerBytesNormalize();
  return pythonGenerator.provideFunction_('crypto_bytes_concat', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(left, right):',
    `    return ${normalize}(left, "left") + ${normalize}(right, "right")`,
    '',
  ]);
}

function registerBytesSlice(): string {
  const normalize = registerBytesNormalize();
  const index = registerBytesIndex();
  return pythonGenerator.provideFunction_('crypto_bytes_slice', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value, start, length):',
    `    data = ${normalize}(value, "value")`,
    `    start = ${index}(start, "start")`,
    `    length = ${index}(length, "length")`,
    '    if start > len(data):',
    '        return b""',
    '    return data[start:start + length]',
    '',
  ]);
}

function registerBytesPad(): string {
  const normalize = registerBytesNormalize();
  const index = registerBytesIndex();
  return pythonGenerator.provideFunction_('crypto_bytes_pad', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value, size):',
    `    data = ${normalize}(value, "value")`,
    `    size = ${index}(size, "size")`,
    '    if len(data) > size:',
    '        raise ValueError("input is longer than the requested size; padding never truncates")',
    '    return data + b"\\x00" * (size - len(data))',
    '',
  ]);
}

function registerBytesIncrement(): string {
  const normalize = registerBytesNormalize();
  return pythonGenerator.provideFunction_('crypto_bytes_increment', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value):',
    `    data = bytearray(${normalize}(value, "value"))`,
    '    if not data:',
    '        raise ValueError("increment needs at least one byte")',
    '    for index in range(len(data) - 1, -1, -1):',
    '        data[index] = (data[index] + 1) & 0xFF',
    '        if data[index] != 0:',
    '            return bytes(data)',
    '    return bytes(data)',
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

/** `data_bytes_concat`：A‖B，结果长度等于两段之和。 */
pythonGenerator.forBlock['data_bytes_concat'] = function(block: Block): [string, Order] {
  const left = pythonGenerator.valueToCode(block, 'A', Order.ATOMIC) || 'b""';
  const right = pythonGenerator.valueToCode(block, 'B', Order.ATOMIC) || 'b""';
  const concat = registerBytesConcat();
  return [`${concat}(${left}, ${right})`, Order.FUNCTION_CALL];
};

/** `data_bytes_slice`：从 START 起取 LENGTH 字节，越界截断。 */
pythonGenerator.forBlock['data_bytes_slice'] = function(block: Block): [string, Order] {
  const value = pythonGenerator.valueToCode(block, 'X', Order.ATOMIC) || 'b""';
  const start = pythonGenerator.valueToCode(block, 'START', Order.ATOMIC) || '0';
  const length = pythonGenerator.valueToCode(block, 'LENGTH', Order.ATOMIC) || '0';
  const slice = registerBytesSlice();
  return [`${slice}(${value}, ${start}, ${length})`, Order.FUNCTION_CALL];
};

/** `data_bytes_pad`：右补 0x00 到 SIZE 字节；已超长报错，不截断。 */
pythonGenerator.forBlock['data_bytes_pad'] = function(block: Block): [string, Order] {
  const value = pythonGenerator.valueToCode(block, 'X', Order.ATOMIC) || 'b""';
  const size = pythonGenerator.valueToCode(block, 'SIZE', Order.ATOMIC) || '0';
  const pad = registerBytesPad();
  return [`${pad}(${value}, ${size})`, Order.FUNCTION_CALL];
};

/** `data_bytes_increment`：大端加一（计数器块推进）。 */
pythonGenerator.forBlock['data_bytes_increment'] = function(block: Block): [string, Order] {
  const value = pythonGenerator.valueToCode(block, 'X', Order.ATOMIC) || 'b""';
  const increment = registerBytesIncrement();
  return [`${increment}(${value})`, Order.FUNCTION_CALL];
};

/** `data_bytes_equal`：逐字节比较，长度不等为 false。 */
function registerBytesEqual(): string {
  const normalize = registerBytesNormalize();
  return pythonGenerator.provideFunction_('crypto_bytes_equal', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(left, right):',
    '    a = ' + normalize + '(left, "left")',
    '    b = ' + normalize + '(right, "right")',
    '    if len(a) != len(b): return False',
    '    for index in range(len(a)):',
    '        if a[index] != b[index]: return False',
    '    return True',
    '',
  ]);
}

pythonGenerator.forBlock['data_bytes_equal'] = function(block: Block): [string, Order] {
  const left = pythonGenerator.valueToCode(block, 'A', Order.ATOMIC) || '[]';
  const right = pythonGenerator.valueToCode(block, 'B', Order.ATOMIC) || '[]';
  const equal = registerBytesEqual();
  return [equal + '(' + left + ', ' + right + ')', Order.FUNCTION_CALL];
};
