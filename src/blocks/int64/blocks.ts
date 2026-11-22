/**
 * 64 位整数传值块族（`u64_*` / `i64_*`）。
 *
 * 为什么单独一族而不是复用 32 位块：位宽要参与**连接检查**。32 位块（`bit_operation` 等）
 * 的移位计数按 `& 31`、掩码按 `0xFFFFFFFF`，把 `uint64_t` 的值交给它们必然算错（`x >> 32`
 * 会变成 `x >> 0`）。这里给 64 位值独立类型标签 `U64` / `I64`，32 位与 64 位之间只能经
 * 显式转换块（`u64_from_u32` / `u32_from_u64` / `i64_from_i32` / `i32_from_i64` /
 * `u64_from_i64` / `i64_from_u64`）连接，宽度不会藏在可运行期改动的字段里。
 *
 * 有符号与无符号各自成块族：块类型决定语义，输出类型是静态的，字段只选算术/比较种类。
 * 生成侧：Python 用任意精度 int 并按 64 位掩码归一，JavaScript 用 BigInt 与
 * `BigInt.asUintN/asIntN`；字面量按原文（十进制或 `0x` 十六进制）保留，不经过 `Number`。
 */

import * as Blockly from 'blockly/core';

import {
  TYPE_BOOLEAN,
  TYPE_I64,
  TYPE_INT_LIST,
  TYPE_NUMBER,
  TYPE_U64,
} from '@cc/constants/block-types';

export const INT64_BLOCK_TYPES = [
  'u64_number',
  'i64_number',
  'u64_operation',
  'i64_operation',
  'u64_not',
  'i64_not',
  'u64_compare',
  'i64_compare',
  'u64_from_u32',
  'u32_from_u64',
  'i64_from_i32',
  'i32_from_i64',
  'u64_from_i64',
  'i64_from_u64',
  'u64_load',
  'u64_store',
] as const;

export type Int64BlockType = (typeof INT64_BLOCK_TYPES)[number];

/** 字面量原文：十进制或 `0x` 十六进制；无符号族不接受负号（C 里那是前缀一元减）。 */
const U64_LITERAL_TEXT = /^(?:0[xX][0-9a-fA-F]+|[0-9]+)$/;
const I64_LITERAL_TEXT = /^-?(?:0[xX][0-9a-fA-F]+|[0-9]+)$/;

function msg(key: string): string | undefined {
  return (Blockly.Msg as Record<string, string | undefined>)[key];
}

/** 文本字段校验：不匹配就拒绝这次编辑（返回 null 表示保持原值）。 */
function literalValidator(pattern: RegExp) {
  return (value: string): string | null => {
    const text = value.trim();
    return pattern.test(text) ? text : null;
  };
}

/** 算术 + 位运算共用一组下拉项；标签用算符本身，中英一致。 */
const OPERATION_OPTIONS: Array<[string, string]> = [
  ['+', 'ADD'],
  ['−', 'SUB'],
  ['×', 'MUL'],
  ['÷', 'DIV'],
  ['%', 'MOD'],
  ['&', 'AND'],
  ['|', 'OR'],
  ['^', 'XOR'],
  ['<<', 'SHL'],
  ['>>', 'SHR'],
];

const COMPARE_OPTIONS: Array<[string, string]> = [
  ['=', 'EQ'],
  ['≠', 'NEQ'],
  ['<', 'LT'],
  ['>', 'GT'],
  ['≤', 'LTE'],
  ['≥', 'GTE'],
];

function defineLiteral(
  type: 'u64_number' | 'i64_number',
  tag: string,
  pattern: RegExp,
  tooltipKey: string,
  tooltip: string,
  output: string,
): void {
  Blockly.Blocks[type] = {
    init: function () {
      this.appendDummyInput()
        .appendField(tag)
        .appendField(new Blockly.FieldTextInput('0', literalValidator(pattern)), 'NUM');
      this.setOutput(true, output);
      this.setColour(345);
      this.setTooltip(msg(tooltipKey) || tooltip);
      this.setHelpUrl('');
    },
  };
}

defineLiteral(
  'u64_number',
  'U64',
  U64_LITERAL_TEXT,
  'CRYPTO_U64_NUMBER_TOOLTIP',
  '无符号 64 位整数字面量：十进制或 0x 十六进制，按原文保留',
  TYPE_U64,
);

