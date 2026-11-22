// @vitest-environment jsdom
/**
 * C3.34 切片验收：`typedef` 别名在**局部声明位置**（与全局 / 形参同判）。
 *
 * 缺口（RESULTS §99 下一步候选四）：语句层与 `for` 头部的「声明起始」判据只看类型关键字与
 * 限定符，不看已登记的 typedef 别名；于是 `state_t buf;` / `u8 x = 1;` 被当成表达式语句，
 * 报「期望 punct ;，实际 ident」并把整条语句丢掉。全局与形参两条路本来就认别名，所以这是
 * 一处**局部与全局不一致**，不是子集外的构造。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **与关键字写法同判**：`u8 x = 5;` 与 `unsigned char x = 5;` 生成同一串块类型、同一组诊断
 *      （空）；别名不是一条新通道，只补上「起始判据」。
 *   2. **逐值相同**：六个正例的生成代码在 `python3` 里的读数与 gcc 16.2.1 实编实跑逐项相等
 *      （标量 / 一维别名 / 二维别名摊平 / `for` 头部 / 逗号声明 / 指针别名）。
 *   3. **不放松错误路径**：未登记的名字仍在原行记 `parse-error`；`typedef` 写在使用点之后时
 *      使用点仍不生效（C 的「先声明后用」顺序没有被抹掉）。
 *   4. **形状**：二维别名局部按行主序摊平（`g[1][1]` 落 `g[3]`），一维别名局部按 typedef 的
 *      长度建列表。
 *
 * 为什么不断言变量名：反翻译给局部变量统一改名（`i` / `j`），名字不是本片的判据。
 * 为什么不断言 `list` 初值细节：`T t;`（局部、无初值）按既有口径建全 0 列表——这是关键字
 * 写法早就有的行为，本片只负责让别名走同一条路（判据 1 钉住）。
 */

import { execFileSync } from 'node:child_process';
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { pythonGenerator } from 'blockly/python';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/python';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';
import type { SerializedWorkspace } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

type State = SerializedWorkspace;

function generate(state: State): string {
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

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
}

function blockTypes(state: State): string[] {
  const types: string[] = [];
  walk(state.blocks.blocks as SerializedBlock[], (block) => types.push(block.type));
  return types;
}

interface Diag {
  line: number;
  reason: string;
  detail: string;
  text: string;
}

function diagsOf(state: State): Diag[] {
  return (state.diagnostics ?? []).map((diag) => ({
    line: diag.line ?? 0,
    reason: String(diag.reason ?? ''),
    detail: String(diag.detail ?? ''),
    text: String(diag.text ?? ''),
  }));
}

interface Sample {
  label: string;
  source: string;
  driver: string;
  /** gcc 16.2.1 实编实跑读数（`.gate-logs/c334/typedef/c{1..6}` 与 `gcc-readings.txt`）。 */
  expected: string;
}

const SAMPLES: Sample[] = [
  {
    label: '标量别名局部声明',
    source: `typedef unsigned char u8;
int f(void) {
  u8 x = 5;
  return x;
}
`,
    driver: 'print(f())',
    expected: '5',
  },
  {
    label: '一维别名局部数组',
    source: `typedef unsigned char state_t[4];
int f(void) {
  state_t t;
  t[0] = 3;
  t[1] = 4;
  return t[0] * 10 + t[1];
}
`,
    driver: 'print(f())',
    expected: '34',
  },
  {
    label: '二维别名局部数组（行主序摊平）',
    source: `typedef unsigned char grid_t[2][2];
int f(void) {
  grid_t g;
  g[0][0] = 7;
  g[1][1] = 5;
  return g[0][0] * 10 + g[1][1];
}
`,
    driver: 'print(f())',
    expected: '75',
  },
  {
    label: 'for 头部的别名声明',
    source: `typedef unsigned char u8;
int f(void) {
  int sum = 0;
  for (u8 i = 0; i < 3; i = i + 1) {
    sum = sum + i;
  }
  return sum;
}
`,
    driver: 'print(f())',
    expected: '3',
  },
  {
    label: '逗号声明（一条语句两个别名变量）',
    source: `typedef unsigned char u8;
int f(void) {
  u8 a = 1, b = 2;
  return a * 10 + b;
}
`,
    driver: 'print(f())',
    expected: '12',
  },
  {
    label: '指针别名（别名声明的数组形参）',
    source: `typedef unsigned char u8;
void f(u8 *p) {
  u8 *q = p;
  q[0] = 9;
}
`,
    driver: 'buf = [0, 0]\nf(buf)\nprint(buf[0], buf[1])',
    expected: '9 0',
  },
];

