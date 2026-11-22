// @vitest-environment jsdom
/**
 * C2 切片验收：C AST → IR → 工作区。
 *
 * 三条判据（沿用 P3 的同一把尺子，口径按 `c/ir.ts` 文件头的映射约定归一）：
 *   1. **V2 再生有效**：工作区能被 Blockly 载入，再生成的 Python 能被 CPython 编译。
 *   2. **V1 结构保真**：`compareParity` 逐项对照 C AST 与工作区块；KEYEXPANSION 的
 *      for/if/赋值/下标读/下标写/二元运算六项必须与 C 侧相等。
 *   3. **V4 诊断完备**：翻不出来的构造逐条带行号；`unsupported` 与 `semantic-drift` 分开。
 * 另加 **V5 阴性对照**：把产物里一个 `^` 改成 `|`，`binop ^` 那行必须红——否则判据没牙。
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { pythonGenerator } from 'blockly/python';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/python';
import { parseC } from '@/services/ai-helper/reverse/c';
import { cToIr } from '@/services/ai-helper/reverse/c/ir';
import { compareParity } from '@/services/ai-helper/reverse/c/parity';
import type { SerializedWorkspace } from '@/services/ai-helper/reverse';
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';
import { irToWorkspace } from '@/services/ai-helper/reverse/ast/blocks';

setLocale(enMessages as unknown as Record<string, string>);

const ROOT = process.cwd();
const SAMPLES_DIR = resolve(ROOT, 'experiments/ai-helper-2026-11-14/p3/samples');

function mapSample(file: string) {
  const source = readFileSync(resolve(SAMPLES_DIR, file), 'utf8');
  const parsed = parseC(source);
  const mapping = cToIr(parsed);
  const state = irToWorkspace(mapping.ir);
  return { parsed, mapping, state };
}

/** 工作区状态 → 生成器代码（与用户点「生成」同一条路）。 */
function regenerate(state: SerializedWorkspace): string {
  const ws = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(
      state as Parameters<typeof Blockly.serialization.workspaces.load>[0],
      ws,
    );
    return pythonGenerator.workspaceToCode(ws);
  } finally {
    ws.dispose();
  }
}

function compileOk(code: string): void {
  const encoded = Buffer.from(code, 'utf8').toString('base64');
  const driver = [
    'import base64',
    `compile(base64.b64decode(${JSON.stringify(encoded)}).decode('utf-8'), '<generated>', 'exec')`,
  ].join('\n');
  expect(() => execFileSync('python3', ['-c', driver], { encoding: 'utf8' })).not.toThrow();
}

/** 深度优先找块：返回第一个满足条件的块（用于阴性对照）。 */
function findBlock(blocks: SerializedBlock[], match: (block: SerializedBlock) => boolean): SerializedBlock | null {
  for (const block of blocks) {
    if (match(block)) return block;
    const children = Object.values(block.inputs ?? {}).map((input) => input.block);
    if (block.next) children.push(block.next.block);
    const found = findBlock(children, match);
    if (found) return found;
  }
  return null;
}

describe('C2：KeyExpansion → 工作区', () => {
  const { parsed, mapping, state } = mapSample('kokke-keyexpansion.c');

  it('V2：工作区可载入，再生成的 Python 可编译', () => {
    const generated = regenerate(state);
    expect(generated).toContain('range(');
    compileOk(generated);
    expect(state.blocks.blocks.length).toBeGreaterThan(0);
    // 宏 getSBoxValue 没有展开：既不出现它的名字，也绝不能回落成画布上第一个已定义过程。
    expect(generated).not.toContain('getSBoxValue');
    expect(generated).not.toContain('KeyExpansion(tempa');
  });

  it('V1：六项结构与 C 侧相等（for=2 / if=1 / assigns=28 / indexR=47 / indexW=21 / binOps=45）', () => {
    const report = compareParity(parsed, mapping, state);
    const failed = report.rows.filter((row) => !row.ok);
    expect(failed, JSON.stringify(failed, null, 2)).toEqual([]);
    expect(report.ok).toBe(true);

    const byName = new Map(report.rows.map((row) => [row.construct, row]));
    expect(report.rows.find((row) => row.construct === 'for')?.c).toBe(2);
    expect(report.rows.find((row) => row.construct === 'branches')?.c).toBe(1);
    expect(report.rows.find((row) => row.construct === 'assignments')?.c).toBe(28);
    expect(report.rows.find((row) => row.construct === 'indexReads')?.c).toBe(47);
    expect(report.rows.find((row) => row.construct === 'indexWrites')?.c).toBe(21);
    expect(report.rows.find((row) => row.construct === 'binaryOps')?.c).toBe(45);
    expect(byName.size).toBe(report.rows.length);
  });

  it('V4：诊断逐条带行号，unsupported 与 semantic-drift 分开', () => {
    const diagnostics = mapping.ir.diagnostics.map((diag) => ({
      line: diag.line,
      code: diag.code,
      reason: diag.reason ?? 'unsupported',
    }));
    expect(diagnostics).toEqual([
      { line: 66, code: 'uninit-array', reason: 'semantic-drift' },
      { line: 108, code: 'macro-call', reason: 'unsupported' },
      { line: 109, code: 'macro-call', reason: 'unsupported' },
      { line: 110, code: 'macro-call', reason: 'unsupported' },
      { line: 111, code: 'macro-call', reason: 'unsupported' },
      // C3.5：`Rcon[i / Nk]` 的整数除法落 floor(div)，逐处记一条 semantic-drift。
      { line: 114, code: 'int-division', reason: 'semantic-drift' },
      // C3.4：第 30 行的 AES 表与预设逐字节相同，落 sbox 块，不再有 global-table 诊断。
    ]);
  });

  it('V5 阴性对照：把产物里的 ^ 改成 |，binop ^ 那行必须红', () => {
    const copy = JSON.parse(JSON.stringify(state)) as SerializedWorkspace;
    const xor = findBlock(copy.blocks.blocks, (block) => block.type === 'bit_operation' && block.fields?.OP === 'XOR');
    expect(xor, '工作区里应至少有一个 bit_operation XOR').not.toBeNull();
    xor!.fields = { ...xor!.fields, OP: 'OR' };

    const report = compareParity(parsed, mapping, copy);
    const failed = report.rows.filter((row) => !row.ok);
    expect(report.ok).toBe(false);
    expect(failed.map((row) => row.construct)).toContain('binop ^');
  });
});

describe('C2：小样本（自撰，全部构造均在白名单内）', () => {
  it('jia-aes-round：V1 逐项相等 + V2 可编译', () => {
    const { parsed, mapping, state } = mapSample('jia-aes-round.c');
    const report = compareParity(parsed, mapping, state);
    const failed = report.rows.filter((row) => !row.ok);
    expect(failed, JSON.stringify(failed, null, 2)).toEqual([]);
    compileOk(regenerate(state));
  });

  it('bing-sm4-sbox：V1 逐项相等 + V2 可编译', () => {
    const { parsed, mapping, state } = mapSample('bing-sm4-sbox.c');
    const report = compareParity(parsed, mapping, state);
    const failed = report.rows.filter((row) => !row.ok);
    expect(failed, JSON.stringify(failed, null, 2)).toEqual([]);
    compileOk(regenerate(state));
  });
});
