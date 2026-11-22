// @vitest-environment jsdom
/**
 * C3.15 切片验收：C 的位取反 `~x` 落 `bit_not32`（32 位按位取反）。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **位型逐值相同**：块模型按「32 位无符号位型」承接，`~x` 与 C 的 int 位取反位型一致，
 *      所以在无符号上下文（掩码、位运算、无符号类型）里逐值相同。ground truth 由本机
 *      gcc 16.2.1 实编实跑取得（命令见 RESULTS §96）。
 *   2. **不假装等价**：C 的 `~` 结果是负的 int，只有把结果当有符号数用（与负数比较、有符号
 *      右移 / 除法 / 取模、打印）时才不同——映射层逐处记一条 `semantic-drift`，并把条件写进
 *      文案；有符号窄目标仍走 C3.9 那条「按声明宽度截断」的漂移，不补掩码。
 *   3. **窄宽度照旧**：`uint8_t` 返回/声明/赋值的右值是 `~x` 时接进 C3.8 的掩码路径
 *      （`& 0xFF`），那一行真的落出掩码块后，截断漂移从面板上过滤掉。
 *   4. **默认口径不动**：`~` 在解析层本来就是 `un('~')` 节点，本片只加映射；`parseC` 的
 *      AST 与读数、C1 parity 基线逐字段相同，`.mjs` 原型不需要改。
 *   5. **能跑起来**：样本七份函数整份落块，生成代码在 `python3` 里跑出与 gcc 相同的读数。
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
import { irToWorkspace } from '@/services/ai-helper/reverse/ast/blocks';
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

/** `.gate-logs/c315/bitnot.c`：自撰样本，覆盖无符号上下文里 `~` 的常见用法。 */
const SAMPLE = [
  '#include <stdint.h>',
  '',
  'uint32_t not32(uint32_t x) {',
  '  return ~x;',
  '}',
  '',
  'uint8_t not8(uint8_t x) {',
  '  return ~x;',
  '}',
  '',
  'uint32_t clear_low(uint32_t x) {',
  '  return x & ~0x0F;',
  '}',
  '',
  'uint32_t half_mask(uint32_t x) {',
  '  uint32_t lo = x & 0x0F;',
  '  uint32_t hi = ~x & 0xF0;',
  '  return lo | hi;',
  '}',
  '',
  'uint32_t shifted(uint32_t x) {',
  '  return ~x >> 3;',
  '}',
  '',
  'uint32_t not_of_shift(uint32_t x) {',
  '  return ~(x >> 3);',
  '}',
  '',
  'uint32_t double_not(uint32_t x) {',
  '  return ~~x;',
  '}',
].join('\n');

/**
 * gcc 16.2.1 实跑（`gcc -std=c11 -Wall -Wextra`，同一份样本 + 打印驱动）：
 *   not32(0)=ffffffff，not8(0x12)=ed，clear_low(0xffffffff)=fffffff0，
 *   half_mask(0xa5)=00000055，shifted(1)=1fffffff，not_of_shift(0x10)=fffffffd，
 *   double_not(0xa5)=000000a5
 */
const GOLDEN = 'ffffffff ed fffffff0 00000055 1fffffff fffffffd 000000a5';
const OPTS = {
  expandMacros: true,
  maskNarrowing: true,
  flattenMultiDim: true,
  ternaryExpr: true,
} as const;
const NOT_DRIFT = '位取反按 32 位无符号承接：C 的 ~ 对 int 给出负值、位型相同，'
  + '把结果当有符号数用（与负数比较、有符号右移 / 除法 / 取模、打印）时不同';

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
}

function typesOf(state: ReturnType<typeof cSourceToWorkspace>['state']): string[] {
  const types: string[] = [];
  walk(state.blocks.blocks as SerializedBlock[], (block) => types.push(block.type));
  return types;
}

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

