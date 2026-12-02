// @vitest-environment jsdom
/**
 * 单块代码生成契约的最小运行器。
 *
 * 每个输入接一个 `data_value` 字面量（原样透传），生成 JavaScript / Python 后
 * 在本机执行并取回结果。它只服务「逐块证据行」这类测试：不加载 Demo、不拼接
 * 驱动程序、不复用 `demos/tests.json` 的期望值，因此与 `npm run verify:demos`
 * 是两条独立入口。
 */
import * as Blockly from 'blockly/core';
import { execFileSync } from 'node:child_process';
import { expect } from 'vitest';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

// `data_value` 的生成器注册在两个 generator 桶入口里（不在 data/ 子模块）。
import '@/generators/javascript';
import '@/generators/python';

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

export type CodeLanguage = 'javascript' | 'python';
export type ResultKind = 'bytes' | 'boolean';

/** 把十六进制串写成 `data_value` 可透传的整数数组字面量。 */
export function hexLiteral(hex: string): string {
  const bytes = hex.match(/../g);
  if (!bytes) throw new Error(`不是十六进制串: ${hex}`);
  return `[${bytes.map((byte) => parseInt(byte, 16)).join(', ')}]`;
}

/** 生成单块表达式的完整程序；输入值是原样透传的字面量文本。 */
export function generateExpression(
  language: CodeLanguage,
  blockType: string,
  inputs: Record<string, string> = {},
): string {
  const workspace = new Blockly.Workspace();
  try {
    const block = workspace.newBlock(blockType);
    for (const [name, literal] of Object.entries(inputs)) {
      const value = workspace.newBlock('data_value');
      value.setFieldValue(literal, 'NUM');
      const input = block.getInput(name);
      if (!input || !input.connection) throw new Error(`${blockType} 缺少输入 ${name}`);
      input.connection.connect(value.outputConnection!);
    }
    const generator = language === 'javascript' ? javascriptGenerator : pythonGenerator;
    return generator.workspaceToCode(workspace).trim();
  } finally {
    workspace.dispose();
  }
}

function printStatement(language: CodeLanguage, kind: ResultKind): string {
  if (kind === 'bytes') {
    return language === 'javascript'
      ? 'console.log(Buffer.from(result).toString("hex"));'
      : 'print(bytes(result).hex())';
  }
  return language === 'javascript'
    ? 'console.log(result ? "true" : "false");'
    : "print('true' if result else 'false')";
}

function run(language: CodeLanguage, program: string, kind: ResultKind): string {
  const lines = program.split('\n');
  const expression = lines.pop()!.replace(/;$/, '');
  const statements =
    language === 'javascript'
      ? [...lines, `const result = ${expression};`, printStatement(language, kind)]
      : [...lines, `result = ${expression}`, printStatement(language, kind)];
  const [command, args] =
    language === 'javascript'
      ? [process.execPath, ['-e', statements.join('\n')]]
      : [pythonCommand, ['-c', statements.join('\n')]];
  return execFileSync(command, args as string[], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function runBoth(
  blockType: string,
  inputs: Record<string, string>,
  kind: ResultKind,
): [string, string] {
  return [
    run('javascript', generateExpression('javascript', blockType, inputs), kind),
    run('python', generateExpression('python', blockType, inputs), kind),
  ];
}

/** 两种语言各执行一次，返回各自的十六进制字节输出（用于字节结果）。 */
export function bytesInBothLanguages(
  blockType: string,
  inputs: Record<string, string> = {},
): [string, string] {
  return runBoth(blockType, inputs, 'bytes');
}

/** 同上，但针对布尔输出，返回 'true' / 'false'。 */
export function booleansInBothLanguages(
  blockType: string,
  inputs: Record<string, string> = {},
): [string, string] {
  return runBoth(blockType, inputs, 'boolean');
}

/** 断言两种语言在同一输入下都拒绝（抛错 → 进程非零退出）。 */
export function expectRejectedInBothLanguages(
  blockType: string,
  inputs: Record<string, string> = {},
  kind: ResultKind = 'bytes',
): void {
  for (const language of ['javascript', 'python'] as const) {
    expect(
      () => run(language, generateExpression(language, blockType, inputs), kind),
      `${blockType} 在 ${language} 侧应拒绝该输入`,
    ).toThrow();
  }
}
