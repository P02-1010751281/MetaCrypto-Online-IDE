// @vitest-environment jsdom
/**
 * C3.54 切片验收：`sizeof(结构体)` 按 C 的存储布局折成字节数。
 *
 * 缺口有两半：
 *   1. `sizeof(poly)`（结构体类型名）在映射层只记「宽度不可知」，整条表达式丢块；
 *   2. 更糟的是 `sizeof(变量)`：块模型里结构体是摊平的一条列表，旧路径按「摊平元素数 ×
 *      首字段宽度」折，`uint8_t a[3]; uint32_t b;` 摊平 4 个元素、C 的 sizeof 是 8——
 *      一个**静默算错**的数（C3.51 把 `sizeof(poly p)` 折 512 正好蒙对，掩盖了这一类）。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **逐值相同**：样本生成的 Python 与 `gcc -std=c11 -O1` 实编实跑同一串 `64 64 40 3`。
 *   2. **按 C 的布局算，不按摊平长度算**：字段按自身对齐补齐、结构体末尾按最大对齐取整；
 *      `mixed` 是 8（不是 4）、`sponge` 是 32（不是 28）、结构体数组乘外层长度。
 *   3. **V1 归一**：折成数字字面量发生在解析层，C 侧构造计数与工作区两侧同时看不到这次
 *      `sizeof` 调用，parity 全行相等。
 *   4. **不猜**：字段宽度读不出来（扩展精度 `long double`）、未知类型名各记一条诊断；默认口径（无
 *      `sizeofTypeNames`，即 C1 parity 基线）仍把 `sizeof(结构体)` 当语法错误。
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { pythonGenerator } from 'blockly/python';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/python';
import { parseC } from '@/services/ai-helper/reverse/c';
import { compareParity } from '@/services/ai-helper/reverse/c/parity';
import { cToIr } from '@/services/ai-helper/reverse/c/ir';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import { irToWorkspace } from '@/services/ai-helper/reverse/ast/blocks';
import type { SerializedWorkspace } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

const FIXTURE = resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c354/sizeof-struct');
const SAMPLE = readFileSync(resolve(FIXTURE, 'sample.c'), 'utf8');
const OUT = resolve(process.cwd(), '.gate-logs/c354');

/** 同一份样本经 `gcc -std=c11 -O1` 实编实跑（驱动在同目录 `driver.c`）的一行读数。 */
const GCC = '64 64 40 3';

/** 与工作区入口（`cSourceToWorkspace`）同一组选项。 */
const ENTRY_OPTIONS = {
  expandMacros: true,
  maskNarrowing: true,
  flattenMultiDim: true,
  ternaryExpr: true,
  flattenStructs: true,
  constArrayLengths: true,
  sizeofTypeNames: true,
} as const;

const PY_DRIVER = 'print(by_type(), by_var(), by_array(), fold_used())';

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

function runPython(code: string, driver: string): string {
  return execFileSync('python3', ['-c', `${code}\n${driver}\n`], { encoding: 'utf8' }).trim();
}

function diagnosticsOf(source: string): { reason: string; detail?: string; text: string }[] {
  return cSourceToWorkspace(source, { fileName: 'probe.c' }).state.diagnostics ?? [];
}

/** 表达式口折出的数字：把 `returns` 里出现的常量值按出现顺序取出来。 */
function foldedNumbers(source: string): string[] {
  const parsed = parseC(source, ENTRY_OPTIONS);
  const mapping = cToIr(parsed);
  const text = JSON.stringify(mapping.ir.procedures.map((proc) => proc.returns));
  return [...text.matchAll(/"value":"(\d+)"/g)].map((match) => match[1]);
}

