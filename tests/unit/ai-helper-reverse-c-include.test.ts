// @vitest-environment jsdom
/**
 * C3.11 切片验收：**多翻译单元**（本地 `#include "x.c"` 合并）与**大数组零初值**。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **值语义逐值相同**：C 的 `#include` 是文本包含，把被包含文件正文替换掉那一行是
 *      同构的改写；`uint8_t rk[176]` 是一段连续内存，`[0] * 176` 与逐项写 0 等价。
 *      ground truth 由本机 gcc 16.2.1 实编实跑两份 `.c` 取得，并与 FIPS 197 附录 C.1
 *      的 AES-128 ECB 输出（`69c4e0d8…`）对上。
 *   2. **不猜**：尖括号系统头（`<stdint.h>`）没有正文可并，永不合并；被包含文件没提供时
 *      原样留给预处理层报「未展开」，不假装读到了；成环 / 重复 / 层数过深各一条诊断，
 *      不无限递归、不静默。
 *   3. **默认口径不动**：`parseC` 不知道包含这回事（它只收一份文本），C1 parity 与 `.mjs`
 *      原型逐字段相等；不开 `includes` 时 `cSourceToWorkspace` 的读数与上一片逐字相同。
 *   4. **诊断指回原文件**：合并后 `jia-aes-round.c` 的第 26 行必须显示成「第 26 行」而不是
 *      合并文本的第 26 行，`detail` 里带文件名——否则用户会去主文件里找一行不存在的代码。
 *   5. **能跑起来**：`yi-aes-ecb.c` + `jia-aes-round.c` 从 12 条诊断（7 条「调用没定义」）
 *      变成 6 条（全是漂移或系统头），生成代码在 CPython 里跑出官方向量。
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
import { spliceLocalIncludes } from '@/services/ai-helper/reverse/c/includes';
import { cToIr } from '@/services/ai-helper/reverse/c/ir';
import { compareParity } from '@/services/ai-helper/reverse/c/parity';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import { irToWorkspace } from '@/services/ai-helper/reverse/ast/blocks';
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

const SAMPLES_DIR = resolve(process.cwd(), 'experiments/ai-helper-2026-11-14/p3/samples');
const JIA = readFileSync(resolve(SAMPLES_DIR, 'jia-aes-round.c'), 'utf8');
const YI = readFileSync(resolve(SAMPLES_DIR, 'yi-aes-ecb.c'), 'utf8');

/**
 * gcc 16.2.1（`gcc -std=c99 -O2`，`yi-aes-ecb.c` 经 `#include "jia-aes-round.c"` 并入）：
 * AES-128 ECB 单块加密，密钥 `00…0f`、明文 `00 11 22 … ff` →
 * `69c4e0d86a7b0430d8cdb78070b4c55a`（= FIPS 197 附录 C.1）。
 */
const AES_KEY = '000102030405060708090a0b0c0d0e0f';
const AES_PT = '00112233445566778899aabbccddeeff';
const AES_CT = '69c4e0d86a7b0430d8cdb78070b4c55a';

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
}

function countBlocks(state: ReturnType<typeof cSourceToWorkspace>['state']): number {
  let total = 0;
  walk(state.blocks.blocks as SerializedBlock[], () => { total += 1; });
  return total;
}

function generate(state: ReturnType<typeof cSourceToWorkspace>['state']): string {
  const ws = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(
      { blocks: state.blocks, variables: state.variables } as never,
      ws,
    );
    return pythonGenerator.workspaceToCode(ws);
  } finally {
    ws.dispose();
  }
}

function runPython(code: string, driver: string): string {
  return execFileSync('python3', ['-c', `${code}\n${driver}`], { encoding: 'utf8' }).trim();
}

function byteList(hex: string): string {
  return `[${(hex.match(/../g) ?? []).map((byte) => `0x${byte}`).join(', ')}]`;
}

/** 一组文件的附带源码表：键是文件名，值是正文。 */
function includesOf(files: Record<string, string>): ReadonlyMap<string, string> {
  return new Map(Object.entries(files));
}

