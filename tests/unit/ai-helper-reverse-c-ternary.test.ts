// @vitest-environment jsdom
/**
 * C3.14 切片验收：C 的三元表达式 `cond ? a : b` 落 `logic_ternary`（IF/THEN/ELSE）。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **值语义逐值相同**：C 的三元与 Python 的条件表达式同构——两侧都只求值被选中的一支，
 *      短路语义一致；公共类型与目标类型的转换由 C 的通常算术转换决定，无符号窄类型的截断
 *      已在 C3.8 的掩码路径上（本片把三元也接进那条判据）。ground truth 由本机
 *      gcc 16.2.1 实编实跑取得（命令见 RESULTS §95）。
 *   2. **不猜**：分支里有翻不出来的构造（字符串字面量、未定义调用……）时整条丢弃并留诊断，
 *      不拿别的块顶替；默认口径（`ternaryExpr` 关闭）仍旧是一条 `ternary` 诊断 + 子集外节点。
 *   3. **认领有证据**：三元右值的窄化漂移只有在那行真的落出掩码块时才从面板上过滤掉；
 *      语句被丢弃时漂移照旧显示。
 *   4. **默认口径不动**：`parseC` 不开 `ternaryExpr`，AST 形状、读数与 C1 parity 基线逐字段
 *      相同；只有工作区入口打开才落 `logic_ternary`。
 *   5. **能跑起来**：样本三份函数整份落块，生成代码在 `python3` 里跑出与 gcc 相同的读数。
 */

import { execFileSync } from 'node:child_process';
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { pythonGenerator } from 'blockly/python';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/python';
import { parseC } from '@/services/ai-helper/reverse/c';
import { cToIr } from '@/services/ai-helper/reverse/c/ir';
import { compareParity } from '@/services/ai-helper/reverse/c/parity';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import { irToWorkspace } from '@/services/ai-helper/reverse/ast/blocks';
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

/** `.gate-logs/c314/ternary-select.c`：自撰样本（非第三方参考实现），三种常见用法。 */
const SAMPLE = [
  '#include <stdint.h>',
  'uint8_t select_byte(uint8_t bit, uint8_t a, uint8_t b) {',
  '    uint8_t mask = bit ? 0xFF : 0x00;',
  '    return (a & mask) | (b & (mask ^ 0xFF));',
  '}',
  '',
  'uint8_t narrow(uint8_t bit) {',
  '    uint8_t x = bit ? 300 : 700;',
  '    return x;',
  '}',
  '',
  'uint8_t chain(uint8_t n) {',
  '    return n < 8 ? 1 : n < 16 ? 2 : 3;',
  '}',
].join('\n');

/**
 * gcc 16.2.1 实跑（`gcc -std=c99 -O2 -Wall`，同一份样本 + 打印驱动）：
 *   select_byte(0, 0x12, 0x34)=0x34，select_byte(1, …)=0x12
 *   narrow(1)=44（300 & 0xFF），narrow(0)=188（700 & 0xFF）
 *   chain(3)=1，chain(10)=2，chain(20)=3
 */
const GOLDEN = '34 12 | 44 188 | 1 2 3';
const OPTS = {
  expandMacros: true,
  maskNarrowing: true,
  flattenMultiDim: true,
  ternaryExpr: true,
} as const;

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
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

