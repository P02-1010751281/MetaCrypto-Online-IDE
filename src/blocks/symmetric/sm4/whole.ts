/**
 * SM4 整块操作积木块定义 (GB/T 32907-2016)
 *
 * 把原先只存在于内嵌 helper 里的整块操作暴露成两个不可再分的基元：
 * - sm4_key_expand: 128-bit 主密钥 → 32 个轮密钥 rk[0..31] (128 字节)
 * - sm4_encrypt_block: 128-bit 明文分组 + 128-bit 主密钥 → 128-bit 密文分组
 *
 * 与 sm4_sbox / sm4_round_func / sm4_linear_transform 三个原子块共用 SM4 语义，
 * 但不依赖用户在画布上先拼出 32 轮：整块操作是「不可约基元」层的一员。
 */
import * as Blockly from 'blockly/core';
import { TYPE_BYTES } from '@cc/constants/block-types';

export const SM4_WHOLE_BLOCK_TYPES = [
  'sm4_key_expand',
  'sm4_encrypt_block',
] as const;
export type Sm4WholeBlockType = (typeof SM4_WHOLE_BLOCK_TYPES)[number];

Blockly.Blocks['sm4_key_expand'] = {
  init: function () {
    this.appendValueInput('KEY').setCheck(TYPE_BYTES).appendField('SM4 KeyExpand(');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(190);
    this.setTooltip(
      'SM4 密钥扩展: 16 字节主密钥 → 32 个轮密钥 rk[0..31] 依次拼接的 128 字节   [Bytes → Bytes] (GB/T 32907-2016 §6.3)',
    );
    this.setHelpUrl('');
  },
};

Blockly.Blocks['sm4_encrypt_block'] = {
  init: function () {
    this.appendValueInput('STATE').setCheck(TYPE_BYTES).appendField('SM4 Encrypt(');
    this.appendValueInput('KEY').setCheck(TYPE_BYTES).appendField(', key:');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(190);
    this.setTooltip(
      'SM4 单分组加密: 16 字节明文分组 + 16 字节主密钥 → 16 字节密文分组（内部做密钥扩展与 32 轮）   [Bytes & Bytes → Bytes] (GB/T 32907-2016 §6.2)',
    );
    this.setHelpUrl('');
  },
};
