// @vitest-environment jsdom
/**
 * C3.4 切片验收：与已登记标准表逐字节相同的 256 项字节表 → `sbox` 预设块。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **表真的落进工作区**：一个 `sbox` 块（16×16、1D 输出、预设名与表一致），
 *      生成代码里出现 256 项的列表赋值，CPython 能编译。
 *   2. **不猜**：改一个字节 / 不是整数 / 长度不是 256，就不落 `sbox` 块——字节相等是唯一判据。
 *      改一个字节的 256 项表本身仍是整数字面量表，按 C3.19 落 `data_int_list`，不再整表丢弃。
 *   3. **不碰 Python 路的列表口径**：`MAX_LIST_ITEMS` 仍是 64，`lists_create_with` 不变。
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
import { SBOX_PRESETS } from '@cc/constants/sbox-presets';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

const ROOT = process.cwd();
const SAMPLES_DIR = resolve(ROOT, 'experiments/ai-helper-2026-11-14/p3/samples');

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
}

function blocksOfType(roots: SerializedBlock[], type: string): SerializedBlock[] {
  const found: SerializedBlock[] = [];
  walk(roots, (block) => {
    if (block.type === type) found.push(block);
  });
  return found;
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

function compileOk(code: string): void {
  const driver = [
    'import py_compile, sys, tempfile, os',
    'p = os.path.join(tempfile.mkdtemp(), "g.py")',
    'open(p, "w", encoding="utf-8").write(sys.stdin.read())',
    'py_compile.compile(p, doraise=True)',
    'print("PY_COMPILE_OK")',
  ].join('\n');
  const out = execFileSync('python3', ['-c', driver], { input: code, encoding: 'utf8' });
  expect(out.trim()).toBe('PY_COMPILE_OK');
}

/** 按 FIPS 197 的 AES S 盒造一张 C 表；`mutate` 用来做阴性对照。 */
function aesTableSource(byteAt: (index: number) => string = (index) => SBOX_PRESETS.aes[index]): string {
  const bytes = SBOX_PRESETS.aes.map((_, index) => `0x${byteAt(index)}`);
  const rows: string[] = [];
  for (let i = 0; i < 256; i += 16) rows.push(`    ${bytes.slice(i, i + 16).join(', ')},`);
  return `#include <stdint.h>\nstatic const uint8_t sbox[256] = {\n${rows.join('\n')}\n};\nuint8_t f(uint8_t x) { return sbox[x]; }\n`;
}

describe('C3.4：标准 S 盒表复用 sbox 预设块', () => {
  it('KeyExpansion 的 AES 表落成一个 sbox 块，生成代码含 256 项且可编译', () => {
    const source = readFileSync(resolve(SAMPLES_DIR, 'kokke-keyexpansion.c'), 'utf8');
    const result = cSourceToWorkspace(source);
    const roots = result.state.blocks.blocks as SerializedBlock[];

    const sboxes = blocksOfType(roots, 'sbox');
    expect(sboxes).toHaveLength(1);
    expect(sboxes[0].extraState).toEqual({ row: 16, col: 16, output_format: '1d', preset: 'aes' });

    // 表落块后不再有「全局表 sbox 超上限」诊断；C3.8 起 5 条 implicit-narrowing 也已承接，
    // 剩下的是 #include、局部数组未初始化、整数除法三条。
    expect(result.state.diagnostics.some((diag) => (diag.detail ?? '').includes('全局表 sbox'))).toBe(false);
    expect(result.state.diagnostics).toHaveLength(3);

    const code = generate(roots, result.state.variables);
    const assignment = code.split('\n').find((line) => line.startsWith('sbox = ['));
    expect(assignment).toBeDefined();
    expect((assignment as string).match(/0x[0-9a-f]{2}/g)).toHaveLength(256);
    // 首尾两字节按 FIPS 197 固定：63 … 16。
    expect(assignment).toContain('0x63, 0x7c');
    expect(assignment?.trimEnd().endsWith('0x16]')).toBe(true);
    compileOk(code);
  });

  it('SM4 样本的 GB/T 32907 表落成 sm4 预设块', () => {
    const source = readFileSync(resolve(SAMPLES_DIR, 'bing-sm4-sbox.c'), 'utf8');
    const result = cSourceToWorkspace(source);
    const roots = result.state.blocks.blocks as SerializedBlock[];
    const sboxes = blocksOfType(roots, 'sbox');
    expect(sboxes).toHaveLength(1);
    expect((sboxes[0].extraState as { preset: string }).preset).toBe('sm4');
    const code = generate(roots, result.state.variables);
    expect(code).toContain('SM4_SBOX = [0xd6, 0x90');
    compileOk(code);
  });

  it('改一个字节就不认 sbox：落普通大表 `data_int_list`，不再整表丢弃', () => {
    const source = aesTableSource((index) => (index === 0 ? '64' : SBOX_PRESETS.aes[index]));
    const result = cSourceToWorkspace(source);
    const roots = result.state.blocks.blocks as SerializedBlock[];
    expect(blocksOfType(roots, 'sbox')).toHaveLength(0);
    expect(JSON.stringify(roots)).toContain('data_int_list');
    // 没有「超上限、表数据不落块」这类诊断：256 项整数字面量表有确定的落法。
    expect(result.state.diagnostics.filter((diag) => (diag.detail ?? '').includes('全局表 sbox'))).toHaveLength(0);
  });

  it('函数内定义的同一张表也按同一判据落块', () => {
    const rows = SBOX_PRESETS.aes.map((byte) => `0x${byte}`);
    const source = `#include <stdint.h>\nuint8_t f(uint8_t x) {\n  static const uint8_t local[256] = { ${rows.join(', ')} };\n  return local[x];\n}\n`;
    const result = cSourceToWorkspace(source);
    const roots = result.state.blocks.blocks as SerializedBlock[];
    expect(blocksOfType(roots, 'sbox')).toHaveLength(1);
    expect(result.state.diagnostics.some((diag) => (diag.detail ?? '').includes('局部表 local'))).toBe(false);
  });

  it('非 256 项与含非整数字面量的表不受影响（仍走原口径）', () => {
    const short = cSourceToWorkspace('#include <stdint.h>\nstatic const uint8_t t[256] = { 1, 2, 3 };\n');
    expect(blocksOfType(short.state.blocks.blocks as SerializedBlock[], 'sbox')).toHaveLength(0);

    const floats = aesTableSource();
    const broken = floats.replace('0x63', '0x63.5');
    const result = cSourceToWorkspace(broken);
    expect(blocksOfType(result.state.blocks.blocks as SerializedBlock[], 'sbox')).toHaveLength(0);
  });
});
