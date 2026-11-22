// @vitest-environment jsdom
/**
 * C3.41 切片验收：窄类型赋值转换的右值是变量 / 下标 / 调用 / 越界字面量。
 *
 * 缺口：C3.8 起只在右值是算术表达式（外加 C3.14 三元、C3.15 位取反）时补掩码，注释里写的
 * 「字面量、单个变量与调用不截断」在 C 里并不成立——赋值到窄类型永远发生一次转换：
 * 无符号按取模（`uint8_t a = 300` 是 44），有符号按 gcc 的「取低位 + 符号扩展」
 * （`int8_t s = 200` 是 -56）。于是 `uint8_t a = x;` 这类样本生成 `a = x`，值越界时与 gcc 不同。
 *
 * 判据：
 *   1. **逐值相同**：六处窄化赋值（变量 → uint8_t / 变量 → int16_t / 下标 → int8_t /
 *      调用 → uint16_t / 返回口 / 越界字面量）生成的 Python 与 gcc 16.2.1 实编实跑逐项相等。
 *   2. **范围装得进就不补**：同类型、收宽（uint8_t → uint16_t）与范围内字面量不生成恒等掩码块
 *      ——补转换只在「值可能越界」时做。
 *   3. **默认口径不动**：`parseC` 默认（`maskNarrowing` 关闭）`casts` 仍为 0、不记新漂移，
 *      C1 parity 的六份样本与 P3 落盘基线逐字不变。
 *   4. **有符号沿用 gcc 口径**：`int8_t` / `int16_t` 落「取低位 + 符号扩展」，与 C3.25 同一
 *      组块、同一算式，不另立一套。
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

/** `tests/fixtures/ai-helper-reverse-c/c341/narrow-rhs/sample.c`：六处窄化赋值。 */
const SAMPLE = readFileSync(
  resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c341/narrow-rhs/sample.c'),
  'utf8',
);

/** 同一份样本经 gcc 16.2.1 实编实跑（`driver.c`）的一行读数。 */
const GCC = '44 -25536 -56 4464 44 44';

const PY_DRIVER = `
out = [from_var(300), from_var16(40000), from_index(), from_call(), give_back(300), from_literal()]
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

describe('C3.41：窄类型赋值的右值是变量 / 下标 / 调用 / 越界字面量', () => {
  it('正例：六处窄化赋值整份落块，生成代码读数与 gcc 逐项相等', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    expect(result.error).toBeUndefined();
    expect(result.functions).toBe(7);
    const code = generate(result.state);
    expect(runPython(code, PY_DRIVER)).toBe(GCC);
  });

  it('转换补在右值上：无符号取模、有符号取低位再符号扩展、返回口与越界字面量同样补', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    const code = generate(result.state);
    // 变量右值 → uint8_t。
    expect(code).toContain('a = crypto_to_uint32(x) & crypto_to_uint32(255)');
    // 变量右值 → int16_t（C3.25 的同一组「取低位 + 符号扩展」）。
    expect(code).toContain(
      'b = (crypto_to_uint32((crypto_to_uint32(z) & crypto_to_uint32(65535))) ^ crypto_to_uint32(32768)) - 32768',
    );
    // 下标右值 → int8_t（`raw[0]` 里存的是 200，按 int8_t 读是 -56）。
    expect(code).toContain(
      's = (crypto_to_uint32((crypto_to_uint32((raw[0])) & crypto_to_uint32(255))) ^ crypto_to_uint32(128)) - 128',
    );
    // 调用右值 → uint16_t。
    expect(code).toContain('c = crypto_to_uint32((wide_value())) & crypto_to_uint32(65535)');
    // 返回口：`uint8_t` 返回类型同样按声明宽度转换。
    expect(code).toContain('return crypto_to_uint32(x) & crypto_to_uint32(255)');
    // 越界字面量：300 在 C 里是 44。
    expect(code).toContain('d = crypto_to_uint32(300) & crypto_to_uint32(255)');
  });

  it('阴性：同类型、收宽与 32 位目标不补恒等掩码，范围内字面量原样赋值', () => {
    const source = [
      'void keep(uint8_t b) {',
      '  uint8_t a = b;',
      '  uint16_t c = b;',
      '  int d = b;',
      '  uint8_t e = 5;',
      '}',
    ].join('\n');
    const result = cSourceToWorkspace(source, { fileName: 'probe.c' });
    const code = generate(result.state);
    // 四种右值的值域都装得进目标：一个掩码块都不该多出来。
    expect(code).not.toContain('& crypto_to_uint32(255)');
    expect(code).not.toContain('& crypto_to_uint32(65535)');
    expect(code).toContain('a = b');
    expect(code).toContain('c = b');
    expect(code).toContain('d = b');
    expect(code).toContain('e = 5');
  });

  it('默认口径不动：parseC 不打开 maskNarrowing 时 casts 仍为 0、不记窄化漂移', () => {
    const result = parseC(SAMPLE);
    expect(result.constructCounts.casts).toBe(0);
    expect(result.diagnostics.filter((d) => d.code === 'implicit-narrowing')).toHaveLength(0);
    // 同一份源码开入口选项后确实合成了转换（否则上面的正例不成立）。
    const workspace = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    expect(generate(workspace.state)).toContain('& crypto_to_uint32(255)');
  });
});
