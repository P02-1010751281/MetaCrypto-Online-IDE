// @vitest-environment jsdom
/**
 * `data_int_list_to_bytes` 与 `data_bytes_xor`：两个通用字节构件的双语言契约。
 *
 * 它们存在的理由是 A 线对账（RESULTS §163）：CCM 与 CMAC 缺的不是「拼接」（`pq_byte_concat`
 * 早就在），而是**逐字节**的 `IntList→Bytes` 与**字节异或**。画布上另有两个签名同为
 * `IntList→Bytes` 的块（`pq_byte_encode` 固定 256 系数按 d 位打包、`hash_state_to_bytes`
 * 按 32/64 位字串接），类型门会放行却取值错误，所以这两个新块必须自证：
 *   1. 端口分别是 IntList→Bytes 与 Bytes&Bytes→Bytes；
 *   2. 逐元素只接受 0..255 的整数值，越界、分数、布尔、非列表容器一律大声失败；
 *   3. 异或要求等长，长度不等报错而不是补零/截断；
 *   4. 生成代码用的是各自的专用函数，不借道 `ByteEncode` 一类的打包实现。
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

import '@/blocks/data';
import '@/generators/javascript';
import '@/generators/python';
import { setPythonPrintFilter } from '@/generators/python';

import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

setLocale(enMessages as unknown as Record<string, string>);

const pythonCommand = process.env.CIPHER_CAT_PYTHON ||
  (process.platform === 'win32' ? 'python' : 'python3');

type Wire = (_block: Blockly.Block, _workspace: Blockly.Workspace) => void;

function value(workspace: Blockly.Workspace, source: string): Blockly.Block {
  const literalBlock = workspace.newBlock('data_value');
  literalBlock.setFieldValue(source, 'NUM');
  return literalBlock;
}

/** 把块接到 `result` 变量上，再按语言追加一行「把 result 当整数列表打印」。 */
function buildProgram(blockType: string, wire: Wire): { javascript: string; python: string } {
  const workspace = new Blockly.Workspace();
  try {
    const set = workspace.newBlock('variables_set');
    const result = workspace.getVariableMap().createVariable('result');
    set.setFieldValue(result.getId(), 'VAR');
    const block = workspace.newBlock(blockType);
    wire(block, workspace);
    set.getInput('VALUE')!.connection!.connect(block.outputConnection!);
    setPythonPrintFilter(false);
    const code = javascriptGenerator.workspaceToCode(workspace);
    const py = pythonGenerator.workspaceToCode(workspace);
    return {
      javascript: `${code}\nconsole.log(JSON.stringify(Array.from(result)));`,
      python: `${py}\nprint(list(result))`,
    };
  } finally {
    setPythonPrintFilter(true);
    workspace.dispose();
  }
}

function intListToBytes(source: string): { javascript: string; python: string } {
  return buildProgram('data_int_list_to_bytes', (block, workspace) => {
    block.getInput('INT_LIST')!.connection!.connect(value(workspace, source).outputConnection!);
  });
}

function bytesXor(left: string, right: string): { javascript: string; python: string } {
  return buildProgram('data_bytes_xor', (block, workspace) => {
    block.getInput('A')!.connection!.connect(value(workspace, left).outputConnection!);
    block.getInput('B')!.connection!.connect(value(workspace, right).outputConnection!);
  });
}

function runJavaScript(program: string): string {
  return execFileSync(process.execPath, ['-e', program], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 2000,
  }).trim();
}

function runPython(program: string): string {
  return execFileSync(pythonCommand, ['-c', program], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 2000,
  }).trim();
}

