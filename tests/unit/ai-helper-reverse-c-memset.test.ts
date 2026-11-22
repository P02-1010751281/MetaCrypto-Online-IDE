// @vitest-environment jsdom
/**
 * C3.45 切片验收：`memset` 的定长填充。
 *
 * 缺口：C 参考实现常用 `memset(buf, 0, N)` 清缓冲区、用 `memset(buf, 0xFF, 4)` 填哨兵；
 * 旧口径只有一句「调用 memset 在本翻译单元里没有定义」，整条语句丢掉。它与 C3.44 的
 * `memcpy` 是同一套合成循环，但语义更窄：只写不读，且写的是**字节**。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **逐值相同**：五份函数生成的 Python 与 gcc 16.2.1 实编实跑同一串读数。
 *   2. **改写形态**：`memset(d, v, n)` → `for i_memset in range(0, n): d[o+i] = v`，
 *      块是既有 `ctrl_range` + 原生 `lists_setIndex`，不新增块类型。
 *   3. **有符号 8 位按位型折值**：`int8_t` 上 `memset(buf, 0xFF, n)` 写进去读出来是 −1，不是 255。
 *   4. **只承认定长字节填充**：填充值不是 0–255 字面量、长度不是字面量、元素宽度不是 8 位、
 *      越出声明长度、`&buf[i]` 取址形态、参数个数不是 3——逐条诊断后丢这条语句。
 *   5. **同名函数不抢**：本翻译单元自己定义了 `memset` 时按普通调用走，不合成循环。
 *   6. **V1 归一**：合成出的循环 / 下标写 / 被吸收的调用都折算掉，parity 全行相等。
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
import { compareParity } from '@/services/ai-helper/reverse/c/parity';
import { cToIr } from '@/services/ai-helper/reverse/c/ir';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import { irToWorkspace } from '@/services/ai-helper/reverse/ast/blocks';
import type { SerializedBlock, SerializedWorkspace } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

const SAMPLE = readFileSync(
  resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c345/memset/sample.c'),
  'utf8',
);

/** 同一份样本经 gcc 16.2.1 实编实跑（`driver.c`）的一行读数。 */
const GCC = '9 clear=0,0,0,9,0,0,0,0 515 ff=255,255,255,255,5,6,7,8 181 off=1,2,3,4,90,90,90,90 1 signed=-1,-1,3,6,8 8';

/** 与工作区入口（`cSourceToWorkspace`）同一组选项：宏求值、窄化掩码与摊平都打开。 */
const ENTRY_OPTIONS = {
  expandMacros: true,
  maskNarrowing: true,
  flattenMultiDim: true,
  ternaryExpr: true,
  flattenStructs: true,
  constArrayLengths: true,
} as const;

