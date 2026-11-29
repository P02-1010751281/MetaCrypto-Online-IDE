// @vitest-environment jsdom
/**
 * Falcon BigPoly 载荷块契约（`falcon_bigpoly_from_intlist` / `falcon_bigpoly_to_intlist`）。
 *
 * 判据：
 *   1. **块签名**：提升块输入是 `IntList`、输出 `BigPoly`；降回块反之；双生成器都有入口。
 *   2. **往返**：安全整数向量提升再降回后逐位相同（JS 与 Python 各自、且两侧彼此相同）。
 *   3. **越界不静默**：含 `2^60` 的 BigPoly 降回时 JS 抛 `RangeError`、Python 抛
 *      `OverflowError`；这是本块存在的核心契约（宁可报错也不丢精度）。
 *
 * 所有跨语言比较都用字符串化后的整数逐位比较，避免 JSON 把 Python 大整数转成
 * JavaScript `number` 时丢精度。
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as englishBlockly from 'blockly/msg/en';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import '@/blocks/data/number';
import '@/blocks/falcon/bigpoly';
import '@/generators/javascript';
import '@/generators/python';
import '@/generators/javascript/falcon/bigpoly';
import '@/generators/python/falcon/bigpoly';
import { FALCON_BIGPOLY_BLOCK_TYPES } from '@/blocks/falcon/bigpoly';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

Object.assign(Blockly.Msg, englishBlockly);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

type Language = 'javascript' | 'python';

/** `data_value` 原样透传表达式，便于给输入口接任意字面量。 */
function literal(workspace: Blockly.Workspace, expression: string): Blockly.Block {
  const block = workspace.newBlock('data_value');
  block.setFieldValue(expression, 'NUM');
  return block;
}

/**
 * 在独立工作区里搭 `probe() = build(ws)` 并生成代码。
 * `build` 返回要接到 RETURN 上的那个块；工作区在生成完代码后销毁。
 */
function makeProgram(
  language: Language,
  build: (workspace: Blockly.Workspace) => Blockly.Block,
): string {
  const workspace = new Blockly.Workspace();
  try {
    const definition = workspace.newBlock('procedures_defreturn');
    definition.setFieldValue('probe', 'NAME');
    const result = build(workspace);
    definition.getInput('RETURN')!.connection!.connect(result.outputConnection!);
    return language === 'javascript'
      ? javascriptGenerator.workspaceToCode(workspace)
      : pythonGenerator.workspaceToCode(workspace);
  } finally {
    workspace.dispose();
  }
}

function runJs(program: string): unknown {
  return new Function(`${program}\nreturn probe();`)();
}

