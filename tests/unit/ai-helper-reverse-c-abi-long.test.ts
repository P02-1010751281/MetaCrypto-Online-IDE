// @vitest-environment jsdom
/**
 * C3.22 切片验收：C 路按**声明的目标 ABI（LP64）**承接 `long` / `size_t` 族。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **口径是显式常量**：`C_TARGET_ABI === 'lp64'`。`long` / `unsigned long` / `long long` /
 *      `unsigned long long` / `size_t` / `ssize_t` / `ptrdiff_t` / `intptr_t` / `uintptr_t`
 *      与 `typedef` 别名、`unsigned long int` 这类多词写法都落到同一判据；`unsigned int` /
 *      `short` / `int` 仍是 32 位（阴性对照）。
 *   2. **符号性照 C 的常用算术转换**：`long + unsigned int` 走 64 位有符号、`unsigned long +
 *      long` 走 64 位无符号，值逐项与 gcc 相同。
 *   3. **不猜**：未声明的别名维持原诊断；只有靠 ABI 假设才成立的类型才出
 *      「LP64」说明，且每翻译单元一条；`uint64_t` / `long long` 不新增 ABI 文案。
 *   4. **值逐值相同**：同一份样本 `gcc 16.2.1` 的读数与生成代码在 `python3` 里跑出的读数逐项相等。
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
import { C_TARGET_ABI, isLp64DependentType, wideOfType } from '@/services/ai-helper/reverse/c/wide';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

/** `tests/fixtures/ai-helper-reverse-c/abi-long/sample.c`：自撰样本（非第三方参考实现），覆盖本片要求的五类读数。 */
const SAMPLE = [
  '#include <stddef.h>',
  '#include <stdint.h>',
  '',
  'typedef unsigned long uword;',
  'typedef size_t usize;',
  '',
  'unsigned long ul_shift(unsigned long x) { return x >> 32; }',
  'unsigned long ul_mask(unsigned long x) { return x & 0xFFFFFFFF00000000UL; }',
  'uword alias_bump(uword x) { return x + 1; }',
  '',
  'size_t count_to(size_t limit) {',
  '  size_t acc = 0;',
  '  size_t i = 0;',
  '  for (i = 0; i < limit; i++) { acc = acc + i; }',
  '  return acc;',
  '}',
  '',
  'size_t count_for(size_t n) {',
  '  size_t acc = 0;',
  '  for (size_t i = 0; i < n; i++) { acc = acc + i; }',
  '  return acc;',
  '}',
  '',
  'long long ll_shift(long long s) { return s >> 1; }',
  'long long ll_div(long long s) { long long two = 2; return s / two; }',
  'long long ll_mod(long long s) { long long two = 2; return s % two; }',
  '',
  'long mix_add(long a, unsigned int b) { return a + b; }',
  'long l_div(long a, int b) { return a / b; }',
  'unsigned long mix_unsigned(unsigned long a, long b) { return a + b; }',
  '',
  'uintptr_t rt_wrap(uintptr_t p) { uintptr_t q = p + 1; return q - 1; }',
  'uintptr_t rt_hi(uintptr_t p) { return p >> 32; }',
  '',
  'usize count_step(usize n) { return n + 1; }',
].join('\n');

/** gcc 16.2.1 实编实跑的读数（`.gate-logs/abi-long/driver.c`）。 */
const GCC = '4660 1311768464867721216 0 10 10 -4 -3 -1 -2 0 4294967293 -3 18446744073709551615 1311768467463790320 4660 6';

