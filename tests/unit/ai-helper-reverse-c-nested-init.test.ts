// @vitest-environment jsdom
/**
 * C3.17 切片验收：**嵌套花括号初始值**（`T a[H][W] = {{1, 2}, {3, 4}}`）按 C 的行主序摊平。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **值语义逐值相同**：C 里 `T a[H][W]` 是 H*W 个连续元素，`{{1,2},{3,4}}` 与
 *      `{1,2,3,4}` 是同一个对象；行内缺的元素按 C11 6.7.9p21 补 0，多的元素按 C 的规则
 *      丢弃（gcc 报 `excess elements`，对象只留前面那些）。ground truth 由本机
 *      gcc 16.2.1 实编实跑取得（命令见 RESULTS §98）。
 *   2. **标准表照样认**：16×16 嵌套写法的 AES S 盒摊平后与登记表逐字节相同，仍落 `sbox`
 *      预设块（不因为换了写法就退化成 256 项列表）。
 *   3. **不猜**：花括号与维度没有逐层对齐的「部分省略」（`{1, {2, 3}}`）记一条
 *      `init-brace-mixed`、这条初值不落块——C 的省略规则要按当前子对象往回找，猜错值比
 *      不落块更糟；默认口径（`parseC` 不开摊平）下嵌套组一律记 `nested-initializer`。
 *   4. **能跑起来**：生成代码在 `python3` 里跑出与 gcc 相同的读数。
 */

import { execFileSync } from 'node:child_process';
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { pythonGenerator } from 'blockly/python';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/python';
import { SBOX_PRESETS } from '@/constants/sbox-presets';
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

/** 16×16 嵌套写法的 AES S 盒（FIPS 197），按登记表生成，避免手抄。 */
function sboxRows(): string {
  const table = SBOX_PRESETS.aes as string[];
  const rows: string[] = [];
  for (let row = 0; row < 16; row += 1) {
    rows.push('  {' + table.slice(row * 16, row * 16 + 16).map((value) => `0x${value}`).join(', ') + '},');
  }
  return rows.join('\n');
}

/** `.gate-logs/c317/nested.c`：自撰样本（非第三方参考实现），二维 / 三维 / 缺省 / 多余 / 冗余花括号五档。 */
const SAMPLE = [
  '#include <stdint.h>',
  '',
  'uint8_t pick(void) {',
  '  uint8_t m[2][3] = {{1, 2, 3}, {4, 5, 6}};',
  '  return m[0][1] + m[1][2];',
  '}',
  '',
  'uint8_t pad(void) {',
  '  uint8_t p[2][3] = {{7}, {8, 9}};',
  '  return p[0][1] * 100 + p[1][0] * 10 + p[1][2];',
  '}',
  '',
  'uint8_t cube(void) {',
  '  uint8_t c[2][2][2] = {{{1, 2}, {3, 4}}, {{5, 6}, {7, 8}}};',
  '  return c[0][1][0] * 10 + c[1][1][1];',
  '}',
  '',
  'uint8_t excess(void) {',
  '  uint8_t e[2][2] = {{1, 2, 3}, {4}};',
  '  return e[1][0] * 10 + e[0][1];',
  '}',
  '',
  'uint8_t redex(void) {',
  '  uint8_t d[2][2] = {{{9}, 10}, {11, 12}};',
  '  return d[0][0] * 1000 + d[0][1] * 100 + d[1][0] * 10 + d[1][1];',
  '}',
].join('\n');

/**
 * gcc 16.2.1 实跑（`gcc -std=c11 -Wall -Wextra` + 打印驱动）：`pick=8`、`pad=80`、
 * `cube=38`、`excess=42`（第 3 个元素被丢弃）、`redex=138`（10122 按 uint8_t 返回截断）。
 */
const GOLDEN = '8 80 38 42 138';

const SBOX_SAMPLE = [
  '#include <stdint.h>',
  '',
  'const uint8_t aes_sbox[16][16] = {',
  sboxRows(),
  '};',
].join('\n');

const MIXED = [
  '#include <stdint.h>',
  'uint8_t mixed(void) {',
  '  uint8_t x[2][2] = {1, {2, 3}};',
  '  return x[0][1];',
  '}',
].join('\n');

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
}

function typesOf(state: ReturnType<typeof cSourceToWorkspace>['state']): string[] {
  const types: string[] = [];
  walk(state.blocks.blocks as SerializedBlock[], (block) => types.push(block.type));
  return types;
}

