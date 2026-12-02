// @vitest-environment jsdom
/**
 * 两个新基元的双语言契约：`data_bytes_equal`（逐字节相等）与 `ctrl_abort`（抛错中止）。
 *
 * 它们是为「端点块的失败路径」补的：CCM 解密要判断重算标签是否等于随文标签，
 * XTS 要判断 K1 与 K2 是否相同。测试同时钉住生成文本（throw / raise）与运行期行为。
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

import '@/blocks/data/number';
import '@/blocks/data/bytes';
import '@/blocks/ctrl/iterate';
import '@/blocks/ctrl/abort';
import '@/generators/javascript';
import '@/generators/python';

import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';

setLocale(enMessages as unknown as Record<string, string>);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

function withWorkspace<T>(build: (workspace: Blockly.Workspace) => T): T {
  const workspace = new Blockly.Workspace();
  try {
    return build(workspace);
  } finally {
    workspace.dispose();
  }
}

function literal(workspace: Blockly.Workspace, text: string): Blockly.Block {
  const block = workspace.newBlock('data_value');
  block.setFieldValue(text, 'NUM');
  return block;
}

function equalBlock(workspace: Blockly.Workspace, left: string, right: string): Blockly.Block {
  const block = workspace.newBlock('data_bytes_equal');
  const a = block.getInput('A')?.connection;
  const b = block.getInput('B')?.connection;
  if (!a || !b) throw new Error('data_bytes_equal 缺少 A/B 输入');
  a.connect(literal(workspace, left).outputConnection!);
  b.connect(literal(workspace, right).outputConnection!);
  return block;
}

/** 生成代码并把最后一行当表达式求值（布尔结果）。 */
function evaluateJavaScript(workspace: Blockly.Workspace): boolean {
  const lines = javascriptGenerator.workspaceToCode(workspace).trim().split('\n');
  const expression = lines.pop()!.replace(/;$/, '');
  return new Function([...lines, `return (${expression});`].join('\n'))() as boolean;
}

function evaluatePython(workspace: Blockly.Workspace): boolean {
  const lines = pythonGenerator.workspaceToCode(workspace).trim().split('\n');
  const expression = lines.pop()!;
  const output = execFileSync(
    pythonCommand,
    ['-c', [...lines, `print(${expression})`].join('\n')],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
  return output.trim() === 'True';
}

describe('data_bytes_equal', () => {
  it('declares Bytes & Bytes → Boolean', () => {
    withWorkspace((workspace) => {
      const block = workspace.newBlock('data_bytes_equal');
      expect(block.outputConnection?.getCheck()).toEqual(['Boolean']);
      expect(block.getInput('A')?.connection?.getCheck()).toEqual(['Bytes']);
      expect(block.getInput('B')?.connection?.getCheck()).toEqual(['Bytes']);
    });
  });

  it('compares byte by byte in both languages', () => {
    const cases: Array<{ left: string; right: string; expected: boolean }> = [
      { left: '[1,2,3]', right: '[1,2,3]', expected: true },
      { left: '[0,255]', right: '[0,255]', expected: true },
      { left: '[1,2,3]', right: '[1,2,4]', expected: false },
      // 长度不等是 false，不报错：两段不同的字节串本来就不相等。
      { left: '[1,2,3]', right: '[1,2]', expected: false },
      { left: '[]', right: '[0]', expected: false },
      { left: '[]', right: '[]', expected: true },
    ];
    for (const testCase of cases) {
      const label = `${testCase.left} == ${testCase.right}`;
      const js = withWorkspace((workspace) => {
        equalBlock(workspace, testCase.left, testCase.right);
        return evaluateJavaScript(workspace);
      });
      const py = withWorkspace((workspace) => {
        equalBlock(workspace, testCase.left, testCase.right);
        return evaluatePython(workspace);
      });
      expect(js, `${label} / JS`).toBe(testCase.expected);
      expect(py, `${label} / Python`).toBe(testCase.expected);
    }
  });

  it('rejects out-of-range elements instead of reporting "not equal"', () => {
    expect(() =>
      withWorkspace((workspace) => {
        equalBlock(workspace, '[256]', '[0]');
        return evaluateJavaScript(workspace);
      }),
    ).toThrow();
    expect(() =>
      withWorkspace((workspace) => {
        equalBlock(workspace, '[256]', '[0]');
        return evaluatePython(workspace);
      }),
    ).toThrow();
  });
});

describe('ctrl_abort', () => {
  it('is a statement block that can be chained', () => {
    withWorkspace((workspace) => {
      const block = workspace.newBlock('ctrl_abort');
      expect(block.previousConnection).not.toBeNull();
      expect(block.nextConnection).not.toBeNull();
      expect(block.outputConnection).toBeNull();
      expect(block.getFieldValue('MESSAGE')).toBe('aborted');
    });
  });

  it('emits throw / raise and really aborts at runtime', () => {
    const js = withWorkspace((workspace) => {
      workspace.newBlock('ctrl_abort').setFieldValue('tag mismatch', 'MESSAGE');
      return javascriptGenerator.workspaceToCode(workspace);
    });
    const py = withWorkspace((workspace) => {
      workspace.newBlock('ctrl_abort').setFieldValue('tag mismatch', 'MESSAGE');
      return pythonGenerator.workspaceToCode(workspace);
    });
    expect(js).toContain('throw new Error("tag mismatch");');
    expect(py).toContain('raise ValueError("tag mismatch")');
    expect(() => new Function(js)()).toThrow('tag mismatch');
    let failed = false;
    try {
      execFileSync(pythonCommand, ['-c', py], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (error) {
      failed = true;
      expect(String((error as { stderr?: string }).stderr)).toContain('ValueError: tag mismatch');
    }
    expect(failed, 'Python 侧没有抛错').toBe(true);
  });

  it('escapes quotes in the message instead of breaking the literal', () => {
    const code = withWorkspace((workspace) => {
      workspace.newBlock('ctrl_abort').setFieldValue('say "no"', 'MESSAGE');
      return javascriptGenerator.workspaceToCode(workspace);
    });
    expect(code).toContain('throw new Error("say \\"no\\"");');
  });
});
