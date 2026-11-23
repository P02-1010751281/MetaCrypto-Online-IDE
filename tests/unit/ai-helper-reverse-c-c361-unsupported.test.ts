// @vitest-environment node
/**
 * C3.61 阴性对照：C 子集文档承诺「解引用 `*p`、取址 `&x`、多级指针 `**`、多维数组
 * `b[2][2]`、struct 成员访问 `.` / `->`」不静默吞掉构造。这里把五类各钉一份最小样本，
 * 同时锁住两层口径：
 *
 *   1. **子集口径**（`parseC` 默认选项，C1 parity / P3 落盘基线）：五类各一条带 `code`
 *      与行号的诊断——这是 `C-ASSEMBLER-SLICE.md`「指针、数组与 struct」段那句话的对象。
 *   2. **工作区口径**（`cSourceToWorkspace`，入口打开 `flattenMultiDim` / `flattenStructs`
 *      等）：解引用、标量取址、多级指针仍逐条诊断；多维数组与 struct 成员访问已由
 *      C3.10 / C3.16 / C3.38 / C3.43 承接——真正落成列表读写块，不是「静默吞」。
 *      后两类改为断言「有块、且没有对应的多/成员诊断」：任何一侧退化（块没了又没有诊断）
 *      都会红。
 *
 * 行号取 fixture 里构造所在行（1 基）；样本与 driver 见 `tests/fixtures/ai-helper-reverse-c/c361/`，
 * gcc 16.2.1 的对照读数在报告里。变异记录：删掉 `parser.ts` 的
 * `不支持指针运算 ${t.value}` 一条时，本文件红 6 例（解引用 / 取址 / 多级指针的子集断言，
 * 解引用 / 多级指针的工作区断言，以及「五类都不静默」总断言）。
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { parseC } from '@/services/ai-helper/reverse/c';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';

const FIXTURES = resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c361');

function sourceOf(dir: string): string {
  return readFileSync(resolve(FIXTURES, dir, 'sample.c'), 'utf8');
}

/** 递归收集块类型（procedure 的 body 在 inputs.next 里，必须走进去才看得到落块）。 */
function blockTypes(blocks: SerializedBlock[]): string[] {
  return blocks.flatMap((block) => [
    block.type,
    ...blockTypes(Object.values(block.inputs ?? {}).map((input) => input.block)),
    ...(block.next ? blockTypes([block.next.block]) : []),
  ]);
}

describe('C3.61 五类子集构造：子集口径逐条诊断（code + 行号）', () => {
  it('解引用 `*p`', () => {
    const diags = parseC(sourceOf('deref')).diagnostics;
    expect(diags.filter((d) => d.code === 'pointer' && d.message === '不支持指针运算 *').map((d) => d.line)).toEqual([3]);
  });

  it('取址 `&x`（标量操作数）', () => {
    const diags = parseC(sourceOf('address-of')).diagnostics;
    expect(diags.filter((d) => d.code === 'pointer' && d.message === '不支持指针运算 &').map((d) => d.line)).toEqual([6]);
  });

  it('多级指针 `**`', () => {
    const diags = parseC(sourceOf('multilevel-pointer')).diagnostics;
    expect(diags.filter((d) => d.code === 'pointer' && d.message === '不支持多级指针参数').map((d) => d.line)).toEqual([2]);
    expect(diags.filter((d) => d.code === 'pointer' && d.message === '不支持指针运算 *').map((d) => d.line)).toEqual([3]);
  });

  it('多维数组 `b[2][2]`', () => {
    const diags = parseC(sourceOf('multidim')).diagnostics;
    expect(diags.filter((d) => d.code === 'multi-dim-array').map((d) => d.line)).toEqual([3]);
    expect(diags.find((d) => d.code === 'multi-dim-array')?.message).toBe('不支持多维数组');
  });

  it('struct 成员访问 `.` / `->`', () => {
    const diags = parseC(sourceOf('member-access')).diagnostics;
    // typedef 声明在子集外：整条记 aggregate-type（行号是 `struct` 所在行）。
    expect(diags.filter((d) => d.code === 'aggregate-type').map((d) => d.line)).toEqual([2]);
    // 三个成员访问各一条，行号是 `.` 所在行。
    expect(diags.filter((d) => d.code === 'member-access').map((d) => d.line)).toEqual([9, 10, 11]);
  });
});

describe('C3.61 五类子集构造：工作区口径不静默（诊断或真落块）', () => {
  it('解引用 `*p` 在工作区里仍逐条诊断', () => {
    const result = cSourceToWorkspace(sourceOf('deref'));
    expect(result.state.diagnostics.map((d) => [d.line, d.detail])).toContainEqual([3, '不支持指针运算 *']);
  });

  it('标量取址 `&x` 在工作区里仍逐条诊断', () => {
    const result = cSourceToWorkspace(sourceOf('address-of'));
    expect(result.state.diagnostics.map((d) => [d.line, d.detail])).toContainEqual([6, '不支持指针运算 &']);
  });

  it('多级指针 `**` 在工作区里仍逐条诊断', () => {
    const result = cSourceToWorkspace(sourceOf('multilevel-pointer'));
    const seen = result.state.diagnostics.map((d) => [d.line, d.detail]);
    expect(seen).toContainEqual([2, '不支持多级指针参数']);
    expect(seen).toContainEqual([3, '不支持指针运算 *']);
  });

  it('多维数组 `b[2][2]` 在工作区里已承接：落列表块，没有多维诊断', () => {
    const result = cSourceToWorkspace(sourceOf('multidim'));
    expect(result.state.diagnostics.some((d) => d.detail === '不支持多维数组')).toBe(false);
    const types = blockTypes(result.state.blocks.blocks);
    expect(types).toContain('lists_setIndex');
    expect(types).toContain('lists_getIndex');
  });

  it('struct 成员访问在工作区里已承接：落列表块，没有成员诊断', () => {
    const result = cSourceToWorkspace(sourceOf('member-access'));
    expect(result.state.diagnostics.some((d) => d.detail === '不支持结构体成员访问')).toBe(false);
    const types = blockTypes(result.state.blocks.blocks);
    expect(types).toContain('lists_setIndex');
    expect(types).toContain('lists_getIndex');
  });

  it('五类都不静默：要么有对应诊断，要么构造真的落成列表读写块', () => {
    const cases = [
      { dir: 'deref', line: 3, detail: '不支持指针运算 *', op: null },
      { dir: 'address-of', line: 6, detail: '不支持指针运算 &', op: null },
      { dir: 'multilevel-pointer', line: 2, detail: '不支持多级指针参数', op: null },
      { dir: 'multidim', line: 3, detail: '不支持多维数组', op: 'lists_setIndex' },
      { dir: 'member-access', line: 2, detail: '不支持 struct 声明', op: 'lists_setIndex' },
    ] as const;
    for (const { dir, line, detail, op } of cases) {
      const result = cSourceToWorkspace(sourceOf(dir));
      const diagnosed = result.state.diagnostics.some((d) => d.line === line && d.detail === detail);
      const landed = op == null ? false : blockTypes(result.state.blocks.blocks).includes(op);
      expect({ dir, silent: !diagnosed && !landed }).toEqual({ dir, silent: false });
    }
  });
});
