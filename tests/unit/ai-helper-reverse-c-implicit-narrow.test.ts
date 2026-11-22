// @vitest-environment jsdom
/**
 * C3.8 切片验收：C 的**隐式窄化**（`uint8_t x = <算术表达式>`、`x[i] = <算术表达式>`）
 * → 按位与掩码块。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **值语义逐值相同**：无符号窄类型的隐式转换就是取低 8 / 16 位，与 C3.7 的显式转换
 *      同一条值语义；掩码在 Python/JS 两支生成器里都按 32 位二补数算，负值也与 C 一致。
 *   2. **不猜**：有符号窄化（`int8_t` / `int16_t` / `char`）要符号扩展，仍是 `semantic-drift`
 *      且不落掩码；右值不是算术表达式（调用、下标）时维持原口径。复合赋值（`t ^= x`）与
 *      窄返回口在 C3.9 单独承接，判据见 `ai-helper-reverse-c-compound-return.test.ts`。
 *   3. **解析层默认不动**：`parseC` 默认不合成 cast 节点、`casts` 计数与诊断不变（C1 parity
 *      基线不动）；合成只发生在工作区入口打开的 `maskNarrowing` 上。
 *   4. **诊断有证据才过滤**：只有这一行真落了掩码块，入口层才认领「截断语义」那条漂移。
 *   5. **能跑起来**：KeyExpansion 的 176 字节轮密钥仍与 FIPS 197 A.1 逐字节相同，`jia` 的
 *      第 1 轮四个中间态也不因掩码改变（该样本的值本来就 ≤ 255，掩码只补上一般情形的语义）。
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
import { irToWorkspace } from '@/services/ai-helper/reverse/ast/blocks';
import { parseC } from '@/services/ai-helper/reverse/c';
import { cToIr } from '@/services/ai-helper/reverse/c/ir';
import { compareParity } from '@/services/ai-helper/reverse/c/parity';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

const SAMPLES_DIR = resolve(process.cwd(), 'experiments/ai-helper-2026-11-14/p3/samples');
const JIA = resolve(SAMPLES_DIR, 'jia-aes-round.c');
const KEYEXPANSION = resolve(SAMPLES_DIR, 'kokke-keyexpansion.c');
const MIXCOLUMNS = resolve(SAMPLES_DIR, 'kokke-mixcolumns.c');

/** 初始 AddRoundKey 后的状态（明文 ⊕ 密钥，FIPS 197 附录 B）。 */
const WHITENED = '00102030405060708090a0b0c0d0e0f0';
/** 第 1 轮整轮输出（gcc 16.2.1 实跑同值）。 */
const AES_ROUND = '89d810e8855ace682d1843d8cb128fe4';
/** 轮密钥 1（密钥扩展第 4–7 个字，列优先）。 */
const ROUND_KEY = 'd6aa74fdd2af72fadaa678f1d6ab76fe';
/** FIPS 197 A.1 的 AES-128 密钥与 11 组轮密钥（上游 C 源 gcc 实编实跑）。 */
const KEY = '2b7e151628aed2a6abf7158809cf4f3c';
const ROUND_KEYS =
  '2b7e151628aed2a6abf7158809cf4f3ca0fafe1788542cb123a339392a6c7605f2c295f27a96b9435935807a7359f67f'
  + '3d80477d4716fe3e1e237e446d7a883bef44a541a8525b7fb671253bdb0bad00d4d1c6f87c839d87caf2b8bc11f915bc'
  + '6d88a37a110b3efddbf98641ca0093fd4e54f70e5f5fc9f384a64fb24ea6dc4fead27321b58dbad2312bf5607f8d292f'
  + 'ac7766f319fadc2128d12941575c006ed014f9a8c9ee2589e13f0cc8b6630ca6';

type State = ReturnType<typeof cSourceToWorkspace>['state'];

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
}

