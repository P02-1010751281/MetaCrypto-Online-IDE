// @vitest-environment jsdom
/**
 * C3.56 切片验收：`sizeof` 的浮点宽度（`float` 4 / `double` 8）与含浮点字段的结构体布局。
 *
 * 缺口：C3.51 / C3.54 的宽度表只登记整数族，`sizeof(float)` / `sizeof(double)` 与「字段是浮点」
 * 的结构体一律记「宽度不可知」并整条丢块。真实参考实现里这两种写法都很常见——`uint8_t buf[
 * sizeof(float)]`、`sizeof(struct with float)`——而且它们的宽度在常见 ABI 上是确定的（IEEE-754
 * 单/双精度，ILP32 / LP64 / LLP64 相同），不折只是在重复一个已知常量。
 *
 * 判据：
 *   1. **逐值相同**：样本生成的 Python 与 `gcc -std=c11 -O1` 实编实跑同一串 `52 52 24 5`。
 *   2. **宽度只服务 `sizeof` 布局**：`float` 4、`double` 8 进的是字节宽度表（`sizeof` 折叠与
 *      结构体布局两处共用），C 线仍不承接浮点值——`(float)` / `(double)` 转换照旧诊断。
 *   3. **按 C 的布局算**：`float f` + `uint8_t c[3]` 是 8（末尾按 4 取整），`uint8_t c; double d`
 *      是 16（`d` 对齐到 8）——不是摊平元素数，也不是「字段数和」。
 *   4. **不猜**：`long double`（宽度与对齐按平台而异）、指针类型、未登记的类型名仍逐条诊断；
 *      默认口径（无 `sizeofTypeNames`，即 C1 parity 基线）下多词写法仍是语法错误。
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

const FIXTURE = resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c356/sizeof-float');
const SAMPLE = readFileSync(resolve(FIXTURE, 'sample.c'), 'utf8');
const OUT = resolve(process.cwd(), '.gate-logs/c356');

/** 同一份样本经 `gcc -std=c11 -O1` 实编实跑（驱动在同目录 `driver.c`）的一行读数。 */
const GCC = '52 52 24 5';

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

const PY_DRIVER = 'print(by_type(), by_var(), by_scalar(), fold_used())';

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

describe('C3.56：sizeof 的浮点宽度与含浮点字段的结构体布局', () => {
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
    // 结构体站点在解析层就折掉；标量类型名的站点（`by_scalar` 4 处 + `fold_used` 1 处）在
    // 映射层折，`calls` 行按这 5 处折算后与工作区读数相等。
    expect(mapping.sizeofFolds).toBe(5);
  });

  it('宽度口径：float 4 / double 8 / 带限定符 / typedef 别名同值', () => {
    expect(foldedNumbers('int f(void) { return sizeof(float); }')).toEqual(['4']);
    expect(foldedNumbers('int f(void) { return sizeof(double); }')).toEqual(['8']);
    expect(foldedNumbers('int f(void) { return sizeof(const double); }')).toEqual(['8']);
    // 两处类型名各自折成字面量（`unsigned int` 4 + `float` 4），加法由块承接、不再常量折叠。
    expect(foldedNumbers('int f(void) { return sizeof(unsigned int) + sizeof(float); }')).toEqual(['4', '4']);
    expect(foldedNumbers('typedef float real;\nint f(void) { return sizeof(real); }')).toEqual(['4']);
    // 浮点数组：元素数 × 元素宽度（C 里 float 是 4 字节，不是「一个元素一个字节」）。
    expect(foldedNumbers('int f(void) { float a[3]; return sizeof(a); }')).toEqual(['12']);
  });

  it('布局口径：浮点字段按自身宽度与对齐补齐（8 / 16 / 16 / 12）', () => {
    // 4 + 3 = 7，末尾按 float 的 4 对齐取整 → 8。
    expect(foldedNumbers('typedef struct { float f; uint8_t c[3]; } fmix;\nint f(void) { return sizeof(fmix); }'))
      .toEqual(['8']);
    // 8 + 1 = 9，末尾按 double 的 8 对齐取整 → 16。
    expect(foldedNumbers('typedef struct { double d; uint8_t c; } dmix;\nint f(void) { return sizeof(dmix); }'))
      .toEqual(['16']);
    // 先 1 字节，`d` 对齐到 8 → 8 + 8 = 16（与上一种差在字段顺序）。
    expect(foldedNumbers('typedef struct { uint8_t c; double d; } dmix2;\nint f(void) { return sizeof(dmix2); }'))
      .toEqual(['16']);
    // 浮点数组字段：3 × 4 = 12。
    expect(foldedNumbers('typedef struct { float f[3]; } farr;\nint f(void) { return sizeof(farr); }'))
      .toEqual(['12']);
    // 结构体数组：外层长度乘内层布局。
    expect(foldedNumbers('typedef struct { float f; uint8_t c[3]; } fmix;\nint f(void) { fmix a[2]; return sizeof(a); }'))
      .toEqual(['16']);
  });

  it('阴性：扩展精度 / 指针类型 / 未登记类型名各记一条，不猜', () => {
    const longDouble = diagnosticsOf('int f(void) { return (int)sizeof(long double); }');
    expect(longDouble.map((diag) => diag.detail)).toContain(
      'sizeof(long double) 的类型「long double」没有登记字节宽度（void / 指针 / long double / 未登记的类型名），不猜',
    );
    const longDoubleField = diagnosticsOf('typedef struct { long double f; } opaque;\nint f(void) { return (int)sizeof(opaque); }');
    expect(longDoubleField.map((diag) => diag.detail)).toContain(
      'sizeof(opaque) 的结构体布局读不出来（字段类型未知、嵌套过深或超出 32 位），不折',
    );
    const unknown = diagnosticsOf('int f(void) { return (int)sizeof(mystery); }');
    expect(unknown.some((diag) => (diag.detail ?? '').includes('sizeof(mystery) 的类型「mystery」没有登记字节宽度'))).toBe(true);
    // 指针类型：扫到 `*` 就停，回到语法错误路径，不按元素宽度编造 8。
    const pointer = parseC('int f(void) { return (int)sizeof(unsigned int *); }', ENTRY_OPTIONS);
    expect(cToIr(pointer).sizeofFolds).toBe(0);
    expect(pointer.diagnostics.some((diag) => diag.code === 'parse-error')).toBe(true);
  });

  it('回归：默认口径（无 sizeofTypeNames）下多词写法仍是语法错误，单 token 浮点照旧可折', () => {
    const plainMultiWord = parseC('int f(void) { return (int)sizeof(unsigned int); }');
    expect(plainMultiWord.diagnostics.some((diag) => diag.code === 'parse-error')).toBe(true);
    // `sizeof(float)` 与 `sizeof(uint8_t)` 同一条 ident 路径（C3.51 的口径），默认下也折。
    const plainFloat = cToIr(parseC('int f(void) { return (int)sizeof(float); }'));
    expect(plainFloat.sizeofFolds).toBe(1);
  });
});
