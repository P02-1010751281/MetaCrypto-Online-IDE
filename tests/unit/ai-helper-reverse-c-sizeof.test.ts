// @vitest-environment jsdom
/**
 * C3.51 切片验收：`sizeof` 按静态已知宽度折叠成整数字面量。
 *
 * 缺口：Kyber `ref/` 有四处 `sizeof(本地数组)`——`poly.c` 两处 `prf(buf, sizeof(buf), seed, nonce)`、
 * `symmetric-shake.c` 两处 `sizeof(extseed)` / `sizeof(extkey)`。旧口径把它当普通调用，记
 * 「调用 sizeof 在本翻译单元里没有定义」并丢掉**整条语句**：那 4 个调用因此也进不了工作区
 * （实参里有翻不出来的表达式）。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **逐值相同**：样本生成的 Python 与 gcc 16.2.1 实编实跑同一串读数 `147 15 15 1 8 8 24`。
 *   2. **只折静态已知宽度**：数组名（元素数 × 元素宽度）、标量名（声明类型宽度）、单 token 内建
 *      类型名三档；指针形参 / 未定长数组 / 表达式操作数 / 结构体与未知类型逐条诊断，不猜。
 *   3. **V1 归一**：C 侧把 `sizeof` 算一次调用，工作区里是常量——`calls` 行按 `sizeofFolds`
 *      折算，parity 全行相等。
 *   4. **LP64 同源**：`sizeof(long)` / `sizeof(size_t)` 复用 64 位判据那条「按 LP64」说明，
 *      一次翻译单元一条，不按处刷屏。
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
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
import type { SerializedWorkspace } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

const SAMPLE = readFileSync(
  resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c351/sizeof/sample.c'),
  'utf8',
);

/** 同一份样本经 gcc 16.2.1 实编实跑（驱动在同目录 `driver.c`）的一行读数。 */
const GCC = '147 15 15 1 8 8 24';

/** 与工作区入口（`cSourceToWorkspace`）同一组选项：宏求值、窄化掩码与摊平都打开。 */
const ENTRY_OPTIONS = {
  expandMacros: true,
  maskNarrowing: true,
  flattenMultiDim: true,
  ternaryExpr: true,
  flattenStructs: true,
  constArrayLengths: true,
} as const;

