// @vitest-environment jsdom
/**
 * 布尔结果块的 U64 输入口（`bit_expr_infix` 的 `=`）。
 *
 * 口径：
 *   - 只有 `=` 分支接受 `U64`；XOR/AND/OR 仍是 32 位值通道，接 U64 被连接检查拒绝。
 *   - U64 侧按原文精确取 64 位无符号值（不经 float）；Number 侧按 32 位无符号口径
 *     零扩展（Python `crypto_to_uint32` / JS `>>> 0`），两侧都归一到 64 位再比较。
 *   - 没有 U64 操作数时，`=` 与 XOR/AND/OR 的生成代码保持改动前的逐字节形态。
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/javascript';
import '@/generators/python';

import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

setLocale(enMessages as unknown as Record<string, string>);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

interface ExprNode {
  type: string;
  fields?: Record<string, string>;
  inputs?: Record<string, ExprNode>;
}

function build(workspace: Blockly.Workspace, node: ExprNode): Blockly.Block {
  const block = workspace.newBlock(node.type);
  for (const [name, value] of Object.entries(node.fields ?? {})) {
    block.setFieldValue(value, name);
  }
  for (const [name, child] of Object.entries(node.inputs ?? {})) {
    const input = block.getInput(name);
    if (!input?.connection) throw new Error(`${node.type} 缺少输入 ${name}`);
    input.connection.connect(build(workspace, child).outputConnection!);
  }
  return block;
}

function generate(node: ExprNode): { javascript: string; python: string } {
  const workspace = new Blockly.Workspace();
  try {
    build(workspace, node);
    return {
      javascript: javascriptGenerator.workspaceToCode(workspace),
      python: pythonGenerator.workspaceToCode(workspace),
    };
  } finally {
    workspace.dispose();
  }
}

function runJavaScript(program: string): unknown {
  const lines = program.trim().split('\n');
  const expression = lines.pop()!.replace(/;$/, '');
  return new Function([...lines, `return ${expression};`].join('\n'))();
}

function runPython(program: string): string {
  const lines = program.trim().split('\n');
  const expression = lines.pop()!;
  return execFileSync(pythonCommand, ['-c', [...lines, `print(${expression})`].join('\n')], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function u64(text: string): ExprNode {
  return { type: 'u64_number', fields: { NUM: text } };
}

function number(text: string): ExprNode {
  return { type: 'math_number', fields: { NUM: text } };
}

function eq(a: ExprNode, b: ExprNode): ExprNode {
  return { type: 'bit_expr_infix', fields: { OP: 'EQ' }, inputs: { A: a, B: b } };
}

/** 两种语言都必须给出同一个布尔值。 */
function expectBoolean(node: ExprNode, expected: boolean): void {
  const { javascript, python } = generate(node);
  expect(runJavaScript(javascript)).toBe(expected);
  expect(runPython(python)).toBe(expected ? 'True' : 'False');
}

function connect(workspace: Blockly.Workspace, parentType: string, inputName: string, child: Blockly.Block): boolean {
  const parent = workspace.newBlock(parentType);
  return parent.getInput(inputName)!.connection!.connect(child.outputConnection!);
}

