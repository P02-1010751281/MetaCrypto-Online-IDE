import * as Blockly from 'blockly/core';

import { TYPE_BYTES, TYPE_INT_LIST, TYPE_WORDS32 } from '@cc/constants/block-types';

export const CONVERT_BLOCK_TYPES = [
  'data_convert_to_int',
  'data_convert_bits_to_bytes',
  'data_convert_bytes_to_bits',
  'data_bytes_to_int_list',
  'data_int_list_to_bytes',
  'data_int_list_to_words32'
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

/**
 * `IntList` → `Words32` 的显式转换（表达式块）：8 个整数约到 mod 2³² 的规范代表元。
 *
 * 为什么必须单独一块：
 *
 *   1. `Words32` 的端口契约是「长度 8 且值在 0…2³²−1」。若允许任意 `IntList` 直接
 *      接进 `hash_sha256_compress` 的 `V`，靠 Blockly 的交集检查只能拦类型标签，拦不住
 *      「传了负数」或「传了 9 个元素」——后者要到生成代码的运行期才报错，学习者看到的是
 *      一串栈回溯而不是「这一步不合法」。
 *   2. 负整数与 >2³²−1 的整数在这里**明确约减**（`& 0xFFFFFFFF`），是语义动作而不是
 *      静默强转：Python/JS 都落 `number[]`/`list[int]`，但值域已规范到 0…2³²−1。
 *
 * 判据同全仓库（`TYPE_U64` 先例）：有损转换必须显式进块，不能靠隐式 coercion。
 * 越界不拒绝而是约减，因为 mod 2³² 是 SH 族状态字的定义域；长度不等于 8 才拒绝。
 */
Blockly.Blocks['data_int_list_to_words32'] = {
  init: function() {
    this.appendValueInput('INT_LIST')
      .setCheck(TYPE_INT_LIST)
      .appendField(Blockly.Msg.CRYPTO_INT_LIST_TO_WORDS32 || 'IntList → Words32(');
    this.appendDummyInput()
      .appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_WORDS32);
    this.setColour(160);
    this.setTooltip(
      Blockly.Msg.CRYPTO_INT_LIST_TO_WORDS32_TOOLTIP ||
        'IntList → Words32：把 8 个整数约到 mod 2^32 的规范代表元（0…2^32−1），供 SHA-256 状态槽位使用；长度不等于 8 时运行期拒绝'
    );
    this.setHelpUrl('https://csrc.nist.gov/pubs/fips/180-4/upd1/final');
  }
};
