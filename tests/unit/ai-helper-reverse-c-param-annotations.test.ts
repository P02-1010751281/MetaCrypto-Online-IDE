// @vitest-environment jsdom
/**
 * C3.32 切片验收：C 路标量形参的注解统一成 `int`（不再回落 `bytes`）。
 *
 * 判据：
 *   1. **标量一律 `int`**：`int` / `uint8_t` / `int16_t` / `int32_t` / `uint32_t` / `uint64_t` /
 *      `_Bool` 的形参，在定义块与调用点的「名字: 类型」里都是 `int`，生成的 Python 签名也是
 *      `x: int`——块模型里这些值本来就是 `Number`，写成 `bytes` 与实际值不符。
 *   2. **缓冲区形参不跟着改**：单级指针与定长一维 / 摊平后的定长多维数组落 `int_list`；
 *      形状读不出来的数组（`a[]` / `b[n][2]` / 维度不是字面量的 `big[2][n]`）仍回落 `bytes`，
 *      解析期诊断照旧保留。
 *   3. **不外溢**：没有 `paramTypes` 的 Python AST 路仍走默认 `bytes`。
 *   4. **值不变**：同一份样本的生成代码在 `python3` 里跑出的读数与 C 语义一致（注解只是标签）。
 *
 * 已知边界：形状读不出来的数组只能按解析诊断的行号识别（`CParam` 没有「声明成数组」字段，
 * 补字段会动 C1 parity 基线），同一行上还写着标量形参时那些标量也会跟着回落 `bytes`——那种
 * 函数本身已因数组形状读不出而不可用，这里不再猜哪一个是数组。
 */

import { execFileSync } from 'node:child_process';
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { pythonGenerator } from 'blockly/python';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/python';
import { irToWorkspace } from '@/services/ai-helper/reverse/ast/blocks';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

const SAMPLE = [
  '#include <stdint.h>',
  '',
  'int scale(int x, uint8_t b, int16_t s) { return x * 2 + b + s; }',
  'uint32_t mask(uint32_t a) { return a & 0xFF; }',
  'uint64_t widen(uint32_t a, int32_t b) { uint64_t x = a; uint64_t y = b; return x + y; }',
  'int truth(_Bool b) { return b; }',
  '',
  'void fill(uint8_t *p, uint8_t s[4]) { p[0] = s[0]; }',
  'void flat(uint8_t m[2][3], uint8_t k) { m[0][1] = k; }',
  'void wide_buf(int n, uint8_t big[2][n]) { big[0][0] = n; }',
  'int anylen(',
  '  int n,',
  '  uint8_t a[],',
  '  uint8_t b[n][2]',
  ') { return n; }',
  '',
  'void run(void) {',
  '  uint8_t buf[4] = {1, 2, 3, 4};',
  '  fill(buf, buf);',
  '  flat(buf, 7);',
  '  wide_buf(2, buf);',
  '  anylen(3, buf, buf);',
  '}',
].join('\n');

const DRIVER = [
  'print(scale(5, 200, -3))',
  'print(mask(0x1234))',
  'print(widen(0xFFFFFFFF, -2))',
  'print(truth(5), truth(0))',
].join('\n');

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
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

interface ParamRecord { name: string; type?: string }

const result = cSourceToWorkspace(SAMPLE);
const code = generate(result.state);
const blocks = result.state.blocks.blocks as SerializedBlock[];

/** 定义块的名字在 `fields.NAME`，形参表在 `extraState.params`。 */
function defParams(): Map<string, ParamRecord[]> {
  const defs = new Map<string, ParamRecord[]>();
  for (const block of blocks) {
    if (block.type !== 'procedures_defreturn' && block.type !== 'procedures_defnoreturn') continue;
    const name = (block.fields as { NAME?: string } | undefined)?.NAME;
    if (!name) continue;
    defs.set(name, (block.extraState as { params?: ParamRecord[] } | undefined)?.params ?? []);
  }
  return defs;
}

/** 调用块的名字在 `extraState.name`，形参表同样在 `extraState.params`。 */
function callParams(): Map<string, ParamRecord[]> {
  const calls = new Map<string, ParamRecord[]>();
  walk(blocks, (block) => {
    if (block.type !== 'procedures_callreturn' && block.type !== 'procedures_callnoreturn') return;
    const extra = block.extraState as { name?: string; params?: ParamRecord[] } | undefined;
    if (extra?.name) calls.set(extra.name, extra.params ?? []);
  });
  return calls;
}

