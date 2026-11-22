// @vitest-environment jsdom
/**
 * C3.40 切片验收：值位置的对象式表达式宏按整数常量求值后折成数字。
 *
 * 缺口：C3.2 起对象式宏只替换**单个整数字面量**（`#define Nk 4`），表达式宏体保留原名。
 * C3.39 让**长度位置**认表达式（`uint8_t buf[BUFLEN]` → 6），但同一份源码里
 * `for (i = 0; i < BUFLEN; i++)` 生成 `range(0, BUFLEN)`——`BUFLEN` 不是变量，
 * 生成的 Python 一跑就 `TypeError: 'NoneType' object cannot be interpreted as an integer`。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **逐值相同**：样本三份函数生成的 Python 在 `python3` 里的读数与 gcc 16.2.1 实编实跑
 *      逐项相等（`75 -793 15`）。
 *   2. **换的是数字不是原文**：`range(0, 6)`、`x + 16`、`+ -1044`、`+ 3` 全是求值后的数字，
 *      生成代码里没有宏名残留——原文替换要由这一层背优先级与括号，数字没有这个问题。
 *   3. **长度位置与值位置共用同一份守卫**：`table[BUFLEN]` 折成 6，与 C3.39 逐字节一致。
 *   4. **阴性不猜 0**：宏体引用变量 / 成环 / 除零 / 函数式宏名当值用，四类都保留原名
 *      （`#if` 把未定义标识符当 0，值位置不能照搬，否则 `i < LEN_VAR` 静默变死循环）；
 *      长度位置则记 `nonliteral-array-size` 并回落 `bytes`，不猜一个长度。
 *   5. **默认口径不动**：`parseC` 默认（`expandMacros` 关闭）不展开，`BUFLEN` 仍是标识符，
 *      C1 parity 的六份样本读数不变。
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
import { parseC } from '@/services/ai-helper/reverse/c';
import { expandFunctionMacros } from '@/services/ai-helper/reverse/c/macros';
import { preprocessConditionals } from '@/services/ai-helper/reverse/c/preprocess';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import type { SerializedWorkspace } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

/** `tests/fixtures/ai-helper-reverse-c/c340/macro-value/sample.c`：四类表达式宏在值位置。 */
const SAMPLE = readFileSync(
  resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c340/macro-value/sample.c'),
  'utf8',
);

/** 同一份样本经 gcc 16.2.1 实编实跑（`driver.c`）的一行读数。 */
const GCC = '75 -793 15';

const PY_DRIVER = `
out = [fill(10), mix(1000), read_last()]
print(' '.join(str(value) for value in out))
`;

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

/** 某个全局量/局部量的列表字面量（形如 `table = [0, 0, 0, 0, 0, 0]`）。 */
function listLiteralOf(code: string, name: string): string | null {
  const line = code
    .split('\n')
    .map((text) => text.trim())
    .find((text) => text.startsWith(`${name} = [`));
  return line ?? null;
}

describe('C3.40：值位置的对象式表达式宏折成数字', () => {
  it('正例：三份函数整份落块，生成代码读数与 gcc 逐项相等', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    expect(result.error).toBeUndefined();
    expect(result.functions).toBe(3);
    const code = generate(result.state);
    expect(runPython(code, PY_DRIVER)).toBe(GCC);
  });

  it('折成具体数：循环边界、算术、负号都换的是数字，生成代码没有宏名残留', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    const code = generate(result.state);
    // 没有任何宏名残留（`N` / `ETA` / `BUFLEN` / `HALF` / `SHIFT` / `MONT` / `MASK`）。
    expect(code).not.toMatch(/\b(N|ETA|BUFLEN|HALF|SHIFT|MONT|MASK)\b/);
    // 循环边界：`i < BUFLEN` → 6。
    expect(code).toContain('for i in range(0, 6):');
    // 位移与括号：`x + SHIFT` → `x + 16`。
    expect(code).toContain('x + 16');
    // 负号：`acc + MONT` → `acc + -1044`（C 的 `+ (-1044)` 与 Python 同义）。
    expect(code).toContain('acc + -1044');
    // 嵌套宏体：`HALF` = `BUFLEN / 2` = 3。
    expect(code).toContain('return acc + 3');
    // 长度位置同样折成具体数（C3.39 的口径）：`table[BUFLEN - 1]` → 6 - 1。
    expect(code).toContain('table[(6 - 1)]');
    expect(listLiteralOf(code, 'table')).toBe('table = [0, 0, 0, 0, 0, 0]');
  });

  it('阴性：宏体求不出常量时保留原名，不折成 0', () => {
    const expand = (source: string) => expandFunctionMacros(preprocessConditionals(source).text, preprocessConditionals(source).macros);
    // 宏体引用变量（`n` 是形参）：`#if` 把它当 0，值位置不能照搬。
    const varBody = expand('#define LEN_VAR (n * 2)\nint f(int n) { return LEN_VAR; }\n');
    expect(varBody.text).toContain('return LEN_VAR;');
    expect(varBody.text).not.toContain('return 0;');
    // 成环、除零、函数式宏名当值用：都保留原名。
    expect(expand('#define A (B + 1)\n#define B (A + 1)\nint x = A;\n').text).toContain('int x = A;');
    expect(expand('#define ZERO (1 / 0)\nint y = ZERO;\n').text).toContain('int y = ZERO;');
    expect(expand('#define F(x) (x)\nint z = F;\n').text).toContain('int z = F;');
  });

  it('阴性：长度位置求不出常量时记诊断并回落 bytes，不猜一个长度', () => {
    const source = [
      '#include <stdint.h>',
      '#define LEN_VAR (n * 2)',
      'int n;',
      'void by_var(uint8_t b[LEN_VAR]) { b[0] = 1; }',
    ].join('\n');
    const result = cSourceToWorkspace(source, { fileName: 'probe.c' });
    const code = generate(result.state);
    const details = (result.state.diagnostics ?? []).map((diag) => diag.detail ?? '');
    expect(details.filter((detail) => detail === '数组长度不是字面量')).toHaveLength(1);
    // 形状照旧回落 bytes（不是猜一个长度，更不是静默的零长度数组）。
    expect(code.split('\n').find((line) => line.startsWith('def by_var('))).toContain(': bytes');
  });

  it('默认口径不动：不打开 expandMacros 时宏名原样保留', () => {
    const source = '#define BUFLEN (3 * 2)\nint f(void) { return BUFLEN; }\n';
    // parseC 默认不展开宏：AST 里仍是标识符，C1 parity 的读数不受本片影响。
    const parsed = parseC(source);
    expect(parsed.functions[0].body).toHaveLength(1);
    expect(parsed.preprocessor.defines.find((define) => define.name === 'BUFLEN')?.value).toBe('(3 * 2)');
    // 显式打开后同一份源码折成 6。
    const expanded = expandFunctionMacros(
      preprocessConditionals(source).text,
      preprocessConditionals(source).macros,
    );
    expect(expanded.text).toContain('return 6;');
    expect(expanded.expanded).toEqual(['BUFLEN']);
  });
});
