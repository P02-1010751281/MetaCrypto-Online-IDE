import * as Blockly from 'blockly/core';

import { TYPE_BYTES, TYPE_INT_LIST } from '@cc/constants/block-types';

export const CONVERT_BLOCK_TYPES = [
  'data_convert_to_int',
  'data_convert_bits_to_bytes',
  'data_convert_bytes_to_bits',
  'data_bytes_to_int_list',
  'data_int_list_to_bytes'
] as const;

export type ConvertBlockType = typeof CONVERT_BLOCK_TYPES[number];

Blockly.Blocks['data_convert_to_int'] = {
  init: function() {
    this.appendDummyInput()
      .appendField(Blockly.Msg.CRYPTO_CONVERT_TO_INT || 'Convert to Int');
    this.appendValueInput('VAR')
      .setCheck(null)
      .appendField(Blockly.Msg.CRYPTO_CONVERT_VAR || 'Var');
    this.setInputsInline(true);
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setColour(160);
    this.setTooltip(Blockly.Msg.CRYPTO_CONVERT_TO_INT_TOOLTIP || 'Convert variable to integer type, assign result to itself');
    this.setHelpUrl('');
  }
};

Blockly.Blocks['data_convert_bits_to_bytes'] = {
  init: function() {
    this.appendValueInput('BYTES')
      .setCheck(null)
      .appendField(Blockly.Msg.CRYPTO_CONVERT_BYTES || 'Bytes');
    this.appendDummyInput()
      .appendField('=');
    this.appendValueInput('BITS')
      .setCheck(null)
      .appendField(Blockly.Msg.CRYPTO_CONVERT_BITS || 'Bit String');
    this.setInputsInline(true);
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setColour(160);
    this.setTooltip(Blockly.Msg.CRYPTO_CONVERT_BITS_TO_BYTES_TOOLTIP || 'Convert bit string to bytes');
    this.setHelpUrl('');
  }
};

Blockly.Blocks['data_convert_bytes_to_bits'] = {
  init: function() {
    this.appendValueInput('BITS')
      .setCheck(null)
      .appendField(Blockly.Msg.CRYPTO_CONVERT_BITS || 'Bit String');
    this.appendDummyInput()
      .appendField('=');
    this.appendValueInput('BYTES')
      .setCheck(null)
      .appendField(Blockly.Msg.CRYPTO_CONVERT_BYTES || 'Bytes');
    this.setInputsInline(true);
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setColour(160);
    this.setTooltip(Blockly.Msg.CRYPTO_CONVERT_BYTES_TO_BITS_TOOLTIP || 'Convert bytes to bit string');
    this.setHelpUrl('');
  }
};

/**
 * `Bytes` → `IntList` 的显式转换（表达式块）。
 *
 * 为什么需要它：A 线 SP 800-38B §6.1 的 K1/K2 分解里，`L` 的产物是 `Bytes`，
 * 而 `cmac_double` 的入口是 `IntList`，画布会直接拒绝这次连接（RESULTS §55.3）。
 * 按 TYPE_CONVERSION_RULES，这类跨域搬运必须是**显式转换**，不能靠静默强转：
 * 生成代码逐元素校验 0..255，越界与类型不符都大声失败，不做截断。
 */
Blockly.Blocks['data_bytes_to_int_list'] = {
  init: function() {
    this.appendValueInput('BYTES')
      .setCheck(TYPE_BYTES)
      .appendField(Blockly.Msg.CRYPTO_BYTES_TO_INT_LIST || 'Bytes → IntList(');
    this.appendDummyInput()
      .appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_INT_LIST);
    this.setColour(160);
    this.setTooltip(
      Blockly.Msg.CRYPTO_BYTES_TO_INT_LIST_TOOLTIP ||
        'Bytes → IntList：逐元素转成 0..255 的整数（顺序不变；不是按位运算）'
    );
    this.setHelpUrl('');
  }
};

/**
 * `IntList` → `Bytes` 的显式转换（表达式块），与 `data_bytes_to_int_list` 互逆。
 *
 * 为什么必须单独一块：画布上另有两个「IntList → Bytes」块，取值域都不是逐字节——
 * `pq_byte_encode` 是 FIPS 203 的 ByteEncode_d（固定 256 个系数、按 d 位打包），
 * `hash_state_to_bytes` 按 32/64 位状态字大端串接。判据拿它们当转换用时类型门会放行、
 * 取值是错的（RESULTS §163），所以这条反向转换必须有自己的块与自己的校验。
 */
Blockly.Blocks['data_int_list_to_bytes'] = {
  init: function() {
    this.appendValueInput('INT_LIST')
      .setCheck(TYPE_INT_LIST)
      .appendField(Blockly.Msg.CRYPTO_INT_LIST_TO_BYTES || 'IntList → Bytes(');
    this.appendDummyInput()
      .appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(160);
    this.setTooltip(
      Blockly.Msg.CRYPTO_INT_LIST_TO_BYTES_TOOLTIP ||
        'IntList → Bytes：逐元素取 0..255 的整数按顺序拼成字节串（显式转换，不是按位运算；越界/非整数/布尔一律拒绝）'
    );
    this.setHelpUrl('');
  }
};
