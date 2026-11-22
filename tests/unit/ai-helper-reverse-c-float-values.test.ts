// @vitest-environment jsdom
/**
 * C3.57 切片验收：浮点值不在子集——声明出来的承载对象（变量 / 数组 / 形参 / 返回类型 /
 * 含浮点字段的结构体变量）逐条漂移，浮点字面量 `2.5` 不再被误诊成「结构体成员访问」。
 *
 * 缺口：C3.56 只把 `float` / `double` 的**字节宽度**登记进 `sizeof` 折叠与结构体布局，那是编译
 * 期的数。把浮点**值**本身接过来是另一件事：`float x;` 在块模型里按 32 位整数落块，修前一条
 * 诊断都没有——面板读起来像「已承接」，而小数、舍入、`NaN` / `±Inf` 全都没有对应。
 *
 * 判据：
 *   1. **逐条报**：局部/全局变量、数组、形参、返回类型各一条 `semantic-drift`，行号指向声明；
 *      含浮点字段的结构体变量按结构体报（`dmix2` 这种首字段不是浮点、靠后面的字段才含浮点的
 *      也要认出来）。
 *   2. **不误报**：`sizeof(float)`（编译期字节数）、只写 `typedef float real;`（不产生承载对
 *      象）、函数原型（外部 API 声明）、全是整数字段的结构体，一条都不该多。
 *   3. **只加诊断、不改映射**：同一段函数把声明类型从 `int` 换成 `float`，块数与生成代码逐字
 *      相同——这一片是补诊断，不是改落块。
 *   4. **字面量指对原因**：`2.5` 报 `float-literal`，不再出现 `member-access` 与随之而来的
 *      语法错误两条误导诊断。
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { pythonGenerator } from 'blockly/python';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/python';
import { parseC } from '@/services/ai-helper/reverse/c';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import type { SerializedWorkspace } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

const FIXTURE = resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c357/float-values');
const SAMPLE = readFileSync(resolve(FIXTURE, 'sample.c'), 'utf8');
const OUT = resolve(process.cwd(), '.gate-logs/c357');
/** `gcc -std=c11 -O1` 编样本 + 驱动实跑的读数（驱动只调整数函数 checksum(3, 4)）。 */
const GCC = '7';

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

/** 解析层诊断（带 code / kind / line）。 */
function parseDiagnostics(source: string): Array<{ kind: string; code: string; line: number; message: string }> {
  return parseC(source, ENTRY_OPTIONS as never).diagnostics;
}

/** 面板拿到的诊断（`cSourceToWorkspace` → `state.diagnostics`）。 */
function panelDiagnostics(source: string): Array<{ reason: string; detail?: string; text: string }> {
  return cSourceToWorkspace(source, { fileName: 'probe.c' }).state.diagnostics ?? [];
}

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

