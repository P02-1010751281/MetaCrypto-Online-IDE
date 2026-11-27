/**
 * SHA-256 积木块定义 (FIPS 180-4)
 *
 * - pad: 消息填充 (1 || 0* || len), 对齐 512-bit 块
 * - compress: Merkle-Damgård 压缩函数 (64 轮)
 *
 * 参考: https://csrc.nist.gov/pubs/fips/180-4/upd1/final
 */
import { TYPE_BYTES, TYPE_INT_LIST, TYPE_WORDS32 } from '@cc/constants/block-types';
import * as Blockly from 'blockly/core';

export const SHA256_BLOCK_TYPES = [
  'hash_sha256_pad',
  'hash_sha256_pad_text',
  'hash_sha256_pad_hex',
  'hash_sha256_compress',
  'hash_sha256_schedule',
  'hash_sha256_compress_w',
  'hash_sha224_hash',
] as const;

export type Sha256BlockType = (typeof SHA256_BLOCK_TYPES)[number];

Blockly.Blocks['hash_sha256_pad'] = {
  init: function () {
    this.appendValueInput('INPUT')
      .setCheck(null)
      .appendField(Blockly.Msg.CRYPTO_SHA256_PAD || 'SHA-256 Pad');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(200);
    this.setTooltip(
      Blockly.Msg.CRYPTO_SHA256_PAD_TOOLTIP ||
        'SHA-256 message padding (1 || 0* || len) — FIPS 180-4 §5.1.1',
    );
    this.setHelpUrl('');
  },
};

Blockly.Blocks['hash_sha256_pad_text'] = {
  init: function () {
    this.appendValueInput('INPUT')
      .setCheck(null)
      .appendField(Blockly.Msg.CRYPTO_SHA256_PAD_TEXT || 'SHA-256 Text Pad');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(200);
    this.setTooltip(
      Blockly.Msg.CRYPTO_SHA256_PAD_TEXT_TOOLTIP ||
        'SHA-256 text string padding (UTF-8) — FIPS 180-4 §5.1.1',
    );
    this.setHelpUrl('');
  },
};

Blockly.Blocks['hash_sha256_pad_hex'] = {
  init: function () {
    this.appendValueInput('INPUT')
      .setCheck(null)
      .appendField(Blockly.Msg.CRYPTO_SHA256_PAD_HEX || 'SHA-256 Hex Pad');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(200);
    this.setTooltip(
      Blockly.Msg.CRYPTO_SHA256_PAD_HEX_TOOLTIP || 'SHA-256 hex string padding — FIPS 180-4 §5.1.1',
    );
    this.setHelpUrl('');
  },
};

// SHA-256 compression: CF(V, W) → 8-word state XOR
Blockly.Blocks['hash_sha256_compress'] = {
  init: function () {
    this.appendDummyInput().appendField(
      Blockly.Msg.CRYPTO_SHA256_COMPRESS || 'SHA-256 Compress',
    );
    // V 收紧为 Words32（8×uint32 状态字）；W 仍是填充后的 512-bit 分组，来源多样
    //（hash_sha256_pad 的输出或 data_value 的数组字面量），收紧会破坏既有 demo。
    // Words32 的唯一生产者是 data_int_list_to_words32（显式约减到 mod 2^32）。
    this.appendValueInput('V').setCheck(TYPE_WORDS32).appendField('V=');
    this.appendValueInput('W').setCheck(null).appendField('W=');
    this.setInputsInline(true);
    // 输出也是 8 个状态字：Merkle–Damgård 链要求上一块的结果能直接喂下一块的 V。
    // 若留 IntList，多分组哈希（compress → 下一个 compress 的 V）会在连接期被拒。
    this.setOutput(true, TYPE_WORDS32);
    this.setColour(200);
    this.setTooltip(
      Blockly.Msg.CRYPTO_SHA256_COMPRESS_TOOLTIP ||
        'SHA-256 compression function, whole block: OUT = CF(V, M) — FIPS 180-4 §6.2.2 steps 1–4（W 输入为填充后的 512-bit 分组，消息调度在内部展开）',
    );
    this.setHelpUrl('');
  },
};

// SHA-256 消息扩展（FIPS 180-4 §6.2.2 步骤 1）：512-bit 分组 → W[0..63] 共 64 个 32-bit 字。
// 与 hash_sha256_compress（步骤 1–4）分开，是为了让标准里的「调度」这一步在画布上可见。
Blockly.Blocks['hash_sha256_schedule'] = {
  init: function () {
    this.appendValueInput('BLOCK')
      .setCheck(null)
      .appendField(Blockly.Msg.CRYPTO_SHA256_SCHEDULE || 'SHA256-Schedule( block:');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_INT_LIST);
    this.setColour(200);
    this.setTooltip(
      Blockly.Msg.CRYPTO_SHA256_SCHEDULE_TOOLTIP ||
        'SHA-256 message schedule: 512-bit block → W[0..63] — FIPS 180-4 §6.2.2 step 1',
    );
    this.setHelpUrl('https://csrc.nist.gov/pubs/fips/180-4/final');
  },
};

// SHA-256 压缩函数（FIPS 180-4 §6.2.2 步骤 2–4）：给定已展开的 64 字调度。
Blockly.Blocks['hash_sha256_compress_w'] = {
  init: function () {
    this.appendDummyInput().appendField(
      Blockly.Msg.CRYPTO_SHA256_COMPRESS_W || 'SHA256-CompressW(',
    );
    this.appendValueInput('V').setCheck(TYPE_WORDS32).appendField('v:');
    this.appendValueInput('W').setCheck(TYPE_INT_LIST).appendField(' w:');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    // 与 hash_sha256_compress 保持一致：V 进、状态字出，两者都是 Words32。
    // 曾经 V 是 setCheck(null)、输出是 IntList，两个变体对同一个算法给出不同契约。
    this.setOutput(true, TYPE_WORDS32);
    this.setColour(200);
    this.setTooltip(
      Blockly.Msg.CRYPTO_SHA256_COMPRESS_W_TOOLTIP ||
        'SHA-256 compression given the expanded schedule: OUT = CF(V, W) — FIPS 180-4 §6.2.2 steps 2–4',
    );
    this.setHelpUrl('https://csrc.nist.gov/pubs/fips/180-4/final');
  },
};

// 独立 SHA-224 一键封装块（FIPS 180-4）：复用 sha256 pad/compress 核，
// 换 SHA-224 初值 IV + 截断到 28 字节（224/8）。
Blockly.Blocks['hash_sha224_hash'] = {
  init: function () {
    this.appendValueInput('MSG')
      .setCheck(null)
      .appendField(Blockly.Msg.CRYPTO_SHA224_HASH || 'SHA-224 Hash(');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(200);
    this.setTooltip(
      Blockly.Msg.CRYPTO_SHA224_HASH_TOOLTIP ||
        'SHA-224 one-shot hash (FIPS 180-4 §6.3, IV per §5.3.2): sha256 core with SHA-224 IV, 28-byte output',
    );
    this.setHelpUrl('https://csrc.nist.gov/pubs/fips/180-4/final');
  },
};
