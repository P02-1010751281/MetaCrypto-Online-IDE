/**
 * 16 位整数的字节序加载 / 存储（`u16_load` / `u16_store`）。
 *
 * 16 位字在参考实现里比 32 / 64 位稀疏，但不是没有：16 位字的分组算法（Simon / Speck 的
 * 16 位版本、PRESENT 的 16 位轮常量）与「两字节长度 / 计数器域」的序列化都会写
 * `v = (v << 8) | p[0]` 这类拼接。块模型此前只有 64 位（`u64_load`）与 32 位（`u32_load`）
 * 两对，宽 16 位的值只能靠移位与掩码逐字节搭；这一对把宽度族补齐为 2 / 4 / 8 字节。
 *
 * 16 位值在块模型里是 `Number`（`[0, 2^16)`），与 32 位族同一口径：不参与 64 位族 `U64`
 * 的连接检查，加宽仍走既有的显式转换块。
 *
 * 越界不建模——读/写超出列表长度与既有列表块一致，不做检查也不补零。
 */

import * as Blockly from 'blockly/core';

import { TYPE_INT_LIST, TYPE_NUMBER } from '@cc/constants/block-types';

export const INT16_BLOCK_TYPES = ['u16_load', 'u16_store'] as const;

export type Int16BlockType = (typeof INT16_BLOCK_TYPES)[number];

function msg(key: string): string | undefined {
  return (Blockly.Msg as Record<string, string | undefined>)[key];
}

/** 字节序下拉：选项标签就是 BE / LE 两个缩写，中英一致。 */
const ORDER_OPTIONS: Array<[string, string]> = [
  ['BE', 'BE'],
  ['LE', 'LE'],
];

/** 把 `bytes[offset..offset+1]` 按字节序组成 16 位无符号整数。 */
Blockly.Blocks['u16_load'] = {
  init: function () {
    this.appendDummyInput()
      .appendField('U16 load')
      .appendField(new Blockly.FieldDropdown(ORDER_OPTIONS), 'ORDER')
      .appendField('bytes');
    this.appendValueInput('BYTES').setCheck(TYPE_INT_LIST);
    this.appendValueInput('OFFSET').setCheck(TYPE_NUMBER).appendField('offset');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_NUMBER);
    this.setColour(345);
    this.setTooltip(
      msg('CRYPTO_U16_LOAD_TOOLTIP') ||
        '把 bytes[offset..offset+1] 按字节序组成 16 位无符号整数（BE 高位在前、LE 低位在前）',
    );
    this.setHelpUrl('');
  },
};

/** 反向：把 16 位值拆成 2 字节按字节序原位写回 `bytes[offset..offset+1]`。 */
Blockly.Blocks['u16_store'] = {
  init: function () {
    this.appendDummyInput()
      .appendField('U16 store')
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
      msg('CRYPTO_U16_STORE_TOOLTIP') ||
        '把 16 位值按字节序拆成 2 字节写回 bytes[offset..offset+1]（原位修改列表，不返回新列表）',
    );
    this.setHelpUrl('');
  },
};