describe('C3.15：位取反落 bit_not32', () => {
  it('正例：七份函数整份落块，生成代码与 gcc 实跑同值', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'bitnot.c' });
    // 面板只剩 #include 一条 unsupported + 八处位取反的 drift（`~` 出现八次：`~~x` 是两个）。
    const details = result.state.diagnostics.map((diag) => diag.detail ?? '');
    expect(details.filter((detail) => detail.startsWith('位取反'))).toHaveLength(8);
    expect(details.filter((detail) => detail === NOT_DRIFT)).toHaveLength(8);
    expect(result.state.diagnostics.filter((diag) => diag.reason === 'unsupported')).toHaveLength(1);

    const types = typesOf(result.state);
    expect(types.filter((type) => type === 'bit_not32')).toHaveLength(8); // `~~x` 是两个
    expect(types).toHaveLength(40);

    const code = generate(result.state);
    // 位取反块：生成器自带 32 位归一（`(~a) & 0xFFFFFFFF`）。
    expect(code).toContain('return (~crypto_to_uint32(x)) & 0xFFFFFFFF');
    // 有符号数值不同，但位型一致：`~~x` 嵌套两层后回到原值。
    expect(code.match(/\(~crypto_to_uint32\(\(\(~crypto_to_uint32/g)).toHaveLength(1);

    const printed = runPython(code, [
      "print('%08x %02x %08x %08x %08x %08x %08x' % (not32(0), not8(0x12), clear_low(0xFFFFFFFF),",
      'half_mask(0xA5), shifted(1), not_of_shift(0x10), double_not(0xA5)))',
    ].join(' '));
    expect(printed).toBe(GOLDEN);
  });

  it('正例：窄返回口的右值是 `~x` 时接掩码路径，截断漂移被认领掉', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'bitnot.c' });
    const details = result.state.diagnostics.map((diag) => diag.detail ?? '');
    // `return ~x;` 在 `uint8_t` 函数里：C 按 8 位截断，块侧补 `& 255`，那条漂移不再成立。
    expect(details.some((detail) => detail.includes('返回：uint8_t'))).toBe(false);
    const code = generate(result.state);
    expect(code).toContain('& crypto_to_uint32(255)');
  });

  it('正例：一元算符优先级 —— `~x >> 3` 与 `~(x >> 3)` 落成两种块结构', () => {
    const code = generate(cSourceToWorkspace(SAMPLE, { fileName: 'bitnot.c' }).state);
    // `~x >> 3`：先取反（掩码块），再对 32 位值做逻辑右移。
    expect(code).toMatch(/return crypto_to_uint32\(\(\(~crypto_to_uint32\(x\)\) & 0xFFFFFFFF\)\)\s*>>/);
    // `~(x >> 3)`：右移先落块，取反套在外面。
    expect(code).toMatch(/return \(~crypto_to_uint32\(\(crypto_to_uint32\(x\) >>.+\)\)\) & 0xFFFFFFFF/);
  });

  it('边界：`~` 的 32 位位型与 C 相同；int8_t 返回口按符号扩展后与 gcc 同值（C3.25）', () => {
    const source = [
      '#include <stdint.h>',
      'int32_t neg_not(int32_t x) {',
      '  return ~x;',
      '}',
      'int32_t is_neg(int32_t x) {',
      '  return ~x < 0;',
      '}',
      'int8_t narrow_signed(int8_t x) {',
      '  return ~x;',
      '}',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    const details = result.state.diagnostics.map((diag) => diag.detail ?? '');
    expect(details.filter((detail) => detail === NOT_DRIFT)).toHaveLength(3);
    // C3.25 起 int8_t 返回口改落「取低位 + 符号扩展」，那条 C3.9 截断漂移被认领。
    expect(details.some((detail) => detail.includes('返回：int8_t'))).toBe(false);
    // gcc 16.2.1：`-1 -6 1 -19`。前三个值是 int32_t 返回口，`~` 仍按 32 位无符号位型承接
    // （差异由 NOT_DRIFT 解释）；第四个经 int8_t 符号扩展后与 gcc 相同。
    const printed = runPython(generate(result.state), [
      'print(neg_not(0), neg_not(5), int(is_neg(0)), narrow_signed(0x12))',
    ].join(' '));
    expect(printed).toBe('4294967295 4294967290 0 -19');
  });

  it('阴性对照：操作数里有翻不出来的构造时整条丢弃，不落半截块', () => {
    const source = [
      '#include <stdint.h>',
      'void f(uint32_t *p) {',
      '  uint32_t t = ~*p;',
      '}',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    const types = typesOf(result.state);
    expect(types).not.toContain('bit_not32');
    const details = result.state.diagnostics.map((diag) => diag.detail ?? '');
    // 指针解引用在映射层被拒，整条赋值丢弃；没有 `bit_not32`，也没有变量 t。
    expect(details.some((detail) => detail.includes('不支持指针运算'))).toBe(true);
    expect(result.state.variables.map((variable) => variable.name)).not.toContain('t');
  });

  it('阴性对照：默认口径不动 —— `~` 仍是解析层的 `un` 节点，本片只加映射', () => {
    const plain = parseC(SAMPLE);
    // 解析层没有 bitwise-not 诊断（它一直是映射层的），默认口径的读数不变。
    expect(plain.diagnostics.some((diag) => diag.code === 'bitwise-not')).toBe(false);
    const kinds: string[] = [];
    const ops: string[] = [];
    const visit = (value: unknown): void => {
      if (!value || typeof value !== 'object') return;
      const record = value as Record<string, unknown>;
      if (typeof record.kind === 'string') kinds.push(record.kind);
      if (record.kind === 'un' && typeof record.op === 'string') ops.push(record.op);
      Object.values(record).forEach(visit);
    };
    visit(plain.functions);
    expect(kinds).not.toContain('bitnot');
    expect(ops.filter((op) => op === '~')).toHaveLength(8);
  });

  it('V1 归一：位取反的读数与工作区块逐项相等', () => {
    const parsed = parseC(SAMPLE, OPTS);
    const mapping = cToIr(parsed);
    const parity = compareParity(parsed, mapping, irToWorkspace(mapping.ir));
    const failed = parity.rows.filter((row) => !row.ok)
      .map((row) => `${row.construct}: c=${row.c} derived=${row.derived}`);
    expect(failed).toEqual([]);
    expect(parity.ok).toBe(true);
    // `~` 不是 C 侧的二元运算，`bit_not32` 也不进工作区的 binops 行；两侧同口径。
    expect(parsed.constructCounts.binaryOps).toBe(6);
    expect(parsed.constructCounts.binaryByOp).toEqual({ '&': 3, '|': 1, '>>': 2 });
  });
});
