import { pythonGenerator } from 'blockly/python';
import type { Block } from 'blockly/core';

/** `ctrl_abort`：抛错中止（Python 侧用 `ValueError`，与 JS 的 `Error` 同口径）。 */
pythonGenerator.forBlock['ctrl_abort'] = function (block: Block): string {
  const message = JSON.stringify(block.getFieldValue('MESSAGE') || 'aborted');
  return 'raise ValueError(' + message + ')\n';
};