const PY_DRIVER = `
a = [1, 2, 3, 4, 5, 6, 7, 8]
def show(label, arr):
    print(f" {label}=" + ",".join(str(v) for v in arr), end="")
o = a[:]
print(clear_mark(o), end="")
show("clear", o)
o = a[:]
print(f" {fill_ff(o)}", end="")
show("ff", o)
o = a[:]
print(f" {fill_off(o)}", end="")
show("off", o)
s = a[:]
print(f" {fill_signed(s)} signed={s[0]},{s[3]},{s[4]},{s[5]},{s[7]}", end="")
print(f" {local_zero(a)}")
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

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
}

function typesOf(state: SerializedWorkspace): string[] {
  const types: string[] = [];
  walk(state.blocks.blocks as SerializedBlock[], (block) => types.push(block.type));
  return types;
}

function unsupportedDetails(source: string): string[] {
  const result = cSourceToWorkspace(source, { fileName: 'probe.c' });
  return (result.state.diagnostics ?? [])
    .filter((diag) => diag.reason === 'unsupported')
    .map((diag) => diag.detail ?? '');
}

describe('C3.45：memset 的定长填充', () => {
  it('正例：五份函数整份落块，生成代码读数与 gcc 逐项相等', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    expect(result.error).toBeUndefined();
    expect(result.functions).toBe(5);
    const code = generate(result.state);
    // 生成代码里不该再有 memset 调用（循环变量名 `i_memset` 里含这个词，按调用形态判）。
    expect(code).not.toContain('memset(');
    expect(runPython(code, PY_DRIVER)).toBe(GCC);
  });

  it('改写形态：每条 memset 落一个 ctrl_range + 一次原生下标写', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    const types = typesOf(result.state);
    // 样本里 5 条 memset，没有别的循环 → 5 个 ctrl_range。
    expect(types.filter((type) => type === 'ctrl_range')).toHaveLength(5);
    expect(types).toContain('lists_setIndex');
    const code = generate(result.state);
    expect(code).toContain('for i_memset in range(0, 8)');
    expect(code).toContain('out[(4 + i_memset)] = 90');
    // 有符号 8 位：0xFF 折成 −1，不是 255。
    expect(code).toContain('out[i_memset] = (-1)');
  });

  it('V1 归一：合成出的循环与下标写折算后 parity 全行相等', () => {
    const parsed = parseC(SAMPLE, ENTRY_OPTIONS);
    const mapping = cToIr(parsed);
    const parity = compareParity(parsed, mapping, irToWorkspace(mapping.ir));
    const failed = parity.rows.filter((row) => !row.ok)
      .map((row) => `${row.construct}: c=${row.c} derived=${row.derived}`);
    expect(failed).toEqual([]);
    // memset 只合成写，`synthRanges`（memcpy 的读+写）必须保持 0。
    expect(mapping.synthRanges).toBe(0);
    expect(mapping.memsetRanges).toBe(5);
    expect(mapping.consumedCalls).toBe(5);
  });

  it('阴性：填充值 / 长度 / 元素宽度 / 越界 / 取址形态 / 参数个数都只记诊断', () => {
    const variableValue = `
      void f(uint8_t out[8], int k) {
        memset(out, k, 4);
      }
    `;
    expect(unsupportedDetails(variableValue)).toContain(
      'memset 的填充值必须是 0–255 的整数字面量（变量按字节取模、且块模型每轮重算一次，C 只算一次）',
    );

    const hugeValue = `
      void f(uint8_t out[8]) {
        memset(out, 256, 4);
      }
    `;
    expect(unsupportedDetails(hugeValue)).toContain(
      'memset 的填充值必须是 0–255 的整数字面量（变量按字节取模、且块模型每轮重算一次，C 只算一次）',
    );

    const nonLiteral = `
      void f(uint8_t out[8], int n) {
        memset(out, 0, n);
      }
    `;
    expect(unsupportedDetails(nonLiteral)).toContain(
      'memset 的长度必须是正整数字面量（对象式宏会先按整数常量表达式求值）',
    );

    const wideElement = `
      void f(uint64_t out[4]) {
        memset(out, 0, 32);
      }
    `;
    expect(unsupportedDetails(wideElement)).toContain(
      'memset 只在 8 位元素数组上逐值等价：out 的元素类型是 uint64_t',
    );

    const outOfRange = `
      void f(uint8_t out[8]) {
        memset(out + 6, 0, 4);
      }
    `;
    expect(unsupportedDetails(outOfRange)).toContain('memset 写 out[6…10) 超出声明长度 8');

    const addressOf = `
      void f(uint8_t out[8]) {
        memset(&out[2], 0, 2);
      }
    `;
    expect(unsupportedDetails(addressOf)).toContain(
      'memset 的目标只承接「数组名」或「数组名 + 偏移」（`buf + 4`）',
    );

    const twoArgs = `
      void f(uint8_t out[8]) {
        memset(out, 0);
      }
    `;
    expect(unsupportedDetails(twoArgs)).toContain('只承接 memset(目标, 填充值, 长度) 三参数形式');
  });

  it('阴性：本翻译单元自己定义 memset 时按普通调用走，不合成循环', () => {
    const ownMemset = `
      void memset(uint8_t *buf, int value, int n) {
        int i;
        for (i = 0; i < n; i++) buf[i] = (uint8_t)value;
      }
      int f(uint8_t out[8]) {
        memset(out, 7, 3);
        return out[0];
      }
    `;
    const result = cSourceToWorkspace(ownMemset, { fileName: 'own.c' });
    const code = generate(result.state);
    expect(code).not.toContain('for i_memset');
    expect(code).toContain('memset(out, 7, 3)');
  });

  it('阴性：合成循环变量与 C 里已有名字冲突时换名，不覆盖用户的变量', () => {
    const clash = `
      void f(uint8_t out[8]) {
        int i_memset = 7;
        memset(out, 0, 8);
        out[0] = i_memset;
      }
    `;
    const result = cSourceToWorkspace(clash, { fileName: 'clash.c' });
    const code = generate(result.state);
    expect(code).toContain('for i_memset2 in range(0, 8)');
    expect(code).toContain('i_memset = 7');
    expect(code).toContain('out[0] = (crypto_to_uint32(i_memset) & crypto_to_uint32(255))');
  });
});
