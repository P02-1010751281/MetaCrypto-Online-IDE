// @vitest-environment jsdom
/**
 * C3.7 切片验收：C 的**显式窄化转换** `(uint8_t)` / `(uint16_t)` → 按位与掩码块。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **值语义逐值相同**：`(uint8_t)x` 就是取低 8 位；块模型的按位与在 Python/JS 两支
 *      生成器里都是 32 位二补数（Python 侧先 `& 0xFFFFFFFF` 归一），`x & 0xFF` 连负值也
 *      与 C 一致。`(uint16_t)` 同理取 16 位。
 *   2. **不猜**：有符号窄化（`int8_t` / `int16_t` / `char`）需要符号扩展，不是掩码能表达
 *      的；32 位类型不改变位宽。两者仍保留解析层那条 `narrow-cast` 漂移，也不落掩码块。
 *   3. **解析层不动**：`parseC` 的读数（含 `narrow-cast` 诊断与 `casts` 计数）与 C1 基线
 *      逐字段相同；过滤只发生在入口层 `cSourceToWorkspace`。
 *   4. **能跑起来**：`jia-aes-round.c` 的生成代码在 CPython 里跑出 FIPS 197 附录 B 第 1 轮
 *      的 MixColumns 中间态与整轮输出（此前 `mix_columns` 因这条转换缺块而出 256–511 的值）。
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
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

const ROOT = process.cwd();
const JIA = resolve(ROOT, 'experiments/ai-helper-2026-11-14/p3/samples/jia-aes-round.c');

/** 初始 AddRoundKey 后的状态（明文 ⊕ 密钥，FIPS 197 附录 B）。 */
const WHITENED = '00102030405060708090a0b0c0d0e0f0';
/** 第 1 轮 ShiftRows 后的中间态（= mix_columns 的输入）。 */
const SHIFT_ROWS = '6353e08c0960e104cd70b751bacad0e7';
/** 第 1 轮 MixColumns 后的中间态（标准附录给出，本机 gcc 16.2.1 实跑同值）。 */
const MIX_COLUMNS = '5f72641557f5bc92f7be3b291db9f91a';
/** 第 1 轮整轮输出（= 官方 MixColumns 输出 ⊕ 轮密钥 1；gcc 实跑同值）。 */
const AES_ROUND = '89d810e8855ace682d1843d8cb128fe4';
/** 轮密钥 1（密钥扩展第 4–7 个字，列优先）。 */
const ROUND_KEY = 'd6aa74fdd2af72fadaa678f1d6ab76fe';

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
}

function rootsOf(source: string): { state: ReturnType<typeof cSourceToWorkspace>['state'] } {
  const result = cSourceToWorkspace(source);
  return { state: result.state };
}

function generate(result: ReturnType<typeof cSourceToWorkspace>): string {
  const ws = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(
      { blocks: result.state.blocks, variables: result.state.variables } as never,
      ws,
    );
    return pythonGenerator.workspaceToCode(ws);
  } finally {
    ws.dispose();
  }
}

/** 纯块 JSON（不经 C 路）→ Python 代码，用于单独验证生成器的优先级。 */
function pythonOf(roots: Array<Record<string, unknown>>): string {
  const ws = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(
      { blocks: { languageVersion: 0, blocks: roots } } as never,
      ws,
    );
    return pythonGenerator.workspaceToCode(ws);
  } finally {
    ws.dispose();
  }
}

function byteList(hex: string): string {
  return `[${(hex.match(/../g) ?? []).map((byte) => `0x${byte}`).join(', ')}]`;
}

function runPython(driver: string): string {
  return execFileSync('python3', ['-c', driver], { encoding: 'utf8' }).trim();
}

/** 工作区里所有「按位与」掩码块：返回 AND 块的右操作数字面量。 */
function maskConstants(state: ReturnType<typeof cSourceToWorkspace>['state']): string[] {
  const masks: string[] = [];
  walk(state.blocks.blocks as SerializedBlock[], (block) => {
    if (block.type !== 'bit_operation') return;
    if ((block.fields as { OP?: string }).OP !== 'AND') return;
    const right = (block.inputs as { B?: { block: SerializedBlock } } | undefined)?.B?.block;
    const value = (right?.fields as { NUM?: string } | undefined)?.NUM;
    if (right?.type === 'math_number' && value != null) masks.push(String(value));
  });
  return masks;
}

