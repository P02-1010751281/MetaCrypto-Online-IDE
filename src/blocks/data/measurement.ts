import * as Blockly from 'blockly/core';
import { TYPE_BYTES, TYPE_NUMBER } from '@cc/constants/block-types';

export const MEASUREMENT_BLOCK_TYPES = [
  'data_bit_length',
  'data_byte_length',
  'data_block_count'
] as const;

export type MeasurementBlockType = typeof MEASUREMENT_BLOCK_TYPES[number];

Blockly.Blocks['data_bit_length'] = {
  init: function() {
    this.appendDummyInput()
      .appendField(Blockly.Msg.CRYPTO_MEASURE_BIT_LENGTH || 'Bit Length(');
    this.appendValueInput('X')
      .setCheck(null);
    this.appendDummyInput()
      .appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_NUMBER);
    this.setColour(200);
    this.setTooltip(Blockly.Msg.CRYPTO_MEASURE_BIT_LENGTH_TOOLTIP || 'Return the bit length of the input');
    this.setHelpUrl('');
  }
};

Blockly.Blocks['data_byte_length'] = {
  init: function() {
    this.appendDummyInput()
      .appendField(Blockly.Msg.CRYPTO_MEASURE_BYTE_LENGTH || 'Byte Length(');
    this.appendValueInput('X')
      .setCheck(null);
    this.appendDummyInput()
      .appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_NUMBER);
    this.setColour(200);
    this.setTooltip(Blockly.Msg.CRYPTO_MEASURE_BYTE_LENGTH_TOOLTIP || 'Return the byte length of the input');
    this.setHelpUrl('');
  }
};

/**
 * 分组块数 ⌈len(X)/SIZE⌉。
 *
 * 这是各标准里「按固定分组长度切分」的循环上界：SP 800-38B §6.2 的 n = ⌈len(M)/b⌉、
 * SP 800-38D §7.1 的 m = ⌈len(P)/128⌉。单独成块的理由不是省事，而是别让它被三四个
 * 数学块拼出来之后类型/取整口径漂移（`math_round` 的 ROUNDUP 与「整除」写法在 0 长度、
 * 非整数 size 上的结果并不一致）。
 *
 * 只补这一处：切分本身由 `data_bytes_slice` 取第 i 块，拼接由 `data_bytes_concat`，
 * 末块补齐由 `data_bytes_pad`。
 */
Blockly.Blocks['data_block_count'] = {
  init: function() {
    this.appendValueInput('X')
      .setCheck(TYPE_BYTES)
      .appendField(Blockly.Msg.CRYPTO_BLOCK_COUNT || 'Block Count(');
    this.appendValueInput('SIZE')
      .setCheck(TYPE_NUMBER)
      .appendField(' size:');
    this.appendDummyInput()
      .appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_NUMBER);
    this.setColour(200);
    this.setTooltip(
      Blockly.Msg.CRYPTO_BLOCK_COUNT_TOOLTIP ||
        '按分组长度 SIZE 计算的块数 ⌈len(X)/SIZE⌉：SIZE 须为正安全整数，空输入得 0；用于「逐块处理」循环的次数'
    );
    this.setHelpUrl('');
  }
};
