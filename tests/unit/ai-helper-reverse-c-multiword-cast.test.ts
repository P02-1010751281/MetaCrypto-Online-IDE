// @vitest-environment jsdom
/**
 * C3.24 切片验收：C 的**多词类型转换** `(unsigned long)` / `(long long)` / `(unsigned int)`…
 * 与 `typedef` 标量别名 `(uword)`。
 *
 * 这一片修的是一个「静默丢函数」的洞：解析器的转换判据原先只认单个 token 且词表很小，
 * `(unsigned long)x` 会在 `(` 处走成括号表达式、在第二个词上报语法错误，整条函数体被丢弃
 * （`procedures_defreturn` 退化成 `procedures_defnoreturn` + `# TODO`），面板只有一句语法错。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **收宽的是类型名的语法形状**：多词写法、限定符（`const`）、`typedef` 标量别名都收；
 *      归一后交给既有判据（`wideOfType` / `sign32OfType` / `NARROW_CAST_MASKS`），不新增第二
 *      套类型表。
 *   2. **只认整数族**：`(void)` / `(float)` / `(double)` 与数组别名不当转换目标，维持原来的
 *      括号表达式路径（函数仍被诊断挡住，不许静默透明传递）。
 *   3. **值逐值相同**：同一份样本 `gcc 16.2.1` 的读数与生成代码在 `python3` 里的读数逐项相等
 *      （无符号窄化取低 8 / 16 位、64 位位移、typedef 别名回绕）。
 *   4. **既有路径不变**：单 token `(uint8_t)` 的生成代码逐字节不变、括号表达式不被误判。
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
import { normalizeType, sign32OfType, wideOfType } from '@/services/ai-helper/reverse/c/wide';
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

/** `tests/fixtures/ai-helper-reverse-c/c324/sample.c`：自撰样本，覆盖多词 cast 的六类写法 + 两个阴性对照。 */
const SAMPLE = [
  '#include <stdint.h>',
  '',
  'typedef unsigned long uword;',
  '',
  'unsigned long ul_cast(unsigned long x) { return (unsigned long)(x >> 32); }',
  'unsigned long ul_word(unsigned long x) { return (unsigned long int)(x + 1); }',
  'long long ll_cast(long long s) { return (long long)(s >> 1); }',
  'unsigned char uc_cast(int a) { return (unsigned char)a; }',
  'unsigned short us_cast(int a) { return (unsigned short)a; }',
  'uint8_t cq_cast(uint8_t x) { return (const uint8_t)(x + 1); }',
  'uword alias_cast(uword x) { return (uword)(x + 2); }',
  'unsigned int ui_cast(unsigned int x) { return (unsigned int)(x + 1); }',
  'unsigned int usi_cast(unsigned int x) { return (unsigned short int)(x + 1); }',
].join('\n');

/** gcc 16.2.1 实编实跑的读数（`.gate-logs/c324/driver.c`）；末项是未登记词序的边界值，单测另测。 */
const GCC = '4660 0 -4 255 44 65534 4464 0 1 12346';

