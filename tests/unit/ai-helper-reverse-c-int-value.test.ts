// @vitest-environment jsdom
/**
 * C3.27 切片验收：C 的**比较 / 逻辑结果当 int 值用**时落 `1 / 0`（C 里它们是 int 的 0/1）。
 *
 * 判据：
 *   1. **值语境**（返回口、声明初始化、赋值、数组元素、实参、算术 / 位运算 / 比较的操作数、
 *      三元两支）里比较 `logic_compare` 输出 Boolean：直接交出去是 `True`，接进 `Number`
 *      输入时载入就抛连接错误。这里统一收成 `1 if <布尔> else 0` 的条件块。
 *   2. **条件语境**（`if` / `while` / `&&` / `||` / `!` / 三元测试 / `_Bool` 归一）不改：
 *      比较块原样接布尔口，不多包一层。
 *   3. **不猜**：非布尔的 32 位值一个块都不多；`_Bool` 归一与 64 位转换的既有路径不变；
 *      合成出来的条件块不进 V1 计数（`logic_ternary` 不在任何归一桶里）。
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

/** `tests/fixtures/ai-helper-reverse-c/c327/sample.c`：13 处值语境 + 条件语境对照，`main` 剥掉。 */
const SAMPLE = readFileSync(resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c327/sample.c'), 'utf8')
  .replace(/\nint main\(void\)[\s\S]*$/, '\n');

/** gcc 16.2.1 实编实跑（`.gate-logs/c327/sample`）。 */
const GCC = '1 0 0 1 0 0 1 0 1 0 1 0 1 0 3 2 1 0 1 1 0 2 1 0 1 0 1 0 1 0 1';

const DRIVER = [
  'print(c1(1, 2), c1(2, 1), c1(2, 2), c2(1), c2(9), c2(0), c3(0), c3(5),',
  '      c4(1), c4(9), c5(1), c5(9), c6(1), c6(9), c7(1), c7(9), c8(1), c8(9),',
  '      c9(1, 1), c9(0, 9), c9(0, 1), c10(1), c10(9), c11(3), c12(1), c12(9),',
  '      c13(1), c13(9), c14(1), c14(9), c15(4, 4))',
].join('\n');

const PARSE_OPTIONS = { maskNarrowing: true, expandMacros: true, flattenMultiDim: true, ternaryExpr: true };

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
}

function ofType(blocks: SerializedBlock[], type: string): SerializedBlock[] {
  const found: SerializedBlock[] = [];
  walk(blocks, (block) => {
    if (block.type === type) found.push(block);
  });
  return found;
}