describe('C3.54：sizeof(结构体) 按 C 的存储布局折叠', () => {
  it('正例：四份函数整份落块，生成代码读数与 gcc 逐项相等', () => {
    mkdirSync(OUT, { recursive: true });
    execFileSync('gcc', ['-std=c11', '-O1', '-o', resolve(OUT, 'sample'), resolve(FIXTURE, 'sample.c'),
      resolve(FIXTURE, 'driver.c')]);
    const gcc = execFileSync(resolve(OUT, 'sample'), { encoding: 'utf8' }).trim();
    expect(gcc).toBe(GCC);

    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    expect(result.error).toBeUndefined();
    expect(result.functions).toBe(4);
    const code = generate(result.state);
    expect(code).not.toMatch(/sizeof/);
    expect(runPython(code, PY_DRIVER)).toBe(GCC);
  });

  it('落盘：生成代码与驱动一起写出，便于人工复核', () => {
    mkdirSync(OUT, { recursive: true });
    const code = generate(cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' }).state);
    writeFileSync(resolve(OUT, 'generated.py'), `${code}\n${PY_DRIVER}\n`);
    expect(code.length).toBeGreaterThan(200);
  });

  it('V1 归一：解析层已折成字面量，构造计数两侧同口径，parity 全行相等', () => {
    const parsed = parseC(SAMPLE, ENTRY_OPTIONS);
    const mapping = cToIr(parsed);
    const parity = compareParity(parsed, mapping, irToWorkspace(mapping.ir));
    const failed = parity.rows.filter((row) => !row.ok)
      .map((row) => `${row.construct}: c=${row.c} derived=${row.derived}`);
    expect(failed).toEqual([]);
    // 结构体真相在解析层折掉：映射层不再需要 `sizeofFolds` 折算这些站点。
    expect(mapping.sizeofFolds).toBe(0);
  });

  it('布局口径：类型名、变量、结构体数组三种写法同值（8 / 32 / 8 / 16 / 24 / 16）', () => {
    expect(foldedNumbers('typedef struct { int16_t c[4]; } poly;\nint f(void) { return sizeof(poly); }'))
      .toEqual(['8']);
    // `s[3]` 24 + `pos` 4 = 28，末尾按 8 对齐取整成 32。
    expect(foldedNumbers('typedef struct { uint64_t s[3]; unsigned int pos; } sponge;\nint f(void) { return sizeof(sponge); }'))
      .toEqual(['32']);
    // 静默算错的那一类：摊平 4 个 `uint8_t` 元素（4），C 的 sizeof 是 8。
    expect(foldedNumbers('typedef struct { uint8_t a[3]; uint32_t b; } mixed;\nint f(void) { mixed m; return sizeof(m); }'))
      .toEqual(['8']);
    // 单字段结构体数组：外层长度乘内层布局。
    expect(foldedNumbers('typedef struct { int16_t c[4]; } poly;\ntypedef struct { poly v[2]; } pair_poly;\nint f(void) { return sizeof(pair_poly); }'))
      .toEqual(['16']);
    expect(foldedNumbers('typedef struct { int16_t c[4]; } poly;\nint f(void) { poly a[3]; return sizeof(a); }'))
      .toEqual(['24']);
    expect(foldedNumbers('typedef struct { uint8_t a[3]; uint32_t b; } mixed;\nint f(void) { mixed ms[2]; return sizeof(ms); }'))
      .toEqual(['16']);
  });

  it('阴性：扩展精度字段 / 未知类型名各记一条，不猜', () => {
    // C3.56 起 `float` / `double` 有布局宽度；扩展精度（`long double`）的宽度与对齐按平台
    // 而异（x86-64 16 / 16、ARM 上 16 / 8），仍不折。
    const extended = diagnosticsOf('typedef struct { long double f; } opaque;\nint f(void) { return (int)sizeof(opaque); }');
    expect(extended.map((diag) => diag.detail)).toContain(
      'sizeof(opaque) 的结构体布局读不出来（字段类型未知、嵌套过深或超出 32 位），不折',
    );
    const unknown = diagnosticsOf('int f(void) { return (int)sizeof(mystery); }');
    expect(unknown.some((diag) => (diag.detail ?? '').includes('sizeof(mystery) 的类型「mystery」没有登记字节宽度'))).toBe(true);
  });

  it('回归：默认口径（无 sizeofTypeNames，即 C1 parity 基线）仍把 sizeof(结构体) 当语法错误', () => {
    const plain = parseC('typedef struct { int16_t c[4]; } poly;\nint f(void) { return sizeof(poly); }');
    // 默认口径（解析层不登记结构体、不开 `sizeofTypeNames`）：`sizeof(poly)` 仍是普通调用，
    // 映射层维持 C3.51 那条「宽度不可知」——读数与改前逐字相同，没有静默折成数字。
    expect(plain.diagnostics.some((diag) => diag.kind === 'unsupported' && diag.code === 'parse-error')).toBe(false);
    const mapped = cToIr(plain);
    expect(mapped.sizeofFolds).toBe(0);
    expect(mapped.ir.diagnostics.some((diag) => diag.code === 'sizeof-type')).toBe(true);
  });
});
