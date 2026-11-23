/**
 * 摘要装配块（FIPS 180-4 §6 步骤 5–6）
 *
 * - hash_state_to_bytes: 把若干状态字按大端串成摘要字节（§6 输出变换）
 * - hash_truncate: 按变体取左起 t bit（§7 截断，t 为 8 的整数倍）
 *
 * 这两个步骤此前只存在于一次性哈希块的生成器闭包里，画布上无法逐步核；
 * 拆成独立块后，「状态字 → 摘要字节 → 按变体截断」可以在画布上逐段接线。
 * 参考: https://csrc.nist.gov/pubs/fips/180-4/upd1/final
 */
import { TYPE_BYTES, TYPE_INT_LIST } from '@cc/constants/block-types';
import * as Blockly from 'blockly/core';

export const DIGEST_BLOCK_TYPES = ['hash_state_to_bytes', 'hash_truncate'] as const;

export type DigestBlockType = (typeof DIGEST_BLOCK_TYPES)[number];

// 状态字 → 摘要字节（大端）。字宽决定每个字占 4 或 8 字节，字数由输入列表长度决定：
// SHA-1 为 5 个 32-bit 字、SHA-224/256 为 8 个 32-bit 字、SHA-384/512 为 8 个 64-bit 字。
Blockly.Blocks['hash_state_to_bytes'] = {
  init: function () {
    this.appendValueInput('STATE')
      .setCheck(TYPE_INT_LIST)
      .appendField('StateToBytes( state:');
    this.appendDummyInput()
      .appendField(' word:')
      .appendField(
        new Blockly.FieldDropdown([
          ['32-bit', '32'],
          ['64-bit', '64'],
        ]),
        'WORDBITS',
      );
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(200);
    this.setTooltip(
      'Digest output transform: concatenate state words big-endian — FIPS 180-4 §6（每字 32 或 64 bit，字数由输入决定）',
    );
    this.setHelpUrl('https://csrc.nist.gov/pubs/fips/180-4/final');
  },
};

// 按变体截断（FIPS 180-4 §7）：取摘要左起 t bit，t ∈ {224, 256, 384, 512}，均按字节对齐。
Blockly.Blocks['hash_truncate'] = {
  init: function () {
    this.appendValueInput('DIGEST')
      .setCheck(TYPE_BYTES)
      .appendField('Truncate( digest:');
    this.appendDummyInput()
      .appendField(' size:')
      .appendField(
        new Blockly.FieldDropdown([
          ['224 bits', '224'],
          ['256 bits', '256'],
          ['384 bits', '384'],
          ['512 bits', '512'],
        ]),
        'SIZE',
      );
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_BYTES);
    this.setColour(200);
    this.setTooltip(
      'Digest truncation: leftmost t bits (t = 224/256/384/512, byte-aligned) — FIPS 180-4 §7；输入短于 t bit 时拒绝',
    );
    this.setHelpUrl('https://csrc.nist.gov/pubs/fips/180-4/final');
  },
};
