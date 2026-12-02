// @vitest-environment jsdom
/**
 * 按块迭代的支撑基元：`data_bytes_concat` / `data_bytes_slice` / `data_bytes_pad` / `data_block_count`
 * 的双语言契约。
 *
 * 这四个块解决的是同一件事：把「逐块处理」的复合块（GCM、CCM、CMAC、XTS、ECB/CBC/CTR 各模式）
 * 从生成器闭包里搬到画布上。循环用 `ctrl_iterate`、块坐标用 `arr_slice` 都已有；缺的是
 * **整串拼接**、**子串取值**、**末块右补零**与**块数上界**——Bytes 既不能 push 也不能相加。
 *
 * 这里钉四件事：
 *   1. 端口类型（Bytes 进出，块数返回 Number）；
 *   2. 正例在两种语言里逐字节一致（含越界截断、空输入、非整除）；
 *   3. 负例大声失败（元素越界、负索引、超长补零、size=0），不静默补齐或截断；
 *   4. 生成代码走各自的专用函数，不借道 `pq_byte_encode` 一类的打包实现。
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

import '@/blocks/data';
import '@/blocks/ctrl';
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

function connect(block: Blockly.Block, input: string, workspace: Blockly.Workspace, source: string): void {
  block.getInput(input)!.connection!.connect(value(workspace, source).outputConnection!);
}

/** 把块接到 `result` 变量上，再按语言追加一行打印（字节串按整数列表打印）。 */
function buildProgram(
  blockType: string,
  wire: Wire,
  printAsBytes = true,
): { javascript: string; python: string } {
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
    const printJs = printAsBytes
      ? 'console.log(JSON.stringify(Array.from(result)));'
      : 'console.log(JSON.stringify(result));';
    const printPy = printAsBytes ? 'print(list(result))' : 'print(result)';
    return {
      javascript: `${code}\n${printJs}`,
      python: `${py}\n${printPy}`,
    };
  } finally {
    setPythonPrintFilter(true);
    workspace.dispose();
  }
}

function concat(left: string, right: string): { javascript: string; python: string } {
  return buildProgram('data_bytes_concat', (block, workspace) => {
    connect(block, 'A', workspace, left);
    connect(block, 'B', workspace, right);
  });
}

function sliceBytes(source: string, start: string, length: string): { javascript: string; python: string } {
  return buildProgram('data_bytes_slice', (block, workspace) => {
    connect(block, 'X', workspace, source);
    connect(block, 'START', workspace, start);
    connect(block, 'LENGTH', workspace, length);
  });
}

function padBytes(source: string, size: string): { javascript: string; python: string } {
  return buildProgram('data_bytes_pad', (block, workspace) => {
    connect(block, 'X', workspace, source);
    connect(block, 'SIZE', workspace, size);
  });
}

function blockCount(source: string, size: string): { javascript: string; python: string } {
  return buildProgram('data_block_count', (block, workspace) => {
    connect(block, 'X', workspace, source);
    connect(block, 'SIZE', workspace, size);
  }, false);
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

function bothLanguages(program: { javascript: string; python: string }): [number[], number[]] {
  return [
    JSON.parse(runJavaScript(program.javascript)) as number[],
    JSON.parse(runPython(program.python)) as number[],
  ];
}

describe('端口类型', () => {
  it('concat 是 Bytes & Bytes → Bytes', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('data_bytes_concat');
      expect(block.getInput('A')!.connection!.getCheck()).toEqual(['Bytes']);
      expect(block.getInput('B')!.connection!.getCheck()).toEqual(['Bytes']);
      expect(block.outputConnection!.getCheck()).toEqual(['Bytes']);
    } finally {
      workspace.dispose();
    }
  });

  it('slice 是 Bytes & Number & Number → Bytes', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('data_bytes_slice');
      expect(block.getInput('X')!.connection!.getCheck()).toEqual(['Bytes']);
      expect(block.getInput('START')!.connection!.getCheck()).toEqual(['Number']);
      expect(block.getInput('LENGTH')!.connection!.getCheck()).toEqual(['Number']);
      expect(block.outputConnection!.getCheck()).toEqual(['Bytes']);
    } finally {
      workspace.dispose();
    }
  });

  it('pad 是 Bytes & Number → Bytes', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('data_bytes_pad');
      expect(block.getInput('X')!.connection!.getCheck()).toEqual(['Bytes']);
      expect(block.getInput('SIZE')!.connection!.getCheck()).toEqual(['Number']);
      expect(block.outputConnection!.getCheck()).toEqual(['Bytes']);
    } finally {
      workspace.dispose();
    }
  });

  it('block_count 是 Bytes & Number → Number', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('data_block_count');
      expect(block.getInput('X')!.connection!.getCheck()).toEqual(['Bytes']);
      expect(block.getInput('SIZE')!.connection!.getCheck()).toEqual(['Number']);
      expect(block.outputConnection!.getCheck()).toEqual(['Number']);
    } finally {
      workspace.dispose();
    }
  });
});

