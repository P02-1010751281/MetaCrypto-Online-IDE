// @vitest-environment jsdom
/**
 * C3.29 切片验收：把 64 位字节序读取 / 写入**摊平**成 8 条连续赋值 → `u64_load` / `u64_store`。
 *
 * 判据：
 *   1. **只认规范形态**：第 k 条必须正好搬 `p[k]`，位序由整段一起判定（BE 位移递减
 *      `56 - 8k`、LE 递增 `8k`），加载仍要有紧邻的 `uint64_t v = 0;`、存储的值必须是
 *      `uint64_t`。差一点都不认，八条赋值照旧逐条落块（不猜）。
 *   2. **逐值相同**：识别后的生成代码（`crypto_load_u64_be` 这类 helper）与 gcc 读数一致。
 *   3. **面板不留假漂移**：被吃掉的 `(uint64_t)` / `(uint8_t)` 转换不再报「没有对应」。
 *   4. **V1 归一**：吃掉的那八条按 `dropped` 记账，结构计数逐项相等。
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

/** `tests/fixtures/ai-helper-reverse-c/c329/sample.c`：摊平的 BE / LE 加载（含两种 LE 写法）与存储 + 往返，`SRC` 与 `main` 剥掉。 */
const SAMPLE = readFileSync(resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c329/sample.c'), 'utf8')
  .replace(/\nstatic const uint8_t SRC\[8\][\s\S]*$/, '\n');

/** gcc 16.2.1 实编实跑（`.gate-logs/c329/sample`）的四行读数。 */
const GCC = [
  '1311768467463790320 17356517385562371090 17356517385562371090',
  '1 35 69 103 137 171 205 239',
  '8 7 6 5 4 3 2 1',
  '81985529216486895 17356517385562371090',
].join('\n');

const SRC = '[0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xde, 0xf0]';

const DRIVER = [
  `print(xload_be(${SRC}), xload_le(${SRC}), xload_le_alt(${SRC}))`,
  'buf = [0] * 8',
  'xstore_be(buf, 0x0123456789abcdef)',
  "print(' '.join(str(b) for b in buf))",
  'xstore_le(buf, 0x0102030405060708)',
  "print(' '.join(str(b) for b in buf))",
  'print(be_roundtrip(), le_roundtrip())',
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
const blocks = result.state.blocks.blocks as SerializedBlock[];
const ordersOf = (list: SerializedBlock[]): string[] =>
  list.map((block) => String((block.fields as { ORDER?: string }).ORDER));

describe('C3.29：摊平的 8 条赋值 → `u64_load` / `u64_store`', () => {
  it('逐值相同（gcc 16.2.1 四行读数）', () => {
    expect(runPython(code, DRIVER)).toBe(GCC);
  });

  it('落块形状：三次加载与两次存储各带自己的字节序，八条赋值都不进画布', () => {
    const loads = ofType(blocks, 'u64_load');
    const stores = ofType(blocks, 'u64_store');
    expect(loads).toHaveLength(3);
    expect(stores).toHaveLength(2);
    expect(ordersOf(loads)).toEqual(['BE', 'LE', 'LE']);
    expect(ordersOf(stores)).toEqual(['BE', 'LE']);
    // 摊平写法本来就没有循环；八条赋值被整段吃掉后，也不该剩下一串 64 位移位。
    expect(ofType(blocks, 'ctrl_range')).toHaveLength(0);
    expect(ofType(blocks, 'controls_for')).toHaveLength(0);
    expect(ofType(blocks, 'u64_operation')).toHaveLength(0);
    expect(code).toContain('crypto_load_u64_be(p, crypto_to_int(0))');
    expect(code).toContain('crypto_load_u64_le(p, crypto_to_int(0))');
    expect(code).toContain('crypto_store_u64_be((crypto_to_int(v) & 0xFFFFFFFFFFFFFFFF), p, crypto_to_int(0))');
    expect(code).toContain('crypto_store_u64_le((crypto_to_int(v) & 0xFFFFFFFFFFFFFFFF), p, crypto_to_int(0))');
  });

  it('面板不留假漂移：被吃掉的 `(uint64_t)` / `(uint8_t)` 转换不再报「没有对应」', () => {
    const detail = (result.state.diagnostics ?? []).map((diag) => diag.detail ?? '').join('\n');
    expect(detail).not.toContain('显式转换 (uint64_t)');
    expect(detail).not.toContain('显式转换 (uint8_t)');
    expect(result.state.diagnostics?.map((diag) => diag.detail)).toEqual([
      '预处理行未展开：#include <stdio.h>',
      '预处理行未展开：#include <stdint.h>',
      '局部数组 b[8] 在 C 里未初始化，块模型按全 0 初值生成',
      '局部数组 c[8] 在 C 里未初始化，块模型按全 0 初值生成',
    ]);
  });

  it('阴性对照：差一点都不认，八条赋值照旧逐条落块', () => {
    const negatives = [
      // 只有七条。
      'uint64_t f(const uint8_t *p) { uint64_t v = 0; v = (v << 8) | p[0]; v = (v << 8) | p[1]; v = (v << 8) | p[2]; v = (v << 8) | p[3]; v = (v << 8) | p[4]; v = (v << 8) | p[5]; v = (v << 8) | p[6]; return v; }',
      // 下标乱序。
      'uint64_t f(const uint8_t *p) { uint64_t v = 0; v = (v << 8) | p[1]; v = (v << 8) | p[0]; v = (v << 8) | p[2]; v = (v << 8) | p[3]; v = (v << 8) | p[4]; v = (v << 8) | p[5]; v = (v << 8) | p[6]; v = (v << 8) | p[7]; return v; }',
      // 累积变量没有归零。
      'uint64_t f(const uint8_t *p) { uint64_t v = 1; v = (v << 8) | p[0]; v = (v << 8) | p[1]; v = (v << 8) | p[2]; v = (v << 8) | p[3]; v = (v << 8) | p[4]; v = (v << 8) | p[5]; v = (v << 8) | p[6]; v = (v << 8) | p[7]; return v; }',
      // 位移不是 8。
      'uint64_t f(const uint8_t *p) { uint64_t v = 0; v = (v << 8) | p[0]; v = (v << 4) | p[1]; v = (v << 8) | p[2]; v = (v << 8) | p[3]; v = (v << 8) | p[4]; v = (v << 8) | p[5]; v = (v << 8) | p[6]; v = (v << 8) | p[7]; return v; }',
      // 元素不是 8 位。
      'uint64_t f(const uint16_t *p) { uint64_t v = 0; v = (v << 8) | p[0]; v = (v << 8) | p[1]; v = (v << 8) | p[2]; v = (v << 8) | p[3]; v = (v << 8) | p[4]; v = (v << 8) | p[5]; v = (v << 8) | p[6]; v = (v << 8) | p[7]; return v; }',
      // 存储遗留了别的运算。
      'void f(uint8_t *p, uint64_t v) { p[0] = (uint8_t)(v >> 56); p[1] = (uint8_t)(v >> 48); p[2] = (uint8_t)(v >> 40); p[3] = (uint8_t)(v >> 32); p[4] = (uint8_t)(v >> 24); p[5] = (uint8_t)(v >> 16); p[6] = (uint8_t)(v >> 8); p[7] = (uint8_t)(v + 0); }',
      // 存储的值不是 uint64_t。
      'void f(uint8_t *p, unsigned int v) { p[0] = (uint8_t)v; p[1] = (uint8_t)(v >> 8); p[2] = (uint8_t)(v >> 16); p[3] = (uint8_t)(v >> 24); p[4] = (uint8_t)(v >> 32); p[5] = (uint8_t)(v >> 40); p[6] = (uint8_t)(v >> 48); p[7] = (uint8_t)(v >> 56); }',
      // 中间夹了一条别的语句，八条不再连续。
      'uint64_t f(const uint8_t *p) { uint64_t v = 0; v = (v << 8) | p[0]; v = v + 0; v = (v << 8) | p[1]; v = (v << 8) | p[2]; v = (v << 8) | p[3]; v = (v << 8) | p[4]; v = (v << 8) | p[5]; v = (v << 8) | p[6]; v = (v << 8) | p[7]; return v; }',
    ];
    for (const source of negatives) {
      const other = cSourceToWorkspace(source);
      expect(ofType(other.state.blocks.blocks as SerializedBlock[], 'u64_load')).toHaveLength(0);
      expect(ofType(other.state.blocks.blocks as SerializedBlock[], 'u64_store')).toHaveLength(0);
    }
  });

  it('V1 归一：被吃掉的八条按 `dropped` 记账，结构逐项相等', () => {
    const parsed = parseC(SAMPLE, PARSE_OPTIONS);
    const mapping = cToIr(parsed);
    const report = compareParity(parsed, mapping, irToWorkspace(mapping.ir));
    const bad = report.rows.filter((row) => !row.ok).map((row) => `${row.construct}: ${row.c}≠${row.derived}`);
    expect(bad).toEqual([]);
  });

  it('摊平写法带偏移：`p[off + k]` 落同一块，偏移接在 offset 槽', () => {
    const source = [
      'uint64_t load_at(const uint8_t *p, int off) {',
      '  uint64_t v = 0;',
      ...Array.from({ length: 8 }, (_, k) => `  v = (v << 8) | p[off + ${k}];`),
      '  return v;',
      '}',
      'void store_at(uint8_t *p, int off, uint64_t v) {',
      ...Array.from({ length: 8 }, (_, k) => `  p[off + ${k}] = (uint8_t)(v >> ${56 - 8 * k});`),
      '}',
    ].join('\n');
    const other = cSourceToWorkspace(source);
    const loads = ofType(other.state.blocks.blocks as SerializedBlock[], 'u64_load');
    const stores = ofType(other.state.blocks.blocks as SerializedBlock[], 'u64_store');
    expect(loads).toHaveLength(1);
    expect(stores).toHaveLength(1);
    expect(ordersOf(loads)).toEqual(['BE']);
    expect(ordersOf(stores)).toEqual(['BE']);
    const text = generate(other.state);
    expect(text).toContain('crypto_load_u64_be(p, crypto_to_int(off))');
    expect(text).toContain(
      'crypto_store_u64_be((crypto_to_int(v) & 0xFFFFFFFFFFFFFFFF), p, crypto_to_int(off))',
    );
  });

  it('带偏移的阴性对照：每条换一个偏移、或偏移读不出 32 位都不认', () => {
    const distinctOffsets = [
      'uint64_t f(const uint8_t *p, int o0, int o1, int o2, int o3, int o4, int o5, int o6, int o7) {',
      '  uint64_t v = 0;',
      ...Array.from({ length: 8 }, (_, k) => `  v = (v << 8) | p[o${k} + ${k}];`),
      '  return v;',
      '}',
    ].join('\n');
    const wideOffset = [
      'uint64_t f(const uint8_t *p, size_t off) {',
      '  uint64_t v = 0;',
      ...Array.from({ length: 8 }, (_, k) => `  v = (v << 8) | p[off + ${k}];`),
      '  return v;',
      '}',
    ].join('\n');
    for (const source of [distinctOffsets, wideOffset]) {
      const other = cSourceToWorkspace(source);
      expect(ofType(other.state.blocks.blocks as SerializedBlock[], 'u64_load')).toHaveLength(0);
      expect(ofType(other.state.blocks.blocks as SerializedBlock[], 'u64_store')).toHaveLength(0);
    }
  });

  it('序列化往返后生成代码不变', () => {
    const reloaded = JSON.parse(JSON.stringify(result.state)) as typeof result.state;
    expect(generate(reloaded)).toBe(code);
  });
});
