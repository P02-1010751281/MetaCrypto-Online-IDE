// @vitest-environment jsdom
/**
 * C3.35 切片验收：条件位置的真值转换（C 的「非零为真」）与无条件的 `for (;;)`。
 *
 * 缺口（本轮真浏览器验收时发现）：`boolIr` 只对 64 位值做了 `≠ 0`，其余表达式原样当作
 * 条件。C 的条件口在块模型里是 `Boolean`，于是
 *   - `while (1)` / `if (5)` / `while (0)` 落 `math_number` → 连接检查拒绝，载入工作区
 *     **直接抛错**（面板报「载入失败」），解析层却零诊断；
 *   - `if (x & 1)` / `!(x & 1)` / `(x & 1) && x > 1` 落 `bit_operation`（Number）→ 同样
 *     接不进布尔口；
 *   - `for (;;)` 没有条件，退回 while 时 `test` 为 null，整个循环体被丢掉——诊断还写着
 *     「按 while + 显式步进落块」，等于把丢块说成已承接。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **逐值相同**：十个正例（`while (1)` + break、`if (x & 1)`、`if (0)`、`while (0)`、
 *      `for (;;)`、`!(x & 1)`、`(x & 1) && x > 1`、`while (x & 1)`、`if (5)`、空 init 的
 *      `for`）生成的 Python 在 `python3` 里的读数与 gcc 16.2.1 实编实跑逐项相等。
 *   2. **真值折成布尔块**：字面量条件落 `logic_boolean`，`while (1)` 生成 `while True:`，
 *      不是 `1 != 0`。
 *   3. **Number 输出包 `≠ 0`**：`if (x & 1)` 生成 `… != 0`，`!(x & 1)` 是
 *      `not (… != 0)`（生成器已按优先级补括号）。
 *   4. **变量条件不重复包裹**：`if (x)` 仍是 `if x:`——这些块没有输出检查，整数真值与 C
 *      相同，多包一层只会改生成代码形状。
 *   5. **`for (;;)` 的循环体不丢**：`while True:` 里有自增与 break。
 *   6. **回归**：规范 `for (i = 0; i < 3; i++)` 仍落 `ctrl_range`，不产生 `for-shape` 漂移。
 *
 * 为什么不断言函数名与变量名：反翻译按原声明名生成，但断言只认读数与块形状。
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/javascript';
import '@/generators/python';
import { parseC } from '@/services/ai-helper/reverse/c';
import { cToIr } from '@/services/ai-helper/reverse/c/ir';
import { compareParity } from '@/services/ai-helper/reverse/c/parity';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import { irToWorkspace } from '@/services/ai-helper/reverse/ast/blocks';
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';
import type { SerializedWorkspace } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

/** `tests/fixtures/ai-helper-reverse-c/c335/cond/sample.c`：十个函数，每个覆盖一种条件形态。 */
const SAMPLE = readFileSync(resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c335/cond/sample.c'), 'utf8');

/** 同一份样本经 gcc 16.2.1 实编实跑（`.gate-logs/c335/cond/sample`）的一行读数。 */
const GCC = '5 5 7 2 6 7 5 6 2 3';

const DRIVER =
  'print(c1_while_one(), c2_if_bit(), c3_if_zero(), c4_while_zero(), c5_for_ever(),'
  + ' c6_not_bit(), c7_and_bit(), c8_while_bit(), c9_if_five(), c10_for_empty_init())';

function generate(state: SerializedWorkspace): string {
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

function generateJs(state: SerializedWorkspace): string {
  const ws = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(
      { blocks: { languageVersion: 0, blocks: state.blocks.blocks }, variables: state.variables } as never,
      ws,
    );
    return javascriptGenerator.workspaceToCode(ws);
  } finally {
    ws.dispose();
  }
}

function runPython(code: string, driver: string): string {
  return execFileSync('python3', ['-c', `${code}\n${driver}\n`], { encoding: 'utf8' }).trim();
}

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
}

function blockTypes(state: SerializedWorkspace): string[] {
  const types: string[] = [];
  walk(state.blocks.blocks as SerializedBlock[], (block) => types.push(block.type));
  return types;
}

function generated(source: string): string {
  return generate(cSourceToWorkspace(source).state);
}

