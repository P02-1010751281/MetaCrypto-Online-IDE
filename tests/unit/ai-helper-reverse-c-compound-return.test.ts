// @vitest-environment jsdom
/**
 * C3.9 切片验收：C 的**复合赋值**（`t op= x`）与**窄返回口**（`uint8_t f()` 的 `return`）
 * → 按位与掩码块。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **值语义逐值相同**：C 里 `t op= x` 等价于 `t = (T)(t op x)`，窄返回类型的 `return`
 *      同样按声明宽度截断；块模型只算 32 位不截断。`x & 0xFF` / `& 0xFFFF` 与 C 的截断逐值
 *      相同（ground truth 由本机 gcc 16.2.1 实编实跑取得，见各断言注释）。
 *   2. **不猜**：有符号窄化（`int8_t` / `char`）要符号扩展，掩码表达不了（C3.25 起改落
 *      「取低位 + 符号扩展」）；32 位类型不改变位宽；右值的值域装得进目标时（同类型变量、
 *      范围内字面量、已知窄返回类型的调用）不补恒等掩码。C3.41 起变量 / 下标 / 调用 /
 *      越界字面量按 C 的赋值转换补掩码，那一档由 `ai-helper-reverse-c-narrow-rhs.test.ts` 验。
 *   3. **解析层默认口径不动**：`parseC` 不脱糖——AST 形状、`cast`/`binaryOps`/`assignments`
 *      计数与 C1 parity 基线逐字段相同；只有工作区入口打开 `maskNarrowing` 才合成。
 *   4. **有证据才过滤**：复合赋值所在的语句若因别的构造（指针、未定义调用）被整条丢弃，
 *      掩码到不了画布，那条漂移必须留在面板上。
 *   5. **能跑起来**：`kokke-mixcolumns.c` 的 `xtime` 此前返回 256 以上的值（`xtime(0xff)` 出
 *      485），掩码后与 gcc 相同（229）；`jia` 的 `add_round_key` 加上掩码后轮函数仍与
 *      FIPS 197 附录 B 第 1 轮逐字节相同。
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
const JIA = resolve(SAMPLES_DIR, 'jia-aes-round.c');
const MIXCOLUMNS = resolve(SAMPLES_DIR, 'kokke-mixcolumns.c');

/** 第 1 轮 ShiftRows 后的中间态（= mix_columns 的输入）。 */
const SHIFT_ROWS = '6353e08c0960e104cd70b751bacad0e7';
/** 第 1 轮 MixColumns 后的中间态（FIPS 197 附录 B；本机 gcc 实跑同值）。 */
const MIX_COLUMNS = '5f72641557f5bc92f7be3b291db9f91a';

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
}

function countBlocks(blocks: SerializedBlock[]): number {
  let total = 0;
  walk(blocks, () => { total += 1; });
  return total;
}

function generate(result: ReturnType<typeof cSourceToWorkspace>): string {
  const ws = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(
      { blocks: result.state.blocks, variables: result.state.variables } as never,
      ws,
    );
    return pythonGenerator.workspaceToCode(ws);
  } finally {
    ws.dispose();
  }
}

function runPython(driver: string): string {
  return execFileSync('python3', ['-c', driver], { encoding: 'utf8' }).trim();
}

function byteList(hex: string): string {
  return `[${(hex.match(/../g) ?? []).map((byte) => `0x${byte}`).join(', ')}]`;
}

/** 工作区里所有「按位与」掩码块的右操作数字面量（按出现顺序）。 */
function maskConstants(state: ReturnType<typeof cSourceToWorkspace>['state']): string[] {
  const masks: string[] = [];
  walk(state.blocks.blocks as SerializedBlock[], (block) => {
    if (block.type !== 'bit_operation') return;
    if ((block.fields as { OP?: string } | undefined)?.OP !== 'AND') return;
    const right = (block.inputs as { B?: { block: SerializedBlock } } | undefined)?.B?.block;
    const value = (right?.fields as { NUM?: string } | undefined)?.NUM;
    if (right?.type === 'math_number' && value != null) masks.push(String(value));
  });
  return masks;
}

/** 诊断里指定片段的条目（面板展示的是 `detail`，测试按它过滤）。 */
function diagsWith(
  state: ReturnType<typeof cSourceToWorkspace>['state'],
  fragment: string,
): Array<{ line?: number; detail?: string }> {
  return state.diagnostics.filter((diag) => (diag.detail ?? '').includes(fragment));
}

function lineOf(source: string, needle: string): number {
  const index = source.split(/\r?\n/).findIndex((line) => line.includes(needle));
  if (index < 0) throw new Error(`样本里找不到：${needle}`);
  return index + 1;
}

