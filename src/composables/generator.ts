import * as Blockly from 'blockly/core';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

import { CODE_LANGUAGES, type CodeLanguage } from '@/constants/code-languages';
import { setPythonPrintFilter } from '@/generators/python';

export function generateCode(
  workspace: Blockly.WorkspaceSvg,
  language: CodeLanguage = CODE_LANGUAGES.PYTHON
): string {
  if (!workspace) {
    console.error('工作空间不存在');
    return '';
  }

  try {
    switch (language) {
      case CODE_LANGUAGES.PYTHON:
        return pythonGenerator.workspaceToCode(workspace as Blockly.Workspace);
      case CODE_LANGUAGES.JAVASCRIPT:
        return javascriptGenerator.workspaceToCode(workspace as Blockly.Workspace);
      default:
        return '';
    }
  } catch (e) {
    console.error('生成代码失败:', e);
    return `// 错误: ${(e as Error).message}`;
  }
}

/**
 * 在「保留输出语句」的模式下生成代码。
 *
 * 预览区展示的是给后端 exec 与导出用的库代码，`print(` 行由生成器的 finish 过滤掉；
 * 浏览器沙箱「运行」要的恰恰是这些输出，所以运行路径必须临时关掉过滤。
 * 这里用 try/finally 保证异常时也恢复，避免一次运行把所有后续预览都变成带 print 的代码。
 */
export function withRunnablePrintOutput<T>(language: CodeLanguage, run: () => T): T {
  if (language !== CODE_LANGUAGES.PYTHON) return run();
  setPythonPrintFilter(false);
  try {
    return run();
  } finally {
    setPythonPrintFilter(true);
  }
}

/** 运行用代码：与预览同一套生成，但保留 `print(` 输出，且不写回预览区。 */
export function generateRunnableCode(
  workspace: Blockly.WorkspaceSvg,
  language: CodeLanguage = CODE_LANGUAGES.PYTHON
): string {
  if (!workspace) return '';
  return withRunnablePrintOutput(language, () => generateCode(workspace, language));
}
