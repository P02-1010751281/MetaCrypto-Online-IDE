/**
 * AES 整块基元 —— 密钥扩展、单分组加密、单分组解密
 *
 * 这三个块补的是「块层缺少基元」的缺口：在这之前，完整 AES 单分组变换只以
 * `modes/*` 生成器内嵌 helper 的形式存在，于是 `mode_ecb/cbc/ctr`、`cmac_mac`、
 * `xts_encrypt` 都无法由更小的块拼出来（属于「假不可约」，不是真的原子）。
 *
 * 与原子轮块（aes_sub_bytes/... ）的分工：
 *   - 原子轮块 = FIPS 197 §5.1 的单个变换，供逐轮教学
 *   - 本文件 = §5.1 Algorithm 1（Cipher）与 §5.2（KeyExpansion）的整块形式
 *
 * 参考：FIPS 197 — https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.197.pdf
 */
import * as Blockly from 'blockly/core';
import { TYPE_BYTES } from '@cc/constants/block-types';

export const AES_WHOLE_BLOCK_TYPES = [
  'aes_key_expand',
  'aes_encrypt_block',
  'aes_decrypt_block',
] as const;

export type AesWholeBlockType = (typeof AES_WHOLE_BLOCK_TYPES)[number];

const FIPS197 = 'https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.197.pdf';

Blockly.Blocks['aes_key_expand'] = {
  init: function () {
    this.appendValueInput('KEY').setCheck(TYPE_BYTES).appendField('AES KeyExpansion(');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(180);
    this.setTooltip(
      'AES-128 密钥扩展 (FIPS 197 §5.2 Algorithm 2)：key 16 字节 → 176 字节轮密钥 w[0..43]，' +
        '按 rk[round] = w[16·round .. 16·round+15] 切片后交给 AES AddRoundKey。' +
        '  [Bytes → Bytes]',
    );
    this.setHelpUrl(FIPS197);
  },
};

Blockly.Blocks['aes_encrypt_block'] = {
  init: function () {
    this.appendValueInput('STATE').setCheck(TYPE_BYTES).appendField('AES EncryptBlock(');
    this.appendValueInput('KEY').setCheck(TYPE_BYTES).appendField(', key:');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(180);
    this.setTooltip(
      'AES-128 单分组加密 (FIPS 197 §5.1 Algorithm 1)：16 字节状态 + 16 字节密钥 → 16 字节密文，' +
        '内部完成密钥扩展与 10 轮。不要与「原子轮块」混用：本块是整块基元。' +
        '  [Bytes & Bytes → Bytes]',
    );
    this.setHelpUrl(FIPS197);
  },
};

Blockly.Blocks['aes_decrypt_block'] = {
  init: function () {
    this.appendValueInput('STATE').setCheck(TYPE_BYTES).appendField('AES DecryptBlock(');
    this.appendValueInput('KEY').setCheck(TYPE_BYTES).appendField(', key:');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(180);
    this.setTooltip(
      'AES-128 单分组解密 (FIPS 197 §5.3 Algorithm 3, InvCipher)：16 字节密文 + 16 字节密钥 → 16 字节明文。' +
        '  [Bytes & Bytes → Bytes]',
    );
    this.setHelpUrl(FIPS197);
  },
};
