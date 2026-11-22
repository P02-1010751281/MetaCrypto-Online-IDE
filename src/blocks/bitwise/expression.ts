import * as Blockly from 'blockly/core';

import { TYPE_BOOLEAN, TYPE_NUMBER, TYPE_U64 } from '@cc/constants/block-types';

export const EXPRESSION_BLOCK_TYPES = [
  'bit_expr_infix'
] as const;

export type ExpressionBlockType = typeof EXPRESSION_BLOCK_TYPES[number];

Blockly.Blocks['bit_expr_infix'] = {
  init: function() {
    const dropdown = new Blockly.FieldDropdown(() => [
      [Blockly.Msg.CRYPTO_LOGIC_XOR || 'XOR', 'XOR'],
      [Blockly.Msg.CRYPTO_LOGIC_AND || 'AND', 'AND'],
      [Blockly.Msg.CRYPTO_LOGIC_OR || 'OR', 'OR'],
      ['=', 'EQ']
    ]);
    // 结果恒为布尔的 `=` 分支才接受 64 位值；XOR/AND/OR 是 32 位值通道，逐字节保持原口径。
    // 检查随 OP 切换：载入时 Blockly 先应用字段、再连子块，所以 U64 子块不会因检查未就位被丢。
    dropdown.setValidator((operation) => {
      const isEquality = operation === 'EQ';
      this.setOutput(true, isEquality ? TYPE_BOOLEAN : TYPE_NUMBER);
      const checks = isEquality ? [TYPE_NUMBER, TYPE_U64] : TYPE_NUMBER;
      const inputA = this.getInput('A');
      const inputB = this.getInput('B');
      inputA?.setCheck(checks);
      inputB?.setCheck(checks);
      return operation;
    });
    this.appendValueInput('A')
      .setCheck(TYPE_NUMBER);
    this.appendDummyInput()
      .appendField(dropdown, 'OP');
    this.appendValueInput('B')
      .setCheck(TYPE_NUMBER);
    this.setInputsInline(true);
    this.setOutput(true, TYPE_NUMBER);
    this.setColour(200);
    this.setTooltip(Blockly.Msg.CRYPTO_EXPR_INFIX_TOOLTIP || '可插入表达式块：支持XOR、AND、OR、=');
    this.setHelpUrl('');
  }
};