function typesOf(state: { blocks: { blocks: SerializedBlock[] } }): string[] {
  const types: string[] = [];
  walk(state.blocks.blocks, (block) => types.push(block.type));
  return types;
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

function runPython(code: string, driver: string): string {
  return execFileSync('python3', ['-c', `${code}\n${driver}\n`], { encoding: 'utf8' }).trim();
}

/** 函数体（`def name(...)` 到下一个顶层 `def` 或文件尾）。 */
function bodyOf(code: string, name: string): string {
  const start = code.indexOf(`def ${name}(`);
  expect(start).toBeGreaterThanOrEqual(0);
  const rest = code.slice(start);
  const next = rest.slice(1).search(/\ndef /);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

const result = cSourceToWorkspace(SAMPLE);
const code = generate(result.state);

describe('C3.27：比较 / 逻辑结果当 int 值用 → 0/1 条件块', () => {
  it('值语义与 gcc 16.2.1 逐值相同（31 个读数）', () => {
    expect(runPython(code, DRIVER)).toBe(GCC);
  });

  it('每处值语境都落 `logic_ternary(<布尔>, 1, 0)`：15 处转换，条件都是布尔块', () => {
    const ternaries = ofType(result.state.blocks.blocks as SerializedBlock[], 'logic_ternary');
    // 16 个条件块 = 15 处 0/1 转换 + c9 那个 C 自己的三元表达式（两支是 `b < 3` / `b > 3`
    // 的 0/1，不是常量 1 / 0）。
    expect(ternaries).toHaveLength(16);
    const inputsOf = (block: SerializedBlock) => block.inputs as Record<string, { block: SerializedBlock }>;
    const numOf = (block: SerializedBlock): string | undefined => (block.fields as { NUM?: string } | undefined)?.NUM;
    const conversions = ternaries.filter((ternary) => (
      numOf(inputsOf(ternary).THEN.block) === '1' && numOf(inputsOf(ternary).ELSE.block) === '0'
    ));
    expect(conversions).toHaveLength(15);
    for (const ternary of conversions) {
      expect((inputsOf(ternary).THEN.block.fields as { NUM?: string }).NUM).toBe('1');
      expect((inputsOf(ternary).ELSE.block.fields as { NUM?: string }).NUM).toBe('0');
      // IF 口只能是布尔输出的块：比较 / 64 位比较 / 逻辑 / 取反。
      expect(['logic_compare', 'i64_compare', 'u64_compare', 'logic_operation', 'logic_negate'])
        .toContain(inputsOf(ternary).IF.block.type);
    }
  });

  it('条件语境不多包一层：`if` / `while` 的比较块直接接布尔口', () => {
    const branches = ofType(result.state.blocks.blocks as SerializedBlock[], 'controls_if');
    expect(branches).toHaveLength(1);
    expect((branches[0].inputs as Record<string, { block: SerializedBlock }>).IF0.block.type).toBe('logic_compare');
    const loops = ofType(result.state.blocks.blocks as SerializedBlock[], 'controls_whileUntil');
    expect(loops).toHaveLength(1);
    expect((loops[0].inputs as Record<string, { block: SerializedBlock }>).BOOL.block.type).toBe('logic_compare');
    // 两个条件函数里一个条件块都没有。
    expect(bodyOf(code, 'c10')).not.toContain('1 if');
    expect(bodyOf(code, 'c11')).not.toContain('1 if');
  });

  it('算术 / 位运算操作数：`(a < 3) + 2` 能载入（此前 Boolean 输出接 Number 口直接抛错）', () => {
    // 旧行为：`Connection checks failed. Output Connection of "logic_compare" expected
    // Boolean, found Number` —— 整个工作区载不进去。现在操作数先收成 0/1。
    const arith = cSourceToWorkspace('int f(int a) { int x = (a < 3) + 2; return x; }');
    const generated = generate(arith.state);
    expect(bodyOf(generated, 'f')).toContain('(1 if a < 3 else 0) + 2');
    expect(runPython(generated, 'print(f(1), f(9))')).toBe('3 2');
    const bits = cSourceToWorkspace('int f(int a) { return (a < 3) | 4; }');
    expect(runPython(generate(bits.state), 'print(f(1), f(9))')).toBe('5 4');
  });

  it('`_Bool` 归一不重复包：`_Bool b = a < 3` 只有一层条件块，比较块复用', () => {
    const boolInit = cSourceToWorkspace('int f(int a) { _Bool b = a < 3; return b; }');
    const ternaries = ofType(boolInit.state.blocks.blocks as SerializedBlock[], 'logic_ternary');
    expect(ternaries).toHaveLength(1);
    const test = (ternaries[0].inputs as Record<string, { block: SerializedBlock }>).IF.block;
    expect(test.type).toBe('logic_compare');
    // 直接复用 C 的 `<`，不再合成 `≠ 0`。
    expect((test.fields as { OP?: string }).OP).toBe('LT');
    expect(runPython(generate(boolInit.state), 'print(f(1), f(9))')).toBe('1 0');
  });

  it('三重嵌套：比较套比较、逻辑套比较都只按值语境转换', () => {
    const nested = cSourceToWorkspace('int f(int a, int b) { return (a < b) == (a && b); }');
    // 两个操作数各收一次 0/1，外层比较自己再收一次（返回口）。
    expect(ofType(nested.state.blocks.blocks as SerializedBlock[], 'logic_ternary')).toHaveLength(3);
    // (1<2)=1、(1&&2)=1 → 1 == 1 得 1；(2<2)=0、(2&&2)=1 → 0 == 1 得 0。
    expect(runPython(generate(nested.state), 'print(f(1, 2), f(2, 2))')).toBe('1 0');
  });

  it('阴性对照：普通 32 位算术与 64 位转换一个条件块都不多', () => {
    const plain = cSourceToWorkspace('int f(int a) { int x = a + 1; return x; }');
    expect(typesOf(plain.state)).not.toContain('logic_ternary');
    // 64 位目标上的比较：`widen` 早已把布尔收成 0/1，这里只确认没多包第二层。
    const wide = cSourceToWorkspace('long long g(long long a) { return a < 3; }');
    expect(ofType(wide.state.blocks.blocks as SerializedBlock[], 'logic_ternary')).toHaveLength(1);
    expect(ofType(wide.state.blocks.blocks as SerializedBlock[], 'i64_compare')).toHaveLength(1);
  });

  it('诊断与 V1 归一都不受影响：条件块不进计数，结构逐项相等', () => {
    expect(result.state.diagnostics?.map((diag) => diag.detail)).toEqual([
      '预处理行未展开：#include <stdio.h>',
      '局部数组 v[2] 在 C 里未初始化，块模型按全 0 初值生成',
    ]);
    const parsed = parseC(SAMPLE, PARSE_OPTIONS);
    const mapping = cToIr(parsed);
    const report = compareParity(parsed, mapping, irToWorkspace(mapping.ir));
    const bad = report.rows.filter((row) => !row.ok).map((row) => `${row.construct}: ${row.c}≠${row.derived}`);
    expect(bad).toEqual([]);
    // 合成出来的 0/1 条件块不是 C 的构造，也不合成比较：`synthCompares` 只来自 64 位布尔语境。
    expect(mapping.synthCompares).toBe(0);
  });

  it('序列化往返后生成代码不变', () => {
    const reloaded = JSON.parse(JSON.stringify(result.state)) as typeof result.state;
    expect(generate(reloaded)).toBe(code);
  });
});
