// @vitest-environment jsdom
/**
 * C3.21 切片验收：C 路按**声明类型**给 `uint64_t` / `int64_t` 落 64 位块与显式转换。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **判据只看声明**：`uint64_t` / `int64_t` 的局部、形参、返回口落 64 位块；本片不碰
 *      依 ABI 定宽的 `long` / `size_t`（C3.22 起按声明的 LP64 口径承接，见
 *      `ai-helper-reverse-c-abi-long.test.ts`）。
 *   2. **宽度不匹配时插转换块**：32 位无符号零扩展、32 位有符号符号扩展、64 位截到 32 位、
 *      有无符号位型重解释，逐处可查（不靠生成器隐式强制）。
 *   3. **值逐值相同**：同一份样本 `gcc 16.2.1` 的读数与生成代码在 `python3` 里跑出的读数
 *      逐项相等（含 2^64 回绕、有符号右移/除法/取模、字面量精度）。
 *   4. **不猜**：没有 64 位声明的样本一个 64 位块都不许出现；字面量按原文精确换算。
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
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

/** `tests/fixtures/ai-helper-reverse-c/c321/sample.c`：自撰样本（非第三方参考实现），覆盖局部 / 形参 / 返回口与四种转换。 */
const SAMPLE = [
  '#include <stdint.h>',
  '',
  'uint64_t shift32(uint64_t x) { return x >> 32; }',
  'uint64_t wrap_add(uint64_t x) { return x + 1; }',
  'uint64_t mask_low(uint64_t x) { uint64_t m = 0xFFFFFFFFFFFFFFFFULL; return x & m; }',
  'int64_t signed_shift(int64_t s) { return s >> 1; }',
  'int64_t signed_div(int64_t s) { int64_t two = 2; return s / two; }',
  'int64_t signed_mod(int64_t s) { int64_t two = 2; return s % two; }',
  'uint64_t widen(uint32_t a, int32_t b) { uint64_t x = a; uint64_t y = b; return x + y; }',
  'uint32_t low32(uint64_t v) { return (uint32_t)(v >> 12); }',
  'uint64_t bump(uint64_t x) { x += 3; return x; }',
  'uint64_t count_to(uint64_t limit) {',
  '  uint64_t acc = 0;',
  '  uint64_t i = 0;',
  '  for (i = 0; i < limit; i++) { acc = acc + i; }',
  '  return acc;',
  '}',
  'uint64_t literal64(void) { return 0xFFFFFFFFFFFFFFFFULL; }',
  'int64_t neg(void) { return -8; }',
  'uint64_t step(uint64_t x) { x++; return x; }',
  'uint64_t pick(uint64_t x) { uint64_t ok = 0; if (x > 100) { ok = 1; } return ok; }',
  'uint64_t inv(uint64_t x) { return ~x; }',
  'int64_t is_neg(int64_t s) { return s < 0; }',
  'uint64_t truthy(uint64_t x) { uint64_t ok = 0; if (x) { ok = 7; } return ok; }',
  'uint64_t both(uint64_t a, uint64_t b) { uint64_t ok = 0; if (a && b) { ok = 3; } return ok; }',
  'uint64_t negate(uint64_t x) { uint64_t ok = 0; if (!x) { ok = 5; } return ok; }',
  'uint64_t store_neg(void) { uint64_t w[2]; w[0] = -1; return w[0]; }',
  'uint64_t store_add(void) { uint64_t w[1]; w[0] = 0; w[0] += 3; return w[0]; }',
  // 同名不同作用域：`buf` 在前一个函数里是数组、在这里是 64 位标量，不许把后者当列表。
  'uint8_t shadow_buf(void) { uint8_t buf[4]; buf[0] = 1; return buf[0]; }',
  'uint64_t shadow_scalar(uint64_t buf) { return buf >> 1; }',
].join('\n');

/** gcc 16.2.1 实编实跑的读数（`.gate-logs/c321/driver.c`）。 */
const GCC = '4660 0 1311768467463790320 -4 -3 -1 4294967293 591751049 2 10 18446744073709551615 -8 6 1 0 18446744073709551610 1 0 7 0 3 0 5 0 18446744073709551615 3 1 2147483649';

/** 生成代码里的调用参数：与 driver.c 逐项同序。 */
const DRIVER = [
  'print(shift32(0x123456789abc))',
  'print(wrap_add(0xFFFFFFFFFFFFFFFF))',
  'print(mask_low(0x123456789abcdef0))',
  'print(signed_shift(-8))',
  'print(signed_div(-7))',
  'print(signed_mod(-7))',
  'print(widen(0xFFFFFFFF, -2))',
  'print(low32(0x123456789abc))',
  'print(bump(0xFFFFFFFFFFFFFFFF))',
  'print(count_to(5))',
  'print(literal64())',
  'print(neg())',
  'print(step(5))',
  'print(pick(200))',
  'print(pick(5))',
  'print(inv(5))',
  'print(is_neg(-5))',
  'print(is_neg(5))',
  'print(truthy(0x100000000))',
  'print(truthy(0))',
  'print(both(0x100000000, 1))',
  'print(both(0, 1))',
  'print(negate(0))',
  'print(negate(0x100000000))',
  'print(store_neg())',
  'print(store_add())',
  'print(shadow_buf())',
  'print(shadow_scalar(0x100000002))',
].join('\n');

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
}

function allBlocks(state: { blocks: { blocks: SerializedBlock[] } }): SerializedBlock[] {
  const out: SerializedBlock[] = [];
  walk(state.blocks.blocks, (block) => {
    // next 链在 walk 里已展开，这里只收集一次
    if (!out.includes(block)) out.push(block);
  });
  return out;
}

