// @vitest-environment jsdom
/**
 * C3.39 切片验收：数组长度按整数常量表达式求值（声明符 / 形参 / typedef 别名）。
 *
 * 缺口：长度只认整数字面量。真实参考实现里长度几乎都是算式或宏——
 * `uint8_t r[2 * N]`、`uint8_t buf[ETA * N / 4]`、`r[KYBER_POLYVECBYTES]`——于是：
 *   - 局部数组拿不到长度（声明被丢或按不定长处理）；
 *   - 形参回落 `bytes`，而 `bytes` 在 Python 里不可写，写回调用方缓冲区的函数一跑就抛异常；
 *   - 而且回落是按**行号**认的，同一行上「形状读不出来」的数组会把它旁边的标量形参
 *     （`int x`）一起拖成 `bytes`。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **逐值相同**：样本四份函数（形参缓冲写、局部数组求和、写回调用方、全局数组）
 *      生成的 Python 在 `python3` 里的读数与 gcc 16.2.1 实编实跑逐项相等
 *      （`215 201 1515 496 13`）。
 *   2. **形参形状对**：`uint8_t r[2 * N]` 落 `list[int]`，同一行的 `int x` 仍是 `int`——
 *      不再被数组的 `bytes` 回落连带污染。
 *   3. **长度折成具体数**：`gbuf` / `buf` 是 6 项、`out` 是 16 项，生成代码里没有宏名残留。
 *   4. **阴性**：函数式宏、变量名、`sizeof`、除零宏体四类求不出来的长度各留一条
 *      `nonliteral-array-size`，形状照旧回落 `bytes`——不替它猜一个长度。
 *   5. **默认口径不动**：`parseC` 默认（不打开 `constArrayLengths`）仍把 `2 * N` 读成
 *      null 并记诊断，C1 parity 的六份样本读数不变。
 *
 * 为什么不断言函数名与变量名以外的东西：反翻译按原声明名生成，断言只认签名、形状与读数。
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
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import type { SerializedWorkspace } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

/** `tests/fixtures/ai-helper-reverse-c/c339/const-array/sample.c`：四种声明位置 + 写回缓冲区。 */
const SAMPLE = readFileSync(
  resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c339/const-array/sample.c'),
  'utf8',
);

/** 同一份样本经 gcc 16.2.1 实编实跑（`driver.c`）的一行读数。 */
const GCC = '215 201 1515 496 13';

const PY_DRIVER = `
buf = [0] * 16
out = [pack_expr(buf, 200)]
out.append(buf[1])
out.append(local_expr(250))
out.append(write_back(240))
out.append(global_len())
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

/** 生成代码里某个函数的签名行（含注解），用于核形参形状。 */
function signatureOf(code: string, name: string): string {
  const line = code.split('\n').find((text) => text.startsWith(`def ${name}(`));
  if (!line) throw new Error(`生成代码里没有 ${name}`);
  return line;
}

/** 某个全局量/局部量的列表字面量（形如 `gbuf = [0, 0, 0, 0, 0, 0]`）。 */
function listLiteralOf(code: string, name: string): string | null {
  const line = code.split('\n').map((text) => text.trim()).find((text) => text.startsWith(`${name} = [`));
  return line ?? null;
}

describe('C3.39：数组长度按整数常量表达式求值', () => {
  it('正例：四份函数整份落块，生成代码读数与 gcc 逐项相等', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    expect(result.error).toBeUndefined();
    expect(result.functions).toBe(4);
    const code = generate(result.state);
    expect(runPython(code, PY_DRIVER)).toBe(GCC);
  });

  it('形参形状：数组长度折出来后落 list[int]，同一行的标量不再被拖成 bytes', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    const code = generate(result.state);
    expect(signatureOf(code, 'pack_expr')).toBe('def pack_expr(r: list[int], x: int):');
    expect(code).not.toContain('x: bytes');
    // 局部数组求和与写回也一样：没有 bytes 形参残留。
    expect(signatureOf(code, 'local_expr')).toBe('def local_expr(x: int):');
    expect(signatureOf(code, 'write_back')).toBe('def write_back(x: int) -> int:');
  });

  it('长度折成具体数：表达式宏体与字面量乘法都落到列表字面量上，生成代码没有宏名残留', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    const code = generate(result.state);
    // `gbuf[BUFLEN]` / `buf[BUFLEN]`：BUFLEN = ETA * N / 4 = 6。
    expect(listLiteralOf(code, 'gbuf')).toBe('gbuf = [0, 0, 0, 0, 0, 0]');
    expect(listLiteralOf(code, 'buf')).toBe('buf = [0, 0, 0, 0, 0, 0]');
    // `out[2 * N]`：16 项。
    expect(listLiteralOf(code, 'out')).toBe(`out = [${Array.from({ length: 16 }, () => '0').join(', ')}]`);
    // 字面量宏在值位置仍折成数字（C3.2 的既有口径）：`for (i = 0; i < BL; i++)` → `range(0, 6)`。
    expect(code).toContain('for i in range(0, 6):');
    expect(code).toContain('for i in range(0, 2 * 8):');
    // 生成代码里不该出现任何宏名。
    expect(code).not.toMatch(/\b(BUFLEN|ETA)\b/);
  });

  it('阴性：实参是变量 / 变量名 / sizeof / 除零宏体四类长度仍诊断且回落 bytes', () => {
    const source = [
      '#include <stdint.h>',
      '#define N 8',
      '#define LEN(x) ((x) * 4)',
      '#define ZERO (1 / 0)',
      'void by_macro_fn(uint8_t a[LEN(n)]) { a[0] = 1; }',
      'void by_var(uint8_t b[n]) { b[0] = 1; }',
      'void by_sizeof(uint8_t c[sizeof(int)]) { c[0] = 1; }',
      'void by_div0(uint8_t d[ZERO]) { d[0] = 1; }',
    ].join('\n');
    const result = cSourceToWorkspace(source, { fileName: 'probe.c' });
    const code = generate(result.state);
    const details = (result.state.diagnostics ?? []).map((diag) => diag.detail ?? '');
    expect(details.filter((detail) => detail === '数组长度不是字面量')).toHaveLength(4);
    // 形状照旧回落 bytes（不是猜一个长度）。
    for (const name of ['by_macro_fn', 'by_var', 'by_sizeof', 'by_div0']) {
      expect(signatureOf(code, name)).toContain(': bytes');
    }
  });

  it('默认口径不动：不打开 constArrayLengths 时长度仍是 null，并留一条诊断', () => {
    const source = [
      '#define N 8',
      'void f(uint8_t r[2 * N]) { r[0] = 1; }',
    ].join('\n');
    const parsed = parseC(source);
    const [fn] = parsed.functions;
    expect(fn.params[0].arraySize).toBeNull();
    expect(parsed.diagnostics.some((diag) => diag.code === 'nonliteral-array-size')).toBe(true);
    // 打开后同一份源码折成 16。
    const enabled = parseC(source, { constArrayLengths: true });
    expect(enabled.functions[0].params[0].arraySize).toBe(16);
    expect(enabled.diagnostics.some((diag) => diag.code === 'nonliteral-array-size')).toBe(false);
  });
});