describe('C3.57：浮点声明逐条漂移', () => {
  it('局部标量 / 数组 / 全局变量各一条，行号指向声明', () => {
    const scalar = parseDiagnostics('int f(void) {\n  float x;\n  return 0;\n}');
    expect(scalar.map((diag) => ({ kind: diag.kind, code: diag.code, line: diag.line })))
      .toEqual([{ kind: 'semantic-drift', code: 'float-value', line: 2 }]);
    expect(scalar[0].message).toBe(
      '浮点变量 x（float）：C 里是 IEEE-754 浮点，块模型按 32 位整数承载；小数部分、浮点舍入与溢出行为都没有对应',
    );

    const array = parseDiagnostics('int f(void) {\n  double a[4];\n  return 0;\n}');
    expect(array[0].code).toBe('float-value');
    expect(array[0].message).toBe(
      '浮点数组 a（double）：C 里是 IEEE-754 浮点，块模型按 32 位整数承载；小数部分、浮点舍入与溢出行为都没有对应',
    );

    const global = parseDiagnostics('float g;\nint f(void) { return 0; }');
    expect(global.map((diag) => ({ code: diag.code, line: diag.line })))
      .toEqual([{ code: 'float-value', line: 1 }]);
  });

  it('形参与返回类型各一条（只对有函数体的定义报，原型不报）', () => {
    const param = parseDiagnostics('int g(float x) {\n  return 0;\n}');
    expect(param.map((diag) => ({ kind: diag.kind, code: diag.code, line: diag.line })))
      .toEqual([{ kind: 'semantic-drift', code: 'float-param', line: 1 }]);
    expect(param[0].message).toBe(
      '浮点形参 x（float）：C 里是 IEEE-754 浮点，块模型按 32 位整数承载；小数部分、浮点舍入与溢出行为都没有对应',
    );

    const ret = parseDiagnostics('double h(void) {\n  return 0;\n}');
    expect(ret.map((diag) => ({ code: diag.code, line: diag.line })))
      .toEqual([{ code: 'float-return', line: 1 }]);
    expect(ret[0].message).toBe(
      '函数 h 的浮点返回类型（double）：C 里是 IEEE-754 浮点，块模型按 32 位整数承载；小数部分、浮点舍入与溢出行为都没有对应',
    );

    // 原型是外部 API 的声明：调用点没有定义会按「未定义过程」诊断，浮点值没机会跨过块边界。
    expect(parseDiagnostics('float ext(float x);\nint f(void) { return 0; }')).toEqual([]);
  });

  it('typedef 别名换成基础类型后照样认（`real` → `float`）', () => {
    const diags = parseDiagnostics('typedef float real;\nint m(real r) {\n  return 0;\n}');
    expect(diags).toHaveLength(1);
    expect(diags[0].code).toBe('float-param');
    expect(diags[0].message).toContain('浮点形参 r（float）');
  });

  it('含浮点字段的结构体变量按结构体报（首字段不是浮点也要认，嵌套能展开）', () => {
    const lateField = parseDiagnostics(
      'typedef struct { uint8_t c; double d; } dmix2;\nint f(void) {\n  dmix2 m;\n  return 0;\n}',
    );
    const floatDiags = lateField.filter((diag) => diag.code === 'float-value');
    expect(floatDiags).toHaveLength(1);
    expect(floatDiags[0].line).toBe(3);
    expect(floatDiags[0].message).toBe(
      '变量 m 的结构体 dmix2 含浮点字段：C 里是 IEEE-754 浮点，块模型按 32 位整数列表承载；浮点字段的小数部分与舍入都没有对应',
    );

    const nested = parseDiagnostics(
      'typedef struct { float f; } inner;\ntypedef struct { inner i[2]; } outer;\nint f(void) {\n  outer o;\n  return 0;\n}',
    );
    expect(nested.filter((diag) => diag.code === 'float-value')).toHaveLength(1);
  });
});

describe('C3.57：阴性（差一点就不报）', () => {
  it('sizeof(float) / 只写 typedef / 全整数字段的结构体都不报', () => {
    // `sizeof(float)` 是编译期字节数，C3.56 已折成 4：这不是浮点值。
    expect(parseDiagnostics('int f(void) { return sizeof(float); }')).toEqual([]);
    // `typedef float real;` 不产生承载对象。
    expect(parseDiagnostics('typedef float real;\nint f(void) { return 0; }')).toEqual([]);
    // 全整数字段的结构体：结构体本身没问题，未初始化那是另一条。
    const ints = parseDiagnostics(
      'typedef struct { uint8_t c[3]; uint32_t w; } blob;\nint f(void) { blob b; return 0; }',
    );
    expect(ints.filter((diag) => diag.code === 'float-value')).toEqual([]);
  });

  it('默认口径（无入口选项）也报：这是解析层的声明判据，不靠开关', () => {
    const plain = parseC('int f(void) { float x; return 0; }');
    expect(plain.diagnostics.map((diag) => diag.code)).toContain('float-value');
  });
});

describe('C3.57：只加诊断，不改映射', () => {
  it('同一段函数把 int 换成 float，块数与生成代码逐字相同', () => {
    const asInt = cSourceToWorkspace('int f(void) { int x; x = 3; return x; }', { fileName: 'probe.c' });
    const asFloat = cSourceToWorkspace('int f(void) { float x; x = 3; return x; }', { fileName: 'probe.c' });

    expect(asFloat.state.blocks.blocks.length).toBe(asInt.state.blocks.blocks.length);
    expect(generate(asFloat.state)).toBe(generate(asInt.state));
    // 差别只有那一条漂移（面板文案与解析层同源）。
    const extra = (asFloat.state.diagnostics ?? []).filter((diag) => diag.detail?.startsWith('浮点变量 x'));
    expect(extra).toHaveLength(1);
  });
});

