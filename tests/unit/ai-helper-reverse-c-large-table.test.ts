// @vitest-environment jsdom
/**
 * C3.19 切片验收：**>64 项的大表**落既有 `data_int_list` 块，不放开 `MAX_LIST_ITEMS`。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **值语义逐值相同**：元素全是整数字面量的表落 `data_int_list`（数据不进画布，`shape`
 *      只做展示与自洽校验，生成代码仍是扁平列表）；缺省/超界判据沿用 C3.17。
 *   2. **精确与截断**：元素取原文的 `BigInt` 十进制，`0xFFFFFFFFFFFFFFFF` 不再被 `Number`
 *      掉精度；`uint8_t t[] = {300}` 按 2^8 取模成 44（C 的截断）。有符号窄类型超范围在 C 里
 *      是实现定义，保留原值并记一条漂移。
 *   3. **不猜**：含非整数字面量的大表仍整表不落块并留一条诊断；≤64 项仍是 `lists_create_with`。
 *   4. **零初始化**：全局数组不写初值时 C 保证零初始化，落 `[0] * N`、不记漂移。
 *   5. **能跑起来**：生成代码在 `python3` 里跑出与 gcc 相同的读数。
 */

import { execFileSync } from 'node:child_process';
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
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import { irToWorkspace } from '@/services/ai-helper/reverse/ast/blocks';
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

const OPTS = {
  expandMacros: true,
  maskNarrowing: true,
  flattenMultiDim: true,
  ternaryExpr: true,
} as const;

const seq = (n: number, seed = 7): number[] => Array.from({ length: n }, (_unused, i) => (i * seed + 3) % 256);

function rows(values: number[], indent: string): string {
  const out: string[] = [];
  for (let i = 0; i < values.length; i += 16) {
    out.push(indent + values.slice(i, i + 16).join(', ') + ',');
  }
  return out.join('\n');
}

const T176 = seq(176);

/** `tests/fixtures/ai-helper-reverse-c/c319/sample.c`：自撰样本（非第三方参考实现），大表 / 截断 / 有符号窄化 / 64 位字面量四档。 */
const SAMPLE = [
  '#include <stdint.h>',
  '',
  'uint8_t GLOBAL_T[176] = {',
  rows(T176, '  '),
  '};',
  '',
  'uint8_t probe(void) {',
  '  uint8_t local_t[176] = {',
  rows(T176, '    '),
  '  };',
  '  return local_t[0] + local_t[175] + GLOBAL_T[1];',
  '}',
  '',
  'uint8_t masked(void) {',
  '  uint8_t m[3] = {300, 2, 3};',
  '  return m[0] + m[1] + m[2];',
  '}',
  '',
  'uint8_t signed_wide(void) {',
  '  int8_t s[2] = {200, -1};',
  '  return s[0] + s[1];',
  '}',
  '',
  'uint64_t wide64(void) {',
  '  uint64_t w[2] = {0xFFFFFFFFFFFFFFFFULL, 0x123456789abcULL};',
  '  return w[0];',
  '}',
].join('\n');

/** gcc 16.2.1 实跑：`probe=217`、`masked=49`（300→44，44+2+3）、`signed_wide=199`（-56-1 按 uint8 返回）、`wide64` 精确。 */
const GOLDEN = '217 49 199 18446744073709551615';

const NESTED = [
  '#include <stdint.h>',
  'uint8_t TABLE[16][16] = {',
  ...Array.from({ length: 16 }, (_unused, r) => '  {' + seq(256).slice(r * 16, r * 16 + 16).join(', ') + '},'),
  '};',
  'uint8_t pick(void) {',
  '  return TABLE[0][0] + TABLE[15][15];',
  '}',
].join('\n');

const NON_LITERAL = [
  '#include <stdint.h>',
  'uint8_t f(uint8_t x) {',
  '  uint8_t t[65] = { x, ' + Array.from({ length: 64 }, () => '1').join(', ') + ' };',
  '  return t[1];',
  '}',
].join('\n');

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
}

function allBlocks(state: ReturnType<typeof cSourceToWorkspace>['state']): SerializedBlock[] {
  const out: SerializedBlock[] = [];
  walk(state.blocks.blocks as SerializedBlock[], (block) => out.push(block));
  return out;
}

function generate(state: ReturnType<typeof cSourceToWorkspace>['state']): string {
  const workspace = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(
      { blocks: state.blocks, variables: state.variables } as never,
      workspace,
    );
    return pythonGenerator.workspaceToCode(workspace);
  } finally {
    workspace.dispose();
  }
}