/** 四份函数按声明顺序调用；`fill` 的缓冲区按块模型的「列表」传。 */
const PY_DRIVER = `
out = [0, 0, 0, 0]
print(array_name(), scalar_name(), type_name(), end=' ')
r = fill(out)
print(out[0], out[1], out[2], r)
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

/** 一份源码走工作区入口后的全部诊断（`unsupported` 与 `semantic-drift` 都留着）。 */
function diagnosticsOf(source: string): { reason: string; detail?: string; text: string }[] {
  return cSourceToWorkspace(source, { fileName: 'probe.c' }).state.diagnostics ?? [];
}

describe('C3.51：sizeof 折叠', () => {
  it('正例：四份函数整份落块，生成代码读数与 gcc 逐项相等', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    expect(result.error).toBeUndefined();
    expect(result.functions).toBe(4);
    const code = generate(result.state);
    expect(runPython(code, PY_DRIVER)).toBe(GCC);
    // 生成代码里不该再有 sizeof，也不该有「调用 sizeof」这句诊断。
    expect(code).not.toContain('sizeof');
    expect(diagnosticsOf(SAMPLE).filter((diag) => diag.text.includes('sizeof'))).toEqual([]);
  });

  it('落盘：生成代码与驱动一起写出，便于人工复核', () => {
    const code = generate(cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' }).state);
    mkdirSync('.gate-logs/c351', { recursive: true });
    writeFileSync('.gate-logs/c351/generated.py', `${code}\n${PY_DRIVER}\n`);
    expect(code).toContain('def array_name()');
    // 循环边界就是折出来的 8。
    expect(code).toContain('range(0, 8)');
  });

  it('V1 归一：C 侧把 sizeof 算一次调用，按 sizeofFolds 折算后 parity 全行相等', () => {
    const parsed = parseC(SAMPLE, ENTRY_OPTIONS);
    const mapping = cToIr(parsed);
    const parity = compareParity(parsed, mapping, irToWorkspace(mapping.ir));
    const failed = parity.rows.filter((row) => !row.ok)
      .map((row) => `${row.construct}: c=${row.c} derived=${row.derived}`);
    expect(failed).toEqual([]);
    // 14 处：array_name 3 + scalar_name 4 + type_name 4 + fill 3（循环条件 / 下标 / 返回值）。
    expect(mapping.sizeofFolds).toBe(14);
  });

  it('LP64：`sizeof(long)` / `sizeof(size_t)` 折 8，口径说明每翻译单元一条', () => {
    const source = `
      long f(void) {
        return sizeof(long) + sizeof(size_t);
      }
    `;
    const parsed = parseC(source);
    const mapping = cToIr(parsed);
    // 返回口是 64 位：两个 8 相加后再接一次 32 → 64 位扩宽（常量本身按 8 折）。
    const returns = JSON.stringify(mapping.ir.procedures[0]?.returns);
    expect(returns).toContain('"kind":"int64conv"');
    expect(returns.match(/"value":"8"/g)).toHaveLength(2);
    const lp64 = mapping.ir.diagnostics.filter((diag) => diag.code === 'wide-abi-lp64');
    expect(lp64).toHaveLength(1);
    expect(lp64[0]?.reason).toBe('semantic-drift');
    expect(mapping.sizeofFolds).toBe(2);
  });

  it('折出的常量接 64 位形参：按无符号零扩展，不记「符号性无法判定」', () => {
    const source = `
      void take(uint8_t out[8], const uint8_t src[8], size_t n) {
        out[0] = src[0];
      }
      void f(uint8_t out[8], const uint8_t src[8]) {
        uint8_t buf[8];
        take(out, src, sizeof(buf));
        out[0] = buf[0];
      }
    `;
    const mapping = cToIr(parseC(source, ENTRY_OPTIONS));
    // `sizeof` 的类型是 size_t（无符号）：实参加宽走零扩展，不该再有一条「符号性无法判定」。
    expect(mapping.ir.diagnostics.filter((diag) => diag.code === 'wide-source-sign')).toEqual([]);
    // 但 `size_t` 形参本身仍要留一条 LP64 口径说明（这条是真假设，不是噪声）。
    expect(mapping.ir.diagnostics.filter((diag) => diag.code === 'wide-abi-lp64')).toHaveLength(1);
  });

  it('阴性：指针形参 / 表达式操作数 / 结构体与未知类型各记一条，不猜宽度', () => {
    const pointer = `
      void f(uint8_t *in) {
        uint8_t b[2];
        b[0] = (uint8_t)sizeof(in);
      }
    `;
    expect(diagnosticsOf(pointer).map((diag) => diag.detail)).toContain(
      'sizeof(in) 的长度读不出来（指针形参或未定长数组），不按元素宽度折',
    );

    const operand = `
      void f(uint8_t out[2], const uint8_t src[4]) {
        out[0] = (uint8_t)sizeof(src[0]);
      }
    `;
    expect(diagnosticsOf(operand).map((diag) => diag.detail)).toContain(
      'sizeof 只承接变量名或类型名：下标 / 成员 / 解引用这类表达式操作数没有对应块',
    );

    // C3.54 之后结构体类型名有承接了：`sizeof(poly)` 按 C 的存储布局折成 512，这里不再记
    // 「宽度不可知」。阴性对照只剩「字段布局读不出来」那一档（见 C3.54 的单测）。
    const structType = `
      typedef struct { int16_t c[256]; } poly;
      int f(void) {
        return (int)sizeof(poly);
      }
    `;
    const structDetails = diagnosticsOf(structType).map((diag) => diag.detail ?? '');
    expect(structDetails.some((detail) => detail.includes('sizeof(poly)'))).toBe(false);

    // C3.56 起 `float` / `double` 有布局宽度（4 / 8）：`sizeof(double)` 折成 8，不再诊断。
    // 阴性对照改用扩展精度——`long double` 的宽度与对齐按平台而异，不折。
    const unknown = `
      int f(void) {
        return (int)sizeof(long double);
      }
    `;
    expect(diagnosticsOf(unknown).map((diag) => diag.detail)).toContain(
      'sizeof(long double) 的类型「long double」没有登记字节宽度（void / 指针 / long double / 未登记的类型名），不猜',
    );

    // 参数个数不是 1：也不当成普通调用，给一条自己的诊断。
    const twoArgs = `
      int f(void) {
        return (int)sizeof(1, 2);
      }
    `;
    expect(diagnosticsOf(twoArgs).map((diag) => diag.detail)).toContain('sizeof 只承接一个操作数');
  });
});
