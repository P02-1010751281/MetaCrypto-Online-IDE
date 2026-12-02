/**
 * 中止块（`ctrl_abort`）
 *
 * 语义：在所属过程里抛错并中止——JavaScript 生成 `throw new Error(...)`，
 * Python 生成 `raise ValueError(...)`。
 *
 * 为什么单独成块：`ccm_decrypt`、`xts_encrypt` 这类端点的完整语义包含
 * 「校验/认证不通过即中止」，而画布上原本没有任何中止手段——`crypto_return`
 * 只能提前返回一个值，表达不出「拒绝」这一态。补上这一块之后，这些端点才能
 * 只用基元等价比出来，包括失败路径。
 */
import * as Blockly from 'blockly/core';

export const ABORT_BLOCK_TYPES = ['ctrl_abort'] as const;

export type AbortBlockType = (typeof ABORT_BLOCK_TYPES)[number];

Blockly.Blocks['ctrl_abort'] = {
  init: function () {
    this.appendDummyInput()
      .appendField(Blockly.Msg.CRYPTO_ABORT || 'Abort(')
      .appendField(new Blockly.FieldTextInput('aborted'), 'MESSAGE')
      .appendField(')');
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setColour(120);
    this.setTooltip(
      Blockly.Msg.CRYPTO_ABORT_TOOLTIP ||
        '中止当前过程并抛错：JavaScript 为 throw new Error(文本)，Python 为 raise ValueError(文本)；用于「校验/认证不通过即拒绝」的失败路径，后续语句不会执行',
    );
    this.setHelpUrl('');
  },
};
