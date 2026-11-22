// @vitest-environment jsdom
/**
 * C3.25 切片验收：C 的**有符号窄化**（`(int8_t)` / `(short)` / `(char)` / `int8_t t = …`）
 * →「取低位 + 符号扩展」三步落块。
 *
 * 判据：
 *   1. **值语义逐值相同**：gcc 对越界值的实现是「取低 n 位、再按第 n 位符号扩展」；
 *      块模型里写成 `((x & 掩码) ^ 符号位) - 符号位`，三个运算都是既有 32 位块，
 *      负值与越界值逐值对上 gcc。
 *   2. **不猜**：32 位类型（不改变位宽）仍透明传递并保留解析层漂移；掩码只和「声明宽度
 *      比 32 位窄」的类型有关。`_Bool` / `bool` 的 0/1 归一由 C3.26 单独承接（与窄化不同：
 *      不是取低位，是「与 0 比较」），本片只钉住它不再走窄化路径。
 *   3. **证据认领**：解析层那句「截断语义在块模型里没有对应」只在**这一行真落了块**时被
 *      入口层过滤；语句因别的构造整条丢弃时漂移留着。
 *   4. **既有路径不变**：`(uint8_t)` / `(uint16_t)` 的生成行逐字节不变。
 */

import { execFileSync } from 'node:child_process';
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

/** `tests/fixtures/ai-helper-reverse-c/c325/sample.c`：自撰样本，覆盖显式 / 隐式 / 64 位源三种入口 + 一个无符号对照。 */
const SAMPLE = [
  '#include <stdint.h>',
  '',
  'int s8(int a) { return (int8_t)a; }',
  'int s16(int a) { return (int16_t)a; }',
  'int sc(int a) { return (char)a; }',
  'int8_t d8(int a) { int8_t t = a + 1; return t; }',
  'int8_t r8(int a) { return a + 1; }',
  'int8_t c8(int8_t t) { t += 1; return t; }',
  'int8_t w8(int64_t a) { return (int8_t)a; }',
  'uint16_t u16(int a) { return (uint16_t)a; }',
].join('\n');

/** gcc 16.2.1 实编实跑（`.gate-logs/c325/sample`）：`-56 4464 -56 -55 -55 -128 -128 4464`。 */
const GCC = '-56 4464 -56 -55 -55 -128 -128 4464';

const DRIVER = [
  'print(s8(200), s16(70000), sc(200), d8(200), r8(200), c8(127), w8(0x100000080), u16(70000))',
].join('\n');

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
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

/** 单函数体的生成代码（从 `def <name>` 到下一个顶层 `def` 之前）。 */
function bodyOf(code: string, name: string): string {
  const start = code.indexOf(`def ${name}(`);
  expect(start, `生成代码里没有 ${name}`).toBeGreaterThanOrEqual(0);
  const next = code.indexOf('\ndef ', start + 1);
  return (next === -1 ? code.slice(start) : code.slice(start, next)).trim();
}

interface Shape {
  ands: string[];
  xors: string[];
  minus: string[];
}

/** 工作区里 `& 常量` / `^ 常量` / `− 常量` 的常量序列（按出现顺序）。 */
function shapeOf(state: { blocks: { blocks: SerializedBlock[] } }): Shape {
  const shape: Shape = { ands: [], xors: [], minus: [] };
  walk(state.blocks.blocks, (block) => {
    const fields = (block.fields ?? {}) as { OP?: string };
    const right = (block.inputs as { B?: { block: SerializedBlock } } | undefined)?.B?.block;
    const value = (right?.fields as { NUM?: string } | undefined)?.NUM;
    if (right?.type !== 'math_number' || value == null) return;
    if (block.type === 'bit_operation' && fields.OP === 'AND') shape.ands.push(String(value));
    if (block.type === 'bit_operation' && fields.OP === 'XOR') shape.xors.push(String(value));
    if (block.type === 'math_arithmetic' && fields.OP === 'MINUS') shape.minus.push(String(value));
  });
  return shape;
}

function detailsOf(state: { diagnostics?: Array<{ detail?: string }> }): string {
  return (state.diagnostics ?? []).map((diag) => diag.detail ?? '').join('\n');
}

