/**
 * SHA-1 积木块定义（FIPS 180-4 §6.1）
 *
 * - hash_sha1_schedule: 消息扩展（§6.1.2 步骤 1）：512-bit 分组 → W[0..79]
 * - hash_sha1_compress_w: 给定已展开调度的压缩（§6.1.2 步骤 2–4）：5 字状态
 * - hash_sha1_hash: 一次性摘要（§6.1.3，IV 按 §5.3.1，填充按 §5.1.1）
 *
 * SHA-1 的状态是 5 个 32-bit 字（160 bit），与 SHA-2 的 8 字不同；
 * 摘要是这 5 个字按大端串成的 20 字节。
 * 参考: https://csrc.nist.gov/pubs/fips/180-4/upd1/final
 */
import { TYPE_BYTES, TYPE_INT_LIST } from '@cc/constants/block-types';
import * as Blockly from 'blockly/core';

export const SHA1_BLOCK_TYPES = [
  'hash_sha1_schedule',
  'hash_sha1_compress_w',
  'hash_sha1_hash',
] as const;

export type Sha1BlockType = (typeof SHA1_BLOCK_TYPES)[number];

// SHA-1 消息扩展（FIPS 180-4 §6.1.2 步骤 1）：512-bit 分组 → W[0..79] 共 80 个 32-bit 字。
Blockly.Blocks['hash_sha1_schedule'] = {
  init: function () {
    this.appendValueInput('BLOCK')
      .setCheck(null)
      .appendField('SHA1-Schedule( block:');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_INT_LIST);
    this.setColour(200);
    this.setTooltip(
      'SHA-1 message schedule: 512-bit block → W[0..79] — FIPS 180-4 §6.1.2 step 1',
    );
    this.setHelpUrl('https://csrc.nist.gov/pubs/fips/180-4/final');
  },
};

// SHA-1 压缩函数（FIPS 180-4 §6.1.2 步骤 2–4）：给定已展开的 80 字调度，返回 5 个状态字。
Blockly.Blocks['hash_sha1_compress_w'] = {
  init: function () {
    this.appendDummyInput().appendField('SHA1-CompressW(');
    this.appendValueInput('V').setCheck(null).appendField('v:');
    this.appendValueInput('W').setCheck(TYPE_INT_LIST).appendField(' w:');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_INT_LIST);
    this.setColour(200);
    this.setTooltip(
      'SHA-1 compression given the expanded schedule: v (5 words) + W[0..79] → 5 words — FIPS 180-4 §6.1.2 steps 2–4',
    );
    this.setHelpUrl('https://csrc.nist.gov/pubs/fips/180-4/final');
  },
};

// 一次性 SHA-1 摘要（FIPS 180-4 §6.1.3）：填充 §5.1.1 + IV §5.3.1 + 20 字节输出。
Blockly.Blocks['hash_sha1_hash'] = {
  init: function () {
    this.appendValueInput('MSG')
      .setCheck(null)
      .appendField('SHA1-Hash( msg:');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(200);
    this.setTooltip(
      'SHA-1 one-shot hash (FIPS 180-4 §6.1.3, IV per §5.3.1, padding per §5.1.1): 20-byte output',
    );
    this.setHelpUrl('https://csrc.nist.gov/pubs/fips/180-4/final');
  },
};
