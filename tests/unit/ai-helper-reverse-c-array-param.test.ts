// @vitest-environment jsdom
/**
 * C3.6 切片验收：C 的**定长一维数组形参** → 一维可写列表（与 C3.5 的指针形参同一套形状）。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **形状约定落到块上**：`uint8_t s[16]` / `const uint8_t rk[16]` 的 procedure 形参类型是
 *      `int_list`（生成签名 `list[int]`）；标量形参（`uint8_t x`）落 `int`（C3.32 起统一）。
 *   2. **生成代码能跑，且对上官方向量的中间态**：`jia-aes-round.c` 的 `sub_bytes` /
 *      `shift_rows` / `add_round_key` 在 CPython 里就地执行，输出与 FIPS 197 附录 B/C.1 第 1 轮
 *      的 SubBytes / ShiftRows / AddRoundKey 中间态逐字节相同（三者都是逐字节运算，不涉及
 *      声明宽度截断）。
 *   3. **不猜**：不定长 `a[]` 与非字面量维度 `b[n][2]` 的形参仍回落 `bytes`，各留一条
 *      `unsupported`；二维定长数组（C3.10）与三维及以上的定长数组（C3.16）都按行主序摊平成
 *      `int_list`；数组长度、越界与别名不建模。
 *
 * 为什么 `mix_columns` 不在断言里：它体内 `xtime` 用 `(uint8_t)` 显式截断回 8 位，而块模型按
 * 32 位整数算，`(x << 1) ^ …` 会超出 255——解析层早就为这条转换记了 `semantic-drift`。
 * 截断语义是下一格（显式窄化转换）的事，本片不替它猜。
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
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

const ROOT = process.cwd();
const SAMPLES_DIR = resolve(ROOT, 'experiments/ai-helper-2026-11-14/p3/samples');
const JIA = resolve(SAMPLES_DIR, 'jia-aes-round.c');

/** FIPS 197 附录 B/C.1：明文 `00112233…eeff` 与密钥 `000102…0f` 的初始 AddRoundKey 异或。 */
const WHITENED = '00102030405060708090a0b0c0d0e0f0';
/** 第 1 轮 SubBytes 后的中间态（标准附录给出）。 */
const SUB_BYTES = '63cab7040953d051cd60e0e7ba70e18c';
/** 第 1 轮 ShiftRows 后的中间态。 */
const SHIFT_ROWS = '6353e08c0960e104cd70b751bacad0e7';
/** 第 1 轮 AddRoundKey 之后的中间态（= 官方 MixColumns 输出 5f726415… ⊕ 轮密钥 1）。 */
const ADD_ROUND_KEY = '89d810e8855ace682d1843d8cb128fe4';
/** 轮密钥 1（密钥扩展第 4–7 个字，列优先）。 */
const ROUND_KEY = 'd6aa74fdd2af72fadaa678f1d6ab76fe';

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
}

