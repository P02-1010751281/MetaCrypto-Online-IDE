/**
 * 字节串逐元素运算块。
 *
 * - `data_bytes_xor`：A ⊕ B（等长逐字节异或）
 *
 * 为什么单独成块：SP 800-38B §6.2 的最后块掩码与 SP 800-38C 的标签掩码都是「两个 16 字节串异或」。
 * 画布上原本只有处理 32-bit Number 的 `bit_operation` / `bit_expr_infix`，都不吃 Bytes，
 * 这两步只能留在生成器闭包里（RESULTS §163 记录的缺口）。等长是硬条件：长度不同直接报错，
 * 不补零、不截断。
 */

import * as Blockly from 'blockly/core';

import { TYPE_BYTES } from '@cc/constants/block-types';

export const BYTES_OP_BLOCK_TYPES = ['data_bytes_xor'] as const;

export type BytesOpBlockType = (typeof BYTES_OP_BLOCK_TYPES)[number];

Blockly.Blocks['data_bytes_xor'] = {
  init: function() {
    this.appendValueInput('A')
      .setCheck(TYPE_BYTES)
      .appendField(Blockly.Msg.CRYPTO_BYTES_XOR || 'BytesXor(');
    this.appendValueInput('B')
      .setCheck(TYPE_BYTES)
      .appendField(', ');
    this.appendDummyInput()
      .appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(190);
    this.setTooltip(
      Blockly.Msg.CRYPTO_BYTES_XOR_TOOLTIP ||
        '逐字节异或 A ⊕ B：两段 Bytes 必须等长，结果与输入等长；长度不等或元素越界一律报错，不补零、不截断'
    );
    this.setHelpUrl('');
  }
};