describe('C3.32：标量形参注解统一为 int', () => {
  it('标量形参（含窄类型 / 宽类型 / _Bool）都落 int', () => {
    const defs = defParams();
    expect(defs.get('scale')).toEqual([
      { name: 'x', type: 'int', id: expect.any(String) },
      { name: 'b', type: 'int', id: expect.any(String) },
      { name: 's', type: 'int', id: expect.any(String) },
    ]);
    expect(defs.get('mask')?.map((p) => p.type)).toEqual(['int']);
    expect(defs.get('widen')?.map((p) => p.type)).toEqual(['int', 'int']);
    expect(defs.get('truth')?.map((p) => p.type)).toEqual(['int']);
  });

  it('缓冲区形参不跟着改：指针 / 定长数组 / 摊平多维 → int_list，读不出形状 → bytes', () => {
    const defs = defParams();
    expect(defs.get('fill')?.map((p) => [p.name, p.type])).toEqual([
      ['p', 'int_list'],
      ['s', 'int_list'],
    ]);
    // `uint8_t m[2][3]` 定长且不超过列表上限：按行主序摊平，仍是一维可写列表。
    expect(defs.get('flat')?.map((p) => [p.name, p.type])).toEqual([
      ['m', 'int_list'],
      ['k', 'int'],
    ]);
    // `uint8_t big[2][n]` 的维度不是字面量：摊平不成立，形状读不出，回落 bytes。
    expect(defs.get('wide_buf')?.map((p) => [p.name, p.type])).toEqual([
      ['n', 'int'],
      ['big', 'bytes'],
    ]);
    expect(defs.get('anylen')?.map((p) => [p.name, p.type])).toEqual([
      ['n', 'int'],
      ['a', 'bytes'],
      ['b', 'bytes'],
    ]);
  });

  it('生成的 Python 签名：标量是 int，缓冲区是 list[int] / bytes', () => {
    expect(code).toContain('def scale(x: int, b: int, s: int) -> int:');
    expect(code).toContain('def mask(a: int) -> int:');
    expect(code).toContain('def widen(a: int, b: int) -> int:');
    expect(code).toContain('def truth(b: int):');
    expect(code).toContain('def fill(p: list[int], s: list[int]) -> None:');
    expect(code).toContain('def flat(m: list[int], k: int) -> None:');
    expect(code).toContain('def wide_buf(n: int, big: bytes) -> None:');
    expect(code).toContain('n: int, a: bytes, b: bytes');
  });

  it('调用点的形参与定义处一致（名字: 类型 不再说成 bytes）', () => {
    const calls = callParams();
    expect(calls.get('fill')?.map((p) => [p.name, p.type])).toEqual([
      ['p', 'int_list'],
      ['s', 'int_list'],
    ]);
    expect(calls.get('flat')?.map((p) => [p.name, p.type])).toEqual([
      ['m', 'int_list'],
      ['k', 'int'],
    ]);
    expect(calls.get('wide_buf')?.map((p) => [p.name, p.type])).toEqual([
      ['n', 'int'],
      ['big', 'bytes'],
    ]);
    expect(calls.get('anylen')?.map((p) => [p.name, p.type])).toEqual([
      ['n', 'int'],
      ['a', 'bytes'],
      ['b', 'bytes'],
    ]);
  });

  it('值不变：生成代码在 python3 里的读数与 C 语义一致', () => {
    const stdout = execFileSync('python3', ['-c', `${code}\n${DRIVER}\n`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
    // scale(5, 200, -3) = 207；mask(0x1234) = 0x34；widen = 2^32-1 + 2^64-2 mod 2^64 = 2^32-3；
    // truth(5) / truth(0) 是 _Bool 入口归一的 1 / 0。
    expect(stdout.split('\n')).toEqual(['207', '52', '4294967293', '1 0']);
  });

  it('Python AST 路（没有 paramTypes 的 IR）仍回落 bytes，C 路改动不外溢', () => {
    const state = irToWorkspace({
      procedures: [{ name: 'f', params: ['x', 'y'], body: [], returns: null }],
      topLevel: [],
      diagnostics: [],
    });
    const def = state.blocks.blocks[0] as SerializedBlock;
    const params = (def.extraState as { params: Array<{ type: string }> }).params;
    expect(params.map((param) => param.type)).toEqual(['bytes', 'bytes']);
  });
});