function generate(roots: SerializedBlock[], variables: unknown[]): string {
  const ws = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(
      { blocks: { languageVersion: 0, blocks: roots }, variables } as never,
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

/** 把三段逐字节运算按 FIPS 顺序就地跑一遍，输出三行中间态。 */
function runSteps(code: string): string {
  const driver = [
    code,
    `state = ${byteList(WHITENED)}`,
    'sub_bytes(state)',
    'print("".join("%02x" % b for b in state))',
    'shift_rows(state)',
    'print("".join("%02x" % b for b in state))',
    `wired = ${byteList('5f72641557f5bc92f7be3b291db9f91a')}`,
    `add_round_key(wired, ${byteList(ROUND_KEY)})`,
    'print("".join("%02x" % b for b in wired))',
  ].join('\n');
  const out = execFileSync('python3', ['-c', driver], { encoding: 'utf8' });
  return out.trim();
}

interface ParamShape {
  name: string;
  type: string;
}

function proceduresOf(source: string): { result: ReturnType<typeof cSourceToWorkspace>; shapes: Array<[string, ParamShape[]]> } {
  const result = cSourceToWorkspace(source);
  const roots = result.state.blocks.blocks as SerializedBlock[];
  const defs: SerializedBlock[] = [];
  walk(roots, (block) => {
    if (block.type === 'procedures_defnoreturn' || block.type === 'procedures_defreturn') defs.push(block);
  });
  return {
    result,
    shapes: defs.map((block) => [
      (block.fields as { NAME?: string }).NAME ?? '',
      ((block.extraState as { params?: ParamShape[] })?.params ?? []).map((param) => ({
        name: param.name,
        type: param.type,
      })),
    ]),
  };
}

describe('C3.6：定长数组形参 → int_list', () => {
  it('抽样样本：数组形参（含 const）落 int_list，标量形参落 int', () => {
    const { shapes } = proceduresOf(readFileSync(JIA, 'utf8'));
    const byName = new Map(shapes);
    expect(byName.get('xtime')).toEqual([{ name: 'x', type: 'int' }]);
    expect(byName.get('sub_bytes')).toEqual([{ name: 's', type: 'int_list' }]);
    expect(byName.get('shift_rows')).toEqual([{ name: 's', type: 'int_list' }]);
    expect(byName.get('mix_columns')).toEqual([{ name: 's', type: 'int_list' }]);
    expect(byName.get('add_round_key')).toEqual([
      { name: 's', type: 'int_list' },
      { name: 'rk', type: 'int_list' },
    ]);
    expect(byName.get('aes_round')).toEqual([
      { name: 's', type: 'int_list' },
      { name: 'rk', type: 'int_list' },
    ]);
  });

  it('生成签名是 list[int]（数组形参可写，不再是不可写的 bytes）', () => {
    const result = cSourceToWorkspace(readFileSync(JIA, 'utf8'));
    const code = generate(result.state.blocks.blocks as SerializedBlock[], result.state.variables);
    expect(code).toContain('def sub_bytes(s: list[int]) -> None:');
    expect(code).toContain('def add_round_key(s: list[int], rk: list[int]) -> None:');
    expect(code).toContain('def xtime(x: int) -> int:');
  });

  it('端到端：sub_bytes / shift_rows / add_round_key 与 FIPS 197 附录 B 第 1 轮中间态逐字节相同', () => {
    const result = cSourceToWorkspace(readFileSync(JIA, 'utf8'));
    const code = generate(result.state.blocks.blocks as SerializedBlock[], result.state.variables);
    expect(runSteps(code).split('\n')).toEqual([SUB_BYTES, SHIFT_ROWS, ADD_ROUND_KEY]);
  });

  it('调用点与定义处说同一种类型：call 块的实参标签也是 int_list', () => {
    const result = cSourceToWorkspace(readFileSync(JIA, 'utf8'));
    const roots = result.state.blocks.blocks as SerializedBlock[];
    const calls: SerializedBlock[] = [];
    walk(roots, (block) => {
      if (block.type === 'procedures_callnoreturn' || block.type === 'procedures_callreturn') calls.push(block);
    });
    expect(calls.length).toBeGreaterThan(0);
    const byName = new Map(
      calls.map((block) => [
        (block.extraState as { name: string }).name,
        (block.extraState as { params?: Array<string | { name: string; type?: string }> }).params ?? [],
      ]),
    );
    // 8 个调用点：xtime ×4（标量形参落 int，C3.32）+ 四个数组形参函数各 1 次。
    expect(byName.get('sub_bytes')).toEqual([{ name: 's', type: 'int_list' }]);
    expect(byName.get('add_round_key')).toEqual([
      { name: 's', type: 'int_list' },
      { name: 'rk', type: 'int_list' },
    ]);
    expect(byName.get('xtime')).toEqual([{ name: 'x', type: 'int' }]);
  });

  it('载入后调用块保留自己的形参：定义块载入时广播的改名不覆盖调用点（既有缺陷回归）', () => {
    const result = cSourceToWorkspace(readFileSync(JIA, 'utf8'));
    const ws = new Blockly.Workspace();
    try {
      Blockly.serialization.workspaces.load(
        { blocks: result.state.blocks, variables: result.state.variables } as never,
        ws,
      );
      const calls = ws
        .getAllBlocks(false)
        .filter((block) => block.type === 'procedures_callreturn' || block.type === 'procedures_callnoreturn')
        .map((block) => {
          const record = block as unknown as { arguments_: unknown; paramTypes_: unknown };
          return {
            name: block.getFieldValue('NAME') as string,
            args: record.arguments_,
            types: record.paramTypes_,
          };
        });
      // Blockly 的 name 校验器用 `renameProcedure(旧名, 新名)` 广播改名；定义块的名字从默认值
      // 载入时，这条广播曾把「定义块名字」写进已载好调用块的 `arguments_`（实测 4 个 xtime
      // 调用点变成一个 9 字符的字符串，画布画出 9 个假形参）。
      expect(calls.filter((call) => call.name === 'xtime')).toEqual(
        Array.from({ length: 4 }, () => ({ name: 'xtime', args: ['x'], types: ['int'] })),
      );
      expect(calls.find((call) => call.name === 'add_round_key')).toEqual({
        name: 'add_round_key',
        args: ['s', 'rk'],
        types: ['int_list', 'int_list'],
      });
    } finally {
      ws.dispose();
    }
  });

  it('阴性对照：不定长与非字面量维度的数组形参仍回落 bytes，各留一条 unsupported', () => {
    const source = [
      '#include <stdint.h>',
      'void f(uint8_t a[], uint8_t b[n][2]) { a[0] = 1; }',
    ].join('\n');
    const { result, shapes } = proceduresOf(source);
    const [entry] = shapes;
    expect(entry[0]).toBe('f');
    expect(entry[1].map((param) => [param.name, param.type])).toEqual([
      ['a', 'bytes'],
      ['b', 'bytes'],
    ]);
    const details = result.state.diagnostics.map((diag) => diag.detail ?? '');
    expect(details.some((detail) => detail.includes('不定长数组形参'))).toBe(true);
    expect(details.some((detail) => detail.includes('数组长度不是字面量'))).toBe(true);
    expect(details).toContain('不支持多维数组');
    // 多维那一条诊断与形参类型判断同源：落在形参行，不是靠猜名字。
    expect(result.state.diagnostics.some((diag) => diag.detail === '不支持多维数组' && diag.line === 2)).toBe(true);
    // C3.10：二维定长数组形参改按行主序摊平，形状是一维可写列表（不再是回落 bytes）。
    const twoDim = proceduresOf([
      '#include <stdint.h>',
      'void h(uint8_t s[2][2]) { s[0][1] = 3; }',
    ].join('\n'));
    expect(twoDim.shapes[0][1]).toEqual([{ name: 's', type: 'int_list' }]);
    expect(twoDim.result.state.diagnostics.map((diag) => diag.detail ?? '')
      .some((detail) => detail === '不支持多维数组')).toBe(false);
    // C3.16：三维定长数组形参同样摊平，也不再留「不支持多维数组」。
    const threeDim = proceduresOf([
      '#include <stdint.h>',
      'void k(uint8_t t[2][2][2]) { t[0][1][1] = 3; }',
    ].join('\n'));
    expect(threeDim.shapes[0][1]).toEqual([{ name: 't', type: 'int_list' }]);
    expect(threeDim.result.state.diagnostics.map((diag) => diag.detail ?? '')
      .some((detail) => detail === '不支持多维数组')).toBe(false);
  });

  it('阴性对照：字符数组形参不被当成字节缓冲区之外的形状（长度不进入块模型）', () => {
    const source = [
      '#include <stdint.h>',
      'void g(char s[8]) { s[0] = 65; }',
    ].join('\n');
    const { shapes } = proceduresOf(source);
    expect(shapes[0][1]).toEqual([{ name: 's', type: 'int_list' }]);
  });
});
