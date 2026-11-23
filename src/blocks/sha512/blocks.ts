/**
 * SHA-512 / SHA-384 积木块定义（FIPS 180-4，64 位字）
 *
 * 补齐 SHA-2 系列缺失：SHA-512（8×64-bit 状态、1024-bit 块、80 轮）。
 * SHA-384 复用同一 64 位核（不同 IV + 截断到 48 字节），由 demo/模板完成。
 */
import { TYPE_BYTES, TYPE_INT_LIST } from '@cc/constants/block-types';
import * as Blockly from 'blockly/core';

export const SHA512_BLOCK_TYPES = [
  'hash_sha512_pad',
  'hash_sha512_compress',
  'hash_sha512_schedule',
  'hash_sha512_compress_w',
  'hash_sha512_hash',
] as const;

export type Sha512BlockType = (typeof SHA512_BLOCK_TYPES)[number];

// SHA-512 填充：1024-bit 块，128-bit 大端长度字段
Blockly.Blocks['hash_sha512_pad'] = {
  init: function () {
    this.appendValueInput('INPUT')
      .setCheck(TYPE_BYTES)
      .appendField('SHA512-Pad( msg:');
    this.appendDummyInput().appendField(')');
    this.setOutput(true, TYPE_BYTES);
    this.setColour(180);
    this.setTooltip(
      Blockly.Msg.CRYPTO_SHA512_PAD_TOOLTIP ||
        'SHA-512 padding (FIPS 180-4 §5.1.2): 0x80 + zeros to 1024-bit blocks, 128-bit big-endian length',
    );
    this.setHelpUrl('https://csrc.nist.gov/pubs/fips/180-4/final');
  },
};

// SHA-512 压缩函数：8×64-bit 状态 + 80×64-bit 消息调度 → 8×64-bit
Blockly.Blocks['hash_sha512_compress'] = {
  init: function () {
    this.appendValueInput('V')
      .setCheck(TYPE_INT_LIST)
      .appendField('SHA512-Compress( v:');
    this.appendValueInput('W').setCheck(null).appendField(' w:');
    this.appendDummyInput().appendField(')');
    this.setOutput(true, TYPE_INT_LIST);
    this.setColour(180);
    this.setTooltip(
      Blockly.Msg.CRYPTO_SHA512_COMPRESS_TOOLTIP ||
        'SHA-512 compression, whole block (64-bit words, 80 rounds): v (8 words) + 1024-bit block → 8 words — FIPS 180-4 §6.4.2 steps 1–4（调度在内部展开）',
    );
    this.setHelpUrl('https://csrc.nist.gov/pubs/fips/180-4/final');
  },
};

// SHA-512 消息扩展（FIPS 180-4 §6.4.2 步骤 1）：1024-bit 分组 → W[0..79] 共 80 个 64-bit 字。
// 与 hash_sha512_compress（步骤 1–4）分开，是为了让标准里的「调度」这一步在画布上可见。
Blockly.Blocks['hash_sha512_schedule'] = {
  init: function () {
    this.appendValueInput('BLOCK')
      .setCheck(null)
      .appendField('SHA512-Schedule( block:');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_INT_LIST);
    this.setColour(180);
    this.setTooltip(
      Blockly.Msg.CRYPTO_SHA512_SCHEDULE_TOOLTIP ||
        'SHA-512 message schedule: 1024-bit block → W[0..79] — FIPS 180-4 §6.4.2 step 1',
    );
    this.setHelpUrl('https://csrc.nist.gov/pubs/fips/180-4/final');
  },
};

// SHA-512 压缩函数（FIPS 180-4 §6.4.2 步骤 2–4）：给定已展开的 80 字调度。
Blockly.Blocks['hash_sha512_compress_w'] = {
  init: function () {
    this.appendDummyInput().appendField('SHA512-CompressW(');
    this.appendValueInput('V').setCheck(null).appendField('v:');
    this.appendValueInput('W').setCheck(TYPE_INT_LIST).appendField(' w:');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_INT_LIST);
    this.setColour(180);
    this.setTooltip(
      Blockly.Msg.CRYPTO_SHA512_COMPRESS_W_TOOLTIP ||
        'SHA-512 compression given the expanded schedule: v + W[0..79] → 8 words — FIPS 180-4 §6.4.2 steps 2–4',
    );
    this.setHelpUrl('https://csrc.nist.gov/pubs/fips/180-4/final');
  },
};

// 独立 SHA-384/512 封装块（FIPS 180-4）：msg + SIZE 下拉 → 摘要字节（内嵌正确 IV + 截断）
Blockly.Blocks['hash_sha512_hash'] = {
  init: function () {
    this.appendValueInput('MSG')
      .setCheck(TYPE_BYTES)
      .appendField('SHA512-Hash( msg:');
    this.appendDummyInput().appendField(' size:').appendField(
      new Blockly.FieldDropdown(
        ['224', '256', '384', '512'].map((s) => [s + ' bits', s]),
        (v: string) => {
          this.size = v;
          return v;
        },
      ),
      'SIZE',
    );
    this.appendDummyInput().appendField(')');
    this.setOutput(true, TYPE_BYTES);
    this.setColour(180);
    this.setTooltip(
      Blockly.Msg.CRYPTO_SHA512_HASH_TOOLTIP ||
        'SHA-224/256/384/512 one-shot hash (FIPS 180-4 §6.4.2、§6.5–§6.7，IV per §5.3.4–§5.3.6): 64-bit core, size/8 bytes output',
    );
    this.setHelpUrl('https://csrc.nist.gov/pubs/fips/180-4/final');
  },
};
