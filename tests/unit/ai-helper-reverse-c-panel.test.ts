// @vitest-environment jsdom
/**
 * C3 切片验收：C 源码 → 面板入口（`reverseCodeAuto`）。
 *
 * 判据与 C2 同一把尺子，但对象换成「面板真正调的那条路」：
 *   1. **判别**：C/C++ 的硬痕迹判成 `c`，Python/JS 不受影响（`function name(` 不能被
 *      宽松的「类型 名字(」形态吞成 C）；
 *   2. **通路**：`reverseCodeAuto` 对 C 不走模板路径、直接进 C 子集，`path === 'c'`；
 *      KeyExpansion 出块、可载入、再生成的 Python 可编译；
 *   3. **有损如实**：每条诊断带行号且 reason 只有 `unsupported` / `semantic-drift`；
 *   4. **失败可读**：语法超出子集时抛异常必须被接住，转成 `cError` 与零块，不是崩溃。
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
import { detectInputLanguage, reverseCodeAuto } from '@/services/ai-helper/reverse';
import type { FieldPayload, SerializedWorkspace } from '@/services/ai-helper/reverse';

setLocale(enMessages as unknown as Record<string, string>);

const SAMPLES_DIR = resolve(
  process.cwd(),
  'experiments/ai-helper-2026-11-14/p3/samples',
);

/** C 路径不读载荷（模板表只服务 Python 路），空表就够；写成显式对象以免依赖 JSON 资产。 */
const payload: FieldPayload = { blocks: [] };

function sample(name: string): string {
  return readFileSync(resolve(SAMPLES_DIR, name), 'utf8');
}

function regenerate(state: SerializedWorkspace): string {
  const ws = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(
      state as Parameters<typeof Blockly.serialization.workspaces.load>[0],
      ws,
    );
    return pythonGenerator.workspaceToCode(ws);
  } finally {
    ws.dispose();
  }
}

function compileOk(code: string): void {
  const encoded = Buffer.from(code, 'utf8').toString('base64');
  const driver = [
    'import base64',
    `compile(base64.b64decode(${JSON.stringify(encoded)}).decode('utf-8'), '<generated>', 'exec')`,
  ].join('\n');
  expect(() => execFileSync('python3', ['-c', driver], { encoding: 'utf8' })).not.toThrow();
}

describe('C3：输入语言判别把 C 认出来，且不吞 Python/JS', () => {
  it('C 的两个硬痕迹：#include 与具名类型的函数定义', () => {
    expect(detectInputLanguage('#include <stdint.h>\nint main(void) { return 0; }\n')).toBe('c');
    expect(detectInputLanguage('static void ShiftRows(state_t* state)\n{\n}\n')).toBe('c');
    expect(detectInputLanguage('static const uint8_t sbox[256] = {\n  0x63,\n};\n')).toBe('c');
    expect(detectInputLanguage('#define Nk 4\n')).toBe('c');
  });

  it('真样本判成 c', () => {
    expect(detectInputLanguage(sample('kokke-keyexpansion.c'))).toBe('c');
    expect(detectInputLanguage(sample('jia-aes-round.c'))).toBe('c');
  });

  it('Python 与 JS 的判别不变（`function name(` 不许被 C 形态吞掉）', () => {
    expect(detectInputLanguage('def add(a, b):\n    return a + b\n')).toBe('python');
    expect(detectInputLanguage('function add(a, b) {\n  return a + b;\n}\n')).toBe('javascript');
    expect(detectInputLanguage('some_unknown_call(a, b)\n')).toBe('python');
    expect(detectInputLanguage('var = 1\nprint(var)\n')).toBe('python');
  });

  it('扩展名提示能补上内容判别的漏（只有函数体、没有类型行）', async () => {
    const bodyOnly = 'x = x ^ y;\n';
    const plain = await reverseCodeAuto(bodyOnly, payload);
    expect(plain.language).toBe('python');
    const forced = await reverseCodeAuto(bodyOnly, payload, { language: 'c' });
    expect(forced.language).toBe('c');
    expect(forced.path).toBe('c');
  });
});

