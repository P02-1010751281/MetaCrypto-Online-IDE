/**
 * 64 位整数块的 JavaScript 生成器。
 *
 * 承接口径：64 位值一律是 BigInt（Number 只有 53 位有效位，`2^64−1` 无法精确表示）。
 *   - 无符号值：`BigInt.asUintN(64, x)`，落在 `[0n, 2^64)`；
 *   - 有符号值：`BigInt.asIntN(64, x)`，落在 `[-2^63, 2^63)`；
 *   - 除法与取余：BigInt 的 `/` `%` 本身就是向零截断、余数随被除数，与 C 一致；
 *   - 移位计数按 64 取模（C 里 ≥ 位宽是 UB，这里把 32 位族 `& 31` 的既有口径平移到 64 位）。
 *
 * 32 位块与 64 位块之间只能通过显式转换块连接；转换块在边界处做 `Number(...)` /
 * `BigInt(...)`，生成代码里不会出现 BigInt 与 Number 混算（那会在运行期抛 TypeError）。
 */

import type { Block } from 'blockly/core';
import { Order, javascriptGenerator } from 'blockly/javascript';

/** 任意数值输入 → 无符号 64 位 BigInt；非有限数按 0（与 32 位族 `crypto_to_uint32` 口径一致）。 */
function uint64Converter(): string {
  return javascriptGenerator.provideFunction_('crypto_to_uint64', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value) {',
    "  if (typeof value === 'bigint') return BigInt.asUintN(64, value);",
    '  var number = Number(value);',
    '  if (!isFinite(number)) return 0n;',
    '  return BigInt.asUintN(64, BigInt(Math.trunc(number)));',
    '}',
    '',
  ]);
}

function uint64(value: string): string {
  return `${uint64Converter()}(${value})`;
}

/** 把任意位型表达式回读为有符号 64 位 BigInt。 */
function fromBits(expr: string): string {
  return `BigInt.asIntN(64, ${expr})`;
}

function int64(value: string): string {
  return fromBits(uint64(value));
}

function wrap(code: string): [string, number] {
  // 一律整条加括号并报 ATOMIC：父块怎么拼都不会改优先级。
  return [`(${code})`, Order.ATOMIC];
}

function literal(block: Block): [string, number] {
  const raw = String(block.getFieldValue('NUM') ?? '0').trim();
  if (!/^-?(?:0[xX][0-9a-fA-F]+|[0-9]+)$/.test(raw)) return ['0n', Order.ATOMIC];
  return [`${raw}n`, Order.ATOMIC];
}

javascriptGenerator.forBlock['u64_number'] = literal;
javascriptGenerator.forBlock['i64_number'] = literal;

javascriptGenerator.forBlock['u64_operation'] = function (block: Block): [string, number] {
  const toU64 = uint64Converter();
  const a = `${toU64}(${javascriptGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0'})`;
  const b = `${toU64}(${javascriptGenerator.valueToCode(block, 'B', Order.ATOMIC) || '0'})`;
  const shift = `(${b} & 63n)`;
  const operations: Record<string, string> = {
    ADD: `${toU64}(${a} + ${b})`,
    SUB: `${toU64}(${a} - ${b})`,
    MUL: `${toU64}(${a} * ${b})`,
    DIV: `${a} / ${b}`,
    MOD: `${a} % ${b}`,
    AND: `${a} & ${b}`,
    OR: `${a} | ${b}`,
    XOR: `${a} ^ ${b}`,
    SHL: `${toU64}(${a} << ${shift})`,
    SHR: `${a} >> ${shift}`,
  };
  return wrap(operations[String(block.getFieldValue('OP') || 'ADD')] ?? `${a}`);
};

javascriptGenerator.forBlock['i64_operation'] = function (block: Block): [string, number] {
  const rawA = javascriptGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0';
  const rawB = javascriptGenerator.valueToCode(block, 'B', Order.ATOMIC) || '0';
  const a = int64(rawA);
  const b = int64(rawB);
  const ua = uint64(rawA);
  const ub = uint64(rawB);
  const shift = `(${ub} & 63n)`;
  const operations: Record<string, string> = {
    ADD: `BigInt.asIntN(64, ${a} + ${b})`,
    SUB: `BigInt.asIntN(64, ${a} - ${b})`,
    MUL: `BigInt.asIntN(64, ${a} * ${b})`,
    DIV: `${a} / ${b}`,
    MOD: `${a} % ${b}`,
    AND: `BigInt.asIntN(64, ${ua} & ${ub})`,
    OR: `BigInt.asIntN(64, ${ua} | ${ub})`,
    XOR: `BigInt.asIntN(64, ${ua} ^ ${ub})`,
    SHL: `BigInt.asIntN(64, ${a} << ${shift})`,
    SHR: `${a} >> ${shift}`,
  };
  return wrap(operations[String(block.getFieldValue('OP') || 'ADD')] ?? `${a}`);
};

