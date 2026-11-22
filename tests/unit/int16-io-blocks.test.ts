// @vitest-environment jsdom
/**
 * C3.33 块族验收：`u16_load` / `u16_store`（16 位字节序加载 / 存储）。
 *
 * 判据：
 *   1. **两种语言逐值相同**：同一工作区生成的 Python 与 JavaScript 都实跑，输出都等于
 *      手算的期望值（BE / LE、offset ≠ 0、0 与 2^16−1 边界、写回后再读）。
 *   2. **连接检查**：`BYTES` 只收 `IntList`（Number 拒绝），`VALUE` 只收 `Number`
 *      （64 位族 `U64` 拒绝——加宽要先走 `u64_from_u32`，不能隐式混算）。
 *   3. **原位写回**：`u16_store` 只改列表的 2 个位置，不返回新列表。
 *   4. **序列化往返**：JSON 往返后生成代码不变（字段与输入都不丢）。
 */

import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import '@/blocks/data';
import '@/blocks/int16';
import '@/blocks/int64';
import '@/generators/javascript';
import '@/generators/python';
import { setPythonPrintFilter } from '@/generators/python';

import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

setLocale(enMessages as unknown as Record<string, string>);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

const U16_MAX = '65535';
/** BE `[0x12, 0x34]` 与 LE `[0x34, 0x12]` 都拼成同一个 0x1234。 */
const BE_WORDS = [0x12, 0x34];
const LE_WORDS = [0x34, 0x12];
const VALUE = '4660';

/** 整数列表块：SHAPE 与 values 一起设，序列化往返后才不会被形状截断。 */
function intList(workspace: Blockly.Workspace, values: number[]): Blockly.Block {
  const block = workspace.newBlock('data_int_list');
  block.setFieldValue(String(values.length), 'SHAPE');
  (block as unknown as { values: string[] }).values = values.map(String);
  return block;
}

/** 表达式透传块：这里的数字 / 变量名都按原文进生成代码。 */
function expression(workspace: Blockly.Workspace, text: string): Blockly.Block {
  const block = workspace.newBlock('data_value');
  block.setFieldValue(text, 'NUM');
  return block;
}

function connect(block: Blockly.Block, input: string, child: Blockly.Block): void {
  const connection = block.getInput(input)?.connection;
  if (!connection) throw new Error(`${block.type} 缺少输入 ${input}`);
  if (!connection.connect(child.outputConnection!)) {
    throw new Error(`连接被拒绝：${block.type}.${input} ← ${child.type}`);
  }
}

function chain(upper: Blockly.Block, lower: Blockly.Block): void {
  upper.nextConnection!.connect(lower.previousConnection!);
}

function printBlock(workspace: Blockly.Workspace, value: Blockly.Block): Blockly.Block {
  const block = workspace.newBlock('text_print');
  connect(block, 'TEXT', value);
  return block;
}

function loadBlock(
  workspace: Blockly.Workspace,
  order: 'BE' | 'LE',
  bytes: number[],
  offset: number,
): Blockly.Block {
  const block = workspace.newBlock('u16_load');
  block.setFieldValue(order, 'ORDER');
  connect(block, 'BYTES', intList(workspace, bytes));
  connect(block, 'OFFSET', expression(workspace, String(offset)));
  return block;
}

/** load 后直接 print：两种语言的实际输出要逐值相等。 */
function buildLoadWorkspace(order: 'BE' | 'LE', bytes: number[], offset = 0): Blockly.Workspace {
  const workspace = new Blockly.Workspace();
  printBlock(workspace, loadBlock(workspace, order, bytes, offset));
  return workspace;
}

/**
 * 变量持有列表 → `u16_store` 原位写回 → print（列表或写回后再 load）。
 *
 * 列表必须落在变量里：`data_int_list` 每次生成一份新字面量，直接接两块会各读各的字面量，
 * 看不到原位写回的效果。
 */
function buildStoreWorkspace(
  workspace: Blockly.Workspace,
  order: 'BE' | 'LE',
  bytes: number[],
  offset: number,
  value: Blockly.Block,
  loadBack: boolean,
): void {
  const variable = workspace.getVariableMap().createVariable('bytes', 'IntList');
  const set = workspace.newBlock('variables_set');
  set.setFieldValue(variable.getId(), 'VAR');
  connect(set, 'VALUE', intList(workspace, bytes));
  const store = workspace.newBlock('u16_store');
  store.setFieldValue(order, 'ORDER');
  connect(store, 'BYTES', variablesGet(workspace, variable.getId()));
  connect(store, 'OFFSET', expression(workspace, String(offset)));
  connect(store, 'VALUE', value);
  chain(set, store);
  const print = workspace.newBlock('text_print');
  if (loadBack) {
    const load = workspace.newBlock('u16_load');
    load.setFieldValue(order, 'ORDER');
    connect(load, 'BYTES', variablesGet(workspace, variable.getId()));
    connect(load, 'OFFSET', expression(workspace, String(offset)));
    connect(print, 'TEXT', load);
  } else {
    connect(print, 'TEXT', variablesGet(workspace, variable.getId()));
  }
  chain(store, print);
}

function variablesGet(workspace: Blockly.Workspace, variableId: string): Blockly.Block {
  const block = workspace.newBlock('variables_get');
  block.setFieldValue(variableId, 'VAR');
  return block;
}

function formatJs(value: unknown): string {
  if (Array.isArray(value)) return `[${value.join(', ')}]`;
  return String(value);
}

/** 生成代码里的 `console.log` 用注入的 console 收，不碰宿主输出。 */
function runJavaScript(program: string): string[] {
  const outputs: unknown[] = [];
  new Function('console', program)({ log: (value: unknown) => outputs.push(value) });
  return outputs.map(formatJs);
}

