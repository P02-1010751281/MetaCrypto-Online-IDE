// @vitest-environment jsdom
/**
 * C3.37 切片验收：条件编译表达式按 C 的整数常量表达式求值，求不出来时不整份放弃。
 *
 * 缺口（真实参考实现上发现）：Kyber ref 的 `params.h`/`indcpa.h` 里写着
 * `#if (KYBER_INDCPA_MSGBYTES != KYBER_N/8)`。旧预处理器只认 `defined`、整数、
 * 宏名、`! && || == !=` 与括号，遇到 `/` 直接抛异常；`cSourceToWorkspace` 把它转成一句
 * `error` 并返回**零块零诊断**。`poly.c` / `polyvec.c` / `indcpa.c` 三个翻译单元因此整份
 * 失败——与文档里「个别构造超出子集，不再让整份解析失败」的承诺相反。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **逐值相同**：五组条件（算术 / 位移 / 位 / 关系 / 三元 / 字符常量）各选一个返回值，
 *      `gcc -std=c11 -O0` 实编实跑是 `1 3 5 7 9`，生成代码在 `python3` 里逐项相等。
 *   2. **宏体递归展开**：`HALF (N / 2)`、`MASKED ((0xF0 | 0x0F) & 0xFF)` 这类嵌套宏体要能
 *      求值；只把 `Number(macro.value)` 读一遍会得到 NaN → 0，条件全落错分支。
 *   3. **求不出来 → 一条诊断 + 分支按假处理**：`#if sizeof(int) > 2` 不再抛异常，后续函数
 *      照常解析；除零、位移越界按「求不出来」处理，不猜。
 *   4. **结构错误降级**：孤立的 `#endif` / `#else`、未闭合的 `#if` 各一条诊断，代码照常解析。
 *   5. **既有口径不动**：tiny-AES 式 `#if defined(AES256) && (AES256 == 1)` / `#elif` / `#else`
 *      的分支选择与之前逐项相同（默认构建取 `#else` 的 NK=4）。
 */

import { execFileSync } from 'node:child_process';
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { pythonGenerator } from 'blockly/python';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/python';
import { evalConditional, parseC, preprocessConditionals } from '@/services/ai-helper/reverse/c';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import type { MacroRecord } from '@/services/ai-helper/reverse/c/preprocess';

setLocale(enMessages as unknown as Record<string, string>);

/** `.gate-logs/c337/preprocess/sample.c`：五组条件，各选一个返回值。 */
const SAMPLE = [
  '#define N 256',
  '#define HALF (N / 2)',
  '#define SHIFTED (1 << 4)',
  '#define MASKED ((0xF0 | 0x0F) & 0xFF)',
  '#define NEG (-3 / 2)',
  '#define XORED (0xAA ^ 0x0F)',
  '',
  '#if (N % 8 == 0) && (N / 4 > 3) && (HALF == 128) && (SHIFTED == 16)',
  '#define A 1',
  '#else',
  '#define A 2',
  '#endif',
  '',
  '#if (MASKED == 255) && (NEG == -1) && (XORED == 165) && ((N >> 4) == 16)',
  '#define B 3',
  '#else',
  '#define B 4',
  '#endif',
  '',
  '#if defined(N) && !defined(MISSING) && (N >= 256) && (N <= 256) && (N != 255)',
  '#define C 5',
  '#else',
  '#define C 6',
  '#endif',
  '',
  '#if (3 ? 1 : 0) && (\'A\' == 65)',
  '#define D 7',
  '#else',
  '#define D 8',
  '#endif',
  '',
  '#if (0 && (N % 2)) || ((0xFF & 0x10) != 0)',
  '#define E 9',
  '#else',
  '#define E 10',
  '#endif',
  '',
  'int a(void) { return A; }',
  'int b(void) { return B; }',
  'int c(void) { return C; }',
  'int d(void) { return D; }',
  'int e(void) { return E; }',
].join('\n');

/** 同一份样本经 gcc 16.2.1 实编实跑（`.gate-logs/c337/preprocess/sample`）：`1 3 5 7 9`。 */
const GCC = '1 3 5 7 9';
const DRIVER = 'print(a(), b(), c(), d(), e())';

const PARSE_OPTIONS = {
  expandMacros: true,
  maskNarrowing: true,
  flattenMultiDim: true,
  ternaryExpr: true,
} as const;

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

function detailsOf(state: ReturnType<typeof cSourceToWorkspace>['state']): string[] {
  return state.diagnostics.map((diag) => diag.detail ?? '');
}

describe('C3.37：条件表达式按 C 的整数常量表达式求值', () => {
  it('五组条件：算术 / 位 / 关系 / 三元 / 字符常量与 gcc 同值', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    // 五条 `#define` 级联与原样承接的函数签名之外，不该有「求不出来」的诊断。
    expect(detailsOf(result.state).filter((text) => text.includes('条件编译表达式求不出来'))).toEqual([]);
    expect(runPython(generate(result.state), DRIVER)).toBe(GCC);
  });

  it('宏体递归展开：表达式宏体按整数表达式求值，不是 Number() 一遍', () => {
    const pre = preprocessConditionals(SAMPLE);
    // `HALF (N / 2)` → 128、`MASKED ((0xF0 | 0x0F) & 0xFF)` → 255、`NEG (-3 / 2)` → -1。
    expect(evalConditional('HALF == 128', pre.macros)).toBe(true);
    expect(evalConditional('MASKED == 255', pre.macros)).toBe(true);
    expect(evalConditional('NEG == -1', pre.macros)).toBe(true);
    expect(evalConditional('(N >> 4) == 16', pre.macros)).toBe(true);
    expect(evalConditional('N == 255', pre.macros)).toBe(false);
    // `N` 是 256，`Number((N / 2))` 之外还要求能求括号表达式本身。
    expect(evalConditional('(N / 2) == 128', pre.macros)).toBe(true);
  });

  it('既有口径：tiny-AES 式 defined / elif / else 分支选择不变', () => {
    const source = [
      '#if defined(AES256) && (AES256 == 1)',
      '#define NK 8',
      '#elif defined(AES192) && (AES192 == 1)',
      '#define NK 6',
      '#else',
      '#define NK 4',
      '#endif',
      'int nk(void) { return NK; }',
    ].join('\n');
    const pre = preprocessConditionals(source);
    const branches = pre.conditionals.map((item) => `${item.kind}:${item.branchActive}`);
    // 默认构建：AES256/AES192 都未定义 → 只取 #else。
    expect(branches).toEqual(['if:false', 'elif:false', 'else:true', 'endif:true']);
    const result = cSourceToWorkspace(source, { fileName: 'aes-nk.c' });
    expect(runPython(generate(result.state), 'print(nk())')).toBe('4');
  });
});