describe('data_bytes_concat', () => {
  it('双语言按顺序拼接（含空串与 0/255 边界）', () => {
    const [js, py] = bothLanguages(concat('[0,255]', '[1,2,3]'));
    expect(js).toEqual([0, 255, 1, 2, 3]);
    expect(py).toEqual([0, 255, 1, 2, 3]);
  });

  it('拼接空串等于原串（两向）', () => {
    expect(bothLanguages(concat('[]', '[9,8]'))[0]).toEqual([9, 8]);
    expect(bothLanguages(concat('[9,8]', '[]'))[1]).toEqual([9, 8]);
  });

  it('元素越界在两种语言里都报错', () => {
    const bad = concat('[1,256]', '[2]');
    expectJavaScriptToThrow(bad.javascript, '0 to 255');
    expectPythonToThrow(bad.python, '0 to 255');
  });

  it('非字节序列在两种语言里都报错', () => {
    const bad = concat('"abc"', '"def"');
    expectJavaScriptToThrow(bad.javascript, 'byte sequence');
    expectPythonToThrow(bad.python, 'byte sequence');
  });
});

describe('data_bytes_slice', () => {
  it('取中间子串（双语言一致）', () => {
    const [js, py] = bothLanguages(sliceBytes('[10,11,12,13,14]', '1', '3'));
    expect(js).toEqual([11, 12, 13]);
    expect(py).toEqual([11, 12, 13]);
  });

  it('越过末尾按剩余长度截断', () => {
    const [js, py] = bothLanguages(sliceBytes('[1,2,3,4]', '2', '16'));
    expect(js).toEqual([3, 4]);
    expect(py).toEqual([3, 4]);
  });

  it('起点超过长度得到空串', () => {
    expect(bothLanguages(sliceBytes('[1,2,3]', '5', '2'))).toEqual([[], []]);
  });

  it('长度为 0 得到空串', () => {
    expect(bothLanguages(sliceBytes('[1,2,3]', '1', '0'))).toEqual([[], []]);
  });

  it('负起点在两种语言里都报错（不做负索引）', () => {
    const bad = sliceBytes('[1,2,3]', '-1', '2');
    expectJavaScriptToThrow(bad.javascript, 'non-negative');
    expectPythonToThrow(bad.python, 'non-negative');
  });

  it('负长度与分数长度在两种语言里都报错', () => {
    expectJavaScriptToThrow(sliceBytes('[1,2,3]', '0', '-2').javascript, 'non-negative');
    expectPythonToThrow(sliceBytes('[1,2,3]', '0', '-2').python, 'non-negative');
    expectJavaScriptToThrow(sliceBytes('[1,2,3]', '0', '1.5').javascript, 'non-negative');
    expectPythonToThrow(sliceBytes('[1,2,3]', '0', '1.5').python, 'non-negative');
  });
});

describe('data_bytes_pad', () => {
  it('不足时右补 0x00（双语言一致）', () => {
    const [js, py] = bothLanguages(padBytes('[1,2]', '5'));
    expect(js).toEqual([1, 2, 0, 0, 0]);
    expect(py).toEqual([1, 2, 0, 0, 0]);
  });

  it('正好等长时原样返回', () => {
    expect(bothLanguages(padBytes('[7,8,9]', '3'))).toEqual([[7, 8, 9], [7, 8, 9]]);
  });

  it('空串补到分组长度（CCM/XTS 的末块路径）', () => {
    const [js, py] = bothLanguages(padBytes('[]', '4'));
    expect(js).toEqual([0, 0, 0, 0]);
    expect(py).toEqual([0, 0, 0, 0]);
  });

  it('输入超过 size 时报错而不是截断（两种语言）', () => {
    const bad = padBytes('[1,2,3]', '2');
    expectJavaScriptToThrow(bad.javascript, 'never truncates');
    expectPythonToThrow(bad.python, 'never truncates');
  });

  it('负 size 在两种语言里都报错', () => {
    const bad = padBytes('[1]', '-4');
    expectJavaScriptToThrow(bad.javascript, 'non-negative');
    expectPythonToThrow(bad.python, 'non-negative');
  });
});

