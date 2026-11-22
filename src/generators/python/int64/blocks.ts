/**
 * 64 位整数块的 Python 生成器。
 *
 * 承接口径：Python 的 int 本身是任意精度，所以“位宽”在这里完全由归一表达式表达——
 *   - 无符号值：`exact & 0xFFFFFFFFFFFFFFFF`，落在 `[0, 2^64)`；
 *   - 有符号值：按二补数位型回读，`((bits ^ 0x8000000000000000) - 0x8000000000000000)`；
 *   - 除法向零截断、余数随被除数符号（C 的 `/` `%`），Python 的 `//` `%` 是向下取整，故走 helper；
 *   - 移位计数按 64 取模（C 里 ≥ 位宽是 UB，这里把 32 位族 `& 31` 的既有口径平移到 64 位）。
 *
 * 字面量与数值解析都**不经过 float**：32 位族的 `crypto_to_uint32` 先转 float，超过 2^53 的
 * 字面量会丢低位（C3.19 已实测 `0xFFFFFFFFFFFFFFFF` 变成 `…616`），64 位值不能复用那条路径。
 */

import type { Block } from 'blockly/core';
import { Order, pythonGenerator } from 'blockly/python';

import { uint32Expression } from '../bit/uint32';

const U64_MASK = '0xFFFFFFFFFFFFFFFF';
const I64_SIGN = '0x8000000000000000';
const U32_MASK = '0xFFFFFFFF';
const I32_SIGN = '0x80000000';

/** 精确整数解析（不经过 float）；同一名字只登记一次，重复调用返回同一函数名。 */
function exactInteger(value: string): string {
  const convert = pythonGenerator.provideFunction_('crypto_to_int', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value):',
    '    if isinstance(value, int):',
    '        return value',
    '    try:',
    '        if isinstance(value, str):',
    '            text = value.strip()',
    '            if not text:',
    '                return 0',
    '            if text[:2].lower() in ("0x", "0b", "0o"):',
    '                return int(text, 0)',
    '            return int(text)',
    '        return int(value)',
    '    except (TypeError, ValueError, OverflowError):',
    '        return 0',
    '',
  ]);
  return `${convert}(${value})`;
}

/** C 的向零截断除法：Python `//` 是向下取整，负操作数会差一。 */
function truncDivision(a: string, b: string): string {
  const divide = pythonGenerator.provideFunction_('crypto_idiv64', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b):',
    '    q = abs(a) // abs(b)',
    '    return -q if (a < 0) != (b < 0) else q',
    '',
  ]);
  return `${divide}(${a}, ${b})`;
}

/** C 的取余：结果符号随被除数，`a - trunc_div(a, b) * b`。 */
function truncRemainder(a: string, b: string): string {
  return `(${a} - ${truncDivision(a, b)} * ${b})`;
}

/** 无符号 64 位归一表达式。 */
function uint64(value: string): string {
  return `(${exactInteger(value)} & ${U64_MASK})`;
}

/** 把任意位型表达式回读为有符号 64 位值。 */
function fromBits(expr: string): string {
  return `((${expr} ^ ${I64_SIGN}) - ${I64_SIGN})`;
}

/** 有符号 64 位归一表达式。 */
function int64(value: string): string {
  return fromBits(uint64(value));
}

/** 32 位值归一（复用既有 `crypto_to_uint32`：Number 域，可含 float 输入）。 */
function uint32Value(value: string): string {
  return uint32Expression(value);
}

function wrap(code: string): [string, number] {
  // 一律整条加括号并报 ATOMIC：父块怎么拼都不会改优先级。
  return [`(${code})`, Order.ATOMIC];
}

function literal(block: Block): [string, number] {
  const raw = String(block.getFieldValue('NUM') ?? '0').trim();
  // 字段校验已保证是整数字面量；这里再兜一次底，避免手改序列化注入表达式。
  return [/^-?(?:0[xX][0-9a-fA-F]+|[0-9]+)$/.test(raw) ? raw : '0', Order.ATOMIC];
}

pythonGenerator.forBlock['u64_number'] = literal;
pythonGenerator.forBlock['i64_number'] = literal;

