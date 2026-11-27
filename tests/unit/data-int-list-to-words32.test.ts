// @vitest-environment jsdom
/**
 * `data_int_list_to_words32`：IntList → Words32 的双语言契约。
 *
 * 它存在的理由是：`hash_sha256_compress` 的 `V` 端口要求 `Words32`（8 个 uint32 状态字，
 * 位运算依赖 mod 2^32 回绕），而画布上唯一能产出 8 个整数的积木是 `data_int_list`，
 * 它输出 `IntList` 且允许负数（`lll_reduce` 这类块的输出就是这样）。两者标签不相交，
 * 所以必须有显式转换块，否则：
 *   1. 多分组哈希（compress → 下一个 compress 的 V）连不上，Merkle–Damgård 链断裂；
 *   2. 若放开标签让它直接连，负整数会以 `0x-1u` 这类非法字面量进入 C 后端。
 *
 * 本文件证明四件事：
 *   1. 端口是 IntList → Words32（不是 Bytes，也不是 IntList）；
 *   2. 8 个整数被约到 mod 2^32 的规范代表元，负值按补码回绕，与 C 侧 `+ 2^32` 同值；
 *   3. 长度不等于 8 时双语言都在运行期大声失败，不静默补零或截断；
 *   4. 生成代码用的是专用函数 `crypto_int_list_to_words32`，不借道既有转换。
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

import '@/blocks/data';
import '@/blocks/hash';
import '@/generators/javascript';
import '@/generators/python';
import { setPythonPrintFilter } from '@/generators/python';

import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

setLocale(enMessages as unknown as Record<string, string>);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

/**
 * 把 `values` 的 JSON 数组字面量接到 `data_int_list_to_words32` 的输入端，
 * 结果赋给 `result`，两语言各追加一行打印。
 *
 * 注意：这里刻意用 `data_value` 提供字面量而不是 `data_int_list`，因为后者需要
 * extraState 网格元数据；本测试只关心转换块自身的行为，不测上游块的序列化。
 */
function words32Program(values: number[]): { javascript: string; python: string } {
  const workspace = new Blockly.Workspace();
  try {
    const set = workspace.newBlock('variables_set');
    const result = workspace.getVariableMap().createVariable('result');
    set.setFieldValue(result.getId(), 'VAR');

    const converter = workspace.newBlock('data_int_list_to_words32');
    const literal = workspace.newBlock('data_value');
    literal.setFieldValue(JSON.stringify(values), 'NUM');
    converter.getInput('INT_LIST')!.connection!.connect(literal.outputConnection!);
    set.getInput('VALUE')!.connection!.connect(converter.outputConnection!);

    setPythonPrintFilter(false);
    const js = javascriptGenerator.workspaceToCode(workspace);
    const py = pythonGenerator.workspaceToCode(workspace);
    return {
      javascript: `${js}\nconsole.log(JSON.stringify(Array.from(result)));`,
      python: `${py}\nprint(list(result))`,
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
  try {
    execFileSync(pythonCommand, ['-c', program], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 2000,
    });
  } catch (error) {
    expect((error as NodeJS.ErrnoException).code).not.toBe('ETIMEDOUT');
    expect(String((error as { stderr?: unknown }).stderr ?? '')).toContain(expectedMessage);
    return;
  }
  throw new Error('expected generated Python to throw');
}

describe('data_int_list_to_words32 端口契约', () => {
  it('输入是 IntList、输出是 Words32', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('data_int_list_to_words32');
      expect(block.getInput('INT_LIST')!.connection!.getCheck()).toEqual(['IntList']);
      expect(block.outputConnection!.getCheck()).toEqual(['Words32']);
    } finally {
      workspace.dispose();
    }
  });

  it('IntList 不能直接接 hash_sha256_compress 的 V（必须先过转换块）', () => {
    const workspace = new Blockly.Workspace();
    try {
      const compress = workspace.newBlock('hash_sha256_compress');
      const list = workspace.newBlock('data_int_list');
      // Blockly 13 的连接判定在 workspace.connectionChecker 上（Connection 本身没有 canConnect）。
      // check 交集语义：IntList ∩ Words32 = ∅，故拒绝。
      expect(
        workspace.connectionChecker.canConnect(
          compress.getInput('V')!.connection!,
          list.outputConnection!,
          false,
        ),
      ).toBe(false);
    } finally {
      workspace.dispose();
    }
  });

  it('转换块的输出可以接 hash_sha256_compress 的 V', () => {
    const workspace = new Blockly.Workspace();
    try {
      const compress = workspace.newBlock('hash_sha256_compress');
      const converter = workspace.newBlock('data_int_list_to_words32');
      expect(
        workspace.connectionChecker.canConnect(
          compress.getInput('V')!.connection!,
          converter.outputConnection!,
          false,
        ),
      ).toBe(true);
    } finally {
      workspace.dispose();
    }
  });
});

describe('data_int_list_to_words32 约减语义', () => {
  it('负值按补码回绕到规范代表元，双语言一致', () => {
    const { javascript, python } = words32Program([-1, -2, 3, 4, 5, 6, 7, 8]);
    const expected = [4294967295, 4294967294, 3, 4, 5, 6, 7, 8];
    expect(JSON.parse(runJavaScript(javascript))).toEqual(expected);
    expect(JSON.parse(runPython(python).replace(/\(/g, '[').replace(/\)/g, ']').replace(/,\s*\]/g, ']'))).toEqual(expected);
  });

  it('边界值 2^32−1 原样保留', () => {
    const { javascript, python } = words32Program([4294967295, 0, 1, 2, 3, 4, 5, 4294967295]);
    const expected = [4294967295, 0, 1, 2, 3, 4, 5, 4294967295];
    expect(JSON.parse(runJavaScript(javascript))).toEqual(expected);
    expect(runPython(python)).toBe(`[${expected.join(', ')}]`);
  });

  it('超过 2^32−1 的值也约到规范代表元', () => {
    const { javascript, python } = words32Program([4294967296, 4294967297, 0, 0, 0, 0, 0, 0]);
    const expected = [0, 1, 0, 0, 0, 0, 0, 0];
    expect(JSON.parse(runJavaScript(javascript))).toEqual(expected);
    expect(runPython(python)).toBe(`[${expected.join(', ')}]`);
  });
});

describe('data_int_list_to_words32 阴性对照', () => {
  it('7 个元素：双语言都拒绝，不补零', () => {
    const { javascript, python } = words32Program([1, 2, 3, 4, 5, 6, 7]);
    expectJavaScriptToThrow(javascript, 'exactly 8');
    expectPythonToThrow(python, 'exactly 8');
  });

  it('9 个元素：双语言都拒绝，不截断', () => {
    const { javascript, python } = words32Program([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expectJavaScriptToThrow(javascript, 'exactly 8');
    expectPythonToThrow(python, 'exactly 8');
  });

  it('生成代码使用专用函数，不借道既有转换', () => {
    const { javascript, python } = words32Program([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(javascript).toContain('crypto_int_list_to_words32');
    expect(python).toContain('crypto_int_list_to_words32');
    expect(javascript).not.toContain('crypto_int_list_to_bytes');
    expect(python).not.toContain('crypto_int_list_to_bytes');
  });
});