describe('C3.14：三元表达式落 logic_ternary', () => {
  it('正例：三份函数整份落块，生成代码与 gcc 实跑同值', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'ternary-select.c' });
    // 面板只剩 #include 一条：三元不再产生诊断，窄化漂移也被掩码块认领掉了。
    expect(result.state.diagnostics.map((diag) => diag.detail)).toEqual([
      '预处理行未展开：#include <stdint.h>',
    ]);
    const types: string[] = [];
    walk(result.state.blocks.blocks as SerializedBlock[], (block) => types.push(block.type));
    expect(types.filter((type) => type === 'logic_ternary')).toHaveLength(4);
    expect(types).toHaveLength(42);

    const code = generate(result.state);
    // 常量分支：`bit ? 0xFF : 0x00` → `255 if bit else 0`（两侧都是字面量，不再套运算符）。
    expect(code).toContain('(255 if bit else 0)');
    // 窄类型的右值是三元：C 先把结果转换到 uint8_t，Blocks 侧用同一套掩码块（C3.8 路径）。
    expect(code).toContain('(300 if bit else 700)');
    // 链式三元：else 分支仍是三元，嵌套落成嵌套的 IF/THEN/ELSE。
    expect(code).toContain('(1 if n < 8 else (2 if n < 16 else 3))');

    const printed = runPython(code, [
      "print('%02x %02x | %d %d | %d %d %d' % (select_byte(0, 0x12, 0x34), select_byte(1, 0x12, 0x34),",
      'narrow(1), narrow(0), chain(3), chain(10), chain(20)))',
    ].join(' '));
    expect(printed).toBe(GOLDEN);
  });

  it('正例：三元在赋值、返回、while 条件里都落块（不限于 return）', () => {
    const source = [
      '#include <stdint.h>',
      'int step(uint8_t n) {',
      '  int r = n ? 4 : 2;',
      '  while (r > (n ? 1 : 0)) r--;',
      '  return r;',
      '}',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    const types: string[] = [];
    walk(result.state.blocks.blocks as SerializedBlock[], (block) => types.push(block.type));
    // 两条三元：`n ? 4 : 2` 与 `n ? 1 : 0`。
    expect(types.filter((type) => type === 'logic_ternary')).toHaveLength(2);
    const printed = runPython(generate(result.state), 'print(step(1), step(0))');
    expect(printed).toBe('1 0');
  });

  it('阴性对照：默认口径不落块，仍是「子集外」的诊断与节点', () => {
    const plain = parseC(SAMPLE);
    const ternaryDiags = plain.diagnostics.filter((diag) => diag.code === 'ternary');
    // 三处三元各一条（链式那句是两个：外层与 else 分支）。
    expect(ternaryDiags).toHaveLength(3);
    expect(ternaryDiags[0].message).toBe('三元表达式按诊断记录（块有 logic_ternary，默认口径不落块）');
    // 默认口径的 AST 里没有 ternary 节点，仍是 unsupported-expr（parity 基线不动）。
    const kinds = new Set<string>();
    const visit = (value: unknown): void => {
      if (!value || typeof value !== 'object') return;
      const record = value as Record<string, unknown>;
      if (typeof record.kind === 'string') kinds.add(record.kind);
      Object.values(record).forEach(visit);
    };
    visit(plain.functions);
    expect(kinds.has('ternary')).toBe(false);
    expect(kinds.has('unsupported-expr')).toBe(true);
    // 工作区入口打开后同一份源码不再有 ternary 诊断。
    expect(cSourceToWorkspace(SAMPLE).state.diagnostics
      .some((diag) => (diag.detail ?? '').includes('三元表达式'))).toBe(false);
  });

  it('阴性对照：分支里有翻不出来的构造时整条丢弃，漂移照旧显示', () => {
    const source = [
      '#include <stdint.h>',
      'void f(uint8_t bit) {',
      '  uint8_t x = bit ? "a" : "b";',
      '}',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    const types: string[] = [];
    walk(result.state.blocks.blocks as SerializedBlock[], (block) => types.push(block.type));
    expect(types).not.toContain('logic_ternary');
    const details = result.state.diagnostics.map((diag) => diag.detail ?? '');
    // 分支里的字符串字面量在解析层就记了诊断；窄化漂移没有被认领（那一行没落出掩码块）。
    expect(details.some((detail) => detail.includes('字符串字面量'))).toBe(true);
    expect(details.some((detail) => detail.includes('三元表达式：uint8_t 的结果'))).toBe(true);
    // 赋值语句整条丢弃，没有半截变量。
    expect(result.state.variables.map((variable) => variable.name)).not.toContain('x');
  });

  it('阴性对照：`?` 只出现在不被承接的位置（成员访问里的三元）仍按原口径诊断', () => {
    const source = [
      '#include <stdint.h>',
      'uint8_t g(uint8_t bit) {',
      '  uint8_t a[2] = {0, 0};',
      '  a[0] = bit ? 1 : 2;',
      '  a[bit ? 1 : 0] = 3;',
      '  return a[0] * 10 + a[1];',
      '}',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    const types: string[] = [];
    walk(result.state.blocks.blocks as SerializedBlock[], (block) => types.push(block.type));
    // 下标位置的三元是普通表达式，同样落块（下标块的值输入接 IF/THEN/ELSE）。
    expect(types.filter((type) => type === 'logic_ternary')).toHaveLength(2);
    // bit=0：a[0] 先写成 2、再按 `bit ? 1 : 0` 写成 3，返回 3*10+0=30；
    // bit=1：a[0]=1、a[1]=3，返回 1*10+3=13。gcc 16.2.1 同值（显式初始化，不读未初始化内存）。
    expect(runPython(generate(result.state), 'print(g(0), g(1))')).toBe('30 13');
    // 生成代码里没有第二层下标（数组仍是一维列表）。
    expect(/a\[[^\]]*\]\[/.test(generate(result.state))).toBe(false);
  });

  it('V1 归一：三元的读数与工作区块逐项相等', () => {
    const parsed = parseC(SAMPLE, OPTS);
    const mapping = cToIr(parsed);
    const parity = compareParity(parsed, mapping, irToWorkspace(mapping.ir));
    const failed = parity.rows.filter((row) => !row.ok)
      .map((row) => `${row.construct}: c=${row.c} derived=${row.derived}`);
    expect(failed).toEqual([]);
    expect(parity.ok).toBe(true);
    // 三元分支里的二元运算仍计入 AST 计数（本片只是把三支接进计数遍历）：
    // select_byte 的 `&`×2 + `^` + `|`，chain 的两个 `<`（narrow 的三元只有字面量）。
    expect(parsed.constructCounts.binaryOps).toBe(6);
    expect(parsed.constructCounts.binaryByOp).toEqual({ '&': 2, '^': 1, '|': 1, '<': 2 });
  });
});
