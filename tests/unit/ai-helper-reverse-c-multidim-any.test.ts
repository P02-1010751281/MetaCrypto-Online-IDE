// @vitest-environment jsdom
/**
 * C3.16 切片验收：多维数组（`T a[H][W][D]…`、`typedef T A[H][W][D]…` 与 `A* p` 形参）按 C 的
 * **行主序**摊平成一维列表——把 C3.10 的「恰好两维」放宽到任意维。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **值语义逐值相同**：`T a[H][W][D]` 就是 `H*W*D` 个连续元素，`a[i][j][k]` 与
 *      `a[i*W*D + j*D + k]` 是同一个左值；全常量下标折成一个数，其余按 stride 生成真实的
 *      `*` / `+` 运算。ground truth 由本机 gcc 16.2.1 实编实跑取得（命令见 RESULTS §97）。
 *   2. **不猜**：任一维非字面量、总长度超过块模型 32 位整数、少一个下标（取一层/一行）
 *      都按原口径诊断，不落块；多写一个下标（下标落在下标结果上）仍记 `nested-index`。
 *   3. **默认口径不动**：`parseC` 不开 `flattenMultiDim` 时仍是第一维长度 + 一条
 *      `multi-dim-array`，AST 形状与 C1 parity 基线逐字段相同。
 *   4. **能跑起来**：三份函数的生成代码在 `python3` 里跑出与 gcc 相同的读数。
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

/** `.gate-logs/c316/array3d.c`：自撰样本（非第三方参考实现），局部 / 形参 / 常量初值三档。 */
const SAMPLE = [
  '#include <stdint.h>',
  '',
  'uint8_t fold3(uint8_t x) {',
  '  uint8_t a[2][2][2];',
  '  a[0][0][0] = x;',
  '  a[0][1][1] = 3;',
  '  a[1][0][1] = 5;',
  '  a[1][1][1] = 7;',
  '  return a[0][0][0] + a[0][1][1] + a[1][0][1] + a[1][1][1];',
  '}',
  '',
  'void bump3(uint8_t s[2][2][2], uint8_t k) {',
  '  uint8_t i;',
  '  uint8_t j;',
  '  uint8_t m;',
  '  for (i = 0; i < 2; i++) {',
  '    for (j = 0; j < 2; j++) {',
  '      for (m = 0; m < 2; m++) {',
  '        s[i][j][m] = s[i][j][m] + k;',
  '      }',
  '    }',
  '  }',
  '}',
  '',
  'uint8_t trace3(void) {',
  '  uint8_t t[2][2][2] = {1, 2, 3, 4, 5, 6, 7, 8};',
  '  return t[0][1][0] * 10 + t[1][1][1];',
  '}',
].join('\n');

/**
 * gcc 16.2.1 实跑（`gcc -std=c11 -Wall -Wextra`，同一份样本 + 打印驱动）：
 *   fold3(1)=16（1+3+5+7），trace3()=38（3*10+8），bump3 后 s[0]/s[3]/s[7] 都是 3。
 * 平铺初始值 `{1, …, 8}` 是 C 允许的写法，gcc 只给一条 `-Wmissing-braces` 提示。
 */
const GOLDEN = '16 38 3 3 3';
const OPTS = {
  expandMacros: true,
  maskNarrowing: true,
  flattenMultiDim: true,
  ternaryExpr: true,
} as const;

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

function generate(state: ReturnType<typeof cSourceToWorkspace>['state']): string {
  const ws = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(
      { blocks: state.blocks, variables: state.variables } as never,
      ws,
    );
    return pythonGenerator.workspaceToCode(ws);
  } finally {
    ws.dispose();
  }
}

function runPython(code: string, driver: string): string {
  return execFileSync('python3', ['-c', `${code}\n${driver}`], { encoding: 'utf8' }).trim();
}

