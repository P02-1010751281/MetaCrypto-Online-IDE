// @vitest-environment jsdom
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import '@/blocks/data';
import '@/blocks/int64';
import '@/generators/javascript';
import '@/generators/python';
import { setPythonPrintFilter } from '@/generators/python';

import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

setLocale(enMessages as unknown as Record<string, string>);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

const U64_MAX = '18446744073709551615';
const BE_VALUE = '1311768467463790320';
const LE_WORDS = [0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08];
const LE_VALUE = '578437695752307201';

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

function u64Literal(workspace: Blockly.Workspace, text: string): Blockly.Block {
  const block = workspace.newBlock('u64_number');
  block.setFieldValue(text, 'NUM');
  return block;
}

function convert(workspace: Blockly.Workspace, type: string, input: Blockly.Block): Blockly.Block {
  const block = workspace.newBlock(type);
  connect(block, 'A', input);
  return block;
}

function variablesGet(workspace: Blockly.Workspace, variableId: string): Blockly.Block {
  const block = workspace.newBlock('variables_get');
  block.setFieldValue(variableId, 'VAR');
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
  const block = workspace.newBlock('u64_load');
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
 * 变量持有列表 → `u64_store` 原位写回 → print（列表或写回后再 load）。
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
  const store = workspace.newBlock('u64_store');
  store.setFieldValue(order, 'ORDER');
  connect(store, 'BYTES', variablesGet(workspace, variable.getId()));
  connect(store, 'OFFSET', expression(workspace, String(offset)));
  connect(store, 'VALUE', value);
  chain(set, store);
  const print = workspace.newBlock('text_print');
  if (loadBack) {
    const load = workspace.newBlock('u64_load');
    load.setFieldValue(order, 'ORDER');
    connect(load, 'BYTES', variablesGet(workspace, variable.getId()));
    connect(load, 'OFFSET', expression(workspace, String(offset)));
    connect(print, 'TEXT', load);
  } else {
    connect(print, 'TEXT', variablesGet(workspace, variable.getId()));
  }
  chain(store, print);
}

