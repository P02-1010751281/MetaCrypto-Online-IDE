// @vitest-environment jsdom
/**
 * C 线载入门禁：把「块搭出来了、但接不上口」提前到单测期。
 *
 * 背景：C 的条件口（`controls_if` / `controls_whileUntil` / `logic_ternary` /
 * `logic_operation` / `logic_negate` 的布尔输入）只收 `Boolean` 输出。映射层如果漏了
 * 真值转换，解析期零诊断、画布上却载不进去——用户看到的是「载入失败」，而单测全绿。
 * C3.35 修了 6 处、C3.36 又修了 2 处，两次都是先被真浏览器撞见才发现的。
 *
 * 这条门禁做两件事：
 *   1. **样本全量载入**：`tests/fixtures/ai-helper-reverse-c/` 下每个自撰样本都走一遍
 *      `cSourceToWorkspace` → `Blockly.serialization.workspaces.load`，任何连接检查失败
 *      都算红（样本已入库，干净 clone 也能跑）。
 *   2. **条件位内置语料**：`if` / `while` / `for (;;)` / 三元 / `&&` / `||` / `!` 各取
 *      字面量、`Number` 输出、变量、比较、64 位五类写法的组合，独立于 fixtures 常驻。
 *
 * 判据只有「载入不抛」：块数、诊断、语义一致性由各切片的定向单测管，这里不重复。
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import type { SerializedWorkspace } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

const FIXTURES = resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c');

/**
 * 递归取样本：只认 `sample.c` / `sample-web.c`（后者是浏览器验收用的同一份样本）。
 * `driver.c` / `main.c` / `sample-driver.c` 是 gcc 侧的打印驱动，不是被测样本。
 */
function collectSamples(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) collectSamples(full, out);
    else if (/^sample(-web)?\.c$/.test(entry)) out.push(full);
  }
  return out.sort();
}

/** 载入工作区；返回失败原因，空串表示成功。 */
function loadFailure(state: SerializedWorkspace): string {
  const ws = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(
      { blocks: state.blocks, variables: state.variables } as never,
      ws,
    );
    return '';
  } catch (error) {
    return String(error).replace(/\s+/g, ' ').slice(0, 200);
  } finally {
    ws.dispose();
  }
}

describe('C 线载入门禁', () => {
  it('fixtures 样本全量载入：不抛连接检查错误（样本数 > 0）', () => {
    const samples = collectSamples(FIXTURES);
    // 防「样本没找到 → 零失败 → 假绿」：仓库里现有样本远多于这个下限。
    expect(samples.length).toBeGreaterThanOrEqual(15);
    const failures: string[] = [];
    let totalBlocks = 0;
    for (const file of samples) {
      const source = readFileSync(file, 'utf8');
      const result = cSourceToWorkspace(source, { fileName: file.split('/').pop() ?? 'sample.c' });
      totalBlocks += result.state.blocks.blocks.length;
      const failure = loadFailure(result.state);
      if (failure) failures.push(`${relative(FIXTURES, file)}: ${failure}`);
    }
    expect(failures).toEqual([]);
    expect(totalBlocks).toBeGreaterThan(0);
  });

  it('条件位内置语料：字面量 / Number / 变量 / 比较 / 64 位都能载入', () => {
    const CASES: Record<string, string> = {
      'while (1)': 'int f(void) { int x = 0; while (1) { x = x + 1; break; } return x; }',
      'while (0)': 'int f(void) { while (0) { } return 1; }',
      'for (;;)': 'int f(void) { int i = 0; for (;;) { i = i + 1; break; } return i; }',
      'if (0)': 'int f(void) { if (0) { return 1; } return 2; }',
      'if (x & 1)': 'int f(int x) { if (x & 1) { return 1; } return 2; }',
      'if (!(x & 1))': 'int f(int x) { if (!(x & 1)) { return 1; } return 2; }',
      'if ((x & 1) && x > 1)': 'int f(int x) { if ((x & 1) && x > 1) { return 1; } return 2; }',
      'if ((x & 1) || x < 2)': 'int f(int x) { if ((x & 1) || x < 2) { return 1; } return 2; }',
      'if (x)': 'int f(int x) { if (x) { return 1; } return 2; }',
      'if (x + 1)': 'int f(int x) { if (x + 1) { return 1; } return 2; }',
      'if (-x)': 'int f(int x) { if (-x) { return 1; } return 2; }',
      'if (~x)': 'int f(int x) { if (~x) { return 1; } return 2; }',
      'if ((uint8_t)x)': 'int f(int x) { if ((uint8_t)x) { return 1; } return 2; }',
      'while (x >> 1)': 'int f(int x) { int n = 0; while (x >> 1) { x = x - 1; n = n + 1; } return n; }',
      'ternary (x & 1)': 'int f(int x) { return (x & 1) ? 5 : 6; }',
      'ternary literal': 'int f(void) { return 1 ? 5 : 6; }',
      'ternary var': 'int f(int x) { return x ? 5 : 6; }',
      'ternary compare': 'int f(int x) { return x > 1 ? 5 : 6; }',
      'ternary u64': 'unsigned long long f(unsigned long long v) { return v ? 13 : 14; }',
      'ternary shift': 'int f(int x) { return (x >> 1) ? 15 : 16; }',
    };
    const failures: string[] = [];
    let blocks = 0;
    for (const [label, source] of Object.entries(CASES)) {
      const result = cSourceToWorkspace(source);
      blocks += result.state.blocks.blocks.length;
      const failure = loadFailure(result.state);
      if (failure) failures.push(`${label}: ${failure}`);
    }
    expect(failures).toEqual([]);
    expect(blocks).toBeGreaterThan(0);
  });
});
