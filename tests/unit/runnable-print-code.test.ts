// @vitest-environment jsdom
/**
 * 「运行」必须能拿到 text_print 的输出。
 *
 * 预览区展示的是给后端 exec 与导出用的库代码，生成器的 finish 会把 `print(` 行过滤掉；
 * 运行路径如果不临时关掉这道过滤，沙箱里只会执行函数定义、输出面板永远是空的
 * （2026-11-21 实测：Python 模式点运行恒为「（运行结束，无输出）」）。
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { describe, expect, it } from 'vitest';

import '@/blocks/data';
import '@/generators/javascript';
import '@/generators/python';
import {
  generateCode,
  generateRunnableCode,
  withRunnablePrintOutput,
} from '@/composables/generator';

setLocale(enMessages as unknown as Record<string, string>);

function printWorkspace(): Blockly.Workspace {
  const workspace = new Blockly.Workspace();
  const print = workspace.newBlock('text_print');
  const number = workspace.newBlock('math_number');
  number.setFieldValue('42', 'NUM');
  print.getInput('TEXT')!.connection!.connect(number.outputConnection!);
  return workspace;
}

const asSvgWorkspace = (w: Blockly.Workspace) => w as unknown as Blockly.WorkspaceSvg;

describe('运行用代码保留输出语句', () => {
  it('预览代码默认过滤掉 print', () => {
    const workspace = printWorkspace();
    try {
      expect(generateCode(asSvgWorkspace(workspace), 'python')).not.toContain('print(');
    } finally {
      workspace.dispose();
    }
  });

  it('运行代码保留 print', () => {
    const workspace = printWorkspace();
    try {
      expect(generateRunnableCode(asSvgWorkspace(workspace), 'python')).toContain('print(42)');
    } finally {
      workspace.dispose();
    }
  });

  it('取过运行代码后过滤器恢复，预览仍是库代码', () => {
    const workspace = printWorkspace();
    try {
      generateRunnableCode(asSvgWorkspace(workspace), 'python');
      expect(generateCode(asSvgWorkspace(workspace), 'python')).not.toContain('print(');
    } finally {
      workspace.dispose();
    }
  });

  it('生成过程抛错也恢复过滤器', () => {
    const workspace = printWorkspace();
    try {
      expect(() =>
        withRunnablePrintOutput('python', () => {
          throw new Error('boom');
        })
      ).toThrow('boom');
      expect(generateCode(asSvgWorkspace(workspace), 'python')).not.toContain('print(');
      expect(generateRunnableCode(asSvgWorkspace(workspace), 'python')).toContain('print(42)');
    } finally {
      workspace.dispose();
    }
  });

  it('JavaScript 侧原本就保留输出，运行代码含 console.log', () => {
    const workspace = printWorkspace();
    try {
      expect(generateRunnableCode(asSvgWorkspace(workspace), 'javascript')).toContain('console.log');
    } finally {
      workspace.dispose();
    }
  });
});
