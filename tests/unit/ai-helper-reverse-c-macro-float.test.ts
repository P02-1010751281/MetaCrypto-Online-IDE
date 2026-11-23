// @vitest-environment jsdom
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { pythonGenerator } from 'blockly/python';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import '@/blocks';
import '@/generators/python';
import { parseC } from '@/services/ai-helper/reverse/c';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import { expandFunctionMacros } from '@/services/ai-helper/reverse/c/macros';
import { preprocessConditionals } from '@/services/ai-helper/reverse/c/preprocess';

setLocale(enMessages as unknown as Record<string, string>);
const options = { expandMacros: true } as const;
const source = (body: string) => `#define R ${body}\nint f(void) { return R; }`;
const direct = (body: string) => `int f(void) { return ${body}; }`;

function expanded(input: string): string {
  const pre = preprocessConditionals(input);
  return expandFunctionMacros(pre.text, pre.macros).text;
}

describe('C3.59 对象式宏浮点判据', () => {
  it('整数宏无诊断，浮点宏与直接字面量同一文案', () => {
    expect(parseC('#define N 5\nint f(void) { return N; }', options).diagnostics).toEqual([]);
    const macro = parseC(source('2.5'), options).diagnostics;
    const directDiag = parseC(direct('2.5'), options).diagnostics;
    expect(macro).toHaveLength(1);
    expect(macro[0]).toMatchObject({ code: 'float-literal', kind: 'unsupported', line: 2 });
    expect(macro[0].message).toBe(directDiag[0].message);
    expect(macro[0].message).toBe('浮点字面量 2.5 不在子集');
    const panel = cSourceToWorkspace(source('2.5'), { fileName: 'probe.c' }).state.diagnostics ?? [];
    expect(panel).toHaveLength(1);
    expect(panel[0]).toMatchObject({ reason: macro[0].kind, detail: macro[0].message });
  });
  it.each(['.5', '1e3', '0x1p3'])('单 token %s 原样报告', (literal) => {
    expect(parseC(source(literal), options).diagnostics[0]).toMatchObject({
      code: 'float-literal', message: `浮点字面量 ${literal} 不在子集`,
    });
  });
  it.each(['2.5 + 1', '(2.5)', '- 2.5', '1e', '2.5 xyz'])('不改变宏体 %s', (body) => {
    expect(expanded(source(body))).toContain('return R;');
  });
  it('函数式宏仍按既有语义展开', () => {
    expect(expanded('#define F(x) ((x) + 1)\nint f(void) { return F(3); }')).toContain('return ((3) + 1);');
  });
  it('样本经面板载入生成 Python，与 gcc 驱动一致', () => {
    const input = readFileSync('tests/fixtures/ai-helper-reverse-c/c359/sample.c', 'utf8');
    const result = cSourceToWorkspace(input, { fileName: 'sample.c' });
    expect(result.state.diagnostics?.some((d) => d.detail === '浮点字面量 2.5 不在子集')).toBe(true);
    const ws = new Blockly.Workspace();
    try {
      Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks: result.state.blocks.blocks }, variables: result.state.variables } as never, ws);
      const code = pythonGenerator.workspaceToCode(ws);
      expect(execFileSync('python3', ['-c', `${code}\nprint(plain(3, 4))`], { encoding: 'utf8' }).trim()).toBe('7');
    } finally { ws.dispose(); }
  });
});

describe('C3.60 带符号与后缀的浮点宏体', () => {
  // 第二列是 `floatLiteralMessage` 里的原文：C 里 `-2.5` 的符号是一元运算符，常量原文是 `2.5`。
  it.each([
    ['-2.5', '2.5'],
    ['+2.5', '2.5'],
    ['2.5f', '2.5f'],
    ['2.5L', '2.5L'],
    ['1e3', '1e3'],
    ['-1.5e-3f', '1.5e-3f'],
    ['.5F', '.5F'],
    ['-0x1p3', '0x1p3'],
  ])('宏体 %s 按原文替换，文案与直接书写同源', (body, spelling) => {
    expect(expanded(source(body))).toContain(`return ${body};`);
    const macro = parseC(source(body), options).diagnostics;
    const directDiag = parseC(direct(body), options).diagnostics;
    expect(macro).toHaveLength(1);
    expect(directDiag).toHaveLength(1);
    expect(macro[0]).toMatchObject({ code: 'float-literal', kind: 'unsupported', line: 2 });
    expect(macro[0].message).toBe(directDiag[0].message);
    expect(macro[0].message).toBe(`浮点字面量 ${spelling} 不在子集`);
  });

  it('带符号宏体在面板上 reason / detail 与解析层同源', () => {
    const diagnostics = cSourceToWorkspace(source('-2.5'), { fileName: 'probe.c' }).state.diagnostics ?? [];
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0]).toMatchObject({ reason: 'unsupported', detail: '浮点字面量 2.5 不在子集' });
  });

  it('整数宏行为不变，大整数仍原样带入', () => {
    expect(parseC('#define N 5\nint f(void) { return N; }', options).diagnostics).toEqual([]);
    const big = '#define BIG 123456789012345\nint f(void) { return BIG; }';
    expect(expanded(big)).toContain('return 123456789012345;');
    expect(parseC(big, options).diagnostics).toEqual([]);
  });

  it('函数式宏体是浮点常量时仍按调用点展开，定义处零诊断', () => {
    const input = '#define FN(x) 2.5\nint f(void) { return FN(1); }';
    expect(expanded(input)).toContain('return 2.5;');
    expect(parseC('#define FN(x) 2.5\n', options).diagnostics).toEqual([]);
    expect(parseC(input, options).diagnostics).toMatchObject([
      { code: 'float-literal', message: '浮点字面量 2.5 不在子集', line: 2 },
    ]);
  });

  it('未受影响的整数函数与 gcc 同值（只比较 plain）', () => {
    const input = readFileSync('tests/fixtures/ai-helper-reverse-c/c360/sample.c', 'utf8');
    const result = cSourceToWorkspace(input, { fileName: 'sample.c' });
    const details = (result.state.diagnostics ?? []).map((d) => d.detail);
    for (const spelling of ['2.5', '2.5f', '1e3']) {
      expect(details).toContain(`浮点字面量 ${spelling} 不在子集`);
    }
    expect(details.filter((d) => d === '浮点字面量 2.5 不在子集')).toHaveLength(2);
    const ws = new Blockly.Workspace();
    try {
      Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks: result.state.blocks.blocks }, variables: result.state.variables } as never, ws);
      const code = pythonGenerator.workspaceToCode(ws);
      expect(code).not.toContain('2.5');
      expect(execFileSync('python3', ['-c', `${code}\nprint(plain(3, 4))`], { encoding: 'utf8' }).trim()).toBe('7');
    } finally { ws.dispose(); }
  });
});
