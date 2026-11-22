// @vitest-environment jsdom
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

import '@/blocks/int64';
import '@/generators/javascript';
import '@/generators/python';

import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

setLocale(enMessages as unknown as Record<string, string>);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

const MASK64 = (1n << 64n) - 1n;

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

/** 64 位块在两种生成语言里都必须得到同一个整数（JS 侧是 BigInt，Python 侧是 int）。 */
function expectInt64(node: ExprNode, expected: bigint): void {
  const { javascript, python } = generate(node);
  expect(BigInt(runJavaScript(javascript) as bigint)).toBe(expected);
  expect(BigInt(runPython(python))).toBe(expected);
}

function literal(type: 'u64_number' | 'i64_number', text: string): ExprNode {
  return { type, fields: { NUM: text } };
}

function op(type: 'u64_operation' | 'i64_operation', symbol: string, a: ExprNode, b: ExprNode): ExprNode {
  return { type, fields: { OP: symbol }, inputs: { A: a, B: b } };
}

function compare(type: 'u64_compare' | 'i64_compare', op_: string, a: ExprNode, b: ExprNode): ExprNode {
  return { type, fields: { OP: op_ }, inputs: { A: a, B: b } };
}

function convert(type: string, a: ExprNode): ExprNode {
  return { type, inputs: { A: a } };
}

describe('64 位整数块的值契约', () => {
  it('字面量按原文精确进块，不经过 Number', () => {
    expectInt64(literal('u64_number', '18446744073709551615'), MASK64);
    expectInt64(literal('u64_number', '0xFFFFFFFFFFFFFFFF'), MASK64);
    expectInt64(literal('i64_number', '-9223372036854775808'), -(1n << 63n));
  });

  it('无符号右移超过 31 位仍然正确（32 位族会算错的样本）', () => {
    expectInt64(op('u64_operation', 'SHR', literal('u64_number', '0x123456789abc'), literal('u64_number', '32')), 4660n);
    expectInt64(op('u64_operation', 'SHR', literal('u64_number', '0xFFFFFFFFFFFFFFFF'), literal('u64_number', '63')), 1n);
  });

  it('无符号算术按 2^64 回绕，按位取反给出 64 位掩码内的补', () => {
    expectInt64(op('u64_operation', 'ADD', literal('u64_number', '0xFFFFFFFFFFFFFFFF'), literal('u64_number', '1')), 0n);
    expectInt64(op('u64_operation', 'SUB', literal('u64_number', '0'), literal('u64_number', '1')), MASK64);
    expectInt64({ type: 'u64_not', inputs: { A: literal('u64_number', '0') } }, MASK64);
  });

  it('有符号右移是算术右移，除法向零截断、余数随被除数符号', () => {
    expectInt64(op('i64_operation', 'SHR', literal('i64_number', '-8'), literal('i64_number', '1')), -4n);
    expectInt64(op('i64_operation', 'DIV', literal('i64_number', '-7'), literal('i64_number', '2')), -3n);
    expectInt64(op('i64_operation', 'MOD', literal('i64_number', '-7'), literal('i64_number', '2')), -1n);
    expectInt64(op('i64_operation', 'DIV', literal('i64_number', '7'), literal('i64_number', '-2')), -3n);
  });

  it('有符号算术按二补数 64 位回绕', () => {
    expectInt64(op('i64_operation', 'ADD', literal('i64_number', '9223372036854775807'), literal('i64_number', '1')), -(1n << 63n));
    expectInt64({ type: 'i64_not', inputs: { A: literal('i64_number', '0') } }, -1n);
  });

  it('显式转换覆盖零扩展、符号扩展、截断与位型重解释', () => {
    const allOnes = literal('u64_number', '0xFFFFFFFFFFFFFFFF');
    expectInt64(convert('u32_from_u64', allOnes), 4294967295n);
    expectInt64(convert('u32_from_u64', literal('u64_number', '0x100000001')), 1n);
    expectInt64(convert('u64_from_u32', convert('u32_from_u64', allOnes)), 4294967295n);
    expectInt64(convert('i32_from_i64', convert('i64_from_u64', allOnes)), -1n);
    expectInt64(
      convert('i64_from_i32', convert('i32_from_i64', convert('i64_from_u64', allOnes))),
      -1n,
    );
    expectInt64(convert('u64_from_i64', literal('i64_number', '-1')), MASK64);
    expectInt64(convert('i64_from_u64', allOnes), -1n);
  });

  it('有符号与无符号比较的序不同', () => {
    const unsignedLess = compare('u64_compare', 'LT', literal('u64_number', '0xFFFFFFFFFFFFFFFF'), literal('u64_number', '1'));
    const signedLess = compare('i64_compare', 'LT', literal('i64_number', '-1'), literal('i64_number', '1'));
    expect(runJavaScript(generate(unsignedLess).javascript)).toBe(false);
    expect(runPython(generate(unsignedLess).python)).toBe('False');
    expect(runJavaScript(generate(signedLess).javascript)).toBe(true);
    expect(runPython(generate(signedLess).python)).toBe('True');
  });


  it('32 位与 64 位之间没有隐式通道：连接检查直接拒绝', () => {
    const workspace = new Blockly.Workspace();
    try {
      const operation = workspace.newBlock('u64_operation');
      const number = workspace.newBlock('math_number');
      const connected = operation.getInput('A')!.connection!.connect(number.outputConnection!);
      expect(connected).toBe(false);

      const conversion = workspace.newBlock('u32_from_u64');
      const literalBlock = workspace.newBlock('u64_number');
      expect(
        conversion.getInput('A')!.connection!.connect(literalBlock.outputConnection!),
      ).toBe(true);
      const numberInto64 = workspace.newBlock('u64_from_u32');
      expect(
        numberInto64.getInput('A')!.connection!.connect(literalBlock.outputConnection!),
      ).toBe(false);
    } finally {
      workspace.dispose();
    }
  });

  it('字面量字段拒绝非整数字面量，保持原值', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('u64_number');
      expect(block.getFieldValue('NUM')).toBe('0');
      block.setFieldValue('abc', 'NUM');
      expect(block.getFieldValue('NUM')).toBe('0');
      block.setFieldValue('0x1f', 'NUM');
      expect(block.getFieldValue('NUM')).toBe('0x1f');
      block.setFieldValue('-1', 'NUM');
      expect(block.getFieldValue('NUM')).toBe('0x1f');
    } finally {
      workspace.dispose();
    }
  });
});
