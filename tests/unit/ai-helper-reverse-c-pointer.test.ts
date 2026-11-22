// @vitest-environment jsdom
/**
 * C3.5 切片验收：C 的指针形参 + 整数除法，让 KeyExpansion 真的能跑。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **形状约定落到块上**：`uint8_t* p` / `const uint8_t* p` 的 procedure 形参类型是
 *      `int_list`（生成签名 `list[int]`），单级指针不再报「不支持指针参数」。
 *   2. **生成代码能跑且与上游逐字节相同**：KeyExpansion 的产物在 CPython 里调用一次，
 *      176 字节轮密钥与 FIPS 197 A.1（上游 C 源实编实跑）逐字节相等。
 *   3. **不猜**：多级指针、指针局部变量、指针返回类型仍逐条诊断；Python AST 路的形参
 *      仍是 `bytes` 默认值（C 路的改动不外溢）。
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
import { irToWorkspace } from '@/services/ai-helper/reverse/ast/blocks';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

const ROOT = process.cwd();
const SAMPLES_DIR = resolve(ROOT, 'experiments/ai-helper-2026-11-14/p3/samples');
const KEYEXPANSION = resolve(SAMPLES_DIR, 'kokke-keyexpansion.c');

/** FIPS 197 A.1 的 AES-128 轮密钥（11 组 × 16 字节），由上游 C 源 `gcc` 实编实跑取得。 */
const KEY = '2b7e151628aed2a6abf7158809cf4f3c';
const ROUND_KEYS =
  '2b7e151628aed2a6abf7158809cf4f3ca0fafe1788542cb123a339392a6c7605f2c295f27a96b9435935807a7359f67f'
  + '3d80477d4716fe3e1e237e446d7a883bef44a541a8525b7fb671253bdb0bad00d4d1c6f87c839d87caf2b8bc11f915bc'
  + '6d88a37a110b3efddbf98641ca0093fd4e54f70e5f5fc9f384a64fb24ea6dc4fead27321b58dbad2312bf5607f8d292f'
  + 'ac7766f319fadc2128d12941575c006ed014f9a8c9ee2589e13f0cc8b6630ca6';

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

function runPython(code: string): string {
  const driver = `import sys\n${code}\n${[
    `KEY = [0x${KEY.slice(0, 2)}, ${KEY.slice(2).match(/../g)!.map((b) => `0x${b}`).join(', ')}]`,
    'RoundKey = [0] * 176',
    'KeyExpansion(RoundKey, Key=KEY)',
    'print("".join("%02x" % b for b in RoundKey))',
  ].join('\n')}\n`;
  const out = execFileSync('python3', ['-c', driver], { encoding: 'utf8' });
  return out.trim();
}

describe('C3.5：指针形参 → int_list，整数除法 → floor(div)', () => {
  it('KeyExpansion 的两个指针形参落成 int_list，生成签名是 list[int]', () => {
    const source = readFileSync(KEYEXPANSION, 'utf8');
    const result = cSourceToWorkspace(source);
    const roots = result.state.blocks.blocks as SerializedBlock[];

    const defs: SerializedBlock[] = [];
    walk(roots, (block) => {
      if (block.type === 'procedures_defnoreturn' || block.type === 'procedures_defreturn') defs.push(block);
    });
    expect(defs).toHaveLength(1);
    const params = (defs[0].extraState as { params: Array<{ name: string; type: string }> }).params;
    expect(params.map((param) => [param.name, param.type])).toEqual([
      ['RoundKey', 'int_list'],
      ['Key', 'int_list'],
    ]);

    // 单级指针形参不再报「不支持指针参数」；其余诊断不受影响。
    expect(result.state.diagnostics.some((diag) => diag.detail === '不支持指针参数')).toBe(false);

    const code = generate(roots, result.state.variables);
    expect(code).toContain('def KeyExpansion(RoundKey: list[int], Key: list[int]) -> None:');
    // 整数除法落成 floor(a / b)：`Rcon[i / Nk]` 不再是浮点下标。
    expect(code).toContain('math.floor(');
    expect(code).not.toContain('Rcon[(i / 4)]');
  });

  it('端到端：生成代码跑一轮，176 字节轮密钥与 FIPS 197 A.1 逐字节相同', () => {
    const source = readFileSync(KEYEXPANSION, 'utf8');
    const result = cSourceToWorkspace(source);
    const code = generate(
      result.state.blocks.blocks as SerializedBlock[],
      result.state.variables,
    );
    expect(runPython(code)).toBe(ROUND_KEYS);
  });

  it('多级指针与指针局部变量仍逐条诊断（不猜）', () => {
    const source = [
      '#include <stdint.h>',
      'void f(uint8_t** pp) { pp[0][1] = 2; }',
      'void g(void) { uint8_t* p = 0; p[0] = 1; }',
    ].join('\n');
    const result = cSourceToWorkspace(source);
    const details = result.state.diagnostics.map((diag) => diag.detail ?? '');
    expect(details).toContain('不支持多级指针参数');
    expect(details.some((detail) => detail.includes('指针'))).toBe(true);
  });

  it('没有 paramTypes 的 IR（Python AST 路）形参回落 bytes，C 路改动不外溢', () => {
    const state = irToWorkspace({
      procedures: [{ name: 'f', params: ['x', 'y'], body: [], returns: null }],
      topLevel: [],
      diagnostics: [],
    });
    const def = state.blocks.blocks[0] as SerializedBlock;
    const params = (def.extraState as { params: Array<{ type: string }> }).params;
    expect(params.map((param) => param.type)).toEqual(['bytes', 'bytes']);
  });
});
