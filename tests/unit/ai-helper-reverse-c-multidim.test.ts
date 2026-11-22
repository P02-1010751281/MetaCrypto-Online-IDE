// @vitest-environment jsdom
/**
 * C3.10 切片验收：二维数组（`T a[H][W]`、`typedef T A[H][W]` 与 `A* p` 形参）按 C 的
 * **行主序**摊平成一维列表。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **值语义逐值相同**：C 的 `T a[H][W]` 就是 `H*W` 个连续元素，`a[r][c]` 与
 *      `a[r*W + c]` 是同一个左值；摊平到一维列表是逐值等价的改写，不是近似。ground truth
 *      由本机 gcc 16.2.1 实编实跑取得（命令见 RESULTS §91），并与 FIPS 197 附录 B 第 1 轮的
 *      ShiftRows / MixColumns 中间态对上。
 *   2. **不猜**：任一维非字面量仍按原口径诊断（`nonliteral-array-size`）；三维及以上的
 *      摊平已由 C3.16 承接（见 `ai-helper-reverse-c-multidim-any.test.ts`），本文件只留
 *      两维的判据与单下标/非字面量的阴性对照。
 *   3. **默认口径不动**：`parseC` 不摊平——AST 形状、诊断条数与 C1 parity 基线逐字段相同；
 *      只有工作区入口打开 `flattenMultiDim` 才摊平。
 *   4. **单下标不承接**：`a[r]`（取一整行）没有对应块，落一条 `multi-dim-partial` 诊断。
 *   5. **能跑起来**：两份样本此前分别只剩 1 个签名块 / 12 条指针诊断，现在整份函数都可生成、
 *      可执行。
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
import { parseC } from '@/services/ai-helper/reverse/c';
import { cToIr } from '@/services/ai-helper/reverse/c/ir';
import { compareParity } from '@/services/ai-helper/reverse/c/parity';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import { irToWorkspace } from '@/services/ai-helper/reverse/ast/blocks';
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

const ROOT = process.cwd();
const SAMPLES_DIR = resolve(ROOT, 'experiments/ai-helper-2026-11-14/p3/samples');
const SHIFTROWS = resolve(SAMPLES_DIR, 'kokke-shiftrows.c');
const MIXCOLUMNS = resolve(SAMPLES_DIR, 'kokke-mixcolumns.c');

/**
 * gcc 16.2.1 实跑（`gcc -std=c99 -O2`，输入是 FIPS 197 附录 B 第 1 轮 SubBytes 之后的
 * 16 字节，按 C 的内存顺序）：
 *   ShiftRows  → d4bf5d302798e51e11f1b841aee0b452（= 附录 B 第 1 轮 ShiftRows）
 *   MixColumns → 046681e506264c28d37a48f89ae0cb19（= 附录 B 第 1 轮 MixColumns）
 */
const SHIFTROWS_IN = 'd4e0b81e27bfb44111985d52aef1e530';
const SHIFTROWS_OUT = 'd4bf5d302798e51e11f1b841aee0b452';
const MIXCOLUMNS_IN = SHIFTROWS_OUT;
const MIXCOLUMNS_OUT = '046681e506264c28d37a48f89ae0cb19';

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
}

