// @vitest-environment jsdom
/**
 * C3.52 切片验收：`sizeof` 的操作数是多词类型名 / `typedef` 标量别名。
 *
 * 缺口：C3.51 只承接「单 token 的内建整数类型名」（`sizeof(uint8_t)` / `sizeof(long)`）。真实
 * 参考实现里长度计算常写 `sizeof(unsigned int)`、`sizeof(unsigned long long int)`，或对
 * `typedef` 出来的标量别名（`uword` / `u8`）取 `sizeof`。修前解析器把 `unsigned` 当变量名、
 * `int` 当第二个 token，报语法错误并**整条语句丢弃**——语句没了，折出的常量也就进不了工作区。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **逐值相同**：样本生成的 Python 与 gcc 16.2.1 实编实跑同一串读数 `14 10 1 2 12 10 19`。
 *   2. **只宽类型名判据，不另存宽度**：`sizeof(` 之后先按 C 的类型名语法扫（限定符跳过、
 *      `typedef` 别名换基础类型），扫出整型就换成与 `sizeof(uint8_t)` 同一个 `call(sizeof,[ident])`
 *      形状，宽度仍由映射层的表判。
 *   3. **V1 归一**：C 侧把 `sizeof` 算一次调用，工作区里是常量——`calls` 行按 `sizeofFolds`
 *      折算，parity 全行相等。
 *   4. **不猜**：非整型（`float` / `void`）、未知别名、指针类型仍逐条诊断；默认口径（无
 *      `sizeofTypeNames`，即 C1 parity 基线）仍把多词 `sizeof` 当语法错误，行为逐字不变。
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
  resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c352/sizeof-types/sample.c'),
  'utf8',
);

/** 同一份样本经 gcc 16.2.1 实编实跑（驱动在同目录 `driver.c`）的一行读数。 */
const GCC = '14 10 1 2 12 10 19';

/** 与工作区入口（`cSourceToWorkspace`）同一组选项；C3.52 多打开 `sizeofTypeNames`。 */
const ENTRY_OPTIONS = {
  expandMacros: true,
  maskNarrowing: true,
  flattenMultiDim: true,
  ternaryExpr: true,
  flattenStructs: true,
  constArrayLengths: true,
  sizeofTypeNames: true,
} as const;

/** 四份函数按声明顺序调用；`mixed` 的缓冲区按块模型的「列表」传。 */
const PY_DRIVER = `
out = [0, 0, 0]
print(multiword(), alias_and_qual(), end=' ')
r = mixed(out)
print(out[0], out[1], out[2], r, end=' ')
print(scaled())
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

describe('C3.52：sizeof 的多词类型名 / typedef 别名', () => {
  it('正例：四份函数整份落块，生成代码读数与 gcc 逐项相等', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    expect(result.error).toBeUndefined();
    expect(result.functions).toBe(4);
    const code = generate(result.state);
    expect(runPython(code, PY_DRIVER)).toBe(GCC);
    // 生成代码里不该再有 sizeof，也不该有「调用 sizeof」这句诊断。
    expect(code).not.toContain('sizeof');
    expect(diagnosticsOf(SAMPLE).filter((diag) => (diag.detail ?? diag.text).includes('sizeof'))).toEqual([]);
  });

  it('落盘：生成代码与驱动一起写出，便于人工复核', () => {
    const code = generate(cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' }).state);
    mkdirSync('.gate-logs/c352', { recursive: true });
    writeFileSync('.gate-logs/c352/generated.py', `${code}\n${PY_DRIVER}\n`);
    // 多词类型名确实折成常量：`sizeof(unsigned int)` 是 4、`sizeof(unsigned long long int)` 是 8。
    expect(code).toContain('def multiword()');
    expect(code).toContain('return (4 + 2) + 8');
    // 别名 `uword`（unsigned long）折 8、`u8`（unsigned char）折 1。
    expect(code).toContain('return (1 + 8) + 1');
  });

  it('V1 归一：C 侧把 sizeof 算一次调用，按 sizeofFolds 折算后 parity 全行相等', () => {
    const parsed = parseC(SAMPLE, ENTRY_OPTIONS);
    const mapping = cToIr(parsed);
    const parity = compareParity(parsed, mapping, irToWorkspace(mapping.ir));
    const failed = parity.rows.filter((row) => !row.ok)
      .map((row) => `${row.construct}: c=${row.c} derived=${row.derived}`);
    expect(failed).toEqual([]);
    // 14 处：multiword 3 + alias_and_qual 3 + mixed 6（循环两处 + out[2] 两处 + 返回两处）+ scaled 2。
    expect(mapping.sizeofFolds).toBe(14);
  });

  it('别名与单词共用同一宽度表：uword=8、u8=1、unsigned int=4、short int=2、ull int=8', () => {
    const source = `
      typedef unsigned long uword;
      typedef unsigned char u8;
      int f(void) {
        return sizeof(uword) * 10000 + sizeof(u8) * 1000
             + sizeof(unsigned int) * 100 + sizeof(short int) * 10 + sizeof(unsigned long long int);
      }
    `;
    const code = generate(cSourceToWorkspace(source, { fileName: 'probe.c' }).state);
    expect(runPython(code, 'print(f())')).toBe('81428');
  });

  it('阴性：无宽度类型 / 扩展精度 / 未知别名 / 指针类型各记一条，不猜宽度', () => {
    // C3.56 起 `float` / `double` 有布局宽度（4 / 8）：`sizeof(float)` 折成 4，不再诊断。
    // 阴性对照改用 `void`、扩展精度（宽度按平台而异）与未登记的类型名。
    expect(diagnosticsOf('int f(void) { return (int)sizeof(void); }').map((diag) => diag.detail)).toContain(
      'sizeof(void) 的类型「void」没有登记字节宽度（void / 指针 / long double / 未登记的类型名），不猜',
    );
    expect(diagnosticsOf('int f(void) { return (int)sizeof(long double); }').map((diag) => diag.detail)).toContain(
      'sizeof(long double) 的类型「long double」没有登记字节宽度（void / 指针 / long double / 未登记的类型名），不猜',
    );
    expect(diagnosticsOf('int f(void) { return (int)sizeof(mytime); }').map((diag) => diag.detail)).toContain(
      'sizeof(mytime) 的类型「mytime」没有登记字节宽度（void / 指针 / long double / 未登记的类型名），不猜',
    );

    // 指针类型（`sizeof(unsigned int *)`）不按元素宽度编造：解析层扫到 `*` 就停，回到原诊断路径。
    const pointerType = parseC('int f(void) { return sizeof(unsigned int *); }', ENTRY_OPTIONS);
    expect(cToIr(pointerType).sizeofFolds).toBe(0);
    expect(pointerType.diagnostics.some((diag) => diag.kind === 'unsupported')).toBe(true);
  });

  it('回归：默认口径（无 sizeofTypeNames，即 C1 parity 基线）仍把多词 sizeof 当语法错误', () => {
    const plain = parseC('int f(void) { return sizeof(unsigned int); }');
    // 行为逐字不变：一条 parse-error，语句按子集外丢弃，没有折出常量。
    expect(plain.diagnostics.map((diag) => ({ kind: diag.kind, code: diag.code }))).toEqual([
      { kind: 'unsupported', code: 'parse-error' },
    ]);
    expect(cToIr(plain).sizeofFolds).toBe(0);
  });
});