/** 生成代码里的调用参数：与 driver.c 逐项同序。 */
const DRIVER = [
  'print(ul_shift(0x123456789abc))',
  'print(ul_mask(0x123456789abcdef0))',
  'print(alias_bump(0xFFFFFFFFFFFFFFFF))',
  'print(count_to(5))',
  'print(count_for(5))',
  'print(ll_shift(-8))',
  'print(ll_div(-7))',
  'print(ll_mod(-7))',
  'print(mix_add(-5, 3))',
  'print(mix_add(-1, 1))',
  'print(mix_add(-2, 0xFFFFFFFF))',
  'print(l_div(-7, 2))',
  'print(mix_unsigned(0, -1))',
  'print(rt_wrap(0x123456789abcdef0))',
  'print(rt_hi(0x123456789abc))',
  'print(count_step(5))',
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

describe('C3.22：按声明的目标 ABI（LP64）承接 long / size_t 族', () => {
  it('目标 ABI 是显式常量 LP64；判据对类型名直接可测', () => {
    expect(C_TARGET_ABI).toBe('lp64');
    const wide: Array<[string, 'u64' | 'i64']> = [
      ['long', 'i64'],
      ['signed long int', 'i64'],
      ['long int', 'i64'],
      ['unsigned long', 'u64'],
      ['unsigned long int', 'u64'],
      ['const unsigned long', 'u64'],
      ['long long', 'i64'],
      ['unsigned long long', 'u64'],
      ['size_t', 'u64'],
      ['ssize_t', 'i64'],
      ['ptrdiff_t', 'i64'],
      ['intptr_t', 'i64'],
      ['uintptr_t', 'u64'],
      ['uint64_t', 'u64'],
      ['int64_t', 'i64'],
    ];
    for (const [type, expected] of wide) expect([type, wideOfType(type)]).toEqual([type, expected]);
    for (const type of ['unsigned int', 'short', 'int', 'uint32_t', 'unsigned short', 'my_size_t', 'unsigned long long long']) {
      expect([type, wideOfType(type)]).toEqual([type, null]);
    }
    // 只有依 ABI 定宽的类型才算「假设」：`long long` / `uint64_t` 在所有常见 ABI 下都是 64 位。
    expect(isLp64DependentType('long')).toBe(true);
    expect(isLp64DependentType('size_t')).toBe(true);
    expect(isLp64DependentType('long long')).toBe(false);
    expect(isLp64DependentType('uint64_t')).toBe(false);
  });

  it('按声明落 64 位块：long / size_t / long long / uintptr_t 与 typedef 别名', () => {
    const result = cSourceToWorkspace(SAMPLE);
    expect(result.error).toBeUndefined();
    const list = types(result.state);
    expect(list).toContain('u64_operation');
    expect(list).toContain('i64_operation');
    // 64 位字面量按源码原文精确换算（0xFFFFFFFF00000000UL 不经 Number）
    const literals = allBlocks(result.state)
      .filter((block) => block.type === 'u64_number')
      .map((block) => block.fields?.NUM);
    expect(literals).toContain('18446744069414584320');

    const defs = allBlocks(result.state).filter((block) => block.type === 'procedures_defreturn');
    const params = defs.map((block) => {
      const extra = block.extraState as { params: Array<{ name: string; type: string }> };
      return [block.fields?.NAME, extra.params.map((param) => `${param.name}:${param.type}`)];
    });
    expect(params).toContainEqual(['ul_shift', ['x:int']]);
    expect(params).toContainEqual(['alias_bump', ['x:int']]); // typedef unsigned long uword
    expect(params).toContainEqual(['count_step', ['n:int']]); // typedef size_t usize
    // C3.30 修正：32 位无符号标量形参同样是整数，注解落 `int`（此前落到默认的 `bytes`）。
    expect(params).toContainEqual(['mix_add', ['a:int', 'b:int']]);
    expect(params).toContainEqual(['mix_unsigned', ['a:int', 'b:int']]);
  });

  it('常用算术转换：long + unsigned int 有符号、unsigned long + long 无符号', () => {
    const result = cSourceToWorkspace(SAMPLE);
    const list = types(result.state);
    // 有符号一侧：unsigned int 先零扩展，再按位型重解释到 i64（不是符号扩展）
    expect(list).toContain('u64_from_u32');
    expect(list).toContain('i64_from_u64');
    // 无符号一侧：long 按位型重解释到 u64
    expect(list).toContain('u64_from_i64');
    // long 的除法是有符号 64 位（32 位族会把 -7 / 2 算成另一条路径）
    expect(list).toContain('i64_operation');
  });

  it('诊断：靠 ABI 假设的类型只出一条 LP64 说明，uint64_t / long long 不新增 ABI 文案', () => {
    const result = cSourceToWorkspace(SAMPLE);
    const abi = result.state.diagnostics.filter((diag) => (diag.detail ?? '').includes('LP64'));
    expect(abi).toHaveLength(1);
    expect(abi[0].detail).toContain('ILP32');
    expect(abi[0].detail).toContain('long 与指针同为 64 位');
    // 两个 size_t 循环变量的边界各一条 wide-loop；循环体内不再出现「符号性无法判定」
    expect(result.state.diagnostics.filter((diag) => (diag.detail ?? '').includes('循环变量'))).toHaveLength(2);
    expect(result.state.diagnostics.filter((diag) => (diag.detail ?? '').includes('符号性'))).toEqual([]);

    const fixed = cSourceToWorkspace([
      '#include <stdint.h>',
      'uint64_t u64_id(uint64_t x) { return x + 1; }',
      'int64_t i64_id(int64_t x) { return x - 1; }',
    ].join('\n'));
    expect(fixed.state.diagnostics.filter((diag) => (diag.detail ?? '').includes('LP64'))).toEqual([]);

    const ll = cSourceToWorkspace('long long ll_id(long long x) { return x + 1; }');
    expect(ll.state.diagnostics.filter((diag) => (diag.detail ?? '').includes('LP64'))).toEqual([]);
  });

  it('端到端：生成代码在 python3 里的读数与 gcc 16.2.1 逐项相同', () => {
    const code = generate(cSourceToWorkspace(SAMPLE).state);
    expect(runPython(code)).toBe(GCC.replace(/ /g, '\n'));
  });

  it('阴性对照：unsigned int / short / int 仍是 32 位，不新增 ABI 文案', () => {
    const source = [
      '#include <stdint.h>',
      'unsigned int ui_mask(unsigned int u) { return u & 0xFFFF0000u; }',
      'unsigned int ui_shift(unsigned int a) { return a >> 1; }',
      'short s_id(short s) { return s; }',
      'int i_shift(int v) { return v >> 1; }',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    const list = types(result.state);
    expect(list.filter((type) => /u64_|i64_/.test(type))).toEqual([]);
    expect(result.state.diagnostics.filter((diag) => (diag.detail ?? '').includes('LP64'))).toEqual([]);
  });

  it('C3.51 起 sizeof 折常量：sizeof(long) 折 8 且只留一条 LP64 说明；未声明的别名维持原诊断', () => {
    const sized = cSourceToWorkspace('int sz(void) { return sizeof(long); }');
    // 值在编译期折成 8，工作区里没有 64 位运算块；靠 ABI 假设的那条说明仍要留一次。
    expect(types(sized.state).filter((type) => /u64_|i64_/.test(type))).toEqual([]);
    expect(sized.state.diagnostics.filter((diag) => (diag.detail ?? '').includes('LP64'))).toHaveLength(1);
    expect(sized.state.diagnostics.some((diag) => (diag.detail ?? '').includes('sizeof'))).toBe(false);

    const unknown = cSourceToWorkspace('mytime x = 1;');
    expect(unknown.state.blocks.blocks).toEqual([]);
    expect(unknown.state.diagnostics.some((diag) => (diag.detail ?? '').includes('无法识别声明类型'))).toBe(true);
    expect(wideOfType('mytime')).toBeNull();
  });

  it('V1 结构照旧：parity 全 ok', () => {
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
});
