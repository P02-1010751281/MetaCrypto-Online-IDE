import { javascriptGenerator } from 'blockly/javascript';
import type { Block } from 'blockly/core';

/**
 * `ctrl_abort`：抛错中止。
 *
 * 生成的文本用 `JSON.stringify` 转义，避免用户填的引号/反斜杠把字面量截断；
 * 同一份转义对 Python 也合法（双引号字符串 + \uXXXX 转义）。
 */
javascriptGenerator.forBlock['ctrl_abort'] = function (block: Block): string {
  const message = JSON.stringify(block.getFieldValue('MESSAGE') || 'aborted');
  return 'throw new Error(' + message + ');\n';
};
