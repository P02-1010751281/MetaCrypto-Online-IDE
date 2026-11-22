// @vitest-environment jsdom
/**
 * C3.18 切片验收：**指针局部变量**（`T *p = 数组名;`）按「别名」承接。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **值语义逐值相同**：C 里 `uint8_t *p = buf;` 的 `p` 指向 buf 的首元素，`p[i]` 与
 *      `buf[i]` 是同一个左值；块模型里 `p = buf` 是同一个列表对象，`p[i] = v` 写回原缓冲区
 *      ——逐值等价的改写。ground truth 由本机 gcc 16.2.1 实编实跑取得（见 RESULTS §99）。
 *   2. **不猜**：没有初值、初值不是已知的列表/指针变量（`a + 1` / 标量 / `&a[0]`）、
 *      多级指针、目标本身是二维缓冲区（C 里类型不符）都按原口径记一条 `pointer` 诊断，
 *      不落成别名。
 *   3. **默认口径不动**：C1 parity 的六份样本没有指针局部变量，AST / 计数 / 诊断逐字段不变；
 *      `.mjs` 原型不产出 `pointerAlias`。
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

/** `tests/fixtures/ai-helper-reverse-c/c318/sample.c`：自撰样本（非第三方参考实现），双向读写 / 形参别名 / 窄化 / 1D 缓冲区四档。 */
const SAMPLE = [
  '#include <stdint.h>',
  '',
  'void put(uint8_t *dst, uint8_t v) {',
  '  dst[0] = v;',
  '}',
  '',
  'uint8_t run(void) {',
  '  uint8_t buf[4] = {1, 2, 3, 4};',
  '  uint8_t *p = buf;',
  '  p[1] = 9;',
  '  return buf[1];',
  '}',
  '',
  'uint8_t viaParam(void) {',
  '  uint8_t b[2] = {0, 0};',
  '  uint8_t *q = b;',
  '  put(q, 5);',
  '  return b[0];',
  '}',
  '',
  'uint8_t wide(void) {',
  '  uint8_t w[2] = {0, 0};',
  '  uint8_t *r = w;',
  '  r[0] = 200 + 100;',
  '  return w[0];',
  '}',
  '',
  'uint8_t pick(void) {',
  '  uint8_t f[4] = {1, 2, 3, 4};',
  '  uint8_t *fp = f;',
  '  fp[1] = 7;',
  '  return f[0] * 10 + f[1];',
  '}',
].join('\n');

/** gcc 16.2.1 实跑：`run=9`（p[1] 写回 buf）、`viaParam=5`（别名传给形参）、`wide=44`（300 按 uint8_t 截断）、`pick=17`。 */
const GOLDEN = '9 5 44 17';

const NEG = [
  '#include <stdint.h>',
  'void f(uint8_t x) {',
  '  uint8_t a[2] = {1, 2};',
  '  uint8_t two[2][2] = {{1, 2}, {3, 4}};',
  '  uint8_t *p;',
  '  uint8_t *q = a + 1;',
  '  uint8_t *r = x;',
  '  uint8_t *t = &a[0];',
  '  uint8_t **pp = &t;',
  '  uint8_t *m = two;',
  '  p[0] = 3;',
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

describe('C3.18：指针局部变量按别名承接', () => {
  it('正例：`T *p = 数组名` 落成同一列表的别名，读写与 gcc 同值', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'pointer-local.c' });
    const details = result.state.diagnostics.map((diag) => diag.detail ?? '');
    // 只剩系统头；指针形参那条在入口层按既有口径认领，指针局部不再有诊断。
    expect(details).toEqual(['预处理行未展开：#include <stdint.h>']);

    // 四处别名各落一条 `赋值`，不是数组声明（没有零初值合成、没有 sbox）。
    const types = typesOf(result.state);
    expect(types.filter((type) => type === 'lists_create_with')).toHaveLength(4);
    expect(types).not.toContain('sbox');
    expect(types).not.toContain('lists_repeat');
    expect(types).toHaveLength(76);

    const code = generate(result.state);
    // 别名就是 `p = buf` 这一条赋值，写回同一个列表对象。
    expect(code).toContain('p = buf');
    expect(code).toContain('q = b');
    expect(runPython(code, 'print(run(), viaParam(), wide(), pick())')).toBe(GOLDEN);
  });

  it('阴性对照：没有初值 / 初值不是列表 / 取址 / 多级指针 / 二维目标都记 `pointer`，不落别名', () => {
    const parsed = parseC(NEG, OPTS);
    const pointerLines = parsed.diagnostics
      .filter((diag) => diag.code === 'pointer')
      .map((diag) => diag.line);
    // 第 5～10 行六种形态各一条（`&a[0]` 与 `&t` 另有一条 `不支持指针运算 &`，仍是 pointer）。
    expect(new Set(pointerLines)).toEqual(new Set([5, 6, 7, 8, 9, 10]));

    const decls = (parsed.functions[0].body as Array<{ decls?: Array<{ name: string; pointerAlias?: true }> }>)
      .flatMap((stmt) => stmt.decls ?? []);
    const byName = new Map(decls.map((decl) => [decl.name, decl]));
    expect(byName.get('p')?.pointerAlias).toBeUndefined();
    expect(byName.get('q')?.pointerAlias).toBeUndefined();
    expect(byName.get('r')?.pointerAlias).toBeUndefined();
    expect(byName.get('t')?.pointerAlias).toBeUndefined();
    expect(byName.get('pp')?.pointerAlias).toBeUndefined();
    // 二维目标 `uint8_t *m = two;` 在 C 里类型不符，也不落别名。
    expect(byName.get('m')?.pointerAlias).toBeUndefined();

    // 支持的那条在默认口径里就是别名（判据在解析层，不靠入口过滤）。
    const ok = parseC(SAMPLE);
    const okAlias = (ok.functions[1].body as Array<{ decls?: Array<{ name: string; pointerAlias?: true }> }>)
      .flatMap((stmt) => stmt.decls ?? [])
      .find((decl) => decl.name === 'p');
    expect(okAlias?.pointerAlias).toBe(true);
    // 指针形参仍在解析层留一条诊断（入口层认领），指针局部变量不留。
    expect(ok.diagnostics.filter((diag) => diag.code === 'pointer').map((diag) => diag.line)).toEqual([3]);
  });

  it('V1 归一：指针别名后的 AST 计数与工作区块逐项相等', () => {
    const parsed = parseC(SAMPLE, OPTS);
    const mapping = cToIr(parsed);
    const parity = compareParity(parsed, mapping, irToWorkspace(mapping.ir));
    const failed = parity.rows.filter((row) => !row.ok)
      .map((row) => `${row.construct}: c=${row.c} derived=${row.derived}`);
    expect(failed).toEqual([]);
    expect(parity.ok).toBe(true);
  });
});