defineLiteral(
  'i64_number',
  'I64',
  I64_LITERAL_TEXT,
  'CRYPTO_I64_NUMBER_TOOLTIP',
  '有符号 64 位整数字面量：十进制或 0x 十六进制，可带负号',
  TYPE_I64,
);

function defineOperation(
  type: 'u64_operation' | 'i64_operation',
  tag: string,
  tooltipKey: string,
  tooltip: string,
  output: string,
): void {
  Blockly.Blocks[type] = {
    init: function () {
      this.appendValueInput('A').setCheck(output);
      this.appendDummyInput()
        .appendField(tag)
        .appendField(new Blockly.FieldDropdown(OPERATION_OPTIONS), 'OP');
      this.appendValueInput('B').setCheck(output);
      this.setInputsInline(true);
      this.setOutput(true, output);
      this.setColour(345);
      this.setTooltip(msg(tooltipKey) || tooltip);
      this.setHelpUrl('');
    },
  };
}

defineOperation(
  'u64_operation',
  'U64',
  'CRYPTO_U64_OPERATION_TOOLTIP',
  '两个无符号 64 位值做算术或位运算：移位计数按 64 取模，结果按 2^64 取模',
  TYPE_U64,
);

defineOperation(
  'i64_operation',
  'I64',
  'CRYPTO_I64_OPERATION_TOOLTIP',
  '两个有符号 64 位值做算术或位运算：右移是算术右移，除法向零截断，结果按二补数 64 位回绕',
  TYPE_I64,
);

function defineNot(
  type: 'u64_not' | 'i64_not',
  label: string,
  tooltipKey: string,
  tooltip: string,
  output: string,
): void {
  Blockly.Blocks[type] = {
    init: function () {
      this.appendDummyInput().appendField(label);
      this.appendValueInput('A').setCheck(output);
      this.appendDummyInput().appendField(')');
      this.setInputsInline(true);
      this.setOutput(true, output);
      this.setColour(345);
      this.setTooltip(msg(tooltipKey) || tooltip);
      this.setHelpUrl('');
    },
  };
}

defineNot(
  'u64_not',
  '~U64(',
  'CRYPTO_U64_NOT_TOOLTIP',
  '64 位按位取反：结果按 2^64 取模（C 里 uint64_t 的 ~ 就是这个位型）',
  TYPE_U64,
);

defineNot(
  'i64_not',
  '~I64(',
  'CRYPTO_I64_NOT_TOOLTIP',
  '64 位按位取反：按二补数位型取反后回读为有符号值',
  TYPE_I64,
);

function defineCompare(
  type: 'u64_compare' | 'i64_compare',
  tag: string,
  tooltipKey: string,
  tooltip: string,
  input: string,
): void {
  Blockly.Blocks[type] = {
    init: function () {
      this.appendValueInput('A').setCheck(input);
      this.appendDummyInput()
        .appendField(tag)
        .appendField(new Blockly.FieldDropdown(COMPARE_OPTIONS), 'OP');
      this.appendValueInput('B').setCheck(input);
      this.setInputsInline(true);
      this.setOutput(true, TYPE_BOOLEAN);
      this.setColour(345);
      this.setTooltip(msg(tooltipKey) || tooltip);
      this.setHelpUrl('');
    },
  };
}

defineCompare(
  'u64_compare',
  'U64',
  'CRYPTO_U64_COMPARE_TOOLTIP',
  '两个无符号 64 位值比较；有符号与无符号的序不同，不能混用',
  TYPE_U64,
);

defineCompare(
  'i64_compare',
  'I64',
  'CRYPTO_I64_COMPARE_TOOLTIP',
  '两个有符号 64 位值比较；按二补数数值序',
  TYPE_I64,
);

interface ConversionSpec {
  type: string;
  label: string;
  input: string;
  output: string;
  tooltipKey: string;
  tooltip: string;
}