describe('C3.25：有符号窄化 → 取低位 + 符号扩展', () => {
  const { state } = cSourceToWorkspace(SAMPLE);
  const code = generate(state);
  const shape = shapeOf(state);

  it('值逐值相同：gcc 16.2.1 的八项读数与生成代码相同', () => {
    expect(runPython(code)).toBe(GCC);
  });

  it('落块形状：每处有符号窄化都是 `& 掩码 → ^ 符号位 → − 符号位`', () => {
    // 8 位：s8 / sc 显式 + d8 / r8 / c8 / w8 隐式 = 六处；16 位：s16 显式一处；u16 无符号一枚。
    expect(shape.ands).toEqual(['255', '65535', '255', '255', '255', '255', '255', '65535']);
    expect(shape.xors).toEqual(['128', '32768', '128', '128', '128', '128', '128']);
    expect(shape.minus).toEqual(['128', '32768', '128', '128', '128', '128', '128']);
    // 每一处符号扩展的生成片段都是同一形状（括号层数由生成器决定，按三段分别断言）。
    for (const fragment of ['& crypto_to_uint32(255)', '^ crypto_to_uint32(128)', '- 128']) {
      expect(bodyOf(code, 's8')).toContain(fragment);
    }
    for (const fragment of ['& crypto_to_uint32(65535)', '^ crypto_to_uint32(32768)', '- 32768']) {
      expect(bodyOf(code, 's16')).toContain(fragment);
    }
    // 无符号对照不受影响：只有一枚 `& 65535`，没有 `^` / `−`。
    expect(bodyOf(code, 'u16')).toContain('& crypto_to_uint32(65535)');
    expect(bodyOf(code, 'u16')).not.toContain('^');
  });

  it('漂移认领：已落块的有符号窄化不再显示；64 位源的截断另有一条口径说明', () => {
    const detail = detailsOf(state);
    for (const type of ['int8_t', 'int16_t', 'char']) {
      expect(detail).not.toContain(`显式转换 (${type}) 的截断语义`);
    }
    for (const site of ['声明初始化：int8_t', '返回：int8_t', '复合赋值：int8_t']) {
      expect(detail).not.toContain(site);
    }
    // `(int8_t)` 作用在 `int64_t` 上：先按既有口径截到 32 位（C 对越界转换 implementation-defined）。
    expect(detail).toContain('64 位值（int64_t');
  });

  it('阴性对照：32 位类型仍透明；`_Bool` 归一对齐 gcc（C3.26）', () => {
    const source = [
      'int g(int a) { return (int)a; }',
      'int b(int a) { return (_Bool)a; }',
      'int c(bool a) { return (bool)a; }',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    const shape32 = shapeOf(result.state);
    // 32 位类型不改变位宽：既不落掩码、也不落符号扩展。
    expect(shape32.ands).toEqual([]);
    expect(shape32.xors).toEqual([]);
    const detail = detailsOf(result.state);
    // `(int)` 仍是真漂移（只改位宽口径）；`(_Bool)` / `(bool)` 已落 0/1 条件块，漂移被认领。
    expect(detail).toContain('显式转换 (int) 的截断语义');
    expect(detail).not.toContain('显式转换 (bool) 的截断语义');
    // gcc：`(int)5 = 5`、`(_Bool)5 = 1`、`(bool)5 = 1`。
    expect(runPython(generate(result.state), 'print(g(5), b(5), c(5))')).toBe('5 1 1');
  });

  it('既有路径逐字节不变：`(uint8_t)` 仍只有一枚 `& 255`', () => {
    const result = cSourceToWorkspace('uint8_t f(uint8_t x) { return (uint8_t)(x + 1); }');
    const generated = generate(result.state);
    expect(shapeOf(result.state).ands).toEqual(['255']);
    expect(shapeOf(result.state).xors).toEqual([]);
    expect(bodyOf(generated, 'f')).toContain('& crypto_to_uint32(255)');
    expect(bodyOf(generated, 'f')).not.toContain('^');
  });

  it('V1：三步合成运算计入 synthBinops，结构计数逐项相等', () => {
    const parsed = parseC(SAMPLE, { maskNarrowing: true, expandMacros: true, flattenMultiDim: true, ternaryExpr: true });
    const mapping = cToIr(parsed);
    const parityState = irToWorkspace(mapping.ir);
    const report = compareParity(parsed, mapping, parityState);
    const bad = report.rows.filter((row) => !row.ok).map((row) => `${row.construct}: ${row.c}≠${row.derived}`);
    expect(bad).toEqual([]);
    // 六处 8 位 + 一处 16 位 = 七处符号扩展；各合成 `&` / `^` / `-` 三次。
    expect(mapping.synthBinops['&']).toBe(8); // 7 处符号扩展 + 1 处无符号掩码（u16）
    expect(mapping.synthBinops['^']).toBe(7);
    expect(mapping.synthBinops['-']).toBe(7);
  });

  it('序列化往返后生成代码不变', () => {
    const reloaded = JSON.parse(JSON.stringify(state)) as typeof state;
    expect(generate(reloaded)).toBe(code);
  });
});
