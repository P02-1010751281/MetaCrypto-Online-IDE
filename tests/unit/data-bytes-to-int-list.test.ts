// @vitest-environment jsdom
/**
 * `data_bytes_to_int_list`：显式 Bytes → IntList 的双语言契约。
 *
 * 这个块存在的理由是 A 线 SP 800-38B §6.1：`L` 的产物是 `Bytes`，而 `cmac_double`
 * 的入口是 `IntList`，画布会拒绝这条连接（RESULTS §55.3）。所以测试的重点不是
 * 「能生成一行代码」，而是三件事：
 *   1. 双语言都把 `[0,1,255]` 原样转成整数列表（顺序不变、不截断）；
 *   2. 非字节输入（字符串 / 集合）与越界、分数、布尔都**大声失败**；
 *   3. 端口类型真的是 `Bytes → IntList`——否则画布仍拒绝连接，块等于没加。
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

import '@/blocks/data';
import '@/blocks/cmac';
import '@/blocks/symmetric';
import '@/generators/javascript';
import '@/generators/python';
import { setPythonPrintFilter } from '@/generators/python';

import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

setLocale(enMessages as unknown as Record<string, string>);

const pythonCommand = process.env.CIPHER_CAT_PYTHON ||
  (process.platform === 'win32' ? 'python' : 'python3');

function generatePrinted(source: string): { javascript: string; python: string } {
  const workspace = new Blockly.Workspace();
  try {
    const print = workspace.newBlock('text_print');
    const convert = workspace.newBlock('data_bytes_to_int_list');
    const value = workspace.newBlock('data_value');
    value.setFieldValue(source, 'NUM');
    convert.getInput('BYTES')!.connection!.connect(value.outputConnection!);
    print.getInput('TEXT')!.connection!.connect(convert.outputConnection!);
    setPythonPrintFilter(false);
    return {
      javascript: javascriptGenerator.workspaceToCode(workspace),
      python: pythonGenerator.workspaceToCode(workspace),
    };
  } finally {
    setPythonPrintFilter(true);
    workspace.dispose();
  }
}

function runJavaScript(program: string): string {
  return execFileSync(process.execPath, ['-e', program], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function runPython(program: string): string {
  return execFileSync(pythonCommand, ['-c', program], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function expectJavaScriptToThrow(program: string, expectedMessage: string): void {
  try {
    execFileSync(process.execPath, ['-e', program], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 2000,
    });
  } catch (error) {
    expect((error as NodeJS.ErrnoException).code).not.toBe('ETIMEDOUT');
    expect(String((error as { stderr?: unknown }).stderr ?? '')).toContain(expectedMessage);
    return;
  }
  throw new Error('expected generated JavaScript to throw');
}

function expectPythonToThrow(program: string, expectedMessage: string): void {
  const wrapped = [
    'try:',
    ...program.trimEnd().split('\n').map((line) => `    ${line}`),
    'except Exception as error:',
    '    print(type(error).__name__ + ": " + str(error))',
    'else:',
    '    print("NO_ERROR")',
  ].join('\n');
  const output = runPython(wrapped);
  expect(output).not.toBe('NO_ERROR');
  expect(output).toContain(expectedMessage);
}

describe('data_bytes_to_int_list：端口与双语言生成', () => {
  it('端口类型是 Bytes → IntList（否则画布仍会拒绝 cmac_double 那条连接）', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('data_bytes_to_int_list');
      expect(block.getInput('BYTES')!.connection!.getCheck()).toEqual(['Bytes']);
      expect(block.outputConnection!.getCheck()).toEqual(['IntList']);
    } finally {
      workspace.dispose();
    }
  });

  it('JavaScript：Uint8Array 与 ArrayBuffer 都原样转成整数列表', () => {
    const { javascript } = generatePrinted('new Uint8Array([0,1,255])');
    expect(runJavaScript(javascript)).toBe('[ 0, 1, 255 ]');

    const fromBuffer = generatePrinted('new Uint8Array([7,8]).buffer');
    expect(runJavaScript(fromBuffer.javascript)).toBe('[ 7, 8 ]');
  });

  it('Python：bytes 原样转成整数列表', () => {
    const { python } = generatePrinted('bytes([0,1,255])');
    expect(runPython(python)).toBe('[0, 1, 255]');
  });

  it('JavaScript：非字节容器与越界、分数都大声失败', () => {
    expectJavaScriptToThrow(generatePrinted('"abc"').javascript, 'byte sequence');
    expectJavaScriptToThrow(generatePrinted('[0, 256]').javascript, '0 to 255');
    expectJavaScriptToThrow(generatePrinted('[1.5]').javascript, '0 to 255');
  });

  it('Python：非字节容器与越界、分数、布尔都大声失败', () => {
    expectPythonToThrow(generatePrinted('"abc"').python, 'byte sequence');
    expectPythonToThrow(generatePrinted('[0, 256]').python, '0 to 255');
    expectPythonToThrow(generatePrinted('[1.5]').python, '0 to 255');
    expectPythonToThrow(generatePrinted('[True]').python, '0 to 255');
  });
});

/**
 * A 线 SP 800-38B §6.1 的阻断就是这一条链：`L` 是 `Bytes`，而 `cmac_double` 只收
 * `IntList`，画布会拒绝连接（RESULTS §55.3）。这里用真实块把四步拼出来跑双语言，
 * 并与 `cryptography` 独立复算的值逐字节比对——不是跟自家生成器对账。
 *
 * 期望值来自独立复算：
 *   python3 -c "from cryptography... import ...; L=AES_K(0^128); K1=dbl(L); K2=dbl(K1)"
 *   L  = 7df76b0c1ab899b33e42f047b91b546f
 *   K1 = fbeed618357133667c85e08f7236a8de
 *   K2 = f7ddac306ae266ccf90bc11ee46d513b
 */