function formatJs(value: unknown): string {
  if (typeof value === 'bigint') return value.toString();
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

function dispose(workspace: Blockly.Workspace): void {
  workspace.dispose();
}

beforeAll(() => {
  // 生成给后端的 Python 默认会摘掉 print；本文件要实跑输出，必须先关掉过滤器。
  setPythonPrintFilter(false);
});

afterAll(() => {
  setPythonPrintFilter(true);
});

describe('64 位字节加载（u64_load）', () => {
  it('BE：高位字节在前，offset = 0', () => {
    const workspace = buildLoadWorkspace('BE', [0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xde, 0xf0]);
    try {
      expectOutputs(workspace, [BE_VALUE]);
    } finally {
      dispose(workspace);
    }
  });

  it('LE：低位字节在前，offset = 0', () => {
    const workspace = buildLoadWorkspace('LE', LE_WORDS);
    try {
      expectOutputs(workspace, [LE_VALUE]);
    } finally {
      dispose(workspace);
    }
  });

  it('offset ≠ 0：跳过前缀字节，从 offset 起读 8 字节', () => {
    const be = buildLoadWorkspace('BE', [0xff, 0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xde, 0xf0, 0xff], 1);
    const le = buildLoadWorkspace('LE', [0xff, 0xff, ...LE_WORDS, 0xff], 2);
    try {
      expectOutputs(be, [BE_VALUE]);
      expectOutputs(le, [LE_VALUE]);
    } finally {
      dispose(be);
      dispose(le);
    }
  });

  it('边界值：0 与 2^64−1 都精确读出', () => {
    const zero = buildLoadWorkspace('BE', [0, 0, 0, 0, 0, 0, 0, 0]);
    const max = buildLoadWorkspace('BE', [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
    try {
      expectOutputs(zero, ['0']);
      expectOutputs(max, [U64_MAX]);
    } finally {
      dispose(zero);
      dispose(max);
    }
  });
});

describe('64 位字节存储（u64_store）', () => {
  it('BE：把低 32 位值拆成 8 字节，原位写回 offset = 1', () => {
    const workspace = new Blockly.Workspace();
    try {
      const value = convert(workspace, 'u64_from_u32', expression(workspace, '305419896'));
      buildStoreWorkspace(workspace, 'BE', [0, 0, 0, 0, 0, 0, 0, 0, 0], 1, value, false);
      expectOutputs(workspace, ['[0, 0, 0, 0, 0, 18, 52, 86, 120]']);
    } finally {
      dispose(workspace);
    }
  });

  it('LE：同一值按低位在前拆字节', () => {
    const workspace = new Blockly.Workspace();
    try {
      const value = convert(workspace, 'u64_from_u32', expression(workspace, '305419896'));
      buildStoreWorkspace(workspace, 'LE', [0, 0, 0, 0, 0, 0, 0, 0], 0, value, false);
      expectOutputs(workspace, ['[120, 86, 52, 18, 0, 0, 0, 0]']);
    } finally {
      dispose(workspace);
    }
  });

  it('值 0 与 2^64−1 的两种位型', () => {
    const zero = new Blockly.Workspace();
    const max = new Blockly.Workspace();
    try {
      buildStoreWorkspace(zero, 'BE', [1, 2, 3, 4, 5, 6, 7, 8], 0, u64Literal(zero, '0'), false);
      buildStoreWorkspace(max, 'BE', [0, 0, 0, 0, 0, 0, 0, 0], 0, u64Literal(max, U64_MAX), false);
      expectOutputs(zero, ['[0, 0, 0, 0, 0, 0, 0, 0]']);
      expectOutputs(max, ['[255, 255, 255, 255, 255, 255, 255, 255]']);
    } finally {
      dispose(zero);
      dispose(max);
    }
  });

  it('store 后再 load 回到同一个值（offset ≠ 0）', () => {
    const workspace = new Blockly.Workspace();
    try {
      const value = convert(workspace, 'u64_from_u32', expression(workspace, '305419896'));
      buildStoreWorkspace(workspace, 'BE', [0xff, 0xff, 0xff, 0, 0, 0, 0, 0, 0, 0], 1, value, true);
      expectOutputs(workspace, ['305419896']);
    } finally {
      dispose(workspace);
    }
  });
});

describe('与既有 64 位块组合', () => {
  it('load 的输出接过 i64_from_u64 后按二补数读出 −1', () => {
    const workspace = new Blockly.Workspace();
    try {
      const load = loadBlock(workspace, 'BE', [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff], 0);
      printBlock(workspace, convert(workspace, 'i64_from_u64', load));
      expectOutputs(workspace, ['-1']);
    } finally {
      dispose(workspace);
    }
  });

  it('u64_from_u32 的值经 store 写回后 load 与 u32_from_u64 一致', () => {
    const workspace = new Blockly.Workspace();
    try {
      const value = convert(workspace, 'u64_from_u32', expression(workspace, '4294967295'));
      buildStoreWorkspace(workspace, 'LE', [0, 0, 0, 0, 0, 0, 0, 0], 0, value, true);
      const store = workspace.getBlocksByType('u64_store', false)[0];
      const bytes = store.getInputTargetBlock('BYTES')! as Blockly.Block;
      expect(bytes.type).toBe('variables_get');
      expectOutputs(workspace, ['4294967295']);
    } finally {
      dispose(workspace);
    }
  });
});

describe('工作区序列化往返', () => {
  it('JSON 往返后字段、连接与生成结果都不变', () => {
    const workspace = new Blockly.Workspace();
    try {
      const value = u64Literal(workspace, U64_MAX);
      buildStoreWorkspace(workspace, 'LE', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 2, value, true);
      const state = Blockly.serialization.workspaces.save(workspace);

      const restored = new Blockly.Workspace();
      try {
        Blockly.serialization.workspaces.load(state, restored);
        const store = restored.getBlocksByType('u64_store', false)[0];
        expect(store.getFieldValue('ORDER')).toBe('LE');
        expect(store.getInputTargetBlock('VALUE')!.type).toBe('u64_number');
        expect(store.getInputTargetBlock('BYTES')!.type).toBe('variables_get');
        expect(store.getInputTargetBlock('OFFSET')!.getFieldValue('NUM')).toBe('2');
        const load = restored.getBlocksByType('u64_load', false)[0];
        expect(load.getFieldValue('ORDER')).toBe('LE');
        expectOutputs(restored, [U64_MAX]);
      } finally {
        dispose(restored);
      }
    } finally {
      dispose(workspace);
    }
  });
});

describe('连接检查（阴性对照）', () => {
  it('Number 接不进 u64_store 的 VALUE 槽位', () => {
    const workspace = new Blockly.Workspace();
    try {
      const store = workspace.newBlock('u64_store');
      expect(store.previousConnection).toBeTruthy();
      const number = workspace.newBlock('math_number');
      expect(store.getInput('VALUE')!.connection!.connect(number.outputConnection!)).toBe(false);
      expect(store.getInput('VALUE')!.connection!.connect(u64Literal(workspace, '1').outputConnection!)).toBe(true);
    } finally {
      dispose(workspace);
    }
  });

  it('Number 接不进 BYTES、U64 接不进 OFFSET', () => {
    const workspace = new Blockly.Workspace();
    try {
      const load = workspace.newBlock('u64_load');
      const number = workspace.newBlock('math_number');
      expect(load.getInput('BYTES')!.connection!.connect(number.outputConnection!)).toBe(false);
      expect(load.getInput('OFFSET')!.connection!.connect(u64Literal(workspace, '1').outputConnection!)).toBe(false);
      expect(load.outputConnection).toBeTruthy();
    } finally {
      dispose(workspace);
    }
  });
});
