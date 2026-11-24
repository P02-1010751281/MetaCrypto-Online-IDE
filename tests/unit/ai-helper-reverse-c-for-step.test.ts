// @vitest-environment jsdom
/**
 * C 线：`for` 的规范步进收 `i = i + 1` / `i = 1 + i`。
 *
 * 背景：识别器原来只认 `i++`、`++i`、`i += 1`，等价的 `i = i + 1` 会退回 while 并记一条
 * 「for 不是规范形态」漂移（RESULTS §117.5 起挂着的待定口径）。C 里三者逐值相同：
 * `i = i + 1` 就是先算右边再写回，整数加法可交换，所以 `i = 1 + i` 同样成立。
 *
 * 判据：
 *   1. 两种写法都落 `ctrl_range`，**没有** `for 不是` 漂移，生成代码读数与手算相同；
 *   2. 阴性对照 `i = i + 2` 仍按非规范形态退回 while 并记漂移——放宽只针对加 1；
 *   3. 值不变：放宽前后生成的 Python 都跑出同一个数（形状变了、语义没变）。
 */
import { execFileSync } from 'node:child_process';
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { pythonGenerator } from 'blockly/python';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/python';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import type { SerializedBlock, SerializedWorkspace } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

function generate(state: SerializedWorkspace): string {
  const ws = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(
      { blocks: { languageVersion: 0, blocks: state.blocks.blocks }, variables: state.variables } as never,
      ws,
    );
    return pythonGenerator.workspaceToCode(ws);
  } finally {
    ws.dispose();
  }
}

function runPython(code: string, driver: string): string {
  return execFileSync('python3', ['-c', `${code}\n${driver}\n`], { encoding: 'utf8' }).trim();
}

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
}

function blockTypes(state: SerializedWorkspace): string[] {
  const types: string[] = [];
  walk(state.blocks.blocks as SerializedBlock[], (block) => types.push(block.type));
  return types;
}

function forShapeDrift(state: SerializedWorkspace): number {
  return (state.diagnostics ?? []).filter((diag) => String(diag.detail ?? '').includes('for 不是')).length;
}

const SOURCE = (step: string) => `int f(void) {
  int s = 0;
  for (int i = 0; i < 3; ${step}) {
    s = s + i;
  }
  return s;
}
`;

describe('C 线：for 规范步进收 i = i + 1', () => {
  for (const step of ['i = i + 1', 'i = 1 + i']) {
    it(`\`${step}\` 落 ctrl_range、无 for-shape 漂移、读数不变`, () => {
      const result = cSourceToWorkspace(SOURCE(step));
      expect(blockTypes(result.state)).toContain('ctrl_range');
      expect(forShapeDrift(result.state)).toBe(0);
      expect(runPython(generate(result.state), 'print(f())')).toBe('3');
    });
  }

  it('阴性对照：`i = i + 2` 仍退回 while 并记漂移', () => {
    const result = cSourceToWorkspace(SOURCE('i = i + 2'));
    expect(blockTypes(result.state)).not.toContain('ctrl_range');
    expect(forShapeDrift(result.state)).toBe(1);
    // 退回 while 仍保留循环体与显式步进，值照样算得出来（i = 0, 2 → s = 2）。
    expect(runPython(generate(result.state), 'print(f())')).toBe('2');
  });

  it('阴性对照：`i = i * 2` 不是步进', () => {
    const result = cSourceToWorkspace(SOURCE('i = i * 2'));
    expect(blockTypes(result.state)).not.toContain('ctrl_range');
    expect(forShapeDrift(result.state)).toBe(1);
  });
});
