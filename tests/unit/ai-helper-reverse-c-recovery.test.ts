// @vitest-environment node
/**
 * C 线 C3.1 验收：解析器的三级错误恢复（语句 → 函数体 → 顶层声明）。
 *
 * 为什么需要这一层：C3 之前，任何一处超出子集的语法都会让整份翻译单元抛异常、面板拿到
 * 零块。用户粘的是别人的参考实现，一处 `(*state)[i][j]`、一个陌生类型名、一段截断的
 * 函数都不该让整个文件作废。判据不是「不抛」而是**恢复边界**：
 *   - 坏语句只丢这一条，同函数后续语句照旧落块；
 *   - 函数体读到 EOF 时保留签名（调用点仍能成立），并给出带行号的原因；
 *   - 签名层的陌生类型只跳过这一段，不吞掉后面的函数。
 * 另一个回归点：`*`/`&` 一元运算必须消费操作数——否则 `(*state)[i]` 会在括号处失败，
 * 一条指针语句升级成整个函数的语法错误（C3 实测的起点）。
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { countStateBlocks } from '@/services/ai-helper/reverse';
import { parseC } from '@/services/ai-helper/reverse/c';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';

const SAMPLES_DIR = resolve(process.cwd(), 'experiments/ai-helper-2026-11-14/p3/samples');
const sample = (file: string): string => readFileSync(resolve(SAMPLES_DIR, file), 'utf8');

describe('C3.1：语句级恢复', () => {
  const SOURCE = [
    'void f(uint8_t a[4]) {',
    '  a[0] = 1;',
    '  a[1] = ;',
    '  a[2] = 3;',
    '}',
    'void g(uint8_t b[4]) {',
    '  b[0] = 9;',
    '}',
  ].join('\n');

  it('坏语句只丢一条：行号指向本条，前后语句与后续函数全部保留', () => {
    const parsed = parseC(SOURCE);
    expect(parsed.functions.map((fn) => fn.name)).toEqual(['f', 'g']);
    expect(parsed.functions[0].body).toHaveLength(2);

    const broken = parsed.diagnostics.filter((diag) => diag.code === 'parse-error');
    expect(broken).toHaveLength(1);
    expect(broken[0].line).toBe(3);
    expect(broken[0].kind).toBe('unsupported');
    expect(broken[0].message).toContain('该语句已跳过');
  });

  it('工作区仍是同一份可载入状态：两条赋值落块，不整份失败', () => {
    const result = cSourceToWorkspace(SOURCE);
    expect(result.error).toBeUndefined();
    expect(result.functions).toBe(2);
    expect(countStateBlocks(result.state)).toBeGreaterThan(0);
    expect(result.state.diagnostics.filter((diag) => diag.reason === 'unsupported')).toHaveLength(1);
  });
});

describe('C3.1：函数级恢复', () => {
  it('函数体读到 EOF：保留签名与带行号的原因，不让整份解析抛异常', () => {
    const source = ['void broken(uint8_t a[4]) {', '  a[0] = 1;'].join('\n');
    const parsed = parseC(source);
    expect(parsed.functions).toHaveLength(1);

    const fn = parsed.functions[0];
    expect(fn.name).toBe('broken');
    expect(fn.bodySkipped).toBe(true);
    expect(fn.bodyError).toMatch(/期望 punct \}/);

    const diag = parsed.diagnostics.find((item) => item.code === 'parse-error');
    expect(diag?.line).toBe(1);
    expect(diag?.message).toContain('broken');
    expect(diag?.message).toContain('只保留签名');

    const result = cSourceToWorkspace(source);
    expect(result.error).toBeUndefined();
    expect(result.functions).toBe(1);
    expect(result.state.diagnostics.some((item) => item.detail?.includes('函数体解析中断'))).toBe(true);
  });
});

describe('C3.1：顶层恢复', () => {
  it('签名里的陌生类型只跳过这一段，后面的函数照常解析', () => {
    const source = [
      'void weird(foo_t x) {',
      '  x = 1;',
      '}',
      'void after(uint8_t b[4]) {',
      '  b[0] = 2;',
      '}',
    ].join('\n');
    const parsed = parseC(source);
    expect(parsed.functions.map((fn) => fn.name)).toEqual(['after']);

    const diag = parsed.diagnostics.find((item) => item.code === 'parse-error');
    expect(diag?.message).toContain('weird');
    expect(diag?.message).toContain('无法识别声明类型');
    expect(diag?.message).toContain('按整段跳过');

    const result = cSourceToWorkspace(source);
    expect(result.error).toBeUndefined();
    expect(result.functions).toBe(1);
    expect(countStateBlocks(result.state)).toBeGreaterThan(0);
  });

  it('全局初始化里的调用不会被误报成函数名', () => {
    const source = [
      'int x = f(1, 2) + ;',
      'void after(uint8_t b[4]) {',
      '  b[0] = 5;',
      '}',
    ].join('\n');
    const parsed = parseC(source);
    const diag = parsed.diagnostics.find((item) => item.code === 'parse-error');
    expect(diag?.message).toContain('顶层声明');
    expect(diag?.message).not.toContain('函数 f');
    expect(parsed.functions.map((fn) => fn.name)).toEqual(['after']);
  });

  it('坏 typedef 与坏声明同级：跳过这一段，后面的函数照常解析', () => {
    const source = [
      'typedef int;',
      'void after(uint8_t b[4]) {',
      '  b[0] = 5;',
      '}',
    ].join('\n');
    const parsed = parseC(source);
    expect(parsed.functions.map((fn) => fn.name)).toEqual(['after']);
    expect(parsed.diagnostics.filter((diag) => diag.code === 'parse-error')).toHaveLength(1);
  });
});

describe('C3.1：指针解引用不再升级成整份失败', () => {
  it('kokke-shiftrows：函数体逐条解析，诊断为逐行指针，不是语法错误', () => {
    const source = sample('kokke-shiftrows.c');
    const parsed = parseC(source);
    expect(parsed.functions.map((fn) => fn.name)).toEqual(['ShiftRows']);
    expect(parsed.functions[0].bodySkipped).toBeUndefined();
    expect(parsed.functions[0].body.length).toBeGreaterThan(0);
    expect(parsed.diagnostics.some((diag) => diag.code === 'parse-error')).toBe(false);
    expect(parsed.diagnostics.filter((diag) => diag.code === 'pointer').length).toBeGreaterThan(10);

    const result = cSourceToWorkspace(source);
    expect(result.error).toBeUndefined();
    // 指针解引用没有对应块：只留函数签名（1 个过程定义块），诊断逐行解释。
    expect(result.functions).toBe(1);
    expect(countStateBlocks(result.state)).toBeGreaterThan(0);
  });

  it('kokke-mixcolumns：前面的 xtime 完整落块，MixColumns 只丢指针语句', () => {
    const source = sample('kokke-mixcolumns.c');
    const parsed = parseC(source);
    expect(parsed.functions.map((fn) => fn.name)).toEqual(['xtime', 'MixColumns']);
    expect(parsed.diagnostics.some((diag) => diag.code === 'parse-error')).toBe(false);

    const result = cSourceToWorkspace(source);
    expect(result.error).toBeUndefined();
    expect(result.functions).toBe(2);
    expect(countStateBlocks(result.state)).toBeGreaterThan(1);
  });
});
