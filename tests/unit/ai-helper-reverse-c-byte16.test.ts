// @vitest-environment jsdom
/**
 * C3.33 切片验收：16 位字节序加载 / 存储（循环 2 次与摊平 2 条两种写法）→ `u16_load` / `u16_store`。
 *
 * 判据：
 *   1. **两种写法同判**：`for (int i = 0; i < 2; i++)` 循环与摊平的 2 条连续赋值都整段认成
 *      一块；宽度由累积变量的声明类型判（`uint16_t` / `unsigned short` 2 个字节，`uint32_t`
 *      4 个、`uint64_t` 族 8 个）。
 *   2. **只认规范形态**：第 k 条必须正好搬 `p[k]`，位序由整段的位移一起判定；差一点都不认，
 *      交回普通映射（循环仍落 `ctrl_range`）。
 *   3. **逐值相同**：识别后的生成代码在 `python3` 里跑出的读数与 gcc 16.2.1 逐项相等。
 *   4. **V1 归一**：吃掉的那几条按 `dropped` 记账，结构计数逐项相等。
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

/** `tests/fixtures/ai-helper-reverse-c/c333/sample.c`：循环与摊平各两对（BE / LE × 加载 / 存储）+ 往返，`SRC2` 与 `main` 剥掉。 */
const SAMPLE = readFileSync(resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c333/sample.c'), 'utf8')
  .replace(/\nstatic const uint8_t SRC2\[2\][\s\S]*$/, '\n');

/** gcc 16.2.1 实编实跑（`.gate-logs/c333/sample`）的四行读数。 */
const GCC = [
  '4660 13330',
  '18 52',
  '205 171',
  '4660 13330 4660 43981',
].join('\n');

const SRC = '[0x12, 0x34]';

const DRIVER = [
  `print(l16_be(${SRC}), l16_le(${SRC}))`,
  'buf = [0] * 2',
  's16_be(buf, 0x1234)',
  "print(' '.join(str(b) for b in buf))",
  's16_le(buf, 0xabcd)',
  "print(' '.join(str(b) for b in buf))",
  `print(x16_be(${SRC}), x16_le(${SRC}), rt_be(), rt_le())`,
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

describe('C3.33：16 位字节序加载 / 存储（循环与摊平）', () => {
  it('逐值相同（gcc 16.2.1 四行读数）', () => {
    expect(runPython(code, DRIVER)).toBe(GCC);
  });

  it('落块形状：四块加载 + 四块存储，字节序与写法对应', () => {
    const loads = ofType(blocks, 'u16_load');
    const stores = ofType(blocks, 'u16_store');
    expect(loads).toHaveLength(4);
    expect(stores).toHaveLength(4);
    expect(ordersOf(loads)).toEqual(['BE', 'LE', 'BE', 'LE']);
    expect(ordersOf(stores)).toEqual(['BE', 'LE', 'BE', 'LE']);
    // 循环与摊平两种写法都整段吃掉：画布上没有循环块，也没有 32 / 64 位族误落。
    expect(ofType(blocks, 'ctrl_range')).toHaveLength(0);
    expect(ofType(blocks, 'controls_for')).toHaveLength(0);
    expect(ofType(blocks, 'u32_load')).toHaveLength(0);
    expect(ofType(blocks, 'u32_store')).toHaveLength(0);
    expect(ofType(blocks, 'u64_load')).toHaveLength(0);
    expect(ofType(blocks, 'u64_store')).toHaveLength(0);
    // 16 位标量形参按 int 注解（`u16_store` 的 VALUE 是 Number，不该写成 bytes）。
    expect(code).toContain('def s16_be(p: list[int], v: int) -> None:');
    expect(code).toContain('crypto_load_u16_be(p, crypto_to_uint32(0))');
    expect(code).toContain('crypto_load_u16_le(p, crypto_to_uint32(0))');
    expect(code).toContain('crypto_store_u16_be(crypto_to_uint32(v), p, crypto_to_uint32(0))');
    expect(code).toContain('crypto_store_u16_le(crypto_to_uint32(v), p, crypto_to_uint32(0))');
  });

  it('面板不留假漂移：被吃掉的隐式窄化不再报「按宽度截断」', () => {
    const detail = (result.state.diagnostics ?? []).map((diag) => diag.detail ?? '').join('\n');
    expect(detail).not.toContain('隐式窄化');
    expect(result.state.diagnostics?.map((diag) => diag.detail)).toEqual([
      '预处理行未展开：#include <stdio.h>',
      '预处理行未展开：#include <stdint.h>',
      '局部数组 b[2] 在 C 里未初始化，块模型按全 0 初值生成',
      '局部数组 c[2] 在 C 里未初始化，块模型按全 0 初值生成',
    ]);
  });

  it('阴性对照：宽度与形态差一点都不认', () => {
    const negatives = [
      // 循环不是 2 次（3 次的 16 位形态）。
      'uint16_t f(const uint8_t *p) { uint16_t v = 0; for (int i = 0; i < 3; i++) { v = (v << 8) | p[i]; } return v; }',
      // 累积变量没有归零。
      'uint16_t f(const uint8_t *p) { uint16_t v = 1; for (int i = 0; i < 2; i++) { v = (v << 8) | p[i]; } return v; }',
      // 元素不是 8 位。
      'uint16_t f(const uint16_t *p) { uint16_t v = 0; for (int i = 0; i < 2; i++) { v = (v << 8) | p[i]; } return v; }',
      // 存储的值是 32 位：宽度按声明判，不该落 2 字节那一块。
      'void f(uint8_t *p, uint32_t v) { for (int i = 0; i < 2; i++) { p[i] = (uint8_t)(v >> (8 * i)); } }',
      // 摊平写法只写一条。
      'uint16_t f(const uint8_t *p) { uint16_t v = 0; v = (v << 8) | p[0]; return v; }',
      // 摊平写法的位移对不上（第 2 条应是 8）。
      'uint16_t f(const uint8_t *p) { uint16_t v = 0; v |= (uint16_t)p[0]; v |= (uint16_t)p[1] << 4; return v; }',
      // 有符号 16 位不是无符号那一族。
      'int16_t f(const uint8_t *p) { int16_t v = 0; for (int i = 0; i < 2; i++) { v = (v << 8) | p[i]; } return v; }',
    ];
    for (const source of negatives) {
      const other = cSourceToWorkspace(source);
      const blocksOfOther = other.state.blocks.blocks as SerializedBlock[];
      expect(ofType(blocksOfOther, 'u16_load')).toHaveLength(0);
      expect(ofType(blocksOfOther, 'u16_store')).toHaveLength(0);
    }
  });

  it('V1 归一：被吃掉的循环与摊平段按 `dropped` 记账，结构逐项相等', () => {
    const parsed = parseC(SAMPLE, PARSE_OPTIONS);
    const mapping = cToIr(parsed);
    const report = compareParity(parsed, mapping, irToWorkspace(mapping.ir));
    const bad = report.rows.filter((row) => !row.ok).map((row) => `${row.construct}: ${row.c}≠${row.derived}`);
    expect(bad).toEqual([]);
  });

  it('摊平写法带偏移（16 位）：`p[off + k]` 同样落一块', () => {
    const source = [
      'uint16_t load_at(const uint8_t *p, int off) {',
      '  uint16_t v = 0;',
      ...Array.from({ length: 2 }, (_, k) => `  v |= (uint16_t)p[off + ${k}] << ${8 * k};`),
      '  return v;',
      '}',
      'void store_at(uint8_t *p, int off, uint16_t v) {',
      ...Array.from({ length: 2 }, (_, k) => `  p[off + ${k}] = (uint8_t)(v >> ${8 * k});`),
      '}',
    ].join('\n');
    const other = cSourceToWorkspace(source);
    const loads = ofType(other.state.blocks.blocks as SerializedBlock[], 'u16_load');
    const stores = ofType(other.state.blocks.blocks as SerializedBlock[], 'u16_store');
    expect(loads).toHaveLength(1);
    expect(stores).toHaveLength(1);
    expect(ordersOf(loads)).toEqual(['LE']);
    expect(ordersOf(stores)).toEqual(['LE']);
    const text = generate(other.state);
    expect(text).toContain('crypto_load_u16_le(p, crypto_to_uint32(off))');
    expect(text).toContain('crypto_store_u16_le(crypto_to_uint32(v), p, crypto_to_uint32(off))');
  });

  it('序列化往返后生成代码不变', () => {
    const reloaded = JSON.parse(JSON.stringify(result.state)) as typeof result.state;
    expect(generate(reloaded)).toBe(code);
  });
});
