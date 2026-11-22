// @vitest-environment jsdom
/**
 * C3.26 切片验收：C 的**布尔类型归一**（`_Bool` / `bool`）→「与 0 比较 → 1/0」条件块。
 *
 * 判据：
 *   1. **值语义逐值相同**：C 的规则只有一条——值等于 0 得 0，否则得 1。块模型落
 *      `logic_ternary`：条件是 `≠ 0`（32 位比较；64 位源走 `u64_compare` / `i64_compare`，
 *      先截到 32 位会把 `0x100000000` 读成假），两支是 1 / 0。
 *   2. **每个转换点都覆盖**：显式 `(_Bool)` / `(bool)`、声明初始化、赋值、复合赋值、
 *      自增自减、`_Bool` 函数返回口、`_Bool` 形参（入口转换）、`_Bool` 数组元素写回。
 *   3. **不猜**：`(int)` / `(short)` / `(int8_t)` 的转换语义不受影响；语句因别的构造整条
 *      丢弃时，那条「截断语义」漂移留在面板上（转换块没到画布，不能算已承接）。
 *   4. **既有路径不变**：`(uint8_t)` / `(uint16_t)` 掩码与有符号窄化的三步逐字节不变。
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

/** `tests/fixtures/ai-helper-reverse-c/c326/sample.c`：每个 `_Bool` 转换点一条，外加 64 位源与零值对照。 */
const SAMPLE = readFileSync(resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c326/sample.c'), 'utf8')
  .replace(/\nint main\(void\)[\s\S]*$/, '\n');

/** gcc 16.2.1 实编实跑（`.gate-logs/c326/sample`）。 */
const GCC = '1 1 1 1 1 1 0 1 0 0 1 1 0 1 0 1 1 0';

const DRIVER = [
  'print(c8(5), cb(5), d8(5), l8(), a8(5), k8(3), k8(0), n8(0),',
  '      m8(0), m8(1), t8(0), q8(1), q8(5), w8(0x100000000), w8(0),',
  '      v8(5), p8(5), p8(0))',
].join('\n');

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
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

function detailsOf(state: { diagnostics?: Array<{ detail?: string }> }): string {
  return (state.diagnostics ?? []).map((diag) => diag.detail ?? '').join('\n');
}

const result = cSourceToWorkspace(SAMPLE);
const code = generate(result.state);

describe('C3.26：`_Bool` / `bool` 归一 → 与 0 比较的 1/0 条件块', () => {
  it('值语义与 gcc 16.2.1 逐值相同（18 个读数）', () => {
    expect(runPython(code, DRIVER)).toBe(GCC);
  });

  it('落块形状：每处归一都是 `logic_ternary(≠0, 1, 0)`，条件是比较块', () => {
    const ternaries: SerializedBlock[] = [];
    walk(result.state.blocks.blocks as SerializedBlock[], (block) => {
      if (block.type === 'logic_ternary') ternaries.push(block);
    });
    // 16 处 0/1 归一：cast 2 + 声明初始化 5（d8 / l8 / k8 / n8 / m8 / t8 里的 `_Bool b = …`
    // 中 t8 是三元右值、q8 是比较右值，各 1）+ 赋值 1 + 复合 1 + 自增自减 2 + 比较 1 +
    // 数组元素 1 + 形参入口 1 + 64 位源 1。另有 1 处 C 的三元表达式（t8 的 `3 : 7`）同型。
    expect(ternaries).toHaveLength(17);
    const conversions = ternaries.filter((ternary) => {
      const inputs = ternary.inputs as Record<string, { block: SerializedBlock }>;
      return (inputs.THEN.block.fields as { NUM?: string }).NUM === '1'
        && (inputs.ELSE.block.fields as { NUM?: string }).NUM === '0';
    });
    expect(conversions).toHaveLength(16);
    // 条件必须是布尔输出的块（`math_number` 接不进 IF 口，载入就会抛错）。
    const tests = conversions.map((ternary) => (
      (ternary.inputs as Record<string, { block: SerializedBlock }>).IF.block
    ));
    for (const test of tests) expect(['logic_compare', 'i64_compare', 'u64_compare']).toContain(test.type);
    // 16 处里 15 处是合成的 `≠ 0`；`_Bool b = a < 3` 那处直接复用 C 的比较（`<`），不再合成。
    const neq = tests.filter((test) => (test.fields as { OP?: string }).OP === 'NEQ');
    expect(neq).toHaveLength(15);
    // C 的三元表达式原样落块：`a ? 3 : 7` 两支不是 0/1。
    const cTernary = ternaries.find((ternary) => {
      const inputs = ternary.inputs as Record<string, { block: SerializedBlock }>;
      return (inputs.THEN.block.fields as { NUM?: string }).NUM === '3';
    });
    expect(cTernary).toBeDefined();
  });

  it('64 位源按 64 位比较：`_Bool b = <long long>` 不先截到 32 位', () => {
    // `0x100000000` 截到 32 位是 0（假），C 里却是真；`i64_compare` 直接比 64 位。
    expect(typesOf(result.state)).toContain('i64_compare');
    expect(bodyOf(code, 'w8')).toContain('!=');
    expect(bodyOf(code, 'w8')).toContain('0x8000000000000000');
    // 转换落块后不再有「64 位值落进 32 位上下文」那条截断说明（本样本里没有别的 64 位截断）。
    expect(detailsOf(result.state)).not.toContain('64 位值（int64_t');
  });

  it('漂移认领：`(_Bool)` / `(bool)` 真落块的行不再显示「截断语义」', () => {
    const detail = detailsOf(result.state);
    for (const type of ['bool', '_Bool']) {
      expect(detail).not.toContain(`显式转换 (${type}) 的截断语义`);
    }
    // 剩下的都是本样本本来就有的诊断：三条 `#include` 预处理行 + 未初始化局部数组。
    expect(result.state.diagnostics?.map((diag) => diag.detail)).toEqual([
      '预处理行未展开：#include <stdbool.h>',
      '预处理行未展开：#include <stdint.h>',
      '预处理行未展开：#include <stdio.h>',
      '局部数组 v[2] 在 C 里未初始化，块模型按全 0 初值生成',
    ]);
  });

  it('`_Bool` 形参在函数入口转换成 0/1（生成代码被 C 之外的调用方直接调用也成立）', () => {
    const body = bodyOf(code, 'p8');
    expect(body).toContain('b = 1 if b != 0 else 0');
    expect(runPython(code, 'print(p8(5), p8(0), p8(-1))')).toBe('1 0 1');
    // 形参是 0/1 的整数，不是缓冲区。
    expect(code).toContain('def p8(b: int)');
  });

  it('`_Bool` 数组：字面量初值取 0/1，元素写回也转换', () => {
    const literal = cSourceToWorkspace('int f(void) { _Bool v[2] = {5, 0}; return v[0] + v[1]; }');
    expect(runPython(generate(literal.state), 'print(f())')).toBe('1');
    const assigned = cSourceToWorkspace('int f(int a) { _Bool v[2]; v[1] = a; return v[1]; }');
    expect(runPython(generate(assigned.state), 'print(f(7))')).toBe('1');
  });

  it('阴性对照：32 位与有符号窄化转换的语义不受影响', () => {
    const source = [
      'int i32(int a) { return (int)a; }',
      'int i8(int a) { return (int8_t)a; }',
      'int u8(int a) { return (uint8_t)a; }',
    ].join('\n');
    const other = cSourceToWorkspace(source);
    // `(int)` 只改位宽口径：值原样传递，漂移留在面板。
    expect(typesOf(other.state)).not.toContain('logic_ternary');
    expect(detailsOf(other.state)).toContain('显式转换 (int) 的截断语义');
    // `(int8_t)` 仍落三步符号扩展，`(uint8_t)` 仍落一枚掩码。
    expect(bodyOf(generate(other.state), 'i8')).toContain('^ crypto_to_uint32(128)');
    expect(bodyOf(generate(other.state), 'u8')).toContain('& crypto_to_uint32(255)');
  });

  it('证据认领：语句被别的构造整条丢弃时，`(_Bool)` 的漂移留在面板上', () => {
    // 第 2 行的右值含 `*p`（指针解引用不在子集），整条语句丢弃 —— 归一条件块到不了画布，
    // 那条「截断语义」必须留着；按文案一刀切会把「没落块」读成「已承接」。
    const dropped = cSourceToWorkspace([
      '#include <stdint.h>',
      'uint8_t f(uint8_t *p) { return (_Bool)(*p); }',
    ].join('\n'));
    expect(detailsOf(dropped.state)).toContain('显式转换 (bool) 的截断语义');
    expect(typesOf(dropped.state)).not.toContain('logic_ternary');
  });

  it('`_Bool` 循环变量：`ctrl_range` 的整数递增与 C 的归一不同，逐循环提示', () => {
    // C 里 `b++` 的结果按 `_Bool` 归一：b 只会在 0 / 1 之间，这个循环不终止（gcc 实跑会挂，
    // 因此没有 gcc 读数）。块模型按整数递增跑 3 次，差异逐循环留在面板漂移上。
    const loop = cSourceToWorkspace('int f(void) { int n = 0; for (_Bool b = 0; b < 3; b++) { n++; } return n; }');
    expect(detailsOf(loop.state)).toContain('循环变量 b 是 _Bool');
    expect(runPython(generate(loop.state), 'print(f())')).toBe('3');
  });

  it('V1 归一对齐：合成的比较与形参入口赋值都扣掉，结构逐项相等', () => {
    const parsed = parseC(SAMPLE, { maskNarrowing: true, expandMacros: true, flattenMultiDim: true, ternaryExpr: true });
    const mapping = cToIr(parsed);
    const report = compareParity(parsed, mapping, irToWorkspace(mapping.ir));
    const bad = report.rows.filter((row) => !row.ok).map((row) => `${row.construct}: ${row.c}≠${row.derived}`);
    expect(bad).toEqual([]);
    // 16 处 0/1 归一里 15 处合成 `≠ 0` 比较（`_Bool b = a < 3` 复用 C 的比较）；
    // 合成赋值两条：`_Bool` 形参入口转换 + `_Bool v[2]` 的零初值（C 里都没有对应语句）。
    expect(mapping.synthCompares).toBe(15);
    expect(mapping.synthesized).toBe(2);
  });

  it('序列化往返后生成代码不变', () => {
    const reloaded = JSON.parse(JSON.stringify(result.state)) as typeof result.state;
    expect(generate(reloaded)).toBe(code);
  });
});