javascriptGenerator.forBlock['u64_not'] = function (block: Block): [string, number] {
  const a = uint64(javascriptGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0');
  return wrap(`${uint64Converter()}(~${a})`);
};

javascriptGenerator.forBlock['i64_not'] = function (block: Block): [string, number] {
  const a = uint64(javascriptGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0');
  return wrap(`BigInt.asIntN(64, ~${a})`);
};

const COMPARE_OPERATORS: Record<string, string> = {
  EQ: '===',
  NEQ: '!==',
  LT: '<',
  GT: '>',
  LTE: '<=',
  GTE: '>=',
};

function compare(block: Block, normalize: (value: string) => string): [string, number] {
  const a = normalize(javascriptGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0');
  const b = normalize(javascriptGenerator.valueToCode(block, 'B', Order.ATOMIC) || '0');
  const op = COMPARE_OPERATORS[String(block.getFieldValue('OP') || 'EQ')] ?? '===';
  return wrap(`${a} ${op} ${b}`);
}

javascriptGenerator.forBlock['u64_compare'] = (block: Block) => compare(block, uint64);
javascriptGenerator.forBlock['i64_compare'] = (block: Block) => compare(block, int64);

/** 32↔64 与有无符号互转：每个块只做一件事，语义写在块名上。 */
javascriptGenerator.forBlock['u64_from_u32'] = function (block: Block): [string, number] {
  const a = javascriptGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0';
  // `>>> 0` 把 Number 规到 0..2^32−1（与 32 位族的无符号口径一致），再零扩展成 BigInt。
  return wrap(`${uint64Converter()}((${a}) >>> 0)`);
};

javascriptGenerator.forBlock['u32_from_u64'] = function (block: Block): [string, number] {
  const a = uint64(javascriptGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0');
  return wrap(`Number(BigInt.asUintN(32, ${a}))`);
};

javascriptGenerator.forBlock['i64_from_i32'] = function (block: Block): [string, number] {
  const a = javascriptGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0';
  // `>> 0` 把 Number 规到 −2^31..2^31−1，再符号扩展成 BigInt。
  return wrap(`BigInt((${a}) >> 0)`);
};

javascriptGenerator.forBlock['i32_from_i64'] = function (block: Block): [string, number] {
  const a = uint64(javascriptGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0');
  return wrap(`Number(BigInt.asIntN(32, ${a}))`);
};

javascriptGenerator.forBlock['u64_from_i64'] = function (block: Block): [string, number] {
  const a = javascriptGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0';
  return wrap(`${uint64Converter()}(${a})`);
};

javascriptGenerator.forBlock['i64_from_u64'] = function (block: Block): [string, number] {
  const a = uint64(javascriptGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0');
  return wrap(`BigInt.asIntN(64, ${a})`);
};

/**
 * 字节序加载/存储 helper：读用 BigInt 移位拼装、写用 `>> 8n` 与 `& 0xffn` 拆字节，
 * 写回列表元素时 `Number(...)`（`IntList` 在 JS 侧是 `number[]`）。
 *
 * `data` 原地修改；越界不建模，与既有列表块一致（读越界得 `undefined`，写越界加元素）。
 */
function loadHelper(order: string): string {
  const placeholder = javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_;
  if (order === 'LE') {
    return javascriptGenerator.provideFunction_('crypto_load_u64_le', [
      'function ' + placeholder + '(data, offset) {',
      '  var value = 0n;',
      '  for (var index = 0; index < 8; index += 1) {',
      '    value |= (BigInt(data[offset + index]) & 0xffn) << (8n * BigInt(index));',
      '  }',
      '  return value;',
      '}',
      '',
    ]);
  }
  return javascriptGenerator.provideFunction_('crypto_load_u64_be', [
    'function ' + placeholder + '(data, offset) {',
    '  var value = 0n;',
    '  for (var index = 0; index < 8; index += 1) {',
    '    value = (value << 8n) | (BigInt(data[offset + index]) & 0xffn);',
    '  }',
    '  return value;',
    '}',
    '',
  ]);
}

function storeHelper(order: string): string {
  const placeholder = javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_;
  if (order === 'LE') {
    return javascriptGenerator.provideFunction_('crypto_store_u64_le', [
      'function ' + placeholder + '(value, data, offset) {',
      '  var current = BigInt.asUintN(64, BigInt(value));',
      '  for (var index = 0; index < 8; index += 1) {',
      '    data[offset + index] = Number((current >> (8n * BigInt(index))) & 0xffn);',
      '  }',
      '}',
      '',
    ]);
  }
  return javascriptGenerator.provideFunction_('crypto_store_u64_be', [
    'function ' + placeholder + '(value, data, offset) {',
    '  var current = BigInt.asUintN(64, BigInt(value));',
    '  for (var index = 0; index < 8; index += 1) {',
    '    data[offset + index] = Number((current >> BigInt(8 * (7 - index))) & 0xffn);',
    '  }',
    '}',
    '',
  ]);
}

function orderOf(block: Block): string {
  return String(block.getFieldValue('ORDER') || 'BE') === 'LE' ? 'LE' : 'BE';
}

javascriptGenerator.forBlock['u64_load'] = function (block: Block): [string, number] {
  const bytes = javascriptGenerator.valueToCode(block, 'BYTES', Order.NONE) || '[]';
  const offset = javascriptGenerator.valueToCode(block, 'OFFSET', Order.NONE) || '0';
  return wrap(`${loadHelper(orderOf(block))}(${bytes}, ${offset})`);
};

javascriptGenerator.forBlock['u64_store'] = function (block: Block): string {
  const bytes = javascriptGenerator.valueToCode(block, 'BYTES', Order.NONE) || '[]';
  const offset = javascriptGenerator.valueToCode(block, 'OFFSET', Order.NONE) || '0';
  const value = uint64(javascriptGenerator.valueToCode(block, 'VALUE', Order.NONE) || '0');
  return `${storeHelper(orderOf(block))}(${value}, ${bytes}, ${offset});\n`;
};