describe('C3.35：条件位置的真值转换', () => {
  it('十个正例：无 unsupported 诊断，生成代码读数与 gcc 逐项相等', () => {
    const result = cSourceToWorkspace(SAMPLE);
    const unsupported = (result.state.diagnostics ?? [])
      .filter((diag) => diag.reason === 'unsupported');
    expect(unsupported).toEqual([]);
    const code = generate(result.state);
    expect(runPython(code, DRIVER)).toBe(GCC);
  });

  it('字面量条件折成布尔块：`while (1)` / `if (5)` / `if (0)` 落 logic_boolean', () => {
    const { state } = cSourceToWorkspace(SAMPLE);
    const types = blockTypes(state);
    expect(types.filter((type) => type === 'logic_boolean').length).toBeGreaterThanOrEqual(4);
    const code = generate(state);
    expect(code).toContain('while True:');
    expect(code).toContain('while False:');
    expect(code).toContain('if True:');
  });

  it('Number 输出的条件落 `≠ 0`：`if (x & 1)` 与 `!(x & 1)` 都补上比较', () => {
    const code = generated(`int f(void) {
  int x = 3;
  if (x & 1) {
    x = 5;
  }
  if (!(x & 1)) {
    x = 7;
  }
  return x;
}
`);
    expect(code).toContain('& crypto_to_uint32(1) != 0');
    // Python 的 `not` 优先级低于比较，`not a & b != 0` 就是 `not ((a & b) != 0)`；
    // JavaScript 侧则由生成器补成 `!(((x & 1) >>> 0) != 0)`（见下一条断言里的 JS 生成）。
    expect(code).toContain('if not ');
    expect(code).toContain('!= 0');
    // JavaScript 的 `!` 优先级高于比较，生成器必须补括号，否则会读成 `(!a) != 0`。
    const js = generateJs(cSourceToWorkspace(`int f(void) {
  int x = 3;
  if (!(x & 1)) {
    x = 7;
  }
  return x;
}
`).state);
    expect(js).toContain('!(((');
  });

  it('变量条件不重复包裹：`if (x)` 仍是 `if x:`', () => {
    const code = generated(`int f(void) {
  int x = 1;
  if (x) {
    x = 2;
  }
  return x;
}
`);
    expect(code).toContain('if x:');
    expect(code).not.toContain('x != 0');
    expect(code).not.toContain('x != 0:');
  });

  it('`for (;;)` 的循环体不丢：`while True:` 里有自增与 break', () => {
    const code = generated(`int f(void) {
  int i = 0;
  for (;;) {
    i = i + 1;
    if (i == 6) {
      break;
    }
  }
  return i;
}
`);
    expect(code).toContain('while True:');
    expect(code).toContain('i = i + 1');
    expect(code).toContain('break');
  });

  it('回归：规范 for 仍落 ctrl_range，且没有 for-shape 漂移', () => {
    const result = cSourceToWorkspace(`int f(void) {
  int s = 0;
  for (int i = 0; i < 3; i++) {
    s = s + i;
  }
  return s;
}
`);
    const types = blockTypes(result.state);
    expect(types).toContain('ctrl_range');
    const drift = (result.state.diagnostics ?? [])
      .filter((diag) => String(diag.detail ?? '').includes('for 不是'));
    expect(drift).toEqual([]);
    expect(runPython(generate(result.state), 'print(f())')).toBe('3');
  });
});

/**
 * C3.36：三元表达式的条件位（`logic_ternary` 的 IF）同样是 `Boolean` 口。
 *
 * C3.35 只修了 `if` / `while` / `for` / `&&` / `||` / `!` 六处；三元的条件仍走
 * `cexprToIr(cond)`，于是 `(x & 1) ? a : b`（`Number` 输出）与 `1 ? a : b`（`math_number`）
 * 落块后接不进 IF 口，载入工作区直接抛连接检查错误——解析层零诊断，面板只报「载入失败」。
 */
