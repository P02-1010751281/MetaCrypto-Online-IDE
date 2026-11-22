// @vitest-environment jsdom
/**
 * C3.12 切片验收：**单入口（「从文件开始」）把本地包含的附带文件一路带到 B 面**。
 *
 * 上一片（C3.11）把合并做进了服务层，但附带文件只能在 B 面板里选——用户从「从文件开始」
 * 进来时，被包含的文件要么当场也选一次，要么那一行 `#include "x.c"` 停在「未展开」。
 * 这一片把「选文件 → 路由载荷 → 面板建表」这条链路补齐，判据是：
 *
 *   1. **判据只有一条**：面板要不要露出「附带 .c 文件」由 `hasLocalInclude` 回答，
 *      与合并层看的是同一种引号形式（尖括号系统头永不露）；
 *   2. **读文件一处实现**：`collectPickedFiles` 负责上限、按名建表、逐名记失败；
 *      两个入口共用，不会一个 2 MB 一个 1 MB、一个静默丢一个报错；
 *   3. **载荷不丢件**：单入口选过的附带文件经 `seedCompanionTexts` 落到面板的两样状态上，
 *      再作为 `cIncludes` 进解析——端到端读数必须与「直接在 B 面选」逐项相同：
 *      406 块、8 个函数、6 条诊断，生成代码跑出 FIPS 197 附录 C.1 的 AES-128 ECB 输出；
 *   4. **没选也不猜**：没给附带文件时回到原口径（8 条「在本翻译单元里没有定义」），
 *      不拿主文件名去猜哪个文件被包含了。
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
import {
  collectPickedFiles,
  MAX_PICKED_BYTES,
  MAX_PICKED_FILES,
  seedCompanionTexts,
} from '@/services/ai-helper/picked-files';
import { reverseCodeAuto } from '@/services/ai-helper/reverse';
import type { FieldPayload, SerializedWorkspace } from '@/services/ai-helper/reverse';
import { hasLocalInclude, spliceLocalIncludes } from '@/services/ai-helper/reverse/c/includes';
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

const SAMPLES_DIR = resolve(process.cwd(), 'experiments/ai-helper-2026-11-14/p3/samples');
const JIA = readFileSync(resolve(SAMPLES_DIR, 'jia-aes-round.c'), 'utf8');
const YI = readFileSync(resolve(SAMPLES_DIR, 'yi-aes-ecb.c'), 'utf8');

/** FIPS 197 附录 C.1：AES-128 ECB 单块，密钥 `00 01 … 0f`、明文 `00 11 22 … ff`。 */
const AES_KEY = Array.from({ length: 16 }, (_, index) => index);
const AES_PT = [0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff];
const AES_CT = '69c4e0d86a7b0430d8cdb78070b4c55a';

/** C 路径不读载荷（模板表只服务 Python 路），空表就够。 */
const payload: FieldPayload = { blocks: [] };

function byteList(bytes: readonly number[]): string {
  return `[${bytes.map((byte) => `0x${byte.toString(16).padStart(2, '0')}`).join(', ')}]`;
}

/** 假文件：`collectPickedFiles` 只认 name / size / text()，不必造 DOM。 */
function fakeFile(name: string, text: string, size = text.length) {
  return { name, size, text: async () => text };
}

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
}

function countBlocks(state: SerializedWorkspace): number {
  let total = 0;
  walk(state.blocks.blocks as SerializedBlock[], () => { total += 1; });
  return total;
}

