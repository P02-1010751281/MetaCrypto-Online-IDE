/**
 * 32 位整数的字节序加载 / 存储（`u32_load` / `u32_store`）。
 *
 * 为什么单列两块：32 位字节序拼接在参考实现里出现得同样密集（SHA-256 的 `load32_be`、
 * ChaCha 的 `load32_le`、SM4 轮密钥的 `GET_ULONG_BE`），而既有块只有 64 位那一对
 * （`u64_load` / `u64_store`，见 `docs/blocks/int64.md`）。32 位值在块模型里是 `Number`
 * （`[0, 2^32)`），不受 64 位族 `U64` 标签的连接检查约束，所以不并入那一族：边界处要加宽
 * 时仍走既有的 `u64_from_u32`。
 *
 * 越界不建模——读/写超出列表长度与既有列表块一致，不做检查也不补零。
 */

import * as Blockly from 'blockly/core';

import { TYPE_INT_LIST, TYPE_NUMBER } from '@cc/constants/block-types';

export const INT32_BLOCK_TYPES = ['u32_load', 'u32_store'] as const;

export type Int32BlockType = (typeof INT32_BLOCK_TYPES)[number];

function msg(key: string): string | undefined {
  return (Blockly.Msg as Record<string, string | undefined>)[key];
}

/** 字节序下拉：选项标签就是 BE / LE 两个缩写，中英一致。 */
const ORDER_OPTIONS: Array<[string, string]> = [
  ['BE', 'BE'],
  ['LE', 'LE'],
];

/** 把 `bytes[offset..offset+3]` 按字节序组成 32 位无符号整数。 */
Blockly.Blocks['u32_load'] = {
  init: function () {
    this.appendDummyInput()
      .appendField('U32 load')
      .appendField(new Blockly.FieldDropdown(ORDER_OPTIONS), 'ORDER')
      .appendField('bytes');
    this.appendValueInput('BYTES').setCheck(TYPE_INT_LIST);
    this.appendValueInput('OFFSET').setCheck(TYPE_NUMBER).appendField('offset');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_NUMBER);
    this.setColour(345);
    this.setTooltip(
      msg('CRYPTO_U32_LOAD_TOOLTIP') ||
        '把 bytes[offset..offset+3] 按字节序组成 32 位无符号整数（BE 高位在前、LE 低位在前）',
    );
    this.setHelpUrl('');
  },
};

/** 反向：把 32 位值拆成 4 字节按字节序原位写回 `bytes[offset..offset+3]`。 */
Blockly.Blocks['u32_store'] = {
  init: function () {
    this.appendDummyInput()
      .appendField('U32 store')
      .appendField(new Blockly.FieldDropdown(ORDER_OPTIONS), 'ORDER')
      .appendField('bytes');
    this.appendValueInput('BYTES').setCheck(TYPE_INT_LIST);
    this.appendValueInput('OFFSET').setCheck(TYPE_NUMBER).appendField('offset');
    this.appendValueInput('VALUE').setCheck(TYPE_NUMBER).appendField('value');
    this.setInputsInline(true);
    this.setPreviousStatement(true);
    this.setNextStatement(true);
    this.setColour(345);
    this.setTooltip(
      msg('CRYPTO_U32_STORE_TOOLTIP') ||
        '把 32 位值按字节序拆成 4 字节写回 bytes[offset..offset+3]（原位修改列表，不返回新列表）',
    );
    this.setHelpUrl('');
  },
};