describe('C3.36：三元条件位置的真值转换', () => {
  /** `tests/fixtures/ai-helper-reverse-c/c336/ternary/sample.c`：八种条件形态（自撰样本）。 */
  const TERNARY = readFileSync(resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c336/ternary/sample.c'), 'utf8');
  /** 同一份样本经 gcc 16.2.1 实编实跑（`.gate-logs/c336/ternary/sample`）的一行读数。 */
  const TERNARY_GCC = '5 7 8 10 11 2 13 15';
  const TERNARY_DRIVER =
    'print(t1_bit(3), t2_one(), t3_zero(), t4_var(0), t5_not(2), t6_chain(10), t7_wide(), t8_shift(2))';
  const TERNARY_OPTS = {
    expandMacros: true,
    maskNarrowing: true,
    flattenMultiDim: true,
    ternaryExpr: true,
  } as const;

  it('八种条件形态：零诊断，载入不抛错，生成代码读数与 gcc 逐项相等', () => {
    const result = cSourceToWorkspace(TERNARY);
    expect(result.state.diagnostics ?? []).toEqual([]);
    // 修前 `(x & 1) ? …` / `1 ? …` / u64 条件都在 `workspaces.load` 抛连接检查错误。
    expect(() => generate(result.state)).not.toThrow();
    expect(runPython(generate(result.state), TERNARY_DRIVER)).toBe(TERNARY_GCC);
  });

  it('字面量条件折成布尔块：`1 ? 7 : 8` 生成 `7 if True else 8`，不是 `1 != 0`', () => {
    const code = generate(cSourceToWorkspace(TERNARY).state);
    expect(code).toContain('7 if True else 8');
    expect(code).toContain('7 if False else 8');
    expect(code).not.toContain('1 != 0');
    expect(blockTypes(cSourceToWorkspace(TERNARY).state)).toContain('logic_boolean');
  });

  it('Number 条件包 `≠ 0`：`(x & 1) ? …` 的 IF 口是 `… != 0`', () => {
    const code = generated(`int f(void) {
  int x = 3;
  return (x & 1) ? 5 : 6;
}
`);
    expect(code).toContain('if crypto_to_uint32(x) & crypto_to_uint32(1) != 0 else 6');
    // JavaScript 的优先级让 `!= 0` 必须带括号，否则读成 `((x & 1) >>> 0) != (0 ? 5 : 6)`。
    const js = generateJs(cSourceToWorkspace(`int f(void) {
  int x = 3;
  return (x & 1) ? 5 : 6;
}
`).state);
    expect(js).toContain('!= 0 ? 5 : 6');
  });

  it('变量条件不重复包裹：`x ? 9 : 10` 仍是 `9 if x else 10`', () => {
    const code = generated(`int f(void) {
  int x = 0;
  return x ? 9 : 10;
}
`);
    expect(code).toContain('9 if x else 10');
    expect(code).not.toContain('x != 0');
  });

  it('64 位条件不截到 32 位：`0x100000000` 为真', () => {
    // 截到 32 位会得 0 → 返回 14；C 与 gcc 都返回 13。
    const code = generated(`unsigned long long f(void) {
  unsigned long long v = 4294967296ULL;
  return v ? 13 : 14;
}
`);
    expect(runPython(code, 'print(f())')).toBe('13');
  });

  it('阴性对照：条件映射失败时整条丢弃并留一条 `unsupported`，不拿相近块顶替', () => {
    const result = cSourceToWorkspace(`int f(void) {
  int x = 3;
  return g(x) ? 5 : 6;
}
`);
    const unsupported = (result.state.diagnostics ?? [])
      .filter((diag) => diag.reason === 'unsupported');
    expect(unsupported).toHaveLength(1);
    expect(String(unsupported[0].text)).toContain('g(');
    // 语句被丢弃：工作区里没有三元块（生成代码里的 `if` 大多来自内嵌 helper，不能拿它判）；
    // 函数体只剩 `x = 3`，没有 return，Python 侧读回 None——不拿相近块顶替。
    expect(blockTypes(result.state)).not.toContain('logic_ternary');
    expect(runPython(generate(result.state), 'print(f())')).toBe('None');
  });

  it('V1 归一：三元条件合成的比较块读数与工作区块逐项相等', () => {
    const parsed = parseC(TERNARY, TERNARY_OPTS);
    const mapping = cToIr(parsed);
    const parity = compareParity(parsed, mapping, irToWorkspace(mapping.ir));
    const failed = parity.rows.filter((row) => !row.ok)
      .map((row) => `${row.construct}: c=${row.c} derived=${row.derived}`);
    expect(failed).toEqual([]);
    expect(parity.ok).toBe(true);
  });
});