describe('C3.37：求不出来时只记诊断，不整份放弃', () => {
  it('sizeof 条件：一条诊断 + 该分支按假处理 + 后续函数照常解析', () => {
    const source = [
      '#if sizeof(int) > 2',
      'int dropped(void) { return 1; }',
      '#endif',
      'int kept(void) { return 42; }',
    ].join('\n');
    const result = cSourceToWorkspace(source, { fileName: 'sizeof-if.c' });
    const details = detailsOf(result.state);
    expect(details.filter((text) => text.includes('条件编译表达式求不出来'))).toHaveLength(1);
    // 不抛异常：真的落出了后面的函数，且生成代码能跑。
    expect(result.state.blocks.blocks.length).toBeGreaterThan(0);
    expect(runPython(generate(result.state), 'print(kept())')).toBe('42');
  });

  it('除零与位移越界同样按「求不出来」处理，不猜也不抛', () => {
    const source = [
      '#if 1 / 0',
      'int bad(void) { return 1; }',
      '#else',
      'int good(void) { return 5; }',
      '#endif',
      '#if 1 << 64',
      'int bad2(void) { return 2; }',
      '#else',
      'int good2(void) { return 6; }',
      '#endif',
    ].join('\n');
    const result = cSourceToWorkspace(source, { fileName: 'divzero.c' });
    expect(detailsOf(result.state).filter((text) => text.includes('条件编译表达式求不出来'))).toHaveLength(2);
    expect(runPython(generate(result.state), 'print(good(), good2())')).toBe('5 6');
  });

  it('函数式宏出现在条件里：按求不出来处理（宏体含形参，不能静态求值）', () => {
    const source = [
      '#define F(x) (x)',
      '#if F(1)',
      'int yes(void) { return 1; }',
      '#else',
      'int no(void) { return 0; }',
      '#endif',
      'int tail(void) { return 3; }',
    ].join('\n');
    const result = cSourceToWorkspace(source, { fileName: 'fn-macro-if.c' });
    expect(detailsOf(result.state).filter((text) => text.includes('条件编译表达式求不出来'))).toHaveLength(1);
    expect(runPython(generate(result.state), 'print(no(), tail())')).toBe('0 3');
  });
});

describe('C3.37：指令结构错误降级成诊断', () => {
  it('孤立 #endif / #else 与未闭合 #if：三条诊断，代码照常解析', () => {
    const source = [
      '#endif',
      '#else',
      'int a(void) { return 1; }',
      '#if 1',
      'int b(void) { return 2; }',
    ].join('\n');
    const result = cSourceToWorkspace(source, { fileName: 'broken-if.c' });
    const details = detailsOf(result.state);
    expect(details.filter((text) => text.includes('#endif 没有对应的 #if'))).toHaveLength(1);
    expect(details.filter((text) => text.includes('#else 没有对应的 #if'))).toHaveLength(1);
    expect(details.filter((text) => text.includes('#if 未闭合'))).toHaveLength(1);
    expect(runPython(generate(result.state), 'print(a(), b())')).toBe('1 2');
  });

  it('求不出来的 #if 不吞后面的 #elif / #else 链', () => {
    const source = [
      '#if sizeof(long) > 99',
      'int first(void) { return 1; }',
      '#elif 2 > 1',
      'int second(void) { return 2; }',
      '#else',
      'int third(void) { return 3; }',
      '#endif',
    ].join('\n');
    const result = cSourceToWorkspace(source, { fileName: 'elif-chain.c' });
    expect(detailsOf(result.state).filter((text) => text.includes('条件编译表达式求不出来'))).toHaveLength(1);
    // 首个条件未知按假处理 → 轮到 #elif（真）→ 取 second。
    expect(runPython(generate(result.state), 'print(second())')).toBe('2');
  });
});

describe('C3.37：不改变解析层既有读数', () => {
  it('条件记录与宏表形状不变（V1 读数只多出 diagnostics 一栏）', () => {
    const macros: MacroRecord[] = [...preprocessConditionals(SAMPLE).macros.values()];
    expect(macros.every((item) => typeof item.value === 'string')).toBe(true);
    const parsed = parseC(SAMPLE, PARSE_OPTIONS);
    // 条件记录逐条保留行号与分支活性：五组 #if/#else/#endif，共 15 条。
    expect(parsed.preprocessor.conditionals).toHaveLength(15);
    expect(parsed.preprocessor.conditionals[0]).toMatchObject({ kind: 'if', branchActive: true });
    expect(parsed.preprocessor.conditionals[1]).toMatchObject({ kind: 'else', branchActive: false });
  });
});