describe('C3.11：本地 #include 合并 + 大数组零初值', () => {
  it('正例：yi-aes-ecb.c 并入 jia-aes-round.c，生成代码跑出 FIPS 197 附录 C.1（gcc 同值）', () => {
    const result = cSourceToWorkspace(YI, {
      fileName: 'yi-aes-ecb.c',
      includes: includesOf({ 'jia-aes-round.c': JIA }),
    });
    // 118 个函数的签名都在：jia 的 6 个 + yi 的 2 个。
    expect(result.functions).toBe(8);
    expect(result.includes).toEqual(['jia-aes-round.c']);
    // 12 条 → 6 条：7 条「调用没定义」消失，`rk[176]` 从「超上限不落块」变成「零初值」（漂移）。
    expect(result.state.diagnostics.map((diag) => diag.detail)).toEqual([
      '文件 jia-aes-round.c：预处理行未展开：#include <stdint.h>',
      '文件 jia-aes-round.c：局部数组 t[16] 在 C 里未初始化，块模型按全 0 初值生成',
      '文件 jia-aes-round.c：整数除法按向下取整落块：C 向零截断，仅当被除数或除数为负数且不整除时结果不同',
      'for 不是「init; i < B; i++」的规范形态，按 while + 显式步进落块',
      '局部数组 rk[176] 在 C 里未初始化，块模型按全 0 初值生成',
      '局部数组 rk16[16] 在 C 里未初始化，块模型按全 0 初值生成',
    ]);
    // 行号映回原文件：jia 的 `#include <stdint.h>` 在它自己的第 4 行，不在合并文本的第 7 行。
    const includeDiag = result.state.diagnostics[0];
    expect(includeDiag.line).toBe(4);
    expect(includeDiag.text).toBe('#include <stdint.h>');
    // 主文件的诊断不带文件前缀，被包含文件的带。
    expect(result.state.diagnostics.some((diag) => (diag.detail ?? '').startsWith('文件 '))).toBe(true);
    expect(result.state.diagnostics.filter((diag) => (diag.detail ?? '').includes('调用'))).toHaveLength(0);

    const code = generate(result.state);
    // 大数组零初值走原生 `lists_repeat`（`[0] * 176`），不是 176 项字面量；
    // 16 项的 `rk16` 没到上限，仍是列表字面量——上限口径只在超过 64 项时换写法。
    expect(code).toContain('rk = [0] * 176');
    expect(code).not.toContain('rk = [0, 0');
    expect(code).toContain('rk16 = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]');
    const printed = runPython(code, [
      `key = ${byteList(AES_KEY)}`,
      `pt = ${byteList(AES_PT)}`,
      'out = [0] * 16',
      'aes_ecb_block(pt, key, out)',
      "print(''.join(f'{byte:02x}' for byte in out))",
    ].join('\n'));
    expect(printed).toBe(AES_CT);
  });

  it('阴性对照：不给附带文件时读数与上一片逐字相同（不并、不猜、不静默）', () => {
    const result = cSourceToWorkspace(YI, { fileName: 'yi-aes-ecb.c' });
    expect(result.includes).toEqual([]);
    const details = result.state.diagnostics.map((diag) => diag.detail ?? '');
    // 包含行仍未展开，且没有任何「文件 X：」前缀——单文件输入一个字段都不动。
    expect(details).toContain('预处理行未展开：#include "jia-aes-round.c"');
    expect(details.some((detail) => detail.startsWith('文件 '))).toBe(false);
    // 被包含文件里的函数确实不在本翻译单元：`xtime` 一处 + 第 24 行四处 + 第 27 行三处。
    expect(details.filter((detail) => detail.includes('在本翻译单元里没有定义'))).toHaveLength(8);
    // 大数组口径变了（C3.11 第二部分），但仍是「一条诊断、不落字面量」：不再是「超上限不落块」。
    expect(details).toContain('局部数组 rk[176] 在 C 里未初始化，块模型按全 0 初值生成');
    expect(details.some((detail) => detail.includes('超过列表块上限'))).toBe(false);
  });

  it('阴性对照：尖括号系统头永不合并（即使附带文件里恰好有同名文件）', () => {
    const source = [
      '#include <stdint.h>',
      'uint8_t f(void) {',
      '  return 1;',
      '}',
    ].join('\n');
    const result = cSourceToWorkspace(source, {
      fileName: 'main.c',
      includes: includesOf({ 'stdint.h': 'uint8_t g(void) { return 2; }' }),
    });
    expect(result.includes).toEqual([]);
    expect(result.functions).toBe(1);
    expect(result.state.diagnostics.map((diag) => diag.detail)).toEqual([
      '预处理行未展开：#include <stdint.h>',
    ]);
  });

  it('成环 / 重复 / 路径名各一条诊断，且都不无限递归', () => {
    const cycle = spliceLocalIncludes(
      '#include "b.c"\nint a(void) { return 1; }',
      'a.c',
      (spec) => ({ 'b.c': '#include "a.c"\nint b(void) { return 2; }' })[spec],
    );
    expect(cycle.diagnostics.map((diag) => diag.code)).toEqual(['include-cycle']);
    expect(cycle.files).toEqual(['b.c']);

    const duplicate = spliceLocalIncludes(
      '#include "b.c"\n#include "b.c"\nint a(void) { return 1; }',
      'a.c',
      () => 'int b(void) { return 2; }',
    );
    expect(duplicate.files).toEqual(['b.c']);
    expect(duplicate.diagnostics.map((diag) => diag.code)).toEqual(['include-duplicate']);
    // 重复包含按 C 语义提示：C 里会重复展开、通常报重复定义；这里只并一次（块照常可用）。
    expect(duplicate.diagnostics[0].kind).toBe('semantic-drift');
    expect(duplicate.diagnostics[0].message).toContain('重复定义');
    expect(duplicate.diagnostics[0].message).toContain('b.c');
    // 第二条包含被换成空行，行数对齐不变。
    expect(duplicate.origin).toHaveLength(3);

    // 带目录的写法按文件名找附带文件：浏览器里没有目录语义。
    const nested = spliceLocalIncludes(
      '#include "src/b.c"\nint a(void) { return 1; }',
      'a.c',
      (spec) => (spec === 'b.c' ? 'int b(void) { return 2; }' : undefined),
    );
    expect(nested.files).toEqual(['b.c']);
    expect(nested.origin.map((from) => from.file)).toEqual(['b.c', 'a.c']);
  });

  it('行尾注释的包含照样并（注释只认同一行内能闭合的形态）', () => {
    const source = [
      '#include "b.c"  // 轮函数',
      '#  include   "c.c"   /* 口令扩展 */',
      'int a(void) {',
      '  return 1;',
      '}',
    ].join('\n');
    const merged = spliceLocalIncludes(source, 'a.c', (spec) => ({
      'b.c': 'int b(void) { return 2; }',
      'c.c': 'int c(void) { return 3; }',
    })[spec]);
    // 两行都并进来，注释不影响文件名（与 C 预处理「取完引号内文件名后忽略余下」同构）。
    expect(merged.files).toEqual(['b.c', 'c.c']);
    expect(merged.diagnostics).toEqual([]);
    expect(parseC(merged.text).constructCounts.functions).toBe(3);

    // 一行判据的边界：块注释若跨行闭合，这一行不算包含，原样留给预处理层报「未展开」。
    const unterminated = '#include "b.c" /* 跨行\n注释 */\nint a(void) { return 1; }';
    const kept = spliceLocalIncludes(unterminated, 'a.c', () => 'int b(void) { return 2; }');
    expect(kept.files).toEqual([]);
    expect(kept.text.split('\n')[0]).toBe('#include "b.c" /* 跨行');
  });

  it('默认口径不动：parseC 不合并、不记来源，C1 parity 的输入逐字相同', () => {
    // `parseC` 只收一份文本；`#include "x.c"` 在它眼里仍是一行预处理，与上一片相同。
    const plain = parseC(YI);
    expect(plain.diagnostics.map((diag) => diag.code)).toContain('preprocessor');
    expect(plain.constructCounts.functions).toBe(2);
    // 合并是入口层的事：合并后的 AST 计数是两份文件之和，解析器本身不知道这件事。
    const merged = spliceLocalIncludes(YI, 'yi-aes-ecb.c', () => JIA);
    expect(merged.files).toEqual(['jia-aes-round.c']);
    expect(parseC(merged.text).constructCounts.functions).toBe(8);
  });

  it('大数组判据：≤64 项仍是列表字面量，>64 项无初值走 lists_repeat，有整数字面量初值的大表走 data_int_list', () => {
    const small = [
      '#include <stdint.h>',
      'uint8_t f(void) {',
      '  uint8_t m[4];',
      '  m[0] = 1;',
      '  return m[0];',
      '}',
    ].join('\n');
    expect(generate(cSourceToWorkspace(small).state)).toContain('m = [0, 0, 0, 0]');

    const big = [
      '#include <stdint.h>',
      'uint8_t f(void) {',
      '  uint8_t m[65];',
      '  m[0] = 1;',
      '  return m[0];',
      '}',
    ].join('\n');
    const bigResult = cSourceToWorkspace(big);
    expect(generate(bigResult.state)).toContain('m = [0] * 65');
    expect(bigResult.state.diagnostics.map((diag) => diag.detail)).toEqual([
      '预处理行未展开：#include <stdint.h>',
      '局部数组 m[65] 在 C 里未初始化，块模型按全 0 初值生成',
    ]);

    // 全局表没有「未初始化」这回事：>64 项且元素全是整数字面量时落 `data_int_list`（C3.19），
    // 不再整表丢弃；数据不进画布，生成代码仍是扁平列表。
    const globalTable = [
      '#include <stdint.h>',
      `static const uint8_t T[65] = { ${Array.from({ length: 65 }, (_, i) => i).join(', ')} };`,
      'uint8_t f(void) { return T[0]; }',
    ].join('\n');
    const tableResult = cSourceToWorkspace(globalTable);
    expect(JSON.stringify(tableResult.state.blocks)).toContain('data_int_list');
    expect(tableResult.state.diagnostics.map((diag) => diag.detail ?? '')
      .some((detail) => detail.includes('表数据不落块'))).toBe(false);
  });

  it('V1 归一：合并没有引入新的偏差（合并后的差异行与 yi 单文件逐行相同）', () => {
    const opts = { expandMacros: true, maskNarrowing: true, flattenMultiDim: true } as const;
    const deviations = (source: string): string[] => {
      const parsed = parseC(source, opts);
      const mapping = cToIr(parsed);
      return compareParity(parsed, mapping, irToWorkspace(mapping.ir)).rows
        .filter((row) => !row.ok)
        .map((row) => `${row.construct}: ${row.derived - row.c}`);
    };
    // 偏差是「工作区块侧比 C 侧多/少多少」的差值：合并后的每一项都必须与 yi 单文件相等
    // （绝对计数是两份文件相加，差值不会因为合并且变）。jia 那一半本身逐项相等（差值 0）。
    const merged = spliceLocalIncludes(YI, 'yi-aes-ecb.c', () => JIA);
    expect(deviations(merged.text)).toEqual(deviations(YI));
    // 这四项偏差都来自 yi 的非规范 `for`（按 while + 显式步进落块，V1 里没有归一项）。
    expect(deviations(merged.text)).toEqual([
      'for: -1',
      'while: 1',
      'indexReads: 4',
      'binaryOps: 4',
      'binop -: 4',
    ]);
    // jia 自己那一半是干净的：单文件 jia 的 V1 全行相等。
    const jia = parseC(JIA, opts);
    const jiaMapping = cToIr(jia);
    expect(compareParity(jia, jiaMapping, irToWorkspace(jiaMapping.ir)).ok).toBe(true);
    // 两份文件的结构计数相加：函数 8、顶层 1（jia 的 SBOX 表）。
    const mergedParsed = parseC(merged.text, opts);
    expect(mergedParsed.constructCounts.functions).toBe(8);
    // jia 的 `SBOX[256]` 是唯一的文件级声明（yi 没有全局量）。
    expect(mergedParsed.globals.map((decl) => decl.name)).toEqual(['SBOX']);
  });

  it('块数：单独 jia 210 块、单独 yi 183 块，合并后 406 块（此前丢掉的 8 处调用落地）', () => {
    const merged = cSourceToWorkspace(YI, {
      fileName: 'yi-aes-ecb.c',
      includes: includesOf({ 'jia-aes-round.c': JIA }),
    });
    expect(countBlocks(merged.state)).toBe(406);
    // C3.42：jia 的四枚实参转换（`xtime(a0 ^ a1)` 一类）各 2 块，202 → 210。
    expect(countBlocks(cSourceToWorkspace(JIA).state)).toBe(210);
    // 单独解析 yi 是 183 块：`SBOX` 的定义在没并进来的 include 里，`t[1..3] = SBOX[...]` 的
    // 三个下标右值读不出元素类型，按「可能超范围」补了保守掩码（C3.41，3 枚掩码 = 6 块）；
    // 8 处调用的调用块与实参块此前整条丢掉。
    const alone = cSourceToWorkspace(YI, { fileName: 'yi-aes-ecb.c' });
    expect(countBlocks(alone.state)).toBe(183);
    // 合并后 SBOX 已知、调用目标都在同一份翻译单元：差 13 块是调用落地（调用块 + 实参块）。
    expect(406 - countBlocks(alone.state) - 210).toBe(13);
    // 合并后有 8 个 procedure（jia 6 + yi 2），调用的目标都在同一份翻译单元里。
    expect(merged.functions).toBe(8);
  });
});