describe('C3：KeyExpansion 走面板入口', () => {
  it('path=c、出块、可载入、再生成代码可编译', async () => {
    const result = await reverseCodeAuto(sample('kokke-keyexpansion.c'), payload);
    expect(result.language).toBe('c');
    expect(result.path).toBe('c');
    expect(result.cError).toBeUndefined();
    expect(result.stats.procedures).toBe(1);
    expect(result.state.blocks.blocks.length).toBeGreaterThan(0);

    const generated = regenerate(result.state);
    expect(generated).toContain('range(');
    compileOk(generated);
    // 宏已按预处理语义展开（RESULTS §83）：生成代码里不出现宏名，也绝不回落成画布上
    // 第一个已定义过程（§80.3）；展开后是 `sbox[(tempa[0])]` 这样的下标读写。
    expect(generated).not.toContain('getSBoxValue');
    expect(generated).not.toContain('KeyExpansion(tempa');
    expect(generated).toContain('sbox[(tempa[0])]');
    // 对象式宏的取值已进块（C3.3）：循环边界是具体数，Nk/Nb/Nr 不再是无初值变量。
    expect(generated).toContain('range(0, 4)');
    expect(generated).toContain('range(4, 4 * (10 + 1))');
    expect(generated).not.toMatch(/^Nk = None$/m);
  });

  it('诊断逐条带行号，reason 只有 unsupported / semantic-drift', async () => {
    const result = await reverseCodeAuto(sample('kokke-keyexpansion.c'), payload);
    const diagnostics = result.state.diagnostics;
    expect(diagnostics.length).toBeGreaterThan(0);
    for (const diagnostic of diagnostics) {
      expect(['unsupported', 'semantic-drift']).toContain(diagnostic.reason);
      expect(diagnostic.line, `${diagnostic.text} 缺行号`).toBeGreaterThan(0);
      expect(diagnostic.text.length).toBeGreaterThan(0);
      expect(diagnostic.detail?.length ?? 0).toBeGreaterThan(0);
    }
    // 映射期的诊断也在同一条清单里：未初始化局部数组是「块出来了、语义不同」。
    expect(diagnostics.some((diagnostic) => diagnostic.reason === 'semantic-drift')).toBe(true);
  });

  it('语法超出子集：逐句恢复，不整份失败，也不把异常抛给面板', async () => {
    // 仍未承接的指针用法：`*q` 逐条丢弃，但函数签名与诊断都在，面板能解释「为什么这里没有块」。
    const result = await reverseCodeAuto([
      '#include <stdint.h>',
      'static uint8_t pick(uint8_t* q)',
      '{',
      '  uint8_t t;',
      '  t = *q;',
      '  return t;',
      '}',
    ].join('\n'), payload);
    expect(result.path).toBe('c');
    expect(result.cError).toBeUndefined();
    expect(result.stats.procedures).toBe(1);
    expect(result.stats.diagnostics).toBeGreaterThan(0);
    expect(result.state.diagnostics.some((diagnostic) => diagnostic.detail?.includes('指针运算'))).toBe(true);
    expect(result.state.diagnostics.some((diagnostic) => diagnostic.detail?.includes('语法错误'))).toBe(false);
    // C3.10 起 `kokke-shiftrows.c` 整份承接：只剩 #include 一条诊断，画布上有块。
    const shiftRows = await reverseCodeAuto(sample('kokke-shiftrows.c'), payload);
    expect(shiftRows.stats.procedures).toBe(1);
    expect(shiftRows.state.blocks.blocks.length).toBeGreaterThan(0);
    expect(shiftRows.state.diagnostics.map((diagnostic) => diagnostic.detail)).toEqual([
      '预处理行未展开：#include <stdint.h>',
    ]);
  });
});