describe('data_block_count', () => {
  it('整除与不整除都向上取整（双语言一致）', () => {
    const exact = blockCount('[1,2,3,4]', '2');
    expect(runJavaScript(exact.javascript)).toBe('2');
    expect(runPython(exact.python)).toBe('2');
    const partial = blockCount('[1,2,3,4,5]', '2');
    expect(runJavaScript(partial.javascript)).toBe('3');
    expect(runPython(partial.python)).toBe('3');
  });

  it('空输入得 0', () => {
    const empty = blockCount('[]', '16');
    expect(runJavaScript(empty.javascript)).toBe('0');
    expect(runPython(empty.python)).toBe('0');
  });

  it('size = 0 在两种语言里都报错', () => {
    expectJavaScriptToThrow(blockCount('[1]', '0').javascript, 'positive');
    expectPythonToThrow(blockCount('[1]', '0').python, 'positive');
  });

  it('分数 size 在两种语言里都报错', () => {
    expectJavaScriptToThrow(blockCount('[1]', '1.5').javascript, 'positive');
    expectPythonToThrow(blockCount('[1]', '1.5').python, 'positive');
  });
});

function increment(source: string): { javascript: string; python: string } {
  return buildProgram('data_bytes_increment', (block, workspace) => {
    connect(block, 'X', workspace, source);
  });
}

describe('data_bytes_increment', () => {
  it('端口是 Bytes → Bytes', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('data_bytes_increment');
      expect(block.getInput('X')!.connection!.getCheck()).toEqual(['Bytes']);
      expect(block.outputConnection!.getCheck()).toEqual(['Bytes']);
    } finally {
      workspace.dispose();
    }
  });

  it('无进位时只加最低字节', () => {
    expect(bothLanguages(increment('[1,2,3]'))).toEqual([[1, 2, 4], [1, 2, 4]]);
  });

  it('进位贯穿到高位', () => {
    expect(bothLanguages(increment('[9,255,255]'))).toEqual([[10, 0, 0], [10, 0, 0]]);
  });

  it('全 0xFF 回绕成全零（模 2^(8n)）', () => {
    expect(bothLanguages(increment('[255,255]'))).toEqual([[0, 0], [0, 0]]);
  });

  it('空输入在两种语言里都报错', () => {
    expectJavaScriptToThrow(increment('[]').javascript, 'at least one byte');
    expectPythonToThrow(increment('[]').python, 'at least one byte');
  });

  it('元素越界报错', () => {
    expectJavaScriptToThrow(increment('[256]').javascript, '0 to 255');
    expectPythonToThrow(increment('[256]').python, '0 to 255');
  });
});

describe('生成代码使用各自的专用函数', () => {
  it('四个块分别走 cryptoBytesConcat / cryptoBytesSlice / cryptoBytesPad / crypto_block_count', () => {
    expect(concat('[1]', '[2]').javascript).toContain('cryptoBytesConcat');
    expect(concat('[1]', '[2]').python).toContain('crypto_bytes_concat');
    expect(sliceBytes('[1]', '0', '1').javascript).toContain('cryptoBytesSlice');
    expect(sliceBytes('[1]', '0', '1').python).toContain('crypto_bytes_slice');
    expect(padBytes('[1]', '2').javascript).toContain('cryptoBytesPad');
    expect(padBytes('[1]', '2').python).toContain('crypto_bytes_pad');
    expect(blockCount('[1]', '1').python).toContain('crypto_block_count');
    expect(increment('[1]').javascript).toContain('cryptoBytesIncrement');
    expect(increment('[1]').python).toContain('crypto_bytes_increment');
  });

  it('拼接与切片不借道 pq_byte_encode 一类的打包实现', () => {
    expect(concat('[1]', '[2]').javascript).not.toContain('ByteEncode');
    expect(sliceBytes('[1]', '0', '1').python).not.toContain('byte_encode');
  });
});

/**
 * 组合证据：四个基元必须能在画布上真的拼出一个「逐块处理」循环。
 * 这里用 `ctrl_iterate` + `data_block_count` + `data_bytes_slice` + `data_bytes_concat`
 * 把一段 17 字节消息按 16 字节分组再拼回去——即 spill/CTR 一类模式的骨架。
 */