function parsePrintedList(output: string): number[] {
  return JSON.parse(output) as number[];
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

describe('data_int_list_to_bytes：端口与双语言语义', () => {
  it('端口是 IntList → Bytes（逐字节转换，不是 pq_byte_encode 那类打包块）', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('data_int_list_to_bytes');
      expect(block.getInput('INT_LIST')!.connection!.getCheck()).toEqual(['IntList']);
      expect(block.outputConnection!.getCheck()).toEqual(['Bytes']);
    } finally {
      workspace.dispose();
    }
  });

  it('双语言按顺序逐元素拼字节（含 0 与 255）', () => {
    const program = intListToBytes('[0,1,255]');
    expect(parsePrintedList(runJavaScript(program.javascript))).toEqual([0, 1, 255]);
    expect(parsePrintedList(runPython(program.python))).toEqual([0, 1, 255]);
  });

  it('空列表得到空字节串', () => {
    const program = intListToBytes('[]');
    expect(parsePrintedList(runJavaScript(program.javascript))).toEqual([]);
    expect(parsePrintedList(runPython(program.python))).toEqual([]);
  });

  it('与 data_bytes_to_int_list 往返一致', () => {
    const program = intListToBytes('[7,0,9,255]');
    const jsBytes = runJavaScript(program.javascript);
    expect(parsePrintedList(jsBytes)).toEqual([7, 0, 9, 255]);
    expect(parsePrintedList(runPython(program.python))).toEqual([7, 0, 9, 255]);
  });

  it('JavaScript：越界、分数与非列表容器都大声失败', () => {
    expectJavaScriptToThrow(intListToBytes('[0,256]').javascript, '0 to 255');
    expectJavaScriptToThrow(intListToBytes('[1.5]').javascript, '0 to 255');
    expectJavaScriptToThrow(intListToBytes('"abc"').javascript, 'list of byte values');
  });

  it('Python：越界、分数、布尔与非列表容器都大声失败', () => {
    expectPythonToThrow(intListToBytes('[0,256]').python, '0 to 255');
    expectPythonToThrow(intListToBytes('[1.5]').python, '0 to 255');
    expectPythonToThrow(intListToBytes('[True]').python, '0 to 255');
    expectPythonToThrow(intListToBytes('"abc"').python, 'list of byte values');
  });
});

describe('data_bytes_xor：端口与双语言语义', () => {
  it('端口是 Bytes & Bytes → Bytes', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('data_bytes_xor');
      expect(block.getInput('A')!.connection!.getCheck()).toEqual(['Bytes']);
      expect(block.getInput('B')!.connection!.getCheck()).toEqual(['Bytes']);
      expect(block.outputConnection!.getCheck()).toEqual(['Bytes']);
    } finally {
      workspace.dispose();
    }
  });

  it('双语言逐字节异或（等长）', () => {
    const program = bytesXor('[1,2,3]', '[1,1,3]');
    expect(parsePrintedList(runJavaScript(program.javascript))).toEqual([0, 3, 0]);
    expect(parsePrintedList(runPython(program.python))).toEqual([0, 3, 0]);
  });

  it('全 1 掩码等价取反（255 边界不溢出）', () => {
    const program = bytesXor('[0,255]', '[255,255]');
    expect(parsePrintedList(runJavaScript(program.javascript))).toEqual([255, 0]);
    expect(parsePrintedList(runPython(program.python))).toEqual([255, 0]);
  });

  it('Python 也接受 bytes 容器作输入', () => {
    const program = bytesXor('bytes([255,0])', '[0,255]');
    expect(parsePrintedList(runPython(program.python))).toEqual([255, 255]);
  });

  it('长度不等在两种语言里都报错（不补零、不截断）', () => {
    const program = bytesXor('[1,2]', '[3]');
    expectJavaScriptToThrow(program.javascript, 'same length');
    expectPythonToThrow(program.python, 'same length');
  });

  it('元素越界在两种语言里都报错', () => {
    const bad = bytesXor('[1,256]', '[3,4]');
    expectJavaScriptToThrow(bad.javascript, '0 to 255');
    expectPythonToThrow(bad.python, '0 to 255');
  });
});

describe('生成代码使用各自的专用函数（不被 ByteEncode 一类的打包块顶替）', () => {
  it('IntList→Bytes 走 crypto_int_list_to_bytes / cryptoIntListToBytes', () => {
    const program = intListToBytes('[1,2,3]');
    expect(program.javascript).toContain('cryptoIntListToBytes');
    expect(program.python).toContain('crypto_int_list_to_bytes');
    expect(program.javascript).not.toContain('ByteEncode');
    expect(program.python).not.toContain('byte_encode');
  });

  it('字节异或走 cryptoBytesXor / crypto_bytes_xor', () => {
    const program = bytesXor('[1]', '[2]');
    expect(program.javascript).toContain('cryptoBytesXor');
    expect(program.python).toContain('crypto_bytes_xor');
  });
});