describe('C3.16：多维数组按行主序摊平', () => {
  it('正例：三份函数整份落块，常量下标折成数、变量下标按 stride 生成，与 gcc 同值', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'array3d.c' });
    // 只剩系统头与「局部数组未初始化」两条：多维诊断与初始值长度不一致都不再出现。
    expect(result.state.diagnostics.map((diag) => diag.detail)).toEqual([
      '预处理行未展开：#include <stdint.h>',
      '局部数组 a[8] 在 C 里未初始化，块模型按全 0 初值生成',
    ]);
    const types = typesOf(result.state);
    expect(types).toHaveLength(102);
    // 7 处下标：fold3 的 4 读 4 写、bump3 的 1 读 1 写、trace3 的 2 读——其中常量下标被折成数。
    expect(types.filter((type) => type === 'lists_getIndex').length
      + types.filter((type) => type === 'lists_setIndex').length).toBeGreaterThanOrEqual(7);

    const code = generate(result.state);
    // 常量下标折成一个数：`a[0][1][1]` → `a[3]`，`a[1][1][1]` → `a[7]`。
    expect(code).toContain('a[3] = 3');
    expect(code).toContain('a[5] = 5');
    expect(code).toContain('a[7] = 7');
    // 变量下标：`s[i][j][m]` → `s[((i * 4 + j * 2) + m)]`。
    expect(code).toContain('s[((i * 4 + j * 2) + m)]');
    // 形参按「缓冲区 = 一维可写列表」承接，仍能写回调用方。
    expect(code).toContain('def bump3(s: list[int], k: int) -> None:');

    const printed = runPython(code, [
      's = [0] * 8',
      'bump3(s, 3)',
      "print('%d %d %d %d %d' % (fold3(1), trace3(), s[0], s[3], s[7]))",
    ].join('\n'));
    expect(printed).toBe(GOLDEN);
  });

  it('正例：typedef 的多维别名与 `A* p` 形参按 (*p)[i][j][k] 摊平', () => {
    const source = [
      '#include <stdint.h>',
      'typedef uint8_t cube_t[2][2][2];',
      'void set_cube(cube_t* p, uint8_t v) {',
      '  (*p)[1][0][1] = v;',
      '}',
      'uint8_t get_cube(cube_t* p) {',
      '  return (*p)[1][1][0];',
      '}',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    const details = result.state.diagnostics.map((diag) => diag.detail ?? '');
    // 只剩系统头：多维诊断、指针运算诊断都不该出现。
    expect(details).toEqual(['预处理行未展开：#include <stdint.h>']);
    const code = generate(result.state);
    expect(code).toContain('def set_cube(p: list[int], v: int) -> None:');
    // `(*p)[1][0][1]` = 下标 5，`(*p)[1][1][0]` = 下标 6。
    expect(code).toContain('p[5] = v');
    expect(code).toContain('return p[6]');
    expect(runPython(code, 'p = [0] * 8\nset_cube(p, 9)\nprint(p[5], get_cube(p))')).toBe('9 0');
  });

  it('正例：四维也摊平（含长度为 1 的维度，stride 为 1 时省掉乘法）', () => {
    const source = [
      '#include <stdint.h>',
      'uint8_t grid4(uint8_t x) {',
      '  uint8_t q[2][1][2][2];',
      '  q[1][0][1][1] = x;',
      '  q[0][0][1][0] = 4;',
      '  return q[1][0][1][1] * 10 + q[0][0][1][0];',
      '}',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    const code = generate(result.state);
    expect(code).toContain('q[7] = x');
    expect(code).toContain('q[2] = 4');
    expect(runPython(code, 'print(grid4(5))')).toBe('54');
  });

  it('阴性对照：非字面量维度、总长度超界、少一个下标都按原口径诊断', () => {
    const nonLiteral = [
      '#include <stdint.h>',
      'void f(uint8_t n) {',
      '  uint8_t a[n][2][2];',
      '  a[0][1][1] = 1;',
      '}',
    ].join('\n');
    const parsedN = parseC(nonLiteral, OPTS);
    expect(parsedN.diagnostics.some((diag) => diag.code === 'nonliteral-array-size')).toBe(true);
    expect(parsedN.diagnostics.some((diag) => diag.code === 'multi-dim-array')).toBe(true);

    // 总长度超过块模型的 32 位整数：不摊平，留给原诊断（65536 * 65536 = 2^32）。
    const tooBig = [
      '#include <stdint.h>',
      'void g(void) {',
      '  uint8_t a[65536][65536];',
      '}',
    ].join('\n');
    const parsedBig = parseC(tooBig, OPTS);
    expect(parsedBig.diagnostics.some((diag) => diag.code === 'multi-dim-array')).toBe(true);

    // 少一个下标（取一层 / 一行）没有对应块。
    const partial = [
      '#include <stdint.h>',
      'uint8_t h(void) {',
      '  uint8_t a[2][2][2];',
      '  return a[0][1];',
      '}',
    ].join('\n');
    const partialResult = cSourceToWorkspace(partial);
    const details = partialResult.state.diagnostics.map((diag) => diag.detail ?? '');
    expect(details.some((detail) => detail.includes('少一个下标'))).toBe(true);
    // 多写一个下标（下标落在下标结果上）仍不落块。
    const extra = [
      '#include <stdint.h>',
      'uint8_t k(void) {',
      '  uint8_t a[2][2][2];',
      '  return a[0][0][0][0];',
      '}',
    ].join('\n');
    const extraResult = cSourceToWorkspace(extra);
    expect(extraResult.state.diagnostics.map((diag) => diag.detail ?? '')
      .some((detail) => detail.includes('嵌套下标'))).toBe(true);
  });

  it('阴性对照：默认口径不动 —— 第一维长度 + 一条 `不支持多维数组`', () => {
    const plain = parseC(SAMPLE);
    const messages = plain.diagnostics.map((diag) => diag.message);
    expect(messages.filter((message) => message === '不支持多维数组')).toHaveLength(3);
    // t 的平铺初始值在默认口径下仍是「长度 2 与 8 项不一致」。
    expect(messages.some((message) => message.includes('初始化元素数 8 不一致'))).toBe(true);
    const decl = (plain.functions[0].body[0] as {
      decls: Array<{ arraySize: number | null; arrayDims?: number[] }>;
    }).decls[0];
    expect(decl.arraySize).toBe(2);
    expect(decl.arrayDims).toBeUndefined();
    // 工作区入口打开后同一份源码不再有「不支持多维数组」。
    expect(cSourceToWorkspace(SAMPLE).state.diagnostics
      .some((diag) => (diag.detail ?? '') === '不支持多维数组')).toBe(false);
  });

  it('V1 归一：摊平后的 AST 计数与工作区块逐项相等', () => {
    const parsed = parseC(SAMPLE, OPTS);
    const mapping = cToIr(parsed);
    const parity = compareParity(parsed, mapping, irToWorkspace(mapping.ir));
    const failed = parity.rows.filter((row) => !row.ok)
      .map((row) => `${row.construct}: c=${row.c} derived=${row.derived}`);
    expect(failed).toEqual([]);
    expect(parity.ok).toBe(true);
    // 变量下标的 `*` / `+` 是两侧同源的合成运算（常量下标折成数，不进计数）：
    // bump3 的读写两次 `s[i][j][m]` 各 2 个 `*`，trace3 的 `t[...] * 10` 1 个；
    // `+` 是 fold3 的 3 个累加 + bump3 两次下标的 4 个 + `+ k` + trace3 的 1 个。
    expect(parsed.constructCounts.binaryByOp['*']).toBe(5);
    expect(parsed.constructCounts.binaryByOp['+']).toBe(9);
  });
});