/** 生成代码里的调用：与 driver.c 逐项同序（`ui_cast` 用不回绕的值，回绕另作边界用例）。 */
const DRIVER = [
  'print(ul_cast(0x123456789abc))',
  'print(ul_word(0xFFFFFFFFFFFFFFFF))',
  'print(ll_cast(-8))',
  'print(uc_cast(-1))',
  'print(uc_cast(300))',
  'print(us_cast(-2))',
  'print(us_cast(70000))',
  'print(cq_cast(255))',
  'print(alias_cast(0xFFFFFFFFFFFFFFFF))',
  'print(ui_cast(12345))',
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

/** 单个函数的生成代码块（从 `def <name>` 到下一个顶层 `def` 之前）。 */
function bodyOf(code: string, name: string): string {
  const start = code.indexOf(`def ${name}(`);
  expect(start, `生成代码里没有 ${name}`).toBeGreaterThanOrEqual(0);
  const next = code.indexOf('\ndef ', start + 1);
  return (next === -1 ? code.slice(start) : code.slice(start, next)).trim();
}

describe('C3.24：多词类型转换', () => {
  const { state } = cSourceToWorkspace(SAMPLE);
  const diagnostics = state.diagnostics ?? [];
  const code = generate(state);

  it('函数体不再被丢弃：九个函数都是带返回值的 procedure', () => {
    expect(types(state).filter((type) => type === 'procedures_defreturn')).toHaveLength(9);
    expect(types(state)).not.toContain('procedures_defnoreturn');
    expect(diagnostics.filter((diag) => (diag.detail ?? '').includes('语法错误'))).toEqual([]);
    // 解析中断的那句「语句解析中断」不允许出现：它是整条函数体被丢的信号。
    expect(diagnostics.filter((diag) => (diag.detail ?? '').includes('语句解析中断'))).toEqual([]);
  });

  it('值逐值相同：gcc 16.2.1 的十项读数与生成代码跑出的相同', () => {
    expect(runPython(code).split('\n')).toEqual(GCC.split(' '));
  });

  it('unsigned char / unsigned short 落同一个掩码（255 / 65535）', () => {
    expect(bodyOf(code, 'uc_cast')).toContain('crypto_to_uint32(a) & crypto_to_uint32(255)');
    expect(bodyOf(code, 'us_cast')).toContain('crypto_to_uint32(a) & crypto_to_uint32(65535)');
  });

  it('阴性对照：32 位转换不加掩码，括号表达式不被当转换', () => {
    // `(unsigned int)` 不改变位宽：光靠它不该生成掩码块（画布上的 `& 255` 只来自窄化）。
    expect(bodyOf(code, 'ui_cast')).not.toContain('crypto_to_uint32(255)');

    const paren = cSourceToWorkspace('int f(int a, int b) { return (a + b) * 2; }');
    expect(generate(paren.state)).toContain('return (a + b) * 2');

    const nested = cSourceToWorkspace('int f(int a) { return ((a)); }');
    expect(generate(nested.state)).toContain('return a');
  });

  it('typedef 别名与基础类型生成同一份代码', () => {
    const alias = generate(
      cSourceToWorkspace('typedef unsigned long uword;\nuword f(uword x) { return (uword)(x + 1); }').state,
    );
    const base = generate(
      cSourceToWorkspace('unsigned long f(unsigned long x) { return (unsigned long)(x + 1); }').state,
    );
    expect(alias).toBe(base);
  });

  it('多词写法与单词语法生成同一份代码：(unsigned long int) ≡ (unsigned long)、(const uint8_t) ≡ (uint8_t)', () => {
    const wordier = generate(
      cSourceToWorkspace('unsigned long f(unsigned long x) { return (unsigned long int)(x + 1); }').state,
    );
    const shorter = generate(
      cSourceToWorkspace('unsigned long f(unsigned long x) { return (unsigned long)(x + 1); }').state,
    );
    expect(wordier).toBe(shorter);

    const qualified = generate(
      cSourceToWorkspace('uint8_t f(uint8_t x) { return (const uint8_t)(x + 1); }').state,
    );
    const plain = generate(cSourceToWorkspace('uint8_t f(uint8_t x) { return (uint8_t)(x + 1); }').state);
    expect(qualified).toBe(plain);
  });

  it('既有单 token 路径逐字节不变：`(uint8_t)` 的生成行与改动前相同', () => {
    const baseline = cSourceToWorkspace('uint8_t baseline(uint8_t x) { return (uint8_t)(x + 1); }');
    expect(bodyOf(generate(baseline.state), 'baseline')).toContain(
      'return crypto_to_uint32((x + 1)) & crypto_to_uint32(255)',
    );
    expect(baseline.state.diagnostics ?? []).toEqual([]);
  });

  it('阴性对照：非整数转换与数组别名仍被诊断挡住，不静默透明传递', () => {
    const floating = cSourceToWorkspace('double f(int x) { return (double)(x + 1); }');
    expect(types(floating.state)).toEqual(['procedures_defnoreturn']);
    expect((floating.state.diagnostics ?? []).length).toBeGreaterThan(0);

    const arrayAlias = cSourceToWorkspace(
      'typedef uint8_t state_t[4][4];\nuint8_t f(uint8_t x) { return (state_t)(x); }',
    );
    expect(types(arrayAlias.state)).toEqual(['procedures_defnoreturn']);
    expect((arrayAlias.state.diagnostics ?? []).map((diag) => diag.detail).join('\n')).toContain('state_t');
  });

  it('词序归一：`unsigned short int` 与 `unsigned short` 落同一个掩码，值与 C 相同', () => {
    expect(bodyOf(code, 'usi_cast')).toContain('crypto_to_uint32((x + 1)) & crypto_to_uint32(65535)');
    // `(unsigned short int)0x20000`：gcc 给 0，块模型按低 16 位给同一个 0。
    expect(runPython(code, 'print(usi_cast(0x1FFFF))')).toBe('0');
    // 同一条归一也覆盖 `short unsigned` / `short unsigned int` 这类词序。
    const spellings = [
      'unsigned short f(unsigned short x) { return (unsigned short)(x + 1); }',
      'unsigned short f(unsigned short x) { return (short unsigned)(x + 1); }',
      'unsigned short f(unsigned short x) { return (short unsigned int)(x + 1); }',
      'unsigned short f(unsigned short x) { return (unsigned short int)(x + 1); }',
    ].map((source) => generate(cSourceToWorkspace(source).state));
    expect(new Set(spellings).size).toBe(1);
  });

  it('归一只认合法的 C 组合：三个 long、signed 与 unsigned 并存、char 与 int 并存都不猜', () => {
    // 合法写法的归一见下一条；这一条钉住「不合法就不归、判据表查不到就返回 null」。
    expect(normalizeType('const short unsigned int')).toBe('unsigned short');
    expect(normalizeType('signed char')).toBe('signed char');
    expect(normalizeType('_Bool')).toBe('bool');
    for (const invalid of ['unsigned long long long', 'signed unsigned int', 'char int', 'short long', 'bool int']) {
      expect([invalid, wideOfType(invalid)]).toEqual([invalid, null]);
      expect([invalid, sign32OfType(invalid)]).toEqual([invalid, null]);
    }
  });

  it('词序归一等价：short int ≡ short、signed int ≡ int、long int ≡ long、long long int ≡ long long', () => {
    const pairs: Array<[string, string]> = [
      ['short f(short x) { return (short)(x + 1); }', 'short f(short x) { return (short int)(x + 1); }'],
      ['int f(int x) { return (int)(x + 1); }', 'int f(int x) { return (signed int)(x + 1); }'],
      ['long f(long x) { return (long)(x + 1); }', 'long f(long x) { return (long int)(x + 1); }'],
      ['long long f(long long x) { return (long long)(x + 1); }', 'long long f(long long x) { return (long long int)(x + 1); }'],
      ['signed long f(signed long x) { return (signed long)(x + 1); }', 'signed long f(signed long x) { return (long)(x + 1); }'],
    ];
    for (const [left, right] of pairs) {
      expect(generate(cSourceToWorkspace(left).state)).toBe(generate(cSourceToWorkspace(right).state));
    }
  });

  it('`ssize_t` / `ptrdiff_t` / `intptr_t` 直接写不再丢函数，声明与 cast 都按 64 位判', () => {
    const source = [
      'ssize_t s_wrap(ssize_t x) { return (ssize_t)(x + 1); }',
      'ptrdiff_t p_wrap(ptrdiff_t x) { return (ptrdiff_t)(x + 1); }',
      'intptr_t i_wrap(intptr_t x) { return (intptr_t)(x + 1); }',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    expect(types(result.state).filter((type) => type === 'procedures_defreturn')).toHaveLength(3);
    const detail = (result.state.diagnostics ?? []).map((diag) => diag.detail ?? '').join('\n');
    // 三个都靠 LP64 假设，但每翻译单元只说明一条。
    expect(detail.split('按 LP64 口径').length - 1).toBe(1);
    const generated = generate(result.state);
    expect(bodyOf(generated, 's_wrap')).toContain('0xFFFFFFFFFFFFFFFF');
  });

  it('边界：`(_Bool)` 归一对齐 gcc；有符号窄化按符号扩展承接（C3.25 / C3.26）', () => {
    const source = [
      'unsigned int f_us(int a) { return (unsigned short int)a; }',
      'int f_short(int a) { return (short)a; }',
      'int f_schar(int a) { return (signed char)a; }',
      'int f_bool(int a) { return (_Bool)a; }',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    const generated = generate(result.state);
    // 无符号窄化：与 gcc 同值（65535）。
    expect(runPython(generated, 'print(f_us(0x1FFFF))')).toBe('65535');
    // 有符号窄化：C3.25 起落「取低位 + 符号扩展」，与 gcc 的 4464 / -56 同值。
    expect(runPython(generated, 'print(f_short(70000))')).toBe('4464');
    expect(runPython(generated, 'print(f_schar(200))')).toBe('-56');
    // `_Bool` 的 0/1 归一（C3.26）：gcc 给 1，块模型落 `≠ 0 → 1/0`，同值。
    expect(runPython(generated, 'print(f_bool(5))')).toBe('1');
    const detail = (result.state.diagnostics ?? []).map((diag) => diag.detail ?? '').join('\n');
    // 三条转换都真落了块：解析层那句「截断语义」全被认领。
    expect(detail).not.toContain('显式转换 (bool)');
    expect(detail).not.toContain('显式转换 (short)');
    expect(detail).not.toContain('显式转换 (signed char)');
  });

  it('32 位回绕既有缺口（与本片无关）：无 cast 的同形函数同样是 4294967296', () => {
    // 反证：`(unsigned int)` 与否都出 `x + 1`，所以这条差异是 32 位块模型不建模回绕的老口径，
    // 不是本片收宽判据引入的。它已在面板漂移里与「按 32 位整数」同句提示。
    const withCast = generate(
      cSourceToWorkspace('unsigned int f(unsigned int x) { return (unsigned int)(x + 1); }').state,
    );
    const withoutCast = generate(
      cSourceToWorkspace('unsigned int f(unsigned int x) { return x + 1; }').state,
    );
    expect(withCast).toBe(withoutCast);
    expect(runPython(withCast, 'print(f(0xFFFFFFFF))')).toBe('4294967296');
  });

  it('隐式窄化也按归一类型判：`unsigned short` 声明与复合赋值落 65535 掩码，值与 gcc 相同', () => {
    // 反证的是同一类洞的另一半：显式 `(unsigned short)` 已能落掩码，但声明口原先按**原始文本**
    // 查 `NARROW_TYPES`，多词写法对不上表 → `unsigned short t = a + 1` 既不落掩码也不提示，
    // 生成代码直接把 70001 交出去（gcc 给 4465）。
    const source = [
      'unsigned short us_decl(int a) { unsigned short t = a + 1; return t; }',
      'unsigned short us_compound(unsigned short t) { t += 1; return t; }',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    const generated = generate(result.state);
    expect(bodyOf(generated, 'us_decl')).toContain('& crypto_to_uint32(65535)');
    expect(bodyOf(generated, 'us_compound')).toContain('& crypto_to_uint32(65535)');
    // gcc 16.2.1（`.gate-logs/c324/narrow-decl.c`）：4465 0——掩码落对之后两条都对上。
    expect(runPython(generated, 'print(us_decl(70000))\nprint(us_compound(65535))')).toBe('4465\n0');
    // 掩码落成的类型不再留「按 32 位整数」的漂移（入口层按证据认领）。
    expect((result.state.diagnostics ?? []).filter((diag) => (diag.detail ?? '').includes('按声明宽度截断'))).toEqual([]);
  });

  it('隐式窄化：`short int` / `signed short` 与 `short` 同判，落符号扩展且与 gcc 同值', () => {
    const source = [
      'short int si_decl(int a) { short int t = a + 1; return t; }',
      'signed short ss_decl(int a) { signed short t = a + 1; return t; }',
      'short sh_decl(int a) { short t = a + 1; return t; }',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    const generated = generate(result.state);
    const detail = (result.state.diagnostics ?? []).map((diag) => diag.detail ?? '').join('\n');
    // 三种写法归一到同一个键，漂移都被认领（真落了块）。
    expect(detail).not.toContain('声明初始化：short');
    expect(detail).not.toContain('声明初始化：signed short');
    expect(bodyOf(generated, 'si_decl')).toContain('crypto_to_uint32(65535)');
    // 三种写法生成同一份函数体：判据只认归一后的类型名。
    const bodies = ['si_decl', 'ss_decl', 'sh_decl'].map((name) => bodyOf(generated, name).replaceAll(name, 'F'));
    expect(new Set(bodies).size).toBe(1);
    // gcc 16.2.1：70001 → short 的 4465（在 short 范围内，符号扩展不改变值）。
    expect(runPython(generated, 'print(si_decl(70000), ss_decl(70000), sh_decl(70000))')).toBe('4465 4465 4465');
  });

  it('V1：C 侧构造计数与工作区块逐项相等', () => {
    const parsed = parseC(SAMPLE);
    const mapping = cToIr(parsed);
    const report = compareParity(parsed, mapping, state);
    const bad = report.rows.filter((row) => !row.ok).map((row) => `${row.construct}: ${row.c}≠${row.derived}`);
    expect(bad).toEqual([]);
  });

  it('序列化往返后生成代码不变', () => {
    const reloaded = JSON.parse(JSON.stringify(state)) as typeof state;
    expect(generate(reloaded)).toBe(code);
  });
});