describe('C3.9：复合赋值与窄返回口 → 按位与掩码', () => {
  it('正例：窄返回口按声明宽度截断（gcc 16.2.1 实跑 f8(3)=88、f8(1000)=64）', () => {
    const source = [
      '#include <stdint.h>',
      'static uint8_t f8(uint16_t v) { return v * 200; }',
      'static uint16_t f16(uint16_t a, uint16_t b) { return a * b; }',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    expect(maskConstants(result.state)).toEqual(['255', '65535']);
    // 两条返回口漂移都已承接。
    expect(diagsWith(result.state, '返回：')).toEqual([]);
    const code = generate(result);
    const out = runPython([code, 'print(f8(3), f8(1000), f16(300, 300), f16(1000, 1000))'].join('\n'));
    // C：88 64 24464 16960（gcc 实跑）
    expect(out).toBe('88 64 24464 16960');
  });

  it('正例：复合赋值先算后截断（gcc 实跑 addc(200,100)=44、xorc(0xF0,0xFF)=15、shc(0x21)=8）', () => {
    const source = [
      '#include <stdint.h>',
      'static uint8_t addc(uint8_t t, uint8_t d) { t += d; return t; }',
      'static uint8_t xorc(uint8_t t, uint8_t d) { t ^= d; return t; }',
      'static uint8_t shc(uint8_t t) { t <<= 3; return t; }',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    // 三处复合赋值各一枚 255 掩码；`return t` 是裸变量，不在判据内（无第三枚）。
    expect(maskConstants(result.state)).toEqual(['255', '255', '255']);
    expect(diagsWith(result.state, '复合赋值：')).toEqual([]);
    const code = generate(result);
    const out = runPython([
      code,
      'print(addc(200, 100), addc(10, 20), xorc(0xF0, 0xFF), shc(0x21))',
    ].join('\n'));
    // C：44 30 15 8（gcc 实跑）
    expect(out).toBe('44 30 15 8');
  });

  it('正例：下标目标的复合赋值（`s[i] ^= rk[i]`）落掩码，轮函数仍与附录 B 同值', () => {
    const source = readFileSync(JIA, 'utf8');
    const result = cSourceToWorkspace(source);
    const roots = result.state.blocks.blocks as SerializedBlock[];
    // C3.8 的 200 块 + 五枚掩码（AND 块与其 255 常量）= 210；其中四枚是 C3.42 的调用点
    // 实参转换（`xtime(a0 ^ a1)` 等四处的实参在 C 里按 `uint8_t` 形参截断）。
    expect(countBlocks(roots)).toBe(210);
    expect(result.state.diagnostics).toHaveLength(3);
    expect(diagsWith(result.state, '复合赋值：')).toEqual([]);
    // 11 枚掩码 = 1 处显式转换 + 5 处隐式窄化 + 1 处复合赋值（第 37 行）+ 4 处实参转换。
    expect(maskConstants(result.state)).toEqual(Array(11).fill('255'));
    const code = generate(result);
    const out = runPython([
      code,
      `state = ${byteList(SHIFT_ROWS)}`,
      'mix_columns(state)',
      'print("".join("%02x" % b for b in state))',
    ].join('\n'));
    expect(out).toBe(MIX_COLUMNS);
  });

  it('正例：`kokke-mixcolumns.c` 的 `xtime` 返回口掩码，`xtime(0xff)` 由 485 修正为 229', () => {
    const result = cSourceToWorkspace(readFileSync(MIXCOLUMNS, 'utf8'));
    const roots = result.state.blocks.blocks as SerializedBlock[];
    // C3.10 起二维 `state` 摊平，整份函数都可生成：C3.8/9 的 30 块 → 208 块。
    expect(countBlocks(roots)).toBe(208);
    // 样本自己还有一处 `& 1`（取最高位），所以只数 255 那枚：返回口 1 + `Tmp` 1
    // + 每列的 `Tm` 4 + 复合赋值 4 = 10。
    expect(maskConstants(result.state).filter((mask) => mask === '255')).toHaveLength(10);
    expect(diagsWith(result.state, '返回：')).toEqual([]);
    const code = generate(result);
    expect(code).toMatch(/def xtime\(x: int\) -> int:/);
    const out = runPython([code, 'print(xtime(0x80), xtime(0x57), xtime(0x00), xtime(0xff))'].join('\n'));
    // C（gcc 实跑）：27 174 0 229。掩码前 `xtime(0xff)` 出 485 = 0x1e5。
    expect(out).toBe('27 174 0 229');
  });

  it('解析层默认口径：不脱糖，`parseC` 的构造计数与 `cast` 读数都不动', () => {
    const source = 'uint8_t g(uint8_t t) { t ^= 0x3c; return t; }\n';
    const plain = parseC(source);
    // 复合赋值在 C 的计数里只是一条 assignment，`^` 不是二元运算（口径与 .mjs 原型一致）。
    expect(plain.constructCounts.assignments).toBe(1);
    expect(plain.constructCounts.binaryOps).toBe(0);
    expect(plain.constructCounts.casts).toBe(0);
    // 漂移在解析层就记下（不依赖入口选项），入口按同一句文案认领。
    expect(plain.diagnostics.map((diag) => diag.code)).toEqual(['implicit-narrowing']);
    const masked = parseC(source, { maskNarrowing: true });
    expect(masked.constructCounts.casts).toBe(1);
  });

  it('有符号窄化（C3.25）：复合赋值与返回口落符号扩展，值与 gcc 相同', () => {
    // 这条原先是阴性对照（有符号窄化要符号扩展、不是掩码能表达的）。C3.25 起同一套
    // 「取低位 + 符号扩展」也用在隐式窄化口，负值/越界值逐值对上 gcc。
    const source = [
      '#include <stdint.h>',
      'static int8_t sg(int8_t x) { return x + 1; }',
      'static int8_t sc(int8_t t) { t += 1; return t; }',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    expect(maskConstants(result.state)).toEqual(['255', '255']);
    expect(diagsWith(result.state, '返回：int8_t')).toEqual([]);
    expect(diagsWith(result.state, '复合赋值：int8_t')).toEqual([]);
    const code = generate(result);
    expect(code).toMatch(/crypto_to_uint32\(255\)/);
    // gcc 16.2.1：sg(126)=127；sc(127) 的 `t += 1` 溢出成 int8_t 的 -128。
    expect(runPython([code, 'print(sg(126), sc(127))'].join('\n'))).toBe('127 -128');
  });

  it('不猜（阴性对照二）：32 位类型与「值域装得进」的右值都不补恒等掩码', () => {
    // C3.41 起右值是变量 / 下标 / 调用 / 越界字面量时也按 C 的赋值转换补掩码（见
    // `ai-helper-reverse-c-narrow-rhs.test.ts`），所以这条阴性对照改判「值域装得进就不补」：
    // 32 位目标不改变位宽，同类型 / 收宽的右值与范围内字面量不生成恒等掩码块。
    const source = [
      '#include <stdint.h>',
      'static uint32_t u32(uint32_t a, uint32_t b) { return a + b; }',
      'static uint8_t narrow(void) { return 0; }',
      'static uint8_t same(uint8_t y) { return y; }',
      'static uint16_t widen(uint8_t y) { return y; }',
      'static uint8_t lit(void) { return 5; }',
      'static uint8_t via_call(void) { return narrow(); }',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    expect(maskConstants(result.state)).toEqual([]);
    expect(diagsWith(result.state, '返回：')).toEqual([]);
  });

  it('正例：复合赋值的右值是常量也照样截断（判据看目标类型，不看右值形状）', () => {
    // 与声明/赋值那两处不同：那里判据要求右值是算术表达式，而 `t op= x` 的「先算后截断」
    // 本身就是一个二元运算，右值是不是表达式不影响截断是否发生。
    const source = 'uint8_t g(uint8_t t) { t |= 0x0f; return t; }\n';
    const result = cSourceToWorkspace(source);
    expect(maskConstants(result.state)).toEqual(['255']);
    expect(diagsWith(result.state, '复合赋值：')).toEqual([]);
  });

  it('有证据才过滤：复合赋值所在语句被指针构造整条丢弃时，漂移留在面板上', () => {
    const source = [
      '#include <stdint.h>',
      'void f(uint8_t* p, int* q) { p[0] ^= *q; }',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    const line = lineOf(source, 'p[0] ^= *q');
    expect(maskConstants(result.state)).toEqual([]);
    const left = diagsWith(result.state, '复合赋值：uint8_t');
    expect(left.map((diag) => diag.line)).toEqual([line]);
  });

  it('V1 归一口径：复合赋值的 `^` 由 C 计数承担，掩码只记一次 `&`', () => {
    const source = readFileSync(JIA, 'utf8');
    const parsed = parseC(source, { expandMacros: true, maskNarrowing: true });
    const mapping = cToIr(parsed);
    const state = irToWorkspace(mapping.ir);
    const report = compareParity(parsed, mapping, state);
    expect(report.rows.filter((row) => !row.ok)).toEqual([]);
    // 脱糖后的 `^` 已经是 AST 里的真实二元运算（计入 C 侧），不再是合成运算；
    // 掩码仍是合成出来的 `&`：1 处显式 + 5 处隐式 + 1 处复合赋值 + 4 处实参转换（C3.42）。
    expect(mapping.synthBinops['^']).toBeUndefined();
    expect(mapping.synthBinops['&']).toBe(11);
  });
});