function runPy(program: string, tail?: string): unknown {
  const dir = mkdtempSync(join(tmpdir(), 'falcon-bigpoly-'));
  try {
    const file = join(dir, 'probe.py');
    const source = tail ?? 'import json\nprint(json.dumps(probe()))\n';
    writeFileSync(file, `${program}\n\n${source}`, 'utf8');
    return JSON.parse(execFileSync(pythonCommand, [file], { encoding: 'utf8' }).trim());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** 把 JS 的 `bigint[]` 或 Python 的 `int[]` 统一成字符串数组逐位比较。 */
function bigintStrings(values: unknown): string[] {
  return (values as Array<bigint | number>).map((value) => value.toString());
}

const PY_STRINGS = 'import json\nprint(json.dumps([str(value) for value in probe()]))\n';
const PY_ERROR_NAME =
  'import json\ntry:\n    probe()\n    print(json.dumps("no-error"))\nexcept Exception as exc:\n    print(json.dumps(type(exc).__name__))\n';

describe('falcon_bigpoly 载荷块契约', () => {
  it('块签名：提升 IntList -> BigPoly、降回 BigPoly -> IntList，双语言生成器都有入口', () => {
    const workspace = new Blockly.Workspace();
    try {
      const lift = workspace.newBlock('falcon_bigpoly_from_intlist');
      expect(lift.getInput('VALUES')!.connection!.getCheck()).toEqual(['IntList']);
      expect(lift.outputConnection!.getCheck()).toEqual(['BigPoly']);

      const demote = workspace.newBlock('falcon_bigpoly_to_intlist');
      expect(demote.getInput('POLY')!.connection!.getCheck()).toEqual(['BigPoly']);
      expect(demote.outputConnection!.getCheck()).toEqual(['IntList']);
    } finally {
      workspace.dispose();
    }
    expect([...FALCON_BIGPOLY_BLOCK_TYPES]).toEqual([
      'falcon_bigpoly_from_intlist',
      'falcon_bigpoly_to_intlist',
    ]);
    for (const blockType of FALCON_BIGPOLY_BLOCK_TYPES) {
      expect(typeof javascriptGenerator.forBlock[blockType], blockType).toBe('function');
      expect(typeof pythonGenerator.forBlock[blockType], blockType).toBe('function');
    }
  });

  it('提升：安全整数逐项变成 BigInt/int，两侧结果相同', () => {
    const values = ['0', '1', '-1', '123456789', '-9007199254740991', '9007199254740991'];
    for (const language of ['javascript', 'python'] as const) {
      const program = makeProgram(language, (workspace) => {
        const lift = workspace.newBlock('falcon_bigpoly_from_intlist');
        lift.getInput('VALUES')!.connection!.connect(
          literal(workspace, `[${values.join(', ')}]`).outputConnection!,
        );
        return lift;
      });
      const result = language === 'javascript' ? runJs(program) : runPy(program, PY_STRINGS);
      expect(bigintStrings(result), language).toEqual(values);
    }
  });

  it('往返：IntList -> BigPoly -> IntList 后与原向量逐位相同，JS 与 Python 彼此一致', () => {
    const values = ['0', '1', '-1', '42', '-314159', '9007199254740991', '-9007199254740991'];
    const expression = `[${values.join(', ')}]`;
    const outputs: Record<Language, number[]> = { javascript: [], python: [] };
    for (const language of ['javascript', 'python'] as const) {
      const program = makeProgram(language, (workspace) => {
        const lift = workspace.newBlock('falcon_bigpoly_from_intlist');
        lift.getInput('VALUES')!.connection!.connect(
          literal(workspace, expression).outputConnection!,
        );
        const demote = workspace.newBlock('falcon_bigpoly_to_intlist');
        demote.getInput('POLY')!.connection!.connect(lift.outputConnection!);
        return demote;
      });
      outputs[language] =
        language === 'javascript'
          ? (runJs(program) as number[])
          : (runPy(program) as number[]);
      expect(outputs[language].map(String), language).toEqual(values);
    }
    expect(outputs.javascript).toEqual(outputs.python);
  });

  it('降回越界：2^60 的系数在 JS 抛 RangeError、Python 抛 OverflowError', () => {
    const cases = [
      { name: 'positive 2^60', js: '[1152921504606846976n]', py: '[1152921504606846976]' },
      { name: 'negative -(2^60)', js: '[-1152921504606846976n]', py: '[-1152921504606846976]' },
      {
        name: 'one huge among small',
        js: '[1n, 0n, 999999999999999999999999n]',
        py: '[1, 0, 999999999999999999999999]',
      },
    ];
    for (const testCase of cases) {
      const jsProgram = makeProgram('javascript', (workspace) => {
        const demote = workspace.newBlock('falcon_bigpoly_to_intlist');
        demote.getInput('POLY')!.connection!.connect(
          literal(workspace, testCase.js).outputConnection!,
        );
        return demote;
      });
      let jsError = 'no-error';
      try {
        runJs(jsProgram);
      } catch (error) {
        jsError = (error as Error).constructor.name;
      }
      expect(jsError, testCase.name).toBe('RangeError');

      const pyProgram = makeProgram('python', (workspace) => {
        const demote = workspace.newBlock('falcon_bigpoly_to_intlist');
        demote.getInput('POLY')!.connection!.connect(
          literal(workspace, testCase.py).outputConnection!,
        );
        return demote;
      });
      const pyError = runPy(pyProgram, PY_ERROR_NAME) as unknown as string;
      expect(pyError, testCase.name).toBe('OverflowError');
    }
  });

  it('提升越界/非整数也报错：2^53 与 1.5 都不静默取整', () => {
    const cases = [
      { name: '2^53', js: '[9007199254740992]', py: '[9007199254740992]' },
      { name: 'fraction 1.5', js: '[1.5]', py: '[1.5]' },
    ];
    for (const testCase of cases) {
      const jsProgram = makeProgram('javascript', (workspace) => {
        const lift = workspace.newBlock('falcon_bigpoly_from_intlist');
        lift.getInput('VALUES')!.connection!.connect(
          literal(workspace, testCase.js).outputConnection!,
        );
        return lift;
      });
      let jsError = 'no-error';
      try {
        runJs(jsProgram);
      } catch (error) {
        jsError = (error as Error).constructor.name;
      }
      expect(jsError, testCase.name).toBe('RangeError');

      const pyProgram = makeProgram('python', (workspace) => {
        const lift = workspace.newBlock('falcon_bigpoly_from_intlist');
        lift.getInput('VALUES')!.connection!.connect(
          literal(workspace, testCase.py).outputConnection!,
        );
        return lift;
      });
      const pyError = runPy(pyProgram, PY_ERROR_NAME) as unknown as string;
      expect(pyError, testCase.name).toBe('OverflowError');
    }
  });
});