function generate(state: State): string {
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

function runPython(driver: string): string {
  return execFileSync('python3', ['-c', driver], { encoding: 'utf8' }).trim();
}

/** 工作区里所有「按位与」掩码块的右操作数字面量（含显式与隐式两路）。 */
function maskConstants(state: State): string[] {
  const masks: string[] = [];
  walk(state.blocks.blocks as SerializedBlock[], (block) => {
    if (block.type !== 'bit_operation') return;
    if ((block.fields as { OP?: string }).OP !== 'AND') return;
    const right = (block.inputs as { B?: { block: SerializedBlock } } | undefined)?.B?.block;
    const value = (right?.fields as { NUM?: string } | undefined)?.NUM;
    if (right?.type === 'math_number' && value != null) masks.push(String(value));
  });
  return masks;
}

function byteList(hex: string): string {
  return `[${(hex.match(/../g) ?? []).map((byte) => `0x${byte}`).join(', ')}]`;
}

function workspaceOf(source: string): State {
  return cSourceToWorkspace(source).state;
}

describe('C3.8：隐式窄化 → 按位与掩码', () => {
  it('正例：`uint8_t` 的声明初始化落 AND 255，`uint16_t` 落 AND 65535', () => {
    const source = [
      '#include <stdint.h>',
      'uint8_t f(uint8_t a, uint8_t b) { uint8_t t = a + b; return t; }',
      'uint16_t g(uint16_t a, uint16_t b) { uint16_t t = a * b; return t; }',
    ].join('\n');
    const state = workspaceOf(source);
    expect(maskConstants(state)).toEqual(['255', '65535']);
    // 两条都已承接：不再有 implicit-narrowing 漂移。
    expect(state.diagnostics.filter((diag) => (diag.detail ?? '').includes('右侧是算术表达式'))).toEqual([]);
  });

  it('正例：普通赋值（`t = a + b`）与下标赋值（`s[i] = …`）都按目标类型加掩码', () => {
    const source = [
      '#include <stdint.h>',
      'uint8_t f(uint8_t a, uint8_t b) { uint8_t t; t = a + b; return t; }',
      'uint8_t g(uint8_t s[16], uint8_t v) { s[0] = v + 1; return s[0]; }',
    ].join('\n');
    const state = workspaceOf(source);
    expect(maskConstants(state)).toEqual(['255', '255']);
    expect(state.diagnostics.filter((diag) => (diag.detail ?? '').includes('右侧是算术表达式'))).toEqual([]);
  });

  it('值语义：溢出截断与 C 逐值相同（同余、含负值）', () => {
    const source = [
      'uint8_t add8(uint8_t a, uint8_t b) { uint8_t t = a + b; return t; }',
      'uint8_t neg8(int a) { uint8_t t = a * 2; return t; }',
      'uint16_t wide16(uint16_t a, uint16_t b) { uint16_t t = a * b; return t; }',
      'uint8_t store(uint8_t s[16], uint8_t v) { s[0] = v + 1; return s[0]; }',
    ].join('\n');
    const code = generate(workspaceOf(source));
    const out = runPython(
      [
        code,
        'print(add8(200, 100), neg8(-5), wide16(300, 300))', // C: 44 246 24464
        's = [0] * 16',
        'store(s, 255)',
        'print(s[0])', // C: (uint8_t)256 = 0
      ].join('\n'),
    );
    // 三组期望值由 gcc 16.2.1 编译同名 C 函数实跑取得（(uint8_t)300 / (uint8_t)(-10) / (uint16_t)90000）。
    expect(out).toBe('44 246 24464\n0');
  });

  it('解析层默认不动：不合成 cast、casts 计数不变；入口打开 `maskNarrowing` 才合成', () => {
    const source = 'uint8_t f(uint8_t a, uint8_t b) { uint8_t t = a + b; return t; }';
    const fallback = parseC(source);
    expect(fallback.constructCounts.casts).toBe(0);
    expect(JSON.stringify(fallback.functions[0].body)).not.toContain('"cast"');
    // 诊断不随选项改变：两种口径下都记同一条 implicit-narrowing（过滤只发生在入口层）。
    const masked = parseC(source, { maskNarrowing: true });
    const narrow = (parsed: typeof fallback): string[] => parsed.diagnostics
      .filter((diag) => diag.code === 'implicit-narrowing')
      .map((diag) => diag.message);
    expect(narrow(fallback)).toEqual(['声明初始化：uint8_t 右侧是算术表达式，C 会按声明宽度截断，块模型按 32 位整数']);
    expect(narrow(masked)).toEqual(narrow(fallback));
    expect(masked.constructCounts.casts).toBe(1);
  });

  it('阴性对照缩小：32 位类型与非算术右值不落块；有符号窄化已按符号扩展承接（C3.25）', () => {
    const source = [
      'int f(int a, int b) { int t = a + b; return t; }',
      'int8_t g(int8_t a) { int8_t t = a + 1; return t; }',
      'char h(char a) { char t = a << 1; return t; }',
      'uint8_t k(uint8_t a) { uint8_t t = a; return t; }',
      'uint8_t m(uint8_t a, uint8_t b) { uint8_t t = a + b; t ^= 1; return t; }',
    ].join('\n');
    const state = workspaceOf(source);
    // 无符号两枚掩码（声明初始化 + 复合赋值）＋ 有符号窄化两枚（`int8_t` / `char` 的
    // 「取低位」也都是 `& 255`）：共四枚 255。`int` 与非算术右值不落。
    expect(maskConstants(state).filter((value) => value === '255')).toHaveLength(4);
    const details = state.diagnostics.map((diag) => diag.detail ?? '');
    // 有符号窄化真落了块，那两条漂移被入口层认领、面板不再显示。
    expect(details.some((detail) => detail.includes('声明初始化：int8_t'))).toBe(false);
    expect(details.some((detail) => detail.includes('声明初始化：char'))).toBe(false);
    // `uint8_t t = a` 的右值不是算术表达式：维持原口径（无掩码、无诊断）。
    expect(details.some((detail) => detail.startsWith('声明初始化：uint8_t') && !detail.includes('a + b'))).toBe(false);
  });

  it('诊断有证据才过滤：语句被别的构造整条丢弃时，那条漂移留在面板上', () => {
    // 第 4 行落成掩码块、那条漂移被认领；第 5 行右值含 `*p`，语句整条丢弃、掩码到不了
    // 画布，所以那条漂移必须留在面板上（按文案一刀切会把「没落块」读成「已承接」）。
    // C3.10 前这条判据用的是 `kokke-mixcolumns` 的 `Tm = …`；二维摊平后那份样本已整份承接
    // （12 条诊断 → 1 条 `#include`），判据改由下面这份合成样本证明。
    const result = cSourceToWorkspace([
      '#include <stdint.h>',
      'static uint8_t f(uint8_t* p, uint8_t a, uint8_t b) {',
      '  uint8_t t;',
      '  t = a + b;',
      '  t = *p + a;',
      '  return t;',
      '}',
    ].join('\n'));
    // 只数窄化掩码（255 / 65535）。
    expect(maskConstants(result.state).filter((value) => value === '255' || value === '65535')).toEqual(['255']);
    const kept = result.state.diagnostics
      .filter((diag) => (diag.detail ?? '').startsWith('赋值：'))
      .map((diag) => diag.line);
    expect(kept).toEqual([5]);
    // 同一判据的另一面：C3.10 把 `kokke-mixcolumns` 整份承接后，12 条诊断只剩 #include。
    const mixcolumns = cSourceToWorkspace(readFileSync(MIXCOLUMNS, 'utf8'));
    expect(mixcolumns.state.diagnostics.map((diag) => diag.detail)).toEqual([
      '预处理行未展开：#include <stdint.h>',
    ]);
  });

  it('V1 归一对齐：掩码计入 synthBinops，`jia` 的结构逐项相等', () => {
    const source = readFileSync(JIA, 'utf8');
    const parsed = parseC(source, { maskNarrowing: true });
    const mapping = cToIr(parsed);
    const state = irToWorkspace(mapping.ir);
    const report = compareParity(parsed, mapping, state);
    expect(report.rows.filter((row) => !row.ok), JSON.stringify(report.rows, null, 2)).toEqual([]);
    // 11 处掩码：隐式 5 处（line 32 一处、line 33/34 各两处）+ 显式 1 处（line 23 的 xtime）
    // + C3.9 的复合赋值 1 处（line 37 的 `s[i] ^= rk[i]`）+ C3.42 的实参转换 4 处
    // （line 33/34 的 `xtime(a0 ^ a1)` 一类实参按 `uint8_t` 形参截断）。它们都是 C 构造计数里
    // 没有的二元运算，统一按「合成」计入 `&`。
    expect(mapping.synthBinops['&']).toBe(11);
  });

  it('端到端：`jia` 第 1 轮整轮仍与 FIPS 197 附录 B 同值（掩码不改值）', () => {
    const code = generate(cSourceToWorkspace(readFileSync(JIA, 'utf8')).state);
    expect(code).toMatch(/& crypto_to_uint32\(255\)/);
    const out = runPython(
      [code, `state = ${byteList(WHITENED)}`, `rk = ${byteList(ROUND_KEY)}`,
        'aes_round(state, rk)', 'print("".join("%02x" % b for b in state))'].join('\n'),
    );
    expect(out).toBe(AES_ROUND);
  });

  it('端到端：KeyExpansion 的 176 字节轮密钥与 FIPS 197 A.1 逐字节相同', () => {
    const code = generate(cSourceToWorkspace(readFileSync(KEYEXPANSION, 'utf8')).state);
    const key = `[0x${KEY.slice(0, 2)}, ${KEY.slice(2).match(/../g)!.map((byte) => `0x${byte}`).join(', ')}]`;
    const out = runPython(
      [code, `KEY = ${key}`, 'RoundKey = [0] * 176', 'KeyExpansion(RoundKey, Key=KEY)',
        'print("".join("%02x" % b for b in RoundKey))'].join('\n'),
    );
    expect(out).toBe(ROUND_KEYS);
  });
});