describe('C3.34：typedef 别名在局部声明位置', () => {
  it('六个正例：无 unsupported 诊断，生成代码读数与 gcc 逐项相等', () => {
    for (const sample of SAMPLES) {
      const result = cSourceToWorkspace(sample.source);
      const unsupported = diagsOf(result.state).filter((diag) => diag.reason === 'unsupported');
      expect(unsupported, sample.label).toEqual([]);
      const code = generate(result.state);
      expect(runPython(code, sample.driver), sample.label).toBe(sample.expected);
    }
  });

  it('局部未初始化数组的那条 semantic-drift 仍照旧给出（别名的路也记账）', () => {
    const result = cSourceToWorkspace(`typedef unsigned char state_t[4];
int f(void) {
  state_t t;
  t[0] = 1;
  return 0;
}
`);
    const drifts = diagsOf(result.state).filter((diag) => diag.reason === 'semantic-drift');
    expect(drifts).toHaveLength(1);
    expect(drifts[0].detail).toContain('未初始化');
  });

  it('与关键字写法同判：同一串块类型、同样无诊断', () => {
    const alias = cSourceToWorkspace(`typedef unsigned char u8;
int f(void) {
  u8 x = 5;
  return x;
}
`);
    const keyword = cSourceToWorkspace(`int f(void) {
  unsigned char x = 5;
  return x;
}
`);
    expect(diagsOf(alias.state)).toEqual([]);
    expect(blockTypes(alias.state)).toEqual(blockTypes(keyword.state));
  });

  it('形状：二维别名局部摊平成 g[0] / g[3]，一维别名按长度建列表', () => {
    const grid = cSourceToWorkspace(`typedef unsigned char grid_t[2][2];
int f(void) {
  grid_t g;
  g[0][0] = 7;
  g[1][1] = 5;
  return 0;
}
`);
    const gridCode = generate(grid.state);
    expect(gridCode).toMatch(/\[0\] = 7/);
    expect(gridCode).toMatch(/\[3\] = 5/);

    const state = cSourceToWorkspace(`typedef unsigned char state_t[4];
int f(void) {
  state_t t;
  t[0] = 1;
  return 0;
}
`);
    const types = blockTypes(state.state);
    expect(types).toContain('lists_create_with');
    expect(types).toContain('lists_setIndex');
  });

  it('阴性：未登记的名字仍按原行记 parse-error，不被当成声明静默接住', () => {
    const result = cSourceToWorkspace(`int f(void) {
  nope x = 1;
  return 0;
}
`);
    const diags = diagsOf(result.state);
    expect(diags).toHaveLength(1);
    expect(diags[0].reason).toBe('unsupported');
    expect(diags[0].text).toBe('nope x = 1;');
  });

  it('阴性：typedef 写在使用点之后时不生效（先声明后用的顺序保留）', () => {
    const result = cSourceToWorkspace(`int f(void) {
  u8 x = 1;
  return x;
}
typedef unsigned char u8;
`);
    const diags = diagsOf(result.state);
    expect(diags).toHaveLength(1);
    expect(diags[0].reason).toBe('unsupported');
    expect(diags[0].text).toBe('u8 x = 1;');
  });
});