pythonGenerator.forBlock['u64_operation'] = function (block: Block): [string, number] {
  const a = uint64(pythonGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0');
  const b = uint64(pythonGenerator.valueToCode(block, 'B', Order.ATOMIC) || '0');
  const shift = `(${b} & 63)`;
  const operations: Record<string, string> = {
    ADD: `(${a} + ${b}) & ${U64_MASK}`,
    SUB: `(${a} - ${b}) & ${U64_MASK}`,
    MUL: `(${a} * ${b}) & ${U64_MASK}`,
    DIV: `${a} // ${b}`,
    MOD: `${a} % ${b}`,
    AND: `${a} & ${b}`,
    OR: `${a} | ${b}`,
    XOR: `${a} ^ ${b}`,
    SHL: `(${a} << ${shift}) & ${U64_MASK}`,
    SHR: `${a} >> ${shift}`,
  };
  return wrap(operations[String(block.getFieldValue('OP') || 'ADD')] ?? `${a}`);
};

pythonGenerator.forBlock['i64_operation'] = function (block: Block): [string, number] {
  const rawA = pythonGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0';
  const rawB = pythonGenerator.valueToCode(block, 'B', Order.ATOMIC) || '0';
  const a = int64(rawA);
  const b = int64(rawB);
  const ua = uint64(rawA);
  const ub = uint64(rawB);
  const shift = `(${ub} & 63)`;
  const operations: Record<string, string> = {
    ADD: fromBits(`(${a} + ${b}) & ${U64_MASK}`),
    SUB: fromBits(`(${a} - ${b}) & ${U64_MASK}`),
    MUL: fromBits(`(${a} * ${b}) & ${U64_MASK}`),
    DIV: truncDivision(a, b),
    MOD: truncRemainder(a, b),
    AND: fromBits(`${ua} & ${ub}`),
    OR: fromBits(`${ua} | ${ub}`),
    XOR: fromBits(`${ua} ^ ${ub}`),
    SHL: fromBits(`(${a} << ${shift}) & ${U64_MASK}`),
    SHR: `(${a} >> ${shift})`,
  };
  return wrap(operations[String(block.getFieldValue('OP') || 'ADD')] ?? `${a}`);
};

pythonGenerator.forBlock['u64_not'] = function (block: Block): [string, number] {
  const a = uint64(pythonGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0');
  return wrap(`(~${a}) & ${U64_MASK}`);
};

pythonGenerator.forBlock['i64_not'] = function (block: Block): [string, number] {
  const a = uint64(pythonGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0');
  return wrap(fromBits(`(~${a}) & ${U64_MASK}`));
};

const COMPARE_OPERATORS: Record<string, string> = {
  EQ: '==',
  NEQ: '!=',
  LT: '<',
  GT: '>',
  LTE: '<=',
  GTE: '>=',
};

function compare(block: Block, normalize: (value: string) => string): [string, number] {
  const a = normalize(pythonGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0');
  const b = normalize(pythonGenerator.valueToCode(block, 'B', Order.ATOMIC) || '0');
  const op = COMPARE_OPERATORS[String(block.getFieldValue('OP') || 'EQ')] ?? '==';
  return wrap(`${a} ${op} ${b}`);
}

pythonGenerator.forBlock['u64_compare'] = (block: Block) => compare(block, uint64);
pythonGenerator.forBlock['i64_compare'] = (block: Block) => compare(block, int64);

/** 32↔64 与有无符号互转：每个块只做一件事，语义写在块名上。 */
pythonGenerator.forBlock['u64_from_u32'] = function (block: Block): [string, number] {
  return [uint32Value(pythonGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0'), Order.ATOMIC];
};

pythonGenerator.forBlock['u32_from_u64'] = function (block: Block): [string, number] {
  const a = uint64(pythonGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0');
  return wrap(`${a} & ${U32_MASK}`);
};

pythonGenerator.forBlock['i64_from_i32'] = function (block: Block): [string, number] {
  const bits = uint32Value(pythonGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0');
  return wrap(`(${bits} ^ ${I32_SIGN}) - ${I32_SIGN}`);
};

pythonGenerator.forBlock['i32_from_i64'] = function (block: Block): [string, number] {
  const bits = uint64(pythonGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0');
  return wrap(`((${bits} & ${U32_MASK}) ^ ${I32_SIGN}) - ${I32_SIGN}`);
};

pythonGenerator.forBlock['u64_from_i64'] = function (block: Block): [string, number] {
  // 位型重解释：取同一条二补数位型，按无符号读回。
  return wrap(uint64(pythonGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0'));
};

pythonGenerator.forBlock['i64_from_u64'] = function (block: Block): [string, number] {
  return wrap(fromBits(uint64(pythonGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0')));
};

/**
 * 字节序加载/存储 helper：逐字节取值，全程任意精度 int，不经过 float。
 *
 * `data` 是 `IntList`（Python `list`）；store 原地改元素，不返回新列表。
 * 越界不做检查——与既有列表块一致（超出长度会在读取处抛 IndexError）。
 */
function loadHelper(order: string): string {
  if (order === 'LE') {
    return pythonGenerator.provideFunction_('crypto_load_u64_le', [
      'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(data, offset):',
      '    value = 0',
      '    for index in range(8):',
      '        value |= (data[offset + index] & 0xFF) << (8 * index)',
      '    return value',
      '',
    ]);
  }
  return pythonGenerator.provideFunction_('crypto_load_u64_be', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(data, offset):',
    '    value = 0',
    '    for index in range(8):',
    '        value = (value << 8) | (data[offset + index] & 0xFF)',
    '    return value',
    '',
  ]);
}

function storeHelper(order: string): string {
  if (order === 'LE') {
    return pythonGenerator.provideFunction_('crypto_store_u64_le', [
      'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value, data, offset):',
      '    for index in range(8):',
      '        data[offset + index] = (value >> (8 * index)) & 0xFF',
      '',
    ]);
  }
  return pythonGenerator.provideFunction_('crypto_store_u64_be', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value, data, offset):',
    '    for index in range(8):',
    '        data[offset + index] = (value >> (8 * (7 - index))) & 0xFF',
    '',
  ]);
}

function orderOf(block: Block): string {
  return String(block.getFieldValue('ORDER') || 'BE') === 'LE' ? 'LE' : 'BE';
}

pythonGenerator.forBlock['u64_load'] = function (block: Block): [string, number] {
  const bytes = pythonGenerator.valueToCode(block, 'BYTES', Order.NONE) || '[]';
  const offset = exactInteger(pythonGenerator.valueToCode(block, 'OFFSET', Order.NONE) || '0');
  return wrap(`${loadHelper(orderOf(block))}(${bytes}, ${offset})`);
};

pythonGenerator.forBlock['u64_store'] = function (block: Block): string {
  const bytes = pythonGenerator.valueToCode(block, 'BYTES', Order.NONE) || '[]';
  const offset = exactInteger(pythonGenerator.valueToCode(block, 'OFFSET', Order.NONE) || '0');
  const value = uint64(pythonGenerator.valueToCode(block, 'VALUE', Order.NONE) || '0');
  return `${storeHelper(orderOf(block))}(${value}, ${bytes}, ${offset})\n`;
};