describe('C3.7：显式窄化转换 → 按位与掩码', () => {
  it('正例：`(uint8_t)` 落 AND 255，`(uint16_t)` 落 AND 65535', () => {
    const source = [
      '#include <stdint.h>',
      'uint8_t f(uint16_t v) { return (uint8_t)(v ^ 0x1b); }',
      'uint16_t g(uint32_t v) { return (uint16_t)(v << 1); }',
    ].join('\n');
    const { state } = rootsOf(source);
    expect(maskConstants(state)).toEqual(['255', '65535']);
    // 两条转换都已承接：不再有 narrow-cast 漂移。
    expect(state.diagnostics.filter((diag) => diag.detail?.includes('显式转换'))).toEqual([]);
  });

  it('生成代码：`xtime` 的返回式带上 `& 255`，在 CPython 里与 C 逐值相同', () => {
    const result = cSourceToWorkspace(readFileSync(JIA, 'utf8'));
    const code = generate(result);
    expect(code).toMatch(/def xtime\(x: int\) -> int:/);
    // 掩码是 `& 255`；两支生成器都会把数字包进 uint32 归一函数，所以断言到函数调用为止。
    expect(code).toMatch(/& crypto_to_uint32\(255\)/);
    const out = runPython([code, 'print(xtime(0x80), xtime(0x57), xtime(0x00), xtime(0xff))'].join('\n'));
    // C（gcc 16.2.1 实跑同值）：xtime(0x80)=0x1b、xtime(0x57)=0xae、xtime(0)=0、xtime(0xff)=0xe5
    expect(out).toBe('27 174 0 229');
  });

  it('端到端：`mix_columns` 与 FIPS 197 附录 B 第 1 轮中间态逐字节相同', () => {
    const result = cSourceToWorkspace(readFileSync(JIA, 'utf8'));
    const code = generate(result);
    const out = runPython(
      [code, `state = ${byteList(SHIFT_ROWS)}`, 'mix_columns(state)',
        'print("".join("%02x" % b for b in state))'].join('\n'),
    );
    // 此前这条链缺掩码：8 个分量落在 256–511，hex 输出也不是 32 字符。
    expect(out).toBe(MIX_COLUMNS);
  });

  it('端到端：`aes_round` 整轮（四步串联）与 gcc 16.2.1 实跑同值', () => {
    const result = cSourceToWorkspace(readFileSync(JIA, 'utf8'));
    const code = generate(result);
    const out = runPython(
      [code, `state = ${byteList(WHITENED)}`, `rk = ${byteList(ROUND_KEY)}`,
        'aes_round(state, rk)', 'print("".join("%02x" % b for b in state))'].join('\n'),
    );
    expect(out).toBe(AES_ROUND);
  });

  it('解析层不动：`parseC` 仍给出 narrow-cast 漂移，过滤只发生在入口层', () => {
    const source = 'uint8_t f(uint16_t v) { return (uint8_t)v; }';
    const parsed = parseC(source);
    const castDiags = parsed.diagnostics.filter((diag) => diag.code === 'narrow-cast');
    expect(castDiags.map((diag) => diag.message)).toEqual([
      '显式转换 (uint8_t) 的截断语义在块模型里没有对应（按 32 位整数）',
    ]);
    // C1 基线：AST 里仍是 cast 节点、casts 计数照旧。
    expect(parsed.constructCounts.casts).toBe(1);
    expect(cSourceToWorkspace(source).state.diagnostics.some(
      (diag) => diag.detail?.includes('显式转换'),
    )).toBe(false);
  });

  it('有符号窄化改落符号扩展（C3.25）；32 位类型仍透明传递', () => {
    // C3.25 前这条是阴性对照：有符号窄化要符号扩展、不是掩码能表达的。现在它落成
    // `((x & 掩码) ^ 符号位) - 符号位`，与 gcc 的符号扩展逐值相同；这条阴性对照只剩
    // 「32 位类型不改变位宽」这一半。C3.41 起还要多两枚：`return (int8_t)x` 的值随后按
    // 声明返回类型（`uint8_t` / `uint16_t`）再转换一次——gcc 里 `f(0xFF)` 因此是 255、`g(0xFFFF)`
    // 是 65535，不是 -1。
    const source = [
      'uint8_t f(uint8_t x) { return (int8_t)x; }',
      'uint16_t g(uint16_t x) { return (int16_t)x; }',
      'uint32_t h(uint32_t x) { return (uint32_t)x; }',
      'int i(int x) { return (int)x; }',
      'char j(char x) { return (char)x; }',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    const { state } = result;
    expect(maskConstants(state)).toEqual(['255', '255', '65535', '65535', '255']);
    const code = generate(result);
    // gcc 16.2.1 实跑同一份源码：255 65535 -1。
    expect(runPython([code, 'print(f(0xFF), g(0xFFFF), j(0xFF))'].join('\n'))).toBe('255 65535 -1');
    const details = state.diagnostics.map((diag) => diag.detail ?? '');
    for (const type of ['uint32_t', 'int']) {
      expect(details).toContain(`显式转换 (${type}) 的截断语义在块模型里没有对应（按 32 位整数）`);
    }
    for (const type of ['int8_t', 'int16_t', 'char']) {
      expect(details).not.toContain(`显式转换 (${type}) 的截断语义在块模型里没有对应（按 32 位整数）`);
    }
  });

  it('既有缺陷回归：Python 侧位运算块不再把父块乘法吞进移位（本切片暴露的优先级缺陷）', () => {
    // `xtime` 的 `(x >> 7) * 0x1b` 生成过 `x >> (7 & 31) * 27`——Python 里 `*` 比 `>>` 紧，
    // 等价于 `x >> 189`，值恒为 0。三个 Python 位运算块此前都报 `Order.ATOMIC`，而代码里
    // 最外层是 `&` / `^` / `>>`，于是父块（如 `math_arithmetic` 的乘法）不加括号。
    const num = (id: string, value: string): Record<string, unknown> => ({
      type: 'math_number', id, fields: { NUM: value },
    });
    const timesTwo = (inner: Record<string, unknown>, id: string): Array<Record<string, unknown>> => [{
      type: 'math_arithmetic', id,
      fields: { OP: 'MULTIPLY' },
      inputs: { A: { block: inner }, B: { block: num(`${id}-2`, '2') } },
    }];
    const cases: Array<[string, Record<string, unknown>, number]> = [
      ['bit_operation AND', {
        type: 'bit_operation', id: 'and',
        fields: { OP: 'AND' },
        inputs: { A: { block: num('and-a', '5') }, B: { block: num('and-b', '3') } },
      }, 2], // (5 & 3) * 2；修复前是 `5 & 3 * 2` = 4
      ['bit_operation RIGHT_SHIFT', {
        type: 'bit_operation', id: 'shr',
        fields: { OP: 'RIGHT_SHIFT' },
        inputs: { A: { block: num('shr-a', '179') }, B: { block: num('shr-b', '7') } },
      }, 2], // (179 >> 7) * 2；修复前 `179 >> ((7 & 31) * 2)` = 179 >> 14 = 0
      ['bit_expr_infix XOR', {
        type: 'bit_expr_infix', id: 'infix',
        fields: { OP: 'XOR' },
        inputs: { A: { block: num('infix-a', '5') }, B: { block: num('infix-b', '3') } },
      }, 12], // (5 ^ 3) * 2；修复前 `5 ^ 6` = 3
      ['bit_not32', {
        type: 'bit_not32', id: 'not',
        inputs: { A: { block: num('not-a', '5') } },
      }, 8589934580], // ((~5) & 0xFFFFFFFF) * 2；修复前 `(~5) & (0xFFFFFFFF * 2)` = 8589934586
    ];
    for (const [name, inner, expected] of cases) {
      const code = pythonOf(timesTwo(inner, `times-${name}`));
      const expr = code.trim().split('\n').pop() as string;
      expect(`${name}: ${runPython([code, `print(${expr})`].join('\n'))}`).toBe(`${name}: ${expected}`);
    }
  });

  it('隐式窄化不分符号：`int8_t t = a + 1` 落符号扩展，32 位类型不落块', () => {
    // C3.8 起 `uint8_t t = a + b` 由隐式窄化承接；C3.25 起有符号窄类型同样承接（取低位 +
    // 符号扩展）。本切片剩下的阴性对照只有「32 位类型没有隐式截断」这一条。
    const source = [
      'int8_t f(int8_t a) {',
      '  int8_t t = a + 1;',
      '  return t;',
      '}',
      'int g(int a) { int t = a + 1; return t; }',
    ].join('\n');
    const { state } = rootsOf(source);
    expect(maskConstants(state)).toEqual(['255']);
    expect(state.diagnostics.some((diag) => (diag.detail ?? '').includes('声明初始化：int8_t'))).toBe(false);
    expect(state.diagnostics.some((diag) => (diag.detail ?? '').includes('声明初始化：int'))).toBe(false);
  });
});
