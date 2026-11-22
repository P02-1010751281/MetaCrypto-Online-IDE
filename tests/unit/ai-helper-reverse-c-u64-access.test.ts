// @vitest-environment jsdom
/**
 * C3.28 切片验收：手写的 64 位字节序加载 / 存储循环 → `u64_load` / `u64_store`。
 *
 * 判据：
 *   1. **只认规范形态**：`for (int i = 0; i < 8; i++)`、体里一条赋值、下标 `p[i]` 或
 *      `p[off + i]`、`p` 是 8 位元素的可写列表；加载要有紧邻的 `uint64_t v = 0;`，存储的
 *      值必须是 `uint64_t`。差一点都不认，循环照旧落 `ctrl_range`（不猜）。
 *   2. **逐值相同**：识别后的生成代码（`crypto_load_u64_be` 这类 helper）与 gcc 十六进制 /
 *      十进制读数逐项一致。
 *   3. **面板不留假漂移**：被吃掉的 `(uint64_t)` / `(uint8_t)` 转换由整段识别承接，那两条
 *      「截断语义没有对应」不再出现。
 *   4. **V1 归一**：识别掉的循环按 `dropped` 记账，结构计数逐项相等。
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
import { irToWorkspace } from '@/services/ai-helper/reverse/ast/blocks';
import { parseC } from '@/services/ai-helper/reverse/c';
import { cToIr } from '@/services/ai-helper/reverse/c/ir';
import { compareParity } from '@/services/ai-helper/reverse/c/parity';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

/** `tests/fixtures/ai-helper-reverse-c/c328/sample.c`：BE / LE × 加载 / 存储 + 带偏移 + 往返，`SRC` 与 `main` 剥掉。 */
const SAMPLE = readFileSync(resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c328/sample.c'), 'utf8')
  .replace(/\nstatic const uint8_t SRC\[8\][\s\S]*$/, '\n');

/** gcc 16.2.1 实编实跑（`.gate-logs/c328/sample`）的六行读数。 */
const GCC = [
  '1311768467463790320 17356517385562371090',
  '1 35 69 103 137 171 205 239',
  '8 7 6 5 4 3 2 1',
  '1311768467463790320',
  '18 52 86 120 154 188 222 240',
  '1',
].join('\n');

const SRC = '[0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xde, 0xf0]';

const DRIVER = [
  `print(load64_be(${SRC}), load64_le(${SRC}))`,
  'buf = [0] * 8',
  'store64_be(buf, 0x0123456789abcdef)',
  "print(' '.join(str(b) for b in buf))",
  'store64_le(buf, 0x0102030405060708)',
  "print(' '.join(str(b) for b in buf))",
  `print(load64_be_at(${SRC}, 0))`,
  'store64_le_at(buf, 0, 0xf0debc9a78563412)',
  "print(' '.join(str(b) for b in buf))",
  'print(roundtrip())',
].join('\n');

const PARSE_OPTIONS = { maskNarrowing: true, expandMacros: true, flattenMultiDim: true, ternaryExpr: true };

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
}

function ofType(blocks: SerializedBlock[], type: string): SerializedBlock[] {
  const found: SerializedBlock[] = [];
  walk(blocks, (block) => {
    if (block.type === type) found.push(block);
  });
  return found;
}