function runPython(code: string, driver: string): string {
  return execFileSync('python3', ['-c', `${code}\n${driver}`], { encoding: 'utf8' }).trim();
}

describe('C3.19：>64 项的大表落 data_int_list', () => {
  it('正例：176 项局部 / 全局表落 data_int_list，精确字面量与截断都与 gcc 同值', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'large-table.c' });
    const details = result.state.diagnostics.map((diag) => diag.detail ?? '');
    // 只剩系统头、一条有符号窄化漂移、一条 64 位返回口漂移之外的既有窄化；没有「表数据不落块」。
    expect(details.some((detail) => detail.includes('表数据不落块'))).toBe(false);
    expect(details.some((detail) => detail.includes('超出 int8_t 的范围'))).toBe(true);

    const blocks = allBlocks(result.state);
    const tables = blocks.filter((block) => block.type === 'data_int_list');
    expect(tables).toHaveLength(2);
    expect(tables.map((block) => (block.extraState as { shape: string }).shape)).toEqual(['176', '176']);
    const cells = (tables[0].extraState as { data: string }).data.split(',');
    expect(cells).toHaveLength(176);
    expect(cells[0]).toBe('3');
    expect(cells[175]).toBe('204');
    // >2^53 的字面量走 `data_value`（`math_number` 会先过 `Number` 丢精度）。
    expect(blocks.some((block) => block.type === 'data_value'
      && (block.fields as { NUM?: string } | undefined)?.NUM === '18446744073709551615')).toBe(true);

    const code = generate(result.state);
    expect(code).toContain('18446744073709551615');
    expect(runPython(code, 'print(probe(), masked(), signed_wide(), wide64())')).toBe(GOLDEN);
  });

  it('正例：16×16 嵌套非标准表落 shape "16,16" 的一张 data_int_list', () => {
    const result = cSourceToWorkspace(NESTED);
    const tables = allBlocks(result.state).filter((block) => block.type === 'data_int_list');
    expect(tables).toHaveLength(1);
    const extra = tables[0].extraState as { shape: string; data: string };
    expect(extra.shape).toBe('16,16');
    expect(extra.data.split(',')).toHaveLength(256);
    expect(runPython(generate(result.state), 'print(pick())')).toBe('255');
  });

  it('边界与阴性：64 项仍走列表字面量，65 项走 data_int_list，含非整数字面量的大表不落块', () => {
    const make = (count: number): string => [
      '#include <stdint.h>',
      'uint8_t f(void) {',
      `  uint8_t t[${count}] = { ${Array.from({ length: count }, (_u, i) => i % 200).join(', ')} };`,
      '  return t[0];',
      '}',
    ].join('\n');
    const small = cSourceToWorkspace(make(64));
    expect(allBlocks(small.state).some((block) => block.type === 'data_int_list')).toBe(false);
    expect(allBlocks(small.state).some((block) => block.type === 'lists_create_with')).toBe(true);

    const big = cSourceToWorkspace(make(65));
    expect(allBlocks(big.state).filter((block) => block.type === 'data_int_list')).toHaveLength(1);

    const broken = cSourceToWorkspace(NON_LITERAL);
    expect(broken.state.diagnostics.map((diag) => diag.detail ?? '')
      .some((detail) => detail.includes('元素不是整数字面量'))).toBe(true);
    expect(allBlocks(broken.state).some((block) => block.type === 'data_int_list')).toBe(false);
  });

  it('全局数组不写初值：C 保证零初始化，落 `[0] * N` 且不记漂移', () => {
    const source = [
      '#include <stdint.h>',
      'uint8_t G[65];',
      'uint8_t g(void) { return G[0]; }',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    expect(result.state.diagnostics.map((diag) => diag.detail)).toEqual(['预处理行未展开：#include <stdint.h>']);
    const code = generate(result.state);
    expect(code).toContain('G = [0] * 65');
    expect(runPython(code, 'print(g())')).toBe('0');
  });

  it('V1 归一：大表与零初始化都不引入偏差', () => {
    for (const source of [SAMPLE, NESTED]) {
      const parsed = parseC(source, OPTS);
      const mapping = cToIr(parsed);
      const parity = compareParity(parsed, mapping, irToWorkspace(mapping.ir));
      const failed = parity.rows.filter((row) => !row.ok)
        .map((row) => `${row.construct}: c=${row.c} derived=${row.derived}`);
      expect(failed).toEqual([]);
    }
  });
});
