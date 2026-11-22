// @vitest-environment jsdom
/**
 * C3.44 切片验收：`memcpy` 的定长字节拷贝。
 *
 * 缺口：Kyber `ref/` 用 `memcpy(r+KYBER_POLYVECBYTES, seed, KYBER_SYMBYTES)` 这类调用拼缓冲区
 * （`indcpa.c` 3 处、`symmetric-shake.c` 2 处）；旧口径只有一句「调用 memcpy 没有定义」，
 * 整条语句丢掉，`pack_pk` / `unpack_pk` / `kyber_shake128_absorb` 的函数体全空。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **逐值相同**：五份函数生成的 Python 与 gcc 16.2.1 实编实跑同一串读数 `1 5 36 12 13 9 13 100 6`。
 *   2. **改写形态**：`memcpy(d, s, n)` → `for i_memcpy in range(0, n): d[o1+i] = s[o2+i]`，
 *      块是既有 `ctrl_range` + 原生 `lists_getIndex` / `lists_setIndex`，不新增块类型。
 *   3. **只承认定长字节拷贝**：长度不是字面量、元素不是 8 位、越出声明长度、`&buf[i]` 取址形态、
 *      参数个数不是 3——逐条诊断后丢这条语句，不猜。
 *   4. **V1 归一**：合成出的循环 / 下标读写 / 被吸收的调用都折算掉，parity 全行相等。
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
  resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c344/memcpy/sample.c'),
  'utf8',
);

/** 同一份样本经 gcc 16.2.1 实编实跑（`driver.c`）的一行读数。 */
const GCC = '1 5 36 12 13 9 13 100 6';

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
a = [1, 2, 3, 4]
b = [5, 6, 7, 8]
out = [0] * 8
src = [9, 10, 11, 12, 13, 14, 15, 16]
lo = [0] * 4
hi = [0] * 4
dst = [0] * 8
pack(out, a, b)
split(src, lo, hi)
double_off(dst, src)
print(out[0], out[4], checksum(out), lo[3], hi[0], dst[0], dst[4], checksum(dst), local_copy(a, b))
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

describe('C3.44：memcpy 的定长字节拷贝', () => {
  it('正例：五份函数整份落块，生成代码读数与 gcc 逐项相等', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    expect(result.error).toBeUndefined();
    expect(result.functions).toBe(5);
    const code = generate(result.state);
    // 生成代码里不该再有 memcpy 调用（循环变量名 `i_memcpy` 里含这个词，按调用形态判）。
    expect(code).not.toContain('memcpy(');
    expect(runPython(code, PY_DRIVER)).toBe(GCC);
  });

  it('改写形态：每条 memcpy 落一个 ctrl_range + 一对原生下标读写', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    const types = typesOf(result.state);
    // 样本里 8 条 memcpy（pack 2 + split 2 + double_off 2 + local_copy 2），
    // 加上 `checksum` 自己那个 for → 9 个 ctrl_range。
    expect(types.filter((type) => type === 'ctrl_range')).toHaveLength(9);
    expect(types).toContain('lists_getIndex');
    expect(types).toContain('lists_setIndex');
    const code = generate(result.state);
    expect(code).toContain('for i_memcpy in range(0, 4)');
    // 目标偏移 → `out[(4 + i_memcpy)] = ...`；两侧偏移 → 两边各一个加法。
    expect(code).toContain('(4 + i_memcpy)');
    expect(code).toContain('dst[(4 + i_memcpy)] = (src[(4 + i_memcpy)])');
  });

  it('V1 归一：合成出的循环与下标读写折算后 parity 全行相等', () => {
    const parsed = parseC(SAMPLE, ENTRY_OPTIONS);
    const mapping = cToIr(parsed);
    const parity = compareParity(parsed, mapping, irToWorkspace(mapping.ir));
    const failed = parity.rows.filter((row) => !row.ok)
      .map((row) => `${row.construct}: c=${row.c} derived=${row.derived}`);
    expect(failed).toEqual([]);
    expect(mapping.synthRanges).toBe(8);
    expect(mapping.consumedCalls).toBe(8);
  });

  it('阴性：不定长 / 非 8 位元素 / 越界 / 取址形态 / 参数个数都只记诊断', () => {
    const nonLiteral = `
      void f(uint8_t out[8], const uint8_t src[8], int k) {
        memcpy(out, src, k);
      }
    `;
    expect(unsupportedDetails(nonLiteral)).toContain(
      'memcpy 的长度必须是正整数字面量（对象式宏会先按整数常量表达式求值）',
    );

    const wideElement = `
      void f(uint16_t out[8], const uint16_t srcBuf[8]) {
        memcpy(out, srcBuf, 4);
      }
    `;
    expect(unsupportedDetails(wideElement)).toContain(
      'memcpy 只在 8 位元素数组上逐值等价：out 的元素类型是 uint16_t',
    );

    const outOfRange = `
      void f(uint8_t out[8], const uint8_t src[8]) {
        memcpy(out + 6, src, 4);
      }
    `;
    expect(unsupportedDetails(outOfRange)).toContain('memcpy 写 out[6…10) 超出声明长度 8');

    const addressOf = `
      void f(uint8_t out[8], const uint8_t src[8]) {
        memcpy(&out[2], src, 2);
      }
    `;
    expect(unsupportedDetails(addressOf)).toContain(
      'memcpy 的目标与源只承接「数组名」或「数组名 + 偏移」（`buf + 4`）',
    );

    const twoArgs = `
      void f(uint8_t out[8], const uint8_t src[8]) {
        memcpy(out, src);
      }
    `;
    expect(unsupportedDetails(twoArgs)).toContain('只承接 memcpy(目标, 源, 长度) 三参数形式');
  });

  it('阴性：合成循环变量与 C 里已有名字冲突时换名，不覆盖用户的变量', () => {
    const clash = `
      void f(uint8_t out[8], const uint8_t src[8]) {
        int i_memcpy = 7;
        memcpy(out, src, 8);
        out[0] = i_memcpy;
      }
    `;
    const result = cSourceToWorkspace(clash, { fileName: 'clash.c' });
    const code = generate(result.state);
    expect(code).toContain('for i_memcpy2 in range(0, 8)');
    expect(code).toContain('i_memcpy = 7');
    // 写进 uint8_t 元素时按 C 的窄化截断落掩码（C3.41），值仍是用户那个 7。
    expect(code).toContain('out[0] = (crypto_to_uint32(i_memcpy) & crypto_to_uint32(255))');
  });
});