function types(state: { blocks: { blocks: SerializedBlock[] } }): string[] {
  return allBlocks(state).map((block) => block.type);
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

function runPython(code: string, driver = DRIVER): string {
  return execFileSync('python3', ['-c', `${code}\n${driver}\n`], { encoding: 'utf8' }).trim();
}

describe('C3.21：按声明类型落 64 位块', () => {
  it('uint64_t 形参与移位落 64 位块；字面量按原文精确换算', () => {
    const result = cSourceToWorkspace(SAMPLE);
    const list = types(result.state);
    // `x >> 32`：64 位移位（32 位族会把 >>32 折成 >>0）
    expect(list).toContain('u64_operation');
    // `0xFFFFFFFFFFFFFFFFULL` 不经 Number：规范十进制进字段
    const literals = allBlocks(result.state).filter((block) => block.type === 'u64_number');
    expect(literals.map((block) => block.fields?.NUM)).toContain('18446744073709551615');

    const defs = allBlocks(result.state).filter((block) => block.type === 'procedures_defreturn');
    const params = defs.map((block) => {
      const extra = block.extraState as { params: Array<{ name: string; type: string }> };
      return [block.fields?.NAME, extra.params.map((param) => `${param.name}:${param.type}`)];
    });
    expect(params).toContainEqual(['shift32', ['x:int']]);
    // C3.30 修正：32 位无符号标量形参落 `int`；`int32_t` 仍落既有默认 `bytes`。
    expect(params).toContainEqual(['widen', ['a:int', 'b:int']]);
  });

  it('宽度不匹配时插显式转换块：零扩展、符号扩展、截断、位型重解释', () => {
    const result = cSourceToWorkspace(SAMPLE);
    const list = types(result.state);
    expect(list).toContain('u64_from_u32'); // uint32_t a → uint64_t x
    expect(list).toContain('i64_from_i32'); // int32_t b → int64_t（先符号扩展）
    expect(list).toContain('u64_from_i64'); // …再按位型重解释到 uint64_t
    expect(list).toContain('u32_from_u64'); // (uint32_t)(v >> 12) 截断
    expect(list).toContain('i64_operation'); // 有符号右移 / 除法 / 取模
    expect(list).toContain('u64_compare'); // 无符号比较（if 条件）
    expect(list).toContain('u64_not');
  });

  it('有符号除法/取模走向零截断的 helper（C 的语义，不是 Python 的向下取整）', () => {
    const result = cSourceToWorkspace(SAMPLE);
    const code = generate(result.state);
    expect(code).toContain('def crypto_idiv64(');
    expect(code).toContain('def signed_div(s: int) -> int:');
  });

  it('端到端：生成代码在 python3 里的读数与 gcc 16.2.1 逐项相同', () => {
    const result = cSourceToWorkspace(SAMPLE);
    const code = generate(result.state);
    expect(runPython(code)).toBe(GCC.replace(/ /g, '\n'));
  });

  it('样本上不出现「符号性无法判定」的诊断（转换的符号性都由声明推出）', () => {
    const result = cSourceToWorkspace(SAMPLE);
    const unclear = result.state.diagnostics.filter((diag) => (diag.detail ?? '').includes('符号性'));
    expect(unclear).toEqual([]);
  });

  it('阴性对照：声明全是 32 位类型时一个 64 位块都不出现', () => {
    const source = [
      '#include <stdint.h>',
      'uint32_t half(uint32_t a) { return a >> 1; }',
      'unsigned int u_mask(unsigned int u) { return u & 0xFFFF0000u; }',
      'short s_id(short s) { return s; }',
      'int i_shift(int v) { return v >> 1; }',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    const list = types(result.state);
    expect(list.filter((type) => /u64_|i64_/.test(type))).toEqual([]);
    expect(list).toContain('bit_operation');
  });

  it('64 位元素数组：元素读出来仍是 64 位，不按 32 位截一遍', () => {
    const source = [
      '#include <stdint.h>',
      'uint64_t tbl(void) {',
      '  uint64_t w[2] = {0xFFFFFFFFFFFFFFFFULL, 3};',
      '  return w[0];',
      '}',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    expect(result.state.diagnostics.some((diag) => (diag.detail ?? '').includes('符号性'))).toBe(false);
    const code = generate(result.state);
    expect(runPython(code, 'print(tbl())')).toBe('18446744073709551615');
  });

  it('定位不到 64 位声明时 V1 结构照旧：parity 全 ok', () => {
    const parsed = parseC(SAMPLE, {
      expandMacros: true,
      maskNarrowing: true,
      flattenMultiDim: true,
      ternaryExpr: true,
    });
    const mapping = cToIr(parsed);
    const state = cSourceToWorkspace(SAMPLE).state;
    const report = compareParity(parsed, mapping, state);
    const bad = report.rows.filter((row) => !row.ok).map((row) => `${row.construct}: ${row.c}≠${row.derived}`);
    expect(bad).toEqual([]);
  });

  it('64 位转换块落地后，(uint64_t) 的 32 位口径漂移不再显示', () => {
    const source = [
      '#include <stdint.h>',
      'uint64_t widen_u64(uint32_t a) { return (uint64_t)a; }',
      'uint32_t narrow_u32(uint64_t v) { return (uint32_t)v; }',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    const details = result.state.diagnostics.map((diag) => diag.detail ?? '');
    expect(details.filter((detail) => detail.includes('显式转换 (uint64_t)'))).toEqual([]);
    expect(details.filter((detail) => detail.includes('显式转换 (uint32_t)'))).toEqual([]);
  });
});