describe('C3.57：浮点字面量指对原因', () => {
  it('`2.5` 报 float-literal，不再出现 member-access 与语法错误', () => {
    const diags = parseDiagnostics('int f(void) { return 2.5; }');
    expect(diags.map((diag) => diag.code)).toEqual(['float-literal']);
    expect(diags[0].message).toBe('浮点字面量 2.5 不在子集');

    // 带声明的完整形态：一条声明漂移 + 一条字面量，两条都指对原因。
    const withDecl = parseDiagnostics('int f(void) { float x = 2.5; return 0; }');
    expect(withDecl.map((diag) => diag.code)).toEqual(['float-value', 'float-literal']);
    expect(withDecl.some((diag) => diag.code === 'member-access')).toBe(false);
    expect(withDecl.some((diag) => diag.code === 'parse-error')).toBe(false);

    // 带后缀与省略小数部分的写法同样只报一条（`1.5f` 的后缀 `f` 不能被留成语法错误）。
    // C3.58 起词法层整段切出浮点写法，文案带完整原文（`1.5f` 而不是 `1.5`）。
    expect(parseDiagnostics('int f(void) { return 1.5f; }').map((diag) => `${diag.code}: ${diag.message}`))
      .toEqual(['float-literal: 浮点字面量 1.5f 不在子集']);
    expect(parseDiagnostics('int f(void) { return 2.; }').map((diag) => `${diag.code}: ${diag.message}`))
      .toEqual(['float-literal: 浮点字面量 2. 不在子集']);
  });

  it('面板读数与解析层同源（`reason` 是漂移、`detail` 是同一句）', () => {
    const panel = panelDiagnostics('int g(float x) { return 0; }');
    const floatDiag = panel.find((diag) => diag.detail?.startsWith('浮点形参 x'));
    expect(floatDiag?.reason).toBe('semantic-drift');
    expect(floatDiag?.detail).toBe(
      '浮点形参 x（float）：C 里是 IEEE-754 浮点，块模型按 32 位整数承载；小数部分、浮点舍入与溢出行为都没有对应',
    );
  });
});

describe('C3.57：样本面读数（gcc 差分只覆盖整数函数）', () => {
  it('面板诊断逐条、块数、生成代码实跑与 gcc 同读数', () => {
    const ws = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    expect(ws.error).toBeUndefined();
    expect(ws.state.blocks.blocks).toHaveLength(3);
    expect((ws.state.diagnostics ?? []).map((diag) => `${diag.reason}｜${diag.detail ?? ''}`)).toEqual([
      'unsupported｜预处理行未展开：#include <stdint.h>',
      'semantic-drift｜浮点变量 unused_f（float）：C 里是 IEEE-754 浮点，块模型按 32 位整数承载；小数部分、浮点舍入与溢出行为都没有对应',
      'semantic-drift｜浮点变量 unused_d（double）：C 里是 IEEE-754 浮点，块模型按 32 位整数承载；小数部分、浮点舍入与溢出行为都没有对应',
      'semantic-drift｜变量 z 的结构体 complex_f 含浮点字段：C 里是 IEEE-754 浮点，块模型按 32 位整数列表承载；浮点字段的小数部分与舍入都没有对应',
      'semantic-drift｜浮点形参 step（float）：C 里是 IEEE-754 浮点，块模型按 32 位整数承载；小数部分、浮点舍入与溢出行为都没有对应',
      'semantic-drift｜函数 gain 的浮点返回类型（double）：C 里是 IEEE-754 浮点，块模型按 32 位整数承载；小数部分、浮点舍入与溢出行为都没有对应',
      'unsupported｜浮点字面量 2.5 不在子集',
      'semantic-drift｜局部数组 z[2] 在 C 里未初始化，块模型按全 0 初值生成',
    ]);

    const code = generate(ws.state);
    // 纯整数函数逐值相同；浮点承载对象不落浮点块。
    expect(code).toContain('z = [0, 0]');
    expect(code).toContain('s = a + b');
    expect(code).toContain('def checksum(a: int, b: int):');
    expect(code).toContain('def scaled() -> None:');
    expect(code).toContain('# TODO: implement scaled algorithm');
    expect(code).not.toContain('2.5');
    expect(code).not.toContain('float(');

    mkdirSync(OUT, { recursive: true });
    writeFileSync(resolve(OUT, 'generated.py'), `${code}\nprint(checksum(3, 4))\n`);
    const output = execFileSync('python3', [resolve(OUT, 'generated.py')], { encoding: 'utf8' }).trim();
    expect(output).toBe(GCC);
  });
});