function countBlocks(state: ReturnType<typeof cSourceToWorkspace>['state']): number {
  let total = 0;
  walk(state.blocks.blocks as SerializedBlock[], () => { total += 1; });
  return total;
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

function byteList(hex: string): string {
  return `[${(hex.match(/../g) ?? []).map((byte) => `0x${byte}`).join(', ')}]`;
}

describe('C3.10：二维数组按行主序摊平', () => {
  it('正例：kokke-shiftrows.c 的 (*state)[r][c] 摊平，ShiftRows 与 gcc 实跑同值', () => {
    const source = readFileSync(SHIFTROWS, 'utf8');
    const result = cSourceToWorkspace(source);
    // 面板只剩 #include 一条（指针形参那条由入口层按 C3.5 口径过滤）。
    expect(result.state.diagnostics.map((diag) => diag.detail)).toEqual([
      '预处理行未展开：#include <stdint.h>',
    ]);
    expect(countBlocks(result.state)).toBe(81);
    const code = generate(result.state);
    // 常量下标被折成一个数：`(*state)[1][1]` → `state[5]`，`(*state)[3][3]` → `state[15]`。
    expect(code).toContain('state[5] = (state[9])');
    expect(code).toContain('state[13] = temp');
    expect(/state\[[^\]]*\]\[/.test(code)).toBe(false);
    const printed = runPython(code, [
      `state = ${byteList(SHIFTROWS_IN)}`,
      'ShiftRows(state)',
      "print(''.join(f'{byte:02x}' for byte in state))",
    ].join('\n'));
    expect(printed).toBe(SHIFTROWS_OUT);
  });

  it('正例：kokke-mixcolumns.c 的 (*state)[i][c] 全部落地，MixColumns 与 gcc 同值', () => {
    const source = readFileSync(MIXCOLUMNS, 'utf8');
    const result = cSourceToWorkspace(source);
    const details = result.state.diagnostics.map((diag) => diag.detail ?? '');
    expect(details).toEqual(['预处理行未展开：#include <stdint.h>']);
    expect(details.some((detail) => detail.includes('不支持指针运算'))).toBe(false);
    expect(countBlocks(result.state)).toBe(208);
    const code = generate(result.state);
    // 变量下标：`(*state)[i][1]` → `state[(i * 4 + 1)]`；读写的都是同一段连续内存。
    expect(code).toContain('state[(i * 4 + 1)]');
    expect(code).toContain('state[(i * 4 + 3)]');
    expect(/state\[[^\]]*\]\[/.test(code)).toBe(false);
    // 复合赋值的截断（C3.9）与二维摊平（C3.10）叠加：写回的每个元素都带按位与掩码。
    expect(code.match(/state\[\(i \* 4\)\] = \(.*& crypto_to_uint32\(255\)\)/g)).toHaveLength(1);
    const printed = runPython(code, [
      `state = ${byteList(MIXCOLUMNS_IN)}`,
      'MixColumns(state)',
      "print(''.join(f'{byte:02x}' for byte in state))",
    ].join('\n'));
    expect(printed).toBe(MIXCOLUMNS_OUT);
  });

  it('正例：二维局部数组的双下标按下标折成一个数，与 gcc 实跑同值', () => {
    const source = [
      '#include <stdint.h>',
      'uint8_t probe(void) {',
      '  uint8_t m[2][3];',
      '  m[0][2] = 7;',
      '  m[1][0] = 9;',
      '  return m[0][2] + m[1][0];',
      '}',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    const details = result.state.diagnostics.map((diag) => diag.detail ?? '');
    // 局部数组在 C 里未初始化：块模型按全 0 补初值，这条漂移留着（长度报的是摊平后的 6）。
    expect(details).toContain('局部数组 m[6] 在 C 里未初始化，块模型按全 0 初值生成');
    const code = generate(result.state);
    expect(code).toContain('m[2] = 7');
    expect(code).toContain('m[3] = 9');
    const printed = runPython(code, 'print(probe())');
    expect(printed).toBe('16');
  });

  it('阴性对照：非字面量长度与单下标都按原口径诊断，不落块', () => {
    // 单下标（取一整行）没有对应块。
    const single = [
      '#include <stdint.h>',
      'uint8_t g(void) {',
      '  uint8_t m[2][3];',
      '  m[0][1] = 5;',
      '  return m[0];',
      '}',
    ].join('\n');
    const parsed1 = parseC(single, { flattenMultiDim: true });
    expect(parsed1.diagnostics.some((diag) => diag.code === 'multi-dim-partial')).toBe(true);
    // 长度不是字面量：不摊平，留给原诊断。
    const nonLiteral = [
      '#include <stdint.h>',
      'void h(uint8_t n) {',
      '  uint8_t a[n][2];',
      '}',
    ].join('\n');
    const parsedN = parseC(nonLiteral, { flattenMultiDim: true });
    expect(parsedN.diagnostics.some((diag) => diag.code === 'nonliteral-array-size')).toBe(true);
  });

  it('阴性对照：裸 `*p` 仍不承接，只有双下标形态才摊平', () => {
    const bare = [
      '#include <stdint.h>',
      'typedef uint8_t state_t[4][4];',
      'uint8_t first(state_t* p) {',
      '  return *p;',
      '}',
    ].join('\n');
    const result = cSourceToWorkspace(bare);
    const details = result.state.diagnostics.map((diag) => diag.detail ?? '');
    expect(details.some((detail) => detail.includes('指针解引用只承接'))).toBe(true);
    // 标量指针的解引用还是解析层那条老诊断（C3.10 没有放宽它）。
    const scalar = [
      '#include <stdint.h>',
      'uint8_t pick(uint8_t* q) {',
      '  return *q;',
      '}',
    ].join('\n');
    expect(parseC(scalar, { flattenMultiDim: true }).diagnostics.some(
      (diag) => diag.code === 'pointer' && diag.message === '不支持指针运算 *',
    )).toBe(true);
  });

  it('默认口径不动：parseC 不摊平，C1 parity 的输入逐字相同', () => {
    const source = readFileSync(SHIFTROWS, 'utf8');
    const plain = parseC(source);
    // 16 处 `(*state)[r][c]` 各一条 + #include + 指针形参。
    expect(plain.diagnostics.filter((diag) => diag.message === '不支持指针运算 *')).toHaveLength(16);
    expect(plain.diagnostics).toHaveLength(18);
    const flat = parseC(source, { flattenMultiDim: true });
    expect(flat.diagnostics.filter((diag) => diag.message === '不支持指针运算 *')).toHaveLength(0);
    // 默认口径里 `(*state)[r][c]` 仍是「不支持的指针运算 + 两层下标」，摊平后才变成一个下标。
    type Indexish = { kind: string; base?: Indexish };
    const body = plain.functions[0].body as Array<{ kind: string; expr?: { value?: Indexish } }>;
    const firstValue = body.find((stmt) => stmt.kind === 'expr')?.expr?.value;
    expect(firstValue?.kind).toBe('index');
    expect(firstValue?.base?.kind).toBe('index');
    expect(firstValue?.base?.base?.kind).toBe('unsupported-expr');
    // 摊平口径下同一个左值是 `index(ident state, 常量)`：一层下标、没有指针节点。
    const flatBody = flat.functions[0].body as Array<{ kind: string; expr?: { value?: Indexish } }>;
    const flatValue = flatBody.find((stmt) => stmt.kind === 'expr')?.expr?.value;
    expect(flatValue?.kind).toBe('index');
    expect(flatValue?.base?.kind).toBe('ident');
  });

  it('V1 归一：摊平后的 AST 计数与工作区块逐项相等', () => {
    const opts = { expandMacros: true, maskNarrowing: true, flattenMultiDim: true } as const;
    for (const file of [SHIFTROWS, MIXCOLUMNS]) {
      const parsed = parseC(readFileSync(file, 'utf8'), opts);
      const mapping = cToIr(parsed);
      const parity = compareParity(parsed, mapping, irToWorkspace(mapping.ir));
      const failed = parity.rows.filter((row) => !row.ok)
        .map((row) => `${row.construct}: c=${row.c} derived=${row.derived}`);
      expect(failed, `${file} 的 V1 差异`).toEqual([]);
      expect(parity.ok).toBe(true);
    }
    // 常量下标全部折成一个数：ShiftRows 里没有凭空多出的二元运算。
    const shift = parseC(readFileSync(SHIFTROWS, 'utf8'), opts);
    expect(shift.constructCounts.binaryOps).toBe(0);
    expect(shift.constructCounts.subscriptReads).toBe(24);
    // 变量下标保留 `r*W + c`：每个双下标访问多出 `*` 与 `+` 各一次（AST 与工作区同源）。
    const mix = parseC(readFileSync(MIXCOLUMNS, 'utf8'), opts);
    expect(mix.constructCounts.binaryByOp['+']).toBe(15);
  });
});