/** 显式宽度转换：32↔64 与有无符号互转各一个块，连接检查之外没有隐式通道。 */
const CONVERSIONS: ConversionSpec[] = [
  {
    type: 'u64_from_u32',
    label: 'u64_from_u32(',
    input: TYPE_NUMBER,
    output: TYPE_U64,
    tooltipKey: 'CRYPTO_U64_FROM_U32_TOOLTIP',
    tooltip: 'uint32_t → uint64_t 零扩展：值不变，位宽变为 64 位',
  },
  {
    type: 'u32_from_u64',
    label: 'u32_from_u64(',
    input: TYPE_U64,
    output: TYPE_NUMBER,
    tooltipKey: 'CRYPTO_U32_FROM_U64_TOOLTIP',
    tooltip: 'uint64_t → uint32_t 截断：取低 32 位，与 C 的转换结果一致',
  },
  {
    type: 'i64_from_i32',
    label: 'i64_from_i32(',
    input: TYPE_NUMBER,
    output: TYPE_I64,
    tooltipKey: 'CRYPTO_I64_FROM_I32_TOOLTIP',
    tooltip: 'int32_t → int64_t 符号扩展：值不变，位宽变为 64 位',
  },
  {
    type: 'i32_from_i64',
    label: 'i32_from_i64(',
    input: TYPE_I64,
    output: TYPE_NUMBER,
    tooltipKey: 'CRYPTO_I32_FROM_I64_TOOLTIP',
    tooltip: 'int64_t → int32_t 截断：取低 32 位后按二补数回读，与 C 的转换结果一致',
  },
  {
    type: 'u64_from_i64',
    label: 'u64_from_i64(',
    input: TYPE_I64,
    output: TYPE_U64,
    tooltipKey: 'CRYPTO_U64_FROM_I64_TOOLTIP',
    tooltip: 'int64_t → uint64_t 位型重解释：位不变，负值变成 2^64 减其绝对值',
  },
  {
    type: 'i64_from_u64',
    label: 'i64_from_u64(',
    input: TYPE_U64,
    output: TYPE_I64,
    tooltipKey: 'CRYPTO_I64_FROM_U64_TOOLTIP',
    tooltip: 'uint64_t → int64_t 位型重解释：位不变，大于 2^63−1 的值变成负值',
  },
];

for (const spec of CONVERSIONS) {
  Blockly.Blocks[spec.type] = {
    init: function () {
      this.appendDummyInput().appendField(spec.label);
      this.appendValueInput('A').setCheck(spec.input);
      this.appendDummyInput().appendField(')');
      this.setInputsInline(true);
      this.setOutput(true, spec.output);
      this.setColour(345);
      this.setTooltip(msg(spec.tooltipKey) || spec.tooltip);
      this.setHelpUrl('');
    },
  };
}

/** 字节序下拉：选项标签就是 BE / LE 两个缩写，中英一致。 */
const ORDER_OPTIONS: Array<[string, string]> = [
  ['BE', 'BE'],
  ['LE', 'LE'],
];

/**
 * 64 位字节序列的加载/存储：字节序是字段，槽位是 `IntList`。
 *
 * 只有 `U64` 方向：无符号位型把全部 64 位都用上，符号由下游 `i64_from_u64` 解释。
 * 越界不建模——读/写超出列表长度与既有列表块一致，不做检查也不补零。
 */
Blockly.Blocks['u64_load'] = {
  init: function () {
    this.appendDummyInput()
      .appendField('U64 load')
      .appendField(new Blockly.FieldDropdown(ORDER_OPTIONS), 'ORDER')
      .appendField('bytes');
    this.appendValueInput('BYTES').setCheck(TYPE_INT_LIST);
    this.appendValueInput('OFFSET').setCheck(TYPE_NUMBER).appendField('offset');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_U64);
    this.setColour(345);
    this.setTooltip(
      msg('CRYPTO_U64_LOAD_TOOLTIP') ||
        '把 bytes[offset..offset+7] 按字节序组成 64 位无符号整数（BE 高位在前、LE 低位在前）',
    );
    this.setHelpUrl('');
  },
};

/** 反向：把 64 位值拆成 8 字节按字节序原位写回 `bytes[offset..offset+7]`。 */
Blockly.Blocks['u64_store'] = {
  init: function () {
    this.appendDummyInput()
      .appendField('U64 store')
      .appendField(new Blockly.FieldDropdown(ORDER_OPTIONS), 'ORDER')
      .appendField('bytes');
    this.appendValueInput('BYTES').setCheck(TYPE_INT_LIST);
    this.appendValueInput('OFFSET').setCheck(TYPE_NUMBER).appendField('offset');
    this.appendValueInput('VALUE').setCheck(TYPE_U64).appendField('value');
    this.setInputsInline(true);
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setColour(345);
    this.setTooltip(
      msg('CRYPTO_U64_STORE_TOOLTIP') ||
        '把 64 位值按字节序拆成 8 字节写回 bytes[offset..offset+7]（原位修改列表，不返回新列表）',
    );
    this.setHelpUrl('');
  },
};