function generate(state: SerializedWorkspace): string {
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

describe('C3.12：hasLocalInclude（面板要不要露出附带文件一行）', () => {
  it('双引号形式命中，尖括号不命中，`#  include` 的间距也认', () => {
    expect(hasLocalInclude('#include "jia-aes-round.c"')).toBe(true);
    expect(hasLocalInclude('#  include   "a.c"')).toBe(true);
    expect(hasLocalInclude('int x = 1;\n#include "a.h"\n')).toBe(true);
    expect(hasLocalInclude('#include <stdint.h>')).toBe(false);
    expect(hasLocalInclude('#include <stdio.h>\n#include <string.h>')).toBe(false);
    expect(hasLocalInclude('int main(void) { return 0; }')).toBe(false);
    expect(hasLocalInclude('')).toBe(false);
  });

  it('与合并层同口径：判为「要附带文件」的行形，合并层确实并进来', () => {
    // 三种写法都算本地包含：宽松间距、行尾 `//` 注释、行尾 `/* */` 注释（C3.13 起注释不再挡合并）。
    for (const line of ['#  include   "a.c"', '#include "a.c"  // 轮函数', '#include "a.c" /* x */']) {
      const source = `${line}\nint f(void) { return 1; }`;
      expect(hasLocalInclude(source)).toBe(true);
      const merged = spliceLocalIncludes(source, 'main.c', (spec) => (
        spec === 'a.c' ? 'int g(void) { return 2; }' : undefined
      ));
      expect(merged.files).toEqual(['a.c']);
      expect(merged.diagnostics).toEqual([]);
    }
    // 尖括号一侧：即使附带文件里恰好有同名文件也不并（系统头没有正文）。
    const angle = '#include <stdint.h>\nint f(void) { return 1; }';
    expect(hasLocalInclude(angle)).toBe(false);
    expect(spliceLocalIncludes(angle, 'main.c', () => 'int g(void) { return 2; }').files).toEqual([]);
  });
});

describe('C3.12：collectPickedFiles（两个入口共用的读取）', () => {
  it('按用户选择的顺序建表，正文取到', async () => {
    const picked = await collectPickedFiles([
      fakeFile('jia-aes-round.c', 'int a;'),
      fakeFile('sub/b.c', 'int b;'),
    ]);
    expect(picked.names).toEqual(['jia-aes-round.c', 'sub/b.c']);
    expect(picked.texts.get('jia-aes-round.c')).toBe('int a;');
    expect(picked.texts.get('sub/b.c')).toBe('int b;');
    expect(picked.tooLarge).toEqual([]);
    expect(picked.failed).toEqual([]);
  });

  it('超过上限的文件按名跳过，其余照读（不整批作废）', async () => {
    const picked = await collectPickedFiles([
      fakeFile('huge.c', 'x', MAX_PICKED_BYTES + 1),
      fakeFile('ok.c', 'int ok;'),
    ]);
    expect(picked.names).toEqual(['ok.c']);
    expect(picked.tooLarge).toEqual(['huge.c']);
    expect(picked.texts.has('huge.c')).toBe(false);
  });

  it('读失败按名记下来，其余照读', async () => {
    const picked = await collectPickedFiles([
      { name: 'broken.c', size: 3, text: async () => { throw new Error('磁盘掉了'); } },
      fakeFile('ok.c', 'int ok;'),
    ]);
    expect(picked.names).toEqual(['ok.c']);
    expect(picked.failed).toEqual([{ name: 'broken.c', message: '磁盘掉了' }]);
  });

  it('一次最多收 8 个：再多也不读（附带文件不是数据包）', async () => {
    const files = Array.from({ length: MAX_PICKED_FILES + 2 }, (_, index) => (
      fakeFile(`f${index}.c`, `int v${index};`)
    ));
    const picked = await collectPickedFiles(files);
    expect(MAX_PICKED_FILES).toBe(8);
    expect(picked.names).toHaveLength(MAX_PICKED_FILES);
    expect(picked.names[0]).toBe('f0.c');
    expect(picked.texts.size).toBe(MAX_PICKED_FILES);
  });
});

describe('C3.12：seedCompanionTexts（路由载荷 → 面板状态）', () => {
  it('未给 / 空数组时给空表：回到「没有附带文件」的原口径', () => {
    for (const companions of [undefined, []]) {
      const seeded = seedCompanionTexts(companions);
      expect(seeded.names).toEqual([]);
      expect(seeded.texts.size).toBe(0);
    }
  });

  it('有附带文件时名字顺序与载荷一致，正文按名可取', () => {
    const seeded = seedCompanionTexts([
      { name: 'jia-aes-round.c', text: 'int a;' },
      { name: 'b.c', text: 'int b;' },
    ]);
    expect(seeded.names).toEqual(['jia-aes-round.c', 'b.c']);
    expect([...seeded.texts.keys()]).toEqual(['jia-aes-round.c', 'b.c']);
    expect(seeded.texts.get('b.c')).toBe('int b;');
  });
});

describe('C3.12：单入口带过来的附带文件 → 端到端同值', () => {
  it('正例：从「附带 .c 文件」选进来的一路带到解析，生成代码跑出 FIPS 197 附录 C.1', async () => {
    // 单入口里用户做的事：主文件已读进来，附带文件由 `collectPickedFiles` 读一遍。
    const picked = await collectPickedFiles([fakeFile('jia-aes-round.c', JIA)]);
    const seeded = seedCompanionTexts(picked.names.map((name) => ({ name, text: picked.texts.get(name) ?? '' })));
    expect(seeded.names).toEqual(['jia-aes-round.c']);

    const result = await reverseCodeAuto(YI, payload, {
      language: 'c',
      cIncludes: seeded.texts,
      cFileName: 'yi-aes-ecb.c',
    });
    expect(result.path).toBe('c');
    expect(result.cIncludes).toEqual(['jia-aes-round.c']);
    expect(countBlocks(result.state)).toBe(406);
    expect(result.stats.procedures).toBe(8);
    expect(result.stats.topLevel).toBe(1);
    expect(result.state.diagnostics).toHaveLength(6);

    const code = generate(result.state);
    expect(code).toContain('rk = [0] * 176');
    const printed = runPython(code, [
      `key = ${byteList(AES_KEY)}`,
      `pt = ${byteList(AES_PT)}`,
      'out = [0] * 16',
      'aes_ecb_block(pt, key, out)',
      "print(''.join(f'{byte:02x}' for byte in out))",
    ].join('\n'));
    expect(printed).toBe(AES_CT);
  });

  it('阴性对照：没选附带文件时与单文件口径逐项相同（不猜、不并）', async () => {
    const seeded = seedCompanionTexts(undefined);
    const result = await reverseCodeAuto(YI, payload, {
      language: 'c',
      cIncludes: seeded.texts,
      cFileName: 'yi-aes-ecb.c',
    });
    expect(result.path).toBe('c');
    expect(result.cIncludes).toEqual([]);
    const details = result.state.diagnostics.map((diag) => diag.detail ?? '');
    // 被包含文件里的函数确实不在本翻译单元：8 处调用各一条，一行不并。
    expect(details.filter((detail) => detail.includes('在本翻译单元里没有定义'))).toHaveLength(8);
    expect(details).toContain('预处理行未展开：#include "jia-aes-round.c"');
    // 单独解析 yi 是 183 块：`SBOX` 的定义在没并进来的 include 里，`t[1..3] = SBOX[...]` 的
    // 三个下标右值读不出元素类型，按「可能超范围」补了保守掩码（C3.41，3 枚掩码 = 6 块）。
    expect(countBlocks(result.state)).toBe(183);
  });
});