describe('bit_expr_infix 的 `=` 接受 U64 输入', () => {
  it('U64 与 Number 字面量比较：真例', () => {
    // Number 侧是 32 位无符号域：零扩展的上界是 2^32−1（与 u64_from_u32 的口径一致）。
    expectBoolean(eq(u64('4294967295'), number('4294967295')), true);
    expectBoolean(eq(u64('0xFFFFFFFF'), number('4294967295')), true);
    expectBoolean(eq(number('0'), u64('0')), true);
  });

  it('U64 与 Number 字面量比较：假例（含 >2^53 与 2^64−1）', () => {
    // 若 U64 侧被错误截成 32 位，这条会变成 true（0xFFFFFFFF == 0xFFFFFFFF）。
    expectBoolean(eq(u64('18446744073709551615'), number('4294967295')), false);
    // >2^53 的 U64 侧精确；Number 侧只有 32 位域，零扩展后落 0，不等于 2^53。
    expectBoolean(eq(u64('9007199254740992'), number('9007199254740992')), false);
    // 2^64−1 的 Number 字面量超出 32 位域，零扩展后落 0；U64 侧仍是 2^64−1。
    expectBoolean(eq(u64('18446744073709551615'), number('18446744073709551615')), false);
    expectBoolean(eq(u64('0'), number('18446744073709551615')), true);
  });

  it('Number 侧是 32 位无符号域：超过 32 位的数落低 32 位（2026-11-21 裁定 A）', () => {
    // 4 条钉住裁定的可见后果：2^40 与 2^32 在 Number 侧先落 0，负数按 0xFFFFFFFF 读；
    // 精确的 64 位常量要用 u64_number，这条口径写在块 tooltip 与 bitwise-logic 文档里。
    expectBoolean(eq(u64('0'), number('1099511627776')), true);
    expectBoolean(eq(u64('1099511627776'), number('1099511627776')), false);
    expectBoolean(eq(u64('0'), number('4294967296')), true);
    expectBoolean(eq(u64('4294967295'), number('-1')), true);
    expectBoolean(eq(u64('18446744073709551615'), number('-1')), false);
  });

  it('计算得出的 Number 走同一条归一（不是字面量特判）', () => {
    const product: ExprNode = {
      type: 'math_arithmetic',
      fields: { OP: 'MULTIPLY' },
      inputs: { A: number('1048576'), B: number('1048576') },
    };
    // 1048576×1048576 = 2^40；两侧语言都先归一到 32 位再比较，所以等于 u64(0)。
    expectBoolean(eq(u64('0'), product), true);
    expectBoolean(eq(u64('1099511627776'), product), false);
  });

  it('U64 与 U64 比较，字面量按 2^64 归一', () => {
    expectBoolean(eq(u64('0xFFFFFFFFFFFFFFFF'), u64('18446744073709551615')), true);
    expectBoolean(eq(u64('0xFFFFFFFFFFFFFFFF'), u64('0xFFFFFFFFFFFFFFFE')), false);
    // 超出 64 位域的 U64 字面量与既有 u64_* 块一致：按 2^64 取模后比较。
    expectBoolean(eq(u64('0x10000000000000000'), u64('0')), true);
  });

  it('`=` 的结果是 Boolean，接进 controls_if 后按真/假分支实跑', () => {
    const cases: Array<{ condition: ExprNode; expected: number }> = [
      { condition: eq(u64('18446744073709551615'), u64('18446744073709551615')), expected: 1 },
      { condition: eq(u64('18446744073709551615'), number('4294967295')), expected: 0 },
    ];
    for (const { condition, expected } of cases) {
      const workspace = new Blockly.Workspace();
      try {
        const variable = workspace.getVariableMap().createVariable('result');
        const initBlock = workspace.newBlock('variables_set');
        initBlock.setFieldValue(variable.getId(), 'VAR');
        const zero = workspace.newBlock('math_number');
        zero.setFieldValue('0', 'NUM');
        initBlock.getInput('VALUE')!.connection!.connect(zero.outputConnection!);

        const ifBlock = workspace.newBlock('controls_if');
        initBlock.nextConnection!.connect(ifBlock.previousConnection!);
        expect(ifBlock.getInput('IF0')!.connection!.getCheck()).toContain('Boolean');
        ifBlock.getInput('IF0')!.connection!.connect(build(workspace, condition).outputConnection!);

        const setOne = workspace.newBlock('variables_set');
        setOne.setFieldValue(variable.getId(), 'VAR');
        const one = workspace.newBlock('math_number');
        one.setFieldValue('1', 'NUM');
        setOne.getInput('VALUE')!.connection!.connect(one.outputConnection!);
        ifBlock.getInput('DO0')!.connection!.connect(setOne.previousConnection!);

        const javascript = javascriptGenerator.workspaceToCode(workspace);
        const python = pythonGenerator.workspaceToCode(workspace);
        expect(new Function(`${javascript}\nreturn result;`)()).toBe(expected);
        const output = execFileSync(pythonCommand, ['-c', `${python}\nprint(result)`], {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        }).trim();
        expect(Number(output)).toBe(expected);
      } finally {
        workspace.dispose();
      }
    }
  });

  it('序列化 round-trip：父块先建、子块后连，U64 连接不丢', () => {
    const workspace = new Blockly.Workspace();
    try {
      build(workspace, eq(u64('0xFFFFFFFFFFFFFFFF'), number('4294967295')));
      const before = {
        javascript: javascriptGenerator.workspaceToCode(workspace),
        python: pythonGenerator.workspaceToCode(workspace),
      };
      const state = Blockly.serialization.workspaces.save(workspace);

      const restored = new Blockly.Workspace();
      try {
        Blockly.serialization.workspaces.load(state, restored);
        const loaded = restored.getTopBlocks(false)[0];
        expect(loaded.type).toBe('bit_expr_infix');
        expect(loaded.getFieldValue('OP')).toBe('EQ');
        expect(loaded.getInputTargetBlock('A')?.type).toBe('u64_number');
        expect(loaded.getInputTargetBlock('B')?.type).toBe('math_number');
        expect(loaded.getInput('A')!.connection!.getCheck()).toEqual(['Number', 'U64']);
        expect(loaded.getInput('B')!.connection!.getCheck()).toEqual(['Number', 'U64']);
        expect(loaded.outputConnection!.getCheck()).toContain('Boolean');
        expect({
          javascript: javascriptGenerator.workspaceToCode(restored),
          python: pythonGenerator.workspaceToCode(restored),
        }).toEqual(before);
      } finally {
        restored.dispose();
      }
    } finally {
      workspace.dispose();
    }
  });

  it('无 U64 操作数时，既有 32 位路径的生成代码逐字节不变', () => {
    // 改动前 `=` 的模板就是 `(${a} == ${b})` / `(${a} === ${b})`；XOR 是 32 位掩码模板。
    const eqNumber = generate(eq(number('7'), number('7')));
    expect(eqNumber.python.trim().split('\n').pop()).toBe('(7 == 7)');
    expect(eqNumber.javascript.trim().split('\n').pop()).toBe('(7 === 7);');

    const xor = generate({
      type: 'bit_expr_infix',
      fields: { OP: 'XOR' },
      inputs: { A: number('7'), B: number('3') },
    });
    expect(xor.python).not.toContain('BigInt');
    expect(xor.javascript).not.toContain('BigInt');
    expect(xor.python.trim().split('\n').pop()).toBe('crypto_to_uint32(7) ^ crypto_to_uint32(3)');
    expect(xor.javascript.trim().split('\n').pop()).toBe('((7 ^ 3) >>> 0);');
  });

  it('阴性对照：XOR/AND/OR、bit_operation、bit_not32 仍拒绝 U64', () => {
    const workspace = new Blockly.Workspace();
    try {
      for (const op of ['XOR', 'AND', 'OR']) {
        const block = workspace.newBlock('bit_expr_infix');
        block.setFieldValue(op, 'OP');
        const child = workspace.newBlock('u64_number');
        expect(block.getInput('A')!.connection!.connect(child.outputConnection!)).toBe(false);
        expect(block.outputConnection!.getCheck()).toContain('Number');
      }

      const equality = workspace.newBlock('bit_expr_infix');
      equality.setFieldValue('EQ', 'OP');
      const u64Child = workspace.newBlock('u64_number');
      expect(equality.getInput('A')!.connection!.connect(u64Child.outputConnection!)).toBe(true);
      // 手动把 `=` 改成 XOR：U64 子块被脱开但不销毁，用户能看见并自行处理。
      equality.setFieldValue('XOR', 'OP');
      expect(equality.getInputTargetBlock('A')).toBeNull();
      expect(u64Child.getParent()).toBeNull();
      expect(u64Child.workspace).toBe(workspace);

      expect(connect(workspace, 'bit_operation', 'A', workspace.newBlock('u64_number'))).toBe(false);
      expect(connect(workspace, 'bit_not32', 'A', workspace.newBlock('u64_number'))).toBe(false);
    } finally {
      workspace.dispose();
    }
  });

  it('U64 值经无类型变量槽落到 Number 侧时，两种语言不抛混算错误且结论一致', () => {
    // 变量没有类型标签（variables_get 的 output check 是 null），静态判据看不到 U64。
    // 这里记录边界：生成代码必须仍然可运行，且 Python/JS 给出同一个布尔值。
    const workspace = new Blockly.Workspace();
    try {
      const variable = workspace.getVariableMap().createVariable('x');
      const assign = workspace.newBlock('variables_set');
      assign.setFieldValue(variable.getId(), 'VAR');
      assign.getInput('VALUE')!.connection!.connect(build(workspace, u64('1099511627776')).outputConnection!);

      const get = workspace.newBlock('variables_get');
      get.setFieldValue(variable.getId(), 'VAR');
      const equality = workspace.newBlock('bit_expr_infix');
      equality.setFieldValue('EQ', 'OP');
      equality.getInput('A')!.connection!.connect(build(workspace, u64('0')).outputConnection!);
      equality.getInput('B')!.connection!.connect(get.outputConnection!);

      const javascript = javascriptGenerator.workspaceToCode(workspace);
      const python = pythonGenerator.workspaceToCode(workspace);
      const jsValue = runJavaScript(javascript);
      expect(runPython(python)).toBe(jsValue ? 'True' : 'False');
    } finally {
      workspace.dispose();
    }
  });
});
