/**
 * BLAKE2b 积木块定义 (RFC 7693)
 *
 * 一次性哈希：MSG → OUTLEN 字节摘要。KEY 为空字节串时为 unkeyed 模式，
 * 1..64 字节时为 keyed 模式（key 补齐到 128 字节后作为第一个块吸收，参数块
 * 的第 8..15 bit 写入 key 长度）。
 *
 * 不支持 salt 与 personalization：这两项目前没有对应输入端口，参数块中保持
 * 全零，因此本块只覆盖 RFC 7693 参数块里 digest_length / key_length 两项。
 *
 * 参考: https://www.rfc-editor.org/rfc/rfc7693
 */
import { TYPE_BYTES, TYPE_NUMBER } from '@cc/constants/block-types';
import * as Blockly from 'blockly/core';

export const BLAKE2B_BLOCK_TYPES = ['blake2b'] as const;

export type Blake2bBlockType = (typeof BLAKE2B_BLOCK_TYPES)[number];

Blockly.Blocks['blake2b'] = {
  init: function () {
    this.appendValueInput('MSG')
      .setCheck(TYPE_BYTES)
      .appendField('BLAKE2b( msg:');
    this.appendValueInput('OUTLEN')
      .setCheck(TYPE_NUMBER)
      .appendField('outLen:');
    this.appendValueInput('KEY').setCheck(TYPE_BYTES).appendField('key:');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(200);
    this.setTooltip(
      'BLAKE2b 摘要（RFC 7693）：MSG 为字节串或 UTF-8 文本，OUTLEN 取 1..64 字节；' +
        'KEY 为空字节串时按 unkeyed 计算，1..64 字节时按 keyed 计算（key 补齐到 128 字节作为首块）。' +
        '不支持 salt 与 personalization。' +
        '向量覆盖：RFC 7693 附录 A 的 "abc"、官方 blake2b-kat.txt 的 key=000102…3f 组、' +
        '以及 outlen=32/20 的变长输出。',
    );
    this.setHelpUrl('https://www.rfc-editor.org/rfc/rfc7693');
  },
};
