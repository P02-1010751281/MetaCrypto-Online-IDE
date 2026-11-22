// @vitest-environment jsdom
/**
 * C3.58 切片验收：浮点字面量的全部写法与 `(float)` / `(double)` 转换各给一条能定位的诊断。
 *
 * 缺口（C3.57 遗留）：词法层把 `1e3` 切成 `1` + `e3`、把 `.5` 的 `.` 当成员访问、把 `1.5e-3` 的
 * 指数留成 `e`，`(float)` / `(double)` 又退回括号表达式——这些都落成「语法错误」或「不支持结构体
 * 成员访问」，指不到「浮点值不在子集」；一次转换还会连带整条语句丢掉。
 *
 * 判据：
 *   1. **整段原文一条诊断**：十进制、指数、前导小数点、后缀与十六进制浮点都按源码原文报
 *      `float-literal`，不再出现 `parse-error` / `member-access`。
 *   2. **转换指对原因**：`(float)` / `(double)` / `(long double)`（含限定符与 typedef 别名）报
 *      `float-cast`，操作数照常吃掉，一条转换不升级成语法错误。
 *   3. **不动既有口径**：整数字面量（十六进制、`u` 后缀）、结构体成员访问、`sizeof(float)`、
 *      整数转换 `(int)x` 的诊断逐字不变。
 *   4. **不静默改值**：浮点字面量不能按 `parseInt` 读成 1000 或 2；工作区里它留占位、诊断一条。
 */

import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { pythonGenerator } from 'blockly/python';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/python';
import { parseC } from '@/services/ai-helper/reverse/c';
import type { SerializedWorkspace } from '@/services/ai-helper/reverse/serialize';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';

setLocale(enMessages as unknown as Record<string, string>);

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

/** 一行里只有这个浮点字面量的函数体，方便逐写法断言。 */
function literalSource(text: string): string {
  return `int f(void) { return ${text}; }`;
}

describe('C3.58：浮点字面量整段切出、一条诊断', () => {
  const spellings = [
    '1e3', '1E3', '1e+3', '1e-3', '1.5e3', '1.5e-3', '1.5e-3f',
    '2.', '.5', '.5f', '0x1p3', '0x1.8p-2L', '1.5L',
  ];

  it.each(spellings)('`%s` 按原文报 float-literal，且没有连带诊断', (text) => {
    const diags = parseDiagnostics(literalSource(text));
    expect(diags).toHaveLength(1);
    expect(diags[0]).toMatchObject({ kind: 'unsupported', code: 'float-literal', line: 1 });
    expect(diags[0].message).toBe(`浮点字面量 ${text} 不在子集`);
  });

  it('多行各报各的，行号指向字面量所在行', () => {
    const diags = parseDiagnostics(
      'int f(void) {\n  double a = 1e3;\n  double b = .5;\n  return 0;\n}',
    );
    expect(diags.map((diag) => ({ code: diag.code, line: diag.line }))).toEqual([
      { code: 'float-value', line: 2 },
      { code: 'float-literal', line: 2 },
      { code: 'float-value', line: 3 },
      { code: 'float-literal', line: 3 },
    ]);
  });
});

describe('C3.58：浮点转换 `(float)` / `(double)` 指对原因', () => {
  it('`(float)1` 报 float-cast，操作数照常吃掉', () => {
    const diags = parseDiagnostics('int f(void) { return (float)1; }');
    expect(diags.map((diag) => diag.code)).toEqual(['float-cast']);
    expect(diags[0].message).toBe(
      '显式转换 (float) 的目标是浮点：块模型按 32 位整数承载，小数部分与舍入都没有对应',
    );
  });

  it('`(double)` 与 `(long double)` 同样认，变量声明照旧一条漂移', () => {
    const withVar = parseDiagnostics('int f(void) { double d; return (double)d; }');
    expect(withVar.map((diag) => diag.code)).toEqual(['float-value', 'float-cast']);

    const longDouble = parseDiagnostics('int f(void) { return (long double)1; }');
    expect(longDouble.map((diag) => diag.code)).toEqual(['float-cast']);
    expect(longDouble[0].message).toBe(
      '显式转换 (long double) 的目标是浮点：块模型按 32 位整数承载，小数部分与舍入都没有对应',
    );
  });

  it('限定符与 typedef 别名换成基础类型后同样认', () => {
    const qualified = parseDiagnostics('int f(void) { return (const float)1; }');
    expect(qualified.map((diag) => diag.code)).toEqual(['float-cast']);
    expect(qualified[0].message).toContain('显式转换 (float)');

    const alias = parseDiagnostics('typedef float real;\nint f(void) { return (real)1; }');
    expect(alias.map((diag) => diag.code)).toEqual(['float-cast']);
    expect(alias[0].message).toContain('显式转换 (float)');
  });
});

describe('C3.58：既有口径不动（阴性对照）', () => {
  it('整数字面量（十六进制、`u` 后缀）没有诊断', () => {
    expect(parseDiagnostics('int f(void) { return 0x1F; }')).toEqual([]);
    expect(parseDiagnostics('int f(void) { unsigned x = 10u; return x; }')).toEqual([]);
    // `077` 仍按原来的十进制口径读，本片不碰整数字面量。
    expect(parseDiagnostics('int f(void) { return 077; }')).toEqual([]);
  });

  it('`1e` 不是浮点字面量，仍是语法错误', () => {
    const diags = parseDiagnostics('int f(void) { return 1e; }');
    expect(diags.some((diag) => diag.code === 'float-literal')).toBe(false);
    expect(diags.some((diag) => diag.code === 'parse-error')).toBe(true);
  });

  it('结构体成员访问照旧报 member-access', () => {
    const diags = parseDiagnostics('int f(void) { int v; return v.zz; }');
    expect(diags.map((diag) => diag.code)).toEqual(['member-access']);
  });

  it('`sizeof(float)` 仍是编译期字节数，一条诊断都没有', () => {
    expect(parseDiagnostics('int f(void) { return sizeof(float); }')).toEqual([]);
    expect(parseDiagnostics('int f(void) { return sizeof(double); }')).toEqual([]);
  });

  it('`(int)x` 的截断漂移文案逐字不变', () => {
    const diags = parseDiagnostics('int f(void) { double d; return (int)d; }');
    expect(diags.map((diag) => diag.code)).toEqual(['float-value', 'narrow-cast']);
    expect(diags[1].message).toBe('显式转换 (int) 的截断语义在块模型里没有对应（按 32 位整数）');
  });
});

describe('C3.58：工作区里不静默改值', () => {
  it('`1e3` 留占位并报一条 unsupported，生成代码里没有 1000', () => {
    const result = cSourceToWorkspace('int f(void) { return 1e3; }', { fileName: 'probe.c' });
    expect(result.state.blocks.blocks).toHaveLength(1);
    expect(panelDiagnostics('int f(void) { return 1e3; }').map((diag) => diag.reason)).toEqual(['unsupported']);
    // 浮点字面量没有被读成整数：函数体只剩模板占位，没有 1000。
    expect(generate(result.state)).toContain('# TODO: implement f algorithm');
    expect(generate(result.state)).not.toContain('1000');
  });

  it('面板读数与解析层同源（`reason` 是 unsupported、`detail` 是同一句）', () => {
    const panel = panelDiagnostics('int f(void) { return (float)1; }');
    expect(panel).toHaveLength(1);
    expect(panel[0].reason).toBe('unsupported');
    expect(panel[0].detail).toBe(
      '显式转换 (float) 的目标是浮点：块模型按 32 位整数承载，小数部分与舍入都没有对应',
    );
  });
});