function buildLoopProgram(withPadding: boolean): { javascript: string; python: string } {
  const workspace = new Blockly.Workspace();
  try {
    const msgVar = workspace.getVariableMap().createVariable('msg');
    const accVar = workspace.getVariableMap().createVariable('acc');
    const idxVar = workspace.getVariableMap().createVariable('i');

    const number = (text: string): Blockly.Block => {
      const block = workspace.newBlock('math_number');
      block.setFieldValue(text, 'NUM');
      return block;
    };

    const initMsg = workspace.newBlock('variables_set');
    initMsg.setFieldValue(msgVar.getId(), 'VAR');
    initMsg.getInput('VALUE')!.connection!.connect(
      value(workspace, '[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17]').outputConnection!,
    );

    // acc = slice(msg, 0, 0) —— 取空串作为累加器初值，保持 Bytes 类型。
    const initAcc = workspace.newBlock('variables_set');
    initAcc.setFieldValue(accVar.getId(), 'VAR');
    const emptySlice = workspace.newBlock('data_bytes_slice');
    const msgGetterForEmpty = workspace.newBlock('variables_get');
    msgGetterForEmpty.setFieldValue(msgVar.getId(), 'VAR');
    emptySlice.getInput('X')!.connection!.connect(msgGetterForEmpty.outputConnection!);
    emptySlice.getInput('START')!.connection!.connect(number('0').outputConnection!);
    emptySlice.getInput('LENGTH')!.connection!.connect(number('0').outputConnection!);
    initAcc.getInput('VALUE')!.connection!.connect(emptySlice.outputConnection!);

    const count = workspace.newBlock('data_block_count');
    const msgGetterForCount = workspace.newBlock('variables_get');
    msgGetterForCount.setFieldValue(msgVar.getId(), 'VAR');
    count.getInput('X')!.connection!.connect(msgGetterForCount.outputConnection!);
    count.getInput('SIZE')!.connection!.connect(number('16').outputConnection!);

    const loop = workspace.newBlock('ctrl_iterate');
    loop.setFieldValue('i', 'VAR');
    loop.getInput('TIMES')!.connection!.connect(count.outputConnection!);

    // start = i * 16
    const multiply = workspace.newBlock('math_arithmetic');
    multiply.setFieldValue('MULTIPLY', 'OP');
    const indexGetter = workspace.newBlock('variables_get');
    indexGetter.setFieldValue(idxVar.getId(), 'VAR');
    multiply.getInput('A')!.connection!.connect(indexGetter.outputConnection!);
    multiply.getInput('B')!.connection!.connect(number('16').outputConnection!);

    const slice = workspace.newBlock('data_bytes_slice');
    const msgGetterForSlice = workspace.newBlock('variables_get');
    msgGetterForSlice.setFieldValue(msgVar.getId(), 'VAR');
    slice.getInput('X')!.connection!.connect(msgGetterForSlice.outputConnection!);
    slice.getInput('START')!.connection!.connect(multiply.outputConnection!);
    slice.getInput('LENGTH')!.connection!.connect(number('16').outputConnection!);

    let blockValue = slice;
    if (withPadding) {
      const pad = workspace.newBlock('data_bytes_pad');
      pad.getInput('X')!.connection!.connect(slice.outputConnection!);
      pad.getInput('SIZE')!.connection!.connect(number('16').outputConnection!);
      blockValue = pad;
    }

    const concatBlock = workspace.newBlock('data_bytes_concat');
    const accGetter = workspace.newBlock('variables_get');
    accGetter.setFieldValue(accVar.getId(), 'VAR');
    concatBlock.getInput('A')!.connection!.connect(accGetter.outputConnection!);
    concatBlock.getInput('B')!.connection!.connect(blockValue.outputConnection!);

    const setAcc = workspace.newBlock('variables_set');
    setAcc.setFieldValue(accVar.getId(), 'VAR');
    setAcc.getInput('VALUE')!.connection!.connect(concatBlock.outputConnection!);
    loop.getInput('DO')!.connection!.connect(setAcc.previousConnection!);

    // 语句链：initMsg → initAcc → loop
    initMsg.nextConnection!.connect(initAcc.previousConnection!);
    initAcc.nextConnection!.connect(loop.previousConnection!);

    setPythonPrintFilter(false);
    const code = javascriptGenerator.workspaceToCode(workspace);
    const py = pythonGenerator.workspaceToCode(workspace);
    return {
      javascript: `${code}\nconsole.log(JSON.stringify(Array.from(acc)));`,
      python: `${py}\nprint(list(acc))`,
    };
  } finally {
    setPythonPrintFilter(true);
    workspace.dispose();
  }
}

describe('组合：四个基元拼出逐块处理循环', () => {
  it('按 16 字节分组再原样拼回（双语言一致）', () => {
    const program = buildLoopProgram(false);
    const expected = Array.from({ length: 17 }, (_value, index) => index + 1);
    expect(JSON.parse(runJavaScript(program.javascript))).toEqual(expected);
    expect(JSON.parse(runPython(program.python))).toEqual(expected);
  });

  it('末块补齐后每块都是 16 字节（双语言一致，尾部补零）', () => {
    const program = buildLoopProgram(true);
    const expected = [...Array.from({ length: 17 }, (_value, index) => index + 1), ...Array(15).fill(0)];
    expect(JSON.parse(runJavaScript(program.javascript))).toEqual(expected);
    expect(JSON.parse(runPython(program.python))).toEqual(expected);
  });
});