const RFC4493_KEY = [
  0x2b, 0x7e, 0x15, 0x16, 0x28, 0xae, 0xd2, 0xa6,
  0xab, 0xf7, 0x15, 0x88, 0x09, 0xcf, 0x4f, 0x3c,
];
const RFC4493_K1 = 'fbeed618357133667c85e08f7236a8de';
const RFC4493_K2 = 'f7ddac306ae266ccf90bc11ee46d513b';

function literal(values: number[]): string {
  return `[${values.map((value) => `0x${value.toString(16).padStart(2, '0')}`).join(',')}]`;
}

function buildSubkeyChain(steps: 1 | 2): { javascript: string; python: string } {
  const workspace = new Blockly.Workspace();
  try {
    const print = workspace.newBlock('text_print');
    const ecb = workspace.newBlock('mode_ecb_encrypt');
    const zeros = workspace.newBlock('data_value');
    zeros.setFieldValue(literal(new Array(16).fill(0)), 'NUM');
    const key = workspace.newBlock('data_value');
    key.setFieldValue(literal(RFC4493_KEY), 'NUM');
    ecb.getInput('DATA')!.connection!.connect(zeros.outputConnection!);
    ecb.getInput('KEY')!.connection!.connect(key.outputConnection!);
    const convert = workspace.newBlock('data_bytes_to_int_list');
    convert.getInput('BYTES')!.connection!.connect(ecb.outputConnection!);
    let tail = convert.outputConnection!;
    for (let step = 0; step < steps; step += 1) {
      const double = workspace.newBlock('cmac_double');
      double.getInput('X')!.connection!.connect(tail);
      tail = double.outputConnection!;
    }
    print.getInput('TEXT')!.connection!.connect(tail);
    setPythonPrintFilter(false);
    return {
      javascript: javascriptGenerator.workspaceToCode(workspace),
      python: pythonGenerator.workspaceToCode(workspace),
    };
  } finally {
    setPythonPrintFilter(true);
    workspace.dispose();
  }
}

function bytesToHex(values: number[]): string {
  return values.map((value) => value.toString(16).padStart(2, '0')).join('');
}

function parsePrintedList(output: string): number[] {
  return JSON.parse(output.trim()) as number[];
}

describe('A 线 §6.1：L(Bytes) → 加倍(IntList) 在画布上接得起来', () => {
  it('K1 = 2·L 与 RFC 4493 §4 一致（双语言）', () => {
    const chain = buildSubkeyChain(1);
    expect(bytesToHex(parsePrintedList(runJavaScript(chain.javascript)))).toBe(RFC4493_K1);
    expect(bytesToHex(parsePrintedList(runPython(chain.python)))).toBe(RFC4493_K1);
  });

  it('K2 = 2·K1 与 RFC 4493 §4 一致（双语言）', () => {
    const chain = buildSubkeyChain(2);
    expect(bytesToHex(parsePrintedList(runJavaScript(chain.javascript)))).toBe(RFC4493_K2);
    expect(bytesToHex(parsePrintedList(runPython(chain.python)))).toBe(RFC4493_K2);
  });
});