function generate(state: { blocks: { blocks: SerializedBlock[] }; variables: unknown[] }): string {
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

const result = cSourceToWorkspace(SAMPLE);
const code = generate(result.state);
const ordersOf = (blocks: SerializedBlock[]): string[] => blocks.map((block) => String((block.fields as { ORDER?: string }).ORDER));

describe('C3.28：手写 64 位加载 / 存储循环 → `u64_load` / `u64_store`', () => {
  it('逐值相同（gcc 16.2.1 六行读数）', () => {
    expect(runPython(code, DRIVER)).toBe(GCC);
  });

  it('落块形状：四块加载存储各带自己的字节序，循环与中间变量都不进画布', () => {
    const loads = ofType(result.state.blocks.blocks as SerializedBlock[], 'u64_load');
    const stores = ofType(result.state.blocks.blocks as SerializedBlock[], 'u64_store');
    expect(loads).toHaveLength(3);
    expect(stores).toHaveLength(3);
    expect(ordersOf(loads)).toEqual(['BE', 'LE', 'BE']);
    expect(ordersOf(stores)).toEqual(['BE', 'LE', 'LE']);
    // 样本里的循环全部整段吃掉：画布上没有循环块，也没有中间变量 `i`。
    expect(ofType(result.state.blocks.blocks as SerializedBlock[], 'ctrl_range')).toHaveLength(0);
    expect(ofType(result.state.blocks.blocks as SerializedBlock[], 'controls_for')).toHaveLength(0);
    // 加载是「变量 = u64_load」，没有先落一个 `v = 0`。
    const sets = ofType(result.state.blocks.blocks as SerializedBlock[], 'variables_set');
    expect(sets.length).toBeGreaterThanOrEqual(4);
    expect(code).toContain('crypto_load_u64_be(p, crypto_to_int(0))');
    expect(code).toContain('crypto_store_u64_be((crypto_to_int(v) & 0xFFFFFFFFFFFFFFFF), p, crypto_to_int(0))');
  });

  it('面板不留假漂移：被吃掉的 `(uint64_t)` / `(uint8_t)` 转换不再报「没有对应」', () => {
    const detail = (result.state.diagnostics ?? []).map((diag) => diag.detail ?? '').join('\n');
    expect(detail).not.toContain('显式转换 (uint64_t)');
    expect(detail).not.toContain('显式转换 (uint8_t)');
    // 只剩两条 `#include`（系统头不在子集）与 `uint8_t b[8]` 的零初值提示。
    expect(result.state.diagnostics?.map((diag) => diag.detail)).toEqual([
      '预处理行未展开：#include <stdio.h>',
      '预处理行未展开：#include <stdint.h>',
      '局部数组 b[8] 在 C 里未初始化，块模型按全 0 初值生成',
    ]);
  });

  it('阴性对照：差一点都不认，循环照旧落 `ctrl_range`', () => {
    const negatives = [
      // 循环不是 8 次。
      'uint64_t f(const uint8_t *p) { uint64_t v = 0; for (int i = 0; i < 4; i++) { v = (v << 8) | p[i]; } return v; }',
      // 累积变量没有归零。
      'uint64_t f(const uint8_t *p) { uint64_t v = 1; for (int i = 0; i < 8; i++) { v = (v << 8) | p[i]; } return v; }',
      // 元素不是 8 位。
      'uint64_t f(const uint16_t *p) { uint64_t v = 0; for (int i = 0; i < 8; i++) { v = (v << 8) | p[i]; } return v; }',
      // 存储的值不是 uint64_t。
      'void f(uint8_t *p, unsigned int v) { for (int i = 0; i < 8; i++) { p[i] = (uint8_t)(v >> (8 * i)); } }',
      // 下标不是 `i` / `off + i`。
      'uint64_t f(const uint8_t *p) { uint64_t v = 0; for (int i = 0; i < 8; i++) { v = (v << 8) | p[i * 2]; } return v; }',
      // 取出的字节还做了别的运算。
      'uint64_t f(const uint8_t *p) { uint64_t v = 0; for (int i = 0; i < 8; i++) { v = (v << 8) | (p[i] + 1); } return v; }',
      // 循环体多一条语句。
      'uint64_t f(const uint8_t *p) { uint64_t v = 0; for (int i = 0; i < 8; i++) { v = (v << 8) | p[i]; v = v + 0; } return v; }',
    ];
    for (const source of negatives) {
      const other = cSourceToWorkspace(source);
      expect(ofType(other.state.blocks.blocks as SerializedBlock[], 'u64_load')).toHaveLength(0);
      expect(ofType(other.state.blocks.blocks as SerializedBlock[], 'u64_store')).toHaveLength(0);
      expect(ofType(other.state.blocks.blocks as SerializedBlock[], 'ctrl_range')).toHaveLength(1);
    }
  });

  it('V1 归一：识别掉的循环按 `dropped` 记账，结构逐项相等', () => {
    const parsed = parseC(SAMPLE, PARSE_OPTIONS);
    const mapping = cToIr(parsed);
    const report = compareParity(parsed, mapping, irToWorkspace(mapping.ir));
    const bad = report.rows.filter((row) => !row.ok).map((row) => `${row.construct}: ${row.c}≠${row.derived}`);
    expect(bad).toEqual([]);
  });

  it('序列化往返后生成代码不变', () => {
    const reloaded = JSON.parse(JSON.stringify(result.state)) as typeof result.state;
    expect(generate(reloaded)).toBe(code);
  });
});
