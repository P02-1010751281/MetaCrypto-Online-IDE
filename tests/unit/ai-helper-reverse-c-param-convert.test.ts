// @vitest-environment jsdom
/**
 * C3.42 切片验收：实参到窄形参的转换补在**实参**上。
 *
 * 缺口：C 里实参在进入函数前按形参的声明类型转换一次（`uint8_t` 按取模、`int8_t` 按 gcc 的
 * 取低位 + 符号扩展），而块模型的调用块把实参原样传进去。C3.41 起赋值 / 声明 / 返回口都会
 * 转换，调用点是唯一漏掉的一处：`take8(300)` 在 gcc 里进函数时已经是 44，修前生成代码里
 * 仍是 300——同一份样本九处调用有四处与 gcc 不同，且面板一条诊断都没有。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **逐值相同**：九处调用（越界字面量 / 变量 → uint8_t、变量 → uint16_t、变量 → int8_t、
 *      范围内字面量、同类型、收宽、32 位形参、数组形参）生成的 Python 与 gcc 16.2.1 实编
 *      实跑逐项相等。
 *   2. **转换补在实参上**：掩码包在调用块实参的外面，不是函数体内、也不是返回值上——
 *      C 的转换发生在进入函数之前，函数体读到的已是转换后的值。
 *   3. **不猜**：装得进目标范围的实参（同类型 / 收宽 / 范围内字面量）、指针 / 数组 / 结构体
 *      形参（承接的是同一个列表）、32 位形参都不补恒等掩码；形参签名读不到时不补。
 *   4. **默认口径不动**：`parseC` 不打开 `maskNarrowing` 时 `casts` 仍为 0、不记新漂移，
 *      C1 parity 与 P3 落盘基线逐字不变。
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

/** `tests/fixtures/ai-helper-reverse-c/c342/param-convert/sample.c`：九处调用。 */
const SAMPLE = readFileSync(
  resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c342/param-convert/sample.c'),
  'utf8',
);

/** 同一份样本经 gcc 16.2.1 实编实跑（`driver.c`）的一行读数。 */
const GCC = '44 44 7 4464 -56 200 200 -1 5';

const PY_DRIVER = `
buf = [1, 2, 3, 4]
out = [from_literal(), from_var(300), in_range(), to16(70000), to_signed(200),
       same_type(200), widening(200), to32(-1), from_buffer(buf)]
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

function occurrences(text: string, needle: string): number {
  return text.split(needle).length - 1;
}

describe('C3.42：实参到窄形参的转换', () => {
  it('正例：九处调用整份落块，生成代码读数与 gcc 逐项相等', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    expect(result.error).toBeUndefined();
    expect(result.functions).toBe(14);
    const code = generate(result.state);
    expect(runPython(code, PY_DRIVER)).toBe(GCC);
  });

  it('转换补在实参上：越界字面量 / 变量 / 有符号目标各一处，函数体与返回值不再重复包', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    const code = generate(result.state);
    // 越界字面量 `take8(300)`：300 在 C 里进函数前已是 44。
    expect(code).toContain('return take8(crypto_to_uint32(300) & crypto_to_uint32(255))');
    // 变量实参 `take8(y)`、`take16(y)`。
    expect(code).toContain('return take8(crypto_to_uint32(y) & crypto_to_uint32(255))');
    expect(code).toContain('return take16(crypto_to_uint32(y) & crypto_to_uint32(65535))');
    // 有符号目标：C3.25 的「取低位 + 符号扩展」，与赋值口同一组块、同一算式。
    expect(code).toContain(
      'return take_signed((crypto_to_uint32((crypto_to_uint32(y) & crypto_to_uint32(255))) '
        + '^ crypto_to_uint32(128)) - 128)',
    );
    // 掩码只在实参上：三处 `& 255`、一处 `& 65535`，没有多出来的第四枚 255。
    expect(occurrences(code, '& crypto_to_uint32(255)')).toBe(3);
    expect(occurrences(code, '& crypto_to_uint32(65535)')).toBe(1);
  });

  it('阴性：装得进范围、32 位形参、数组形参与读不到签名都不补', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    const code = generate(result.state);
    // 范围内字面量、同类型实参、收宽、32 位形参、数组形参原样传。
    expect(code).toContain('return take8(7)');
    expect(code).toContain('return take8(v)');
    expect(code).toContain('return take16(v)');
    expect(code).toContain('return take_int(y)');
    expect(code).toContain('return take_buf(p)');
    // 签名读不到（原型在没并进来的头里）时不补：C 自己也要求先声明。
    const undeclared = parseC('int f(void) { return missing(300); }', { maskNarrowing: true });
    expect(undeclared.constructCounts.casts).toBe(0);
  });

  it('默认口径不动：parseC 不打开 maskNarrowing 时 casts 仍为 0、不记新漂移', () => {
    const result = parseC(SAMPLE);
    expect(result.constructCounts.casts).toBe(0);
    expect(result.diagnostics.filter((diag) => diag.code === 'implicit-narrowing')).toHaveLength(0);
    // 同一份源码开入口选项后确实合成了转换（否则上面的正例不成立）。
    expect(parseC(SAMPLE, { maskNarrowing: true }).constructCounts.casts).toBe(4);
  });
});