function runPython(code: string, driver: string): string {
  return execFileSync('python3', ['-c', `${code}\n${driver}`], { encoding: 'utf8' }).trim();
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

describe('C3.17：嵌套花括号初始值按行主序摊平', () => {
  it('正例：二维 / 三维 / 缺省 / 多余 / 冗余花括号都摊平，与 gcc 同值', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'nested.c' });
    const details = result.state.diagnostics.map((diag) => diag.detail ?? '');
    // 只剩系统头、一条「多的元素被丢弃」与五条返回口截断；不再有解析中断或嵌套下标。
    expect(details.filter((detail) => detail.includes('初始值'))).toEqual([
      '初始值元素比声明维度多：多出的元素按 C 的规则丢弃（gcc 报 excess elements）',
    ]);
    expect(details.some((detail) => detail.includes('不支持多维数组'))).toBe(false);
    expect(details.some((detail) => detail.includes('解析中断'))).toBe(false);
    expect(details.some((detail) => detail.includes('嵌套下标'))).toBe(false);

    // 五个函数的初值都是普通列表字面量（16 / 6 / 8 / 4 / 4 项），没有 sbox、没有 0 初值合成。
    const types = typesOf(result.state);
    expect(types.filter((type) => type === 'lists_create_with')).toHaveLength(5);
    expect(types).not.toContain('sbox');

    const code = generate(result.state);
    expect(runPython(code, 'print(pick(), pad(), cube(), excess(), redex())')).toBe(GOLDEN);
  });

  it('正例：16×16 嵌套写法的 AES S 盒仍落 `sbox` 预设块（摊平后逐字节相同）', () => {
    const result = cSourceToWorkspace(SBOX_SAMPLE, { fileName: 'nested-sbox.c' });
    expect(result.state.diagnostics.map((diag) => diag.detail)).toEqual(['预处理行未展开：#include <stdint.h>']);

    const workspace = new Blockly.Workspace();
    try {
      Blockly.serialization.workspaces.load(
        { blocks: result.state.blocks, variables: result.state.variables } as never,
        workspace,
      );
      const blocks = workspace.getAllBlocks(false);
      const sbox = blocks.find((block) => block.type === 'sbox');
      expect(sbox).toBeDefined();
      // 数据不进画布：`data` 只在载入时还原，落盘按登记表逐字节相同。
      const extra = sbox?.saveExtraState?.() as { preset?: string; output_format?: string; row?: number; col?: number };
      expect(extra.preset).toBe('aes');
      expect(extra.output_format).toBe('1d');
      expect(extra.row).toBe(16);
      expect(extra.col).toBe(16);
      const code = pythonGenerator.workspaceToCode(workspace);
      expect(runPython(code, 'print(aes_sbox[0], aes_sbox[255])')).toBe('99 22');
    } finally {
      workspace.dispose();
    }
  });

  it('阴性对照：部分省略（`{1, {2, 3}}`）记一条诊断、这条初值不落块，不退化成全 0', () => {
    const result = cSourceToWorkspace(MIXED);
    const details = result.state.diagnostics.map((diag) => diag.detail ?? '');
    expect(details.filter((detail) => detail.includes('逐层对齐'))).toHaveLength(1);
    // 没有为 x 合成列表块（`x = [0, 0, 0, 0]` 会把「C 里是给定值」说成「未初始化」）。
    expect(typesOf(result.state)).not.toContain('lists_create_with');
    // 函数体其余部分照常落块：函数仍是一个带返回值的 procedure，不是整份丢弃。
    expect(typesOf(result.state)).toContain('procedures_defreturn');
    // 解析层把这条声明标记为「初值不承接」，映射层没有再补一条「未初始化」的漂移文案。
    const parsed = parseC(MIXED, OPTS);
    const decl = (parsed.functions[0].body[0] as { decls: Array<{ initUnsupported?: true; init: unknown }> }).decls[0];
    expect(decl.initUnsupported).toBe(true);
    expect(decl.init).toBeNull();
    expect(parsed.diagnostics.some((diag) => diag.code === 'init-brace-mixed')).toBe(true);

    // 一维数组上套花括号（`{{1, 2}, {3, 4}}`）：C 里每组只取第一个值、其余告警，这里不摊平，
    // 记 `nested-initializer`（嵌套花括号只在定长多维数组上承接）。
    const braced = parseC(
      ['#include <stdint.h>', 'void f(void) {', '  uint8_t a[4] = {{1, 2}, {3, 4}};', '}'].join('\n'),
      OPTS,
    );
    expect(braced.diagnostics.some((diag) => diag.code === 'nested-initializer')).toBe(true);
    // 多维数组里花括号比维度还深一层：末层元素应是单个值，记 `init-brace-depth`、整条不落块。
    const deep = parseC(
      ['#include <stdint.h>', 'void g(void) {', '  uint8_t b[2][2] = {{{1, 2}}, {{3, 4}}};', '}'].join('\n'),
      OPTS,
    );
    expect(deep.diagnostics.some((diag) => diag.code === 'init-brace-depth')).toBe(true);
  });

  it('阴性对照：默认口径（不摊平）下嵌套组记 `nested-initializer`，AST 形状按第一维', () => {
    const parsed = parseC(SAMPLE);
    expect(parsed.diagnostics.some((diag) => diag.code === 'multi-dim-array')).toBe(true);
    expect(parsed.diagnostics.some((diag) => diag.code === 'nested-initializer')).toBe(true);
    const decl = (parsed.functions[0].body[0] as {
      decls: Array<{ arraySize: number | null; arrayDims?: number[] }>;
    }).decls[0];
    expect(decl.arraySize).toBe(2);
    expect(decl.arrayDims).toBeUndefined();
    // 平铺的初值（没有嵌套组）在默认口径下仍走原来的「长度不一致」诊断，文案不变。
    const flat = parseC(['#include <stdint.h>', 'void f(void) {', '  uint8_t t[2][2] = {1, 2, 3, 4};', '}'].join('\n'));
    expect(flat.diagnostics.map((diag) => diag.message)
      .some((message) => message.includes('初始化元素数 4 不一致'))).toBe(true);
  });

  it('V1 归一：摊平后的 AST 计数与工作区块逐项相等', () => {
    const parsed = parseC(SAMPLE, OPTS);
    const mapping = cToIr(parsed);
    const parity = compareParity(parsed, mapping, irToWorkspace(mapping.ir));
    const failed = parity.rows.filter((row) => !row.ok)
      .map((row) => `${row.construct}: c=${row.c} derived=${row.derived}`);
    expect(failed).toEqual([]);
    expect(parity.ok).toBe(true);
  });
});