function runPython(program: string): string[] {
  const stdout = execFileSync(pythonCommand, ['-c', program], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
  return stdout ? stdout.split('\n') : [];
}

function expectOutputs(workspace: Blockly.Workspace, expected: string[]): void {
  const javascript = javascriptGenerator.workspaceToCode(workspace);
  const python = pythonGenerator.workspaceToCode(workspace);
  expect(runJavaScript(javascript)).toEqual(expected);
  expect(runPython(python)).toEqual(expected);
}

beforeAll(() => {
  // 生成给后端的 Python 默认会摘掉 print；本文件要实跑输出，必须先关掉过滤器。
  setPythonPrintFilter(false);
});

afterAll(() => {
  setPythonPrintFilter(true);
});

describe('16 位字节加载（u16_load）', () => {
  it('BE：高位字节在前', () => {
    const workspace = buildLoadWorkspace('BE', BE_WORDS);
    try {
      expectOutputs(workspace, [VALUE]);
    } finally {
      workspace.dispose();
    }
  });

  it('LE：低位字节在前', () => {
    const workspace = buildLoadWorkspace('LE', LE_WORDS);
    try {
      expectOutputs(workspace, [VALUE]);
    } finally {
      workspace.dispose();
    }
  });

  it('offset ≠ 0：跳过前缀字节，从 offset 起读 2 字节', () => {
    const be = buildLoadWorkspace('BE', [0xff, ...BE_WORDS, 0xff], 1);
    const le = buildLoadWorkspace('LE', [0xff, 0xff, ...LE_WORDS, 0xff], 2);
    try {
      expectOutputs(be, [VALUE]);
      expectOutputs(le, [VALUE]);
    } finally {
      be.dispose();
      le.dispose();
    }
  });

  it('边界值：0 与 2^16−1', () => {
    const zero = buildLoadWorkspace('BE', [0, 0]);
    const max = buildLoadWorkspace('BE', [0xff, 0xff]);
    try {
      expectOutputs(zero, ['0']);
      expectOutputs(max, [U16_MAX]);
    } finally {
      zero.dispose();
      max.dispose();
    }
  });
});

describe('16 位字节存储（u16_store）', () => {
  it('BE：把值拆成 2 字节，原位写回 offset = 1', () => {
    const workspace = new Blockly.Workspace();
    try {
      buildStoreWorkspace(workspace, 'BE', [0, 0, 0, 0], 1, expression(workspace, VALUE), false);
      expectOutputs(workspace, ['[0, 18, 52, 0]']);
    } finally {
      workspace.dispose();
    }
  });

  it('LE：同一值按低位在前拆字节', () => {
    const workspace = new Blockly.Workspace();
    try {
      buildStoreWorkspace(workspace, 'LE', [0, 0], 0, expression(workspace, VALUE), false);
      expectOutputs(workspace, ['[52, 18]']);
    } finally {
      workspace.dispose();
    }
  });

  it('值 0、2^16−1 与 −1（二补数取低 16 位）', () => {
    const zero = new Blockly.Workspace();
    const max = new Blockly.Workspace();
    const minus = new Blockly.Workspace();
    try {
      buildStoreWorkspace(zero, 'BE', [1, 2], 0, expression(zero, '0'), false);
      buildStoreWorkspace(max, 'BE', [0, 0], 0, expression(max, U16_MAX), false);
      buildStoreWorkspace(minus, 'BE', [0, 0], 0, expression(minus, '-1'), false);
      expectOutputs(zero, ['[0, 0]']);
      expectOutputs(max, ['[255, 255]']);
      expectOutputs(minus, ['[255, 255]']);
    } finally {
      zero.dispose();
      max.dispose();
      minus.dispose();
    }
  });

  it('store 后再 load 回到同一个值（offset ≠ 0）', () => {
    const workspace = new Blockly.Workspace();
    try {
      buildStoreWorkspace(workspace, 'LE', [0, 0, 0, 0], 2, expression(workspace, VALUE), true);
      expectOutputs(workspace, [VALUE]);
    } finally {
      workspace.dispose();
    }
  });
});

describe('连接检查与序列化', () => {
  it('BYTES 只收 IntList：Number 接不上', () => {
    const workspace = new Blockly.Workspace();
    try {
      const load = workspace.newBlock('u16_load');
      const number = workspace.newBlock('math_number');
      number.setFieldValue('1', 'NUM');
      expect(load.getInput('BYTES')!.connection!.connect(number.outputConnection!)).toBe(false);
    } finally {
      workspace.dispose();
    }
  });

  it('VALUE 只收 Number：64 位族 U64 接不上', () => {
    const workspace = new Blockly.Workspace();
    try {
      const store = workspace.newBlock('u16_store');
      const u64 = workspace.newBlock('u64_number');
      u64.setFieldValue('0', 'NUM');
      expect(store.getInput('VALUE')!.connection!.connect(u64.outputConnection!)).toBe(false);
    } finally {
      workspace.dispose();
    }
  });

  it('JSON 往返后生成代码不变', () => {
    const workspace = buildLoadWorkspace('LE', LE_WORDS);
    try {
      const first = javascriptGenerator.workspaceToCode(workspace);
      const state = Blockly.serialization.workspaces.save(workspace);
      const reloaded = new Blockly.Workspace();
      try {
        Blockly.serialization.workspaces.load(JSON.parse(JSON.stringify(state)) as never, reloaded);
        expect(javascriptGenerator.workspaceToCode(reloaded)).toBe(first);
      } finally {
        reloaded.dispose();
      }
    } finally {
      workspace.dispose();
    }
  });
});
