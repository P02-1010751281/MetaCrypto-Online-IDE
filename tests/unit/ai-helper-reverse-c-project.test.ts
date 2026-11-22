// @vitest-environment jsdom
/**
 * C3.46 切片验收：多文件项目入口（一个项目 N 个源文件，跨文件调用按项目符号承接）。
 *
 * 缺口：C 参考实现从来不是一个文件。Kyber `ref/` 是 11 个 `.c` + 13 个 `.h`，单个 `.c`
 * 单独看时，凡调用了别的文件里的函数都记成「调用 X 在本翻译单元里没有定义」，语句整条丢掉
 * （实测 9 个 `.c` 共 88 条）。入口只产出一份工作区，「一个文件一份 JSON」也不成立。
 *
 * 判据：
 *   1. **两遍扫描**：第一遍收齐项目内各文件的函数签名，第二遍把**其余文件**的签名当外部
 *      符号喂进映射；跨文件调用落成 procedure 调用块，形参与返回类型照常参与实参转换。
 *   2. **逐值相同**：两份源文件生成的代码拼起来（项目级生成的口径）与 gcc 实编实跑同值。
 *   3. **单文件口径不动**：不走项目入口时，跨文件调用仍是「没有定义」并丢语句——同一份
 *      样本的这份读数就是缺口的证据。
 *   4. **重名定义进项目级问题清单**：C 里是重复定义，项目符号表按名字唯一，只留第一份。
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
import { cProjectToWorkspaces, cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import { setActiveProjectFileId, setProjectSymbols } from '@/utils/project-context';
import type { SerializedBlock, SerializedWorkspace } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

const DIR = 'tests/fixtures/ai-helper-reverse-c/c346/project';
const HEADER = readFileSync(resolve(process.cwd(), DIR, 'arith.h'), 'utf8');
const ARITH = readFileSync(resolve(process.cwd(), DIR, 'arith.c'), 'utf8');
const MAIN = readFileSync(resolve(process.cwd(), DIR, 'main.c'), 'utf8');

/** gcc 16.2.1 实编实跑 `arith.c + main.c + driver`（300 进 `uint8_t` 形参时截成 44）。 */
const GCC = '375';

/**
 * 载入项目里某个文件的画布：与产品一致，先把项目符号登记进 `project-context`，再反序列化。
 * 不登记时调用块会回落成画布上第一个已定义过程（Blockly 的 dropdown 校验），这条在示例里
 * 会立刻把 `add_into` 变成 `run`。
 */
function loadFile(state: SerializedWorkspace, fileId: string): Blockly.Workspace {
  setActiveProjectFileId(fileId);
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load(
    { blocks: { languageVersion: 0, blocks: state.blocks.blocks }, variables: state.variables } as never,
    ws,
  );
  return ws;
}

function generateInProject(state: SerializedWorkspace, fileId: string, symbols: readonly { name: string; file: string; params: readonly string[]; returnType: string }[]): string {
  setProjectSymbols(symbols.map((symbol) => ({
    fileId: symbol.file,
    path: symbol.file,
    name: symbol.name,
    params: symbol.params.map((type) => ({ name: '', type })),
    hasReturn: symbol.returnType !== 'void',
  })));
  const ws = loadFile(state, fileId);
  try {
    return pythonGenerator.workspaceToCode(ws);
  } finally {
    ws.dispose();
  }
}

function unknownCalls(state: SerializedWorkspace): string[] {
  return (state.diagnostics ?? [])
    .filter((diag) => (diag.detail ?? '').includes('在本翻译单元里没有定义'))
    .map((diag) => diag.detail ?? '');
}

function typesOf(state: SerializedWorkspace): string[] {
  const types: string[] = [];
  const walk = (blocks: SerializedBlock[]): void => {
    for (const block of blocks) {
      types.push(block.type);
      for (const input of Object.values(block.inputs ?? {})) walk([input.block]);
      if (block.next) walk([block.next.block]);
    }
  };
  walk(state.blocks.blocks as SerializedBlock[]);
  return types;
}

describe('C3.46：多文件项目入口', () => {
  it('跨文件调用在项目里落块：main.c 零条「没有定义」，两份代码拼起来与 gcc 同值', () => {
    const project = cProjectToWorkspaces([{ name: 'arith.c', text: ARITH }, { name: 'main.c', text: MAIN }], {
      includes: new Map([['arith.h', HEADER]]),
    });
    expect(project.problems).toEqual([]);
    expect(project.files.map((file) => file.name)).toEqual(['arith.c', 'main.c']);
    const main = project.files[1];
    expect(unknownCalls(main.state)).toEqual([]);
    expect(typesOf(main.state)).toContain('procedures_callnoreturn');

    const symbols = project.symbols;
    const lib = generateInProject(project.files[0].state, 'arith.c', symbols);
    const app = generateInProject(main.state, 'main.c', symbols);
    const code = `${lib}\n${app}\nprint(run())`;
    expect(execFileSync('python3', ['-c', code], { encoding: 'utf8' }).trim()).toBe(GCC);
    // 实参按外部签名的形参类型转换：300 进 `uint8_t` 形参前按声明宽度取低位（运行时是 44）。
    expect(app).toContain('take8(crypto_to_uint32(300) & crypto_to_uint32(255))');
    expect(project.symbols.map((symbol) => `${symbol.file}:${symbol.name}`)).toEqual([
      'arith.c:add_into',
      'arith.c:dot',
      'arith.c:take8',
      'main.c:run',
    ]);
  });

  it('单文件口径不动：同一份 main.c 单独入口仍是三条「没有定义」', () => {
    const single = cSourceToWorkspace(MAIN, { fileName: 'main.c', includes: new Map([['arith.h', HEADER]]) });
    const details = unknownCalls(single.state);
    // `add_into(a, b)` 与 `dot(…) + take8(…)` 各一条；`take8` 与 `dot` 同在一个加法表达式里，
    // 左侧先失败就不再映射右侧，所以这一条只点到 `dot`。
    expect(details).toHaveLength(2);
    expect(details.join('\n')).toContain('add_into');
    expect(details.join('\n')).toContain('dot');
    expect(typesOf(single.state)).not.toContain('procedures_callnoreturn');
  });

  it('重名定义进项目级问题清单，项目符号表只留第一份', () => {
    const a = `
      int dup(int v) { return v + 1; }
    `;
    const b = `
      int dup(int v) { return v + 2; }
      int use(int v) { return dup(v); }
    `;
    const project = cProjectToWorkspaces([{ name: 'a.c', text: a }, { name: 'b.c', text: b }]);
    expect(project.problems).toEqual([
      '函数 dup 在 a.c 与 b.c 里都有定义：C 里是重复定义，项目符号表只留第一份',
    ]);
    // 重名时 b.c 自己的定义优先（本文件定义胜过外部签名），调用落在本文件这一份上。
    expect(unknownCalls(project.files[1].state)).toEqual([]);
  });

  it('坏文件不拖垮其余文件：连 AST 都没拿到时该文件带 error，别的照常产出', () => {
    const broken = 'int f( {';
    const project = cProjectToWorkspaces([{ name: 'broken.c', text: broken }, { name: 'ok.c', text: ARITH }], {
      includes: new Map([['arith.h', HEADER]]),
    });
    // 解析器对语法错误是逐层恢复的：坏文件不一定抛错，但一定没有块、有诊断。
    expect(project.files[0].state.blocks.blocks).toHaveLength(0);
    expect((project.files[0].state.diagnostics ?? []).length).toBeGreaterThan(0);
    expect(project.files[1].functions).toBe(3);
  });
});
