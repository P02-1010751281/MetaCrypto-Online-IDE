// @vitest-environment jsdom
/**
 * Falcon Compress / Decompress 块契约（Falcon Specification v1.2 §3.11.2–§3.11.3，
 * Algorithm 17 / 18）。
 *
 * 判据分四层，分别给不同证据：
 *   1. **块签名**：端口名与连接类型、输出类型；两个生成器都注册了入口。
 *   2. **规格逐位推导**：期望位串由原文编码规则手推（符号 1 位 + 低 7 位 + 一元高位），
 *      不是由实现反推。`[0]` 必须恰好是原文点名的 `000000001`。
 *   3. **往返性质**：对满足 `Compress(s) ≠ ⊥` 的 s，原文断言 `Decompress(Compress(s)) = s`；
 *      两种目标语言各自成立，跨语言同值再构成差分证据。
 *   4. **三条唯一性检查**：固定位长、拒绝负零、拒绝尾部非零填充。每条都打在消费点上。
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
import '@/blocks/falcon';
import '@/generators/javascript';
import '@/generators/javascript/falcon';
import '@/generators/python';
import '@/generators/python/falcon';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

Object.assign(Blockly.Msg, englishBlockly);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

function value(workspace: Blockly.Workspace, expression: string): Blockly.Block {
  const block = workspace.newBlock('data_value');
  block.setFieldValue(expression, 'NUM');
  return block;
}

function connect(workspace: Blockly.Workspace, block: Blockly.Block, name: string, expression: string): void {
  block.getInput(name)!.connection!.connect(value(workspace, expression).outputConnection!);
}

/**
 * 生成一段可执行代码：把 `expr` 的返回值从 `probe()` 里交出来。
 * `expr` 拿到 workspace 后自己把块连到返回口上。
 */
function generate(
  language: 'javascript' | 'python',
  expr: (workspace: Blockly.Workspace) => Blockly.Block,
): string {
  const workspace = new Blockly.Workspace();
  try {
    const definition = workspace.newBlock('procedures_defreturn');
    definition.setFieldValue('probe', 'NAME');
    const call = expr(workspace);
    definition.getInput('RETURN')!.connection!.connect(call.outputConnection!);
    return language === 'javascript'
      ? javascriptGenerator.workspaceToCode(workspace)
      : pythonGenerator.workspaceToCode(workspace);
  } finally {
    workspace.dispose();
  }
}

/** 在 JavaScript 侧执行生成代码并取回 `probe()` 的结果。 */
function runJs(program: string): unknown {
  return new Function(`${program}\nreturn probe();`)();
}

/**
 * 在 Python 侧执行生成代码并取回 `probe()` 的结果（JSON 往返以保留 None）。
 *
 * 必须落成临时文件再执行：把整段生成代码塞进 `python3 -c` 会被 shell 引号与换行破坏，
 * 得到一个与被测实现无关的 SyntaxError。
 */
function runPy(program: string): unknown {
  const dir = mkdtempSync(join(tmpdir(), 'falcon-cd-'));
  try {
    const file = join(dir, 'probe.py');
    // bytes 不能被 json.dumps 直接序列化，先转 list[int]；None 保持 null。
    const tail = 'import json\n_v = probe()\nprint(json.dumps(list(_v) if isinstance(_v, (bytes, bytearray)) else _v))\n';
    writeFileSync(file, `${program}\n\n${tail}`, 'utf8');
    const stdout = execFileSync(pythonCommand, [file], { encoding: 'utf8' });
    return JSON.parse(stdout.trim());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** 位串按「高位在前」写进字节容器：`bitString` 只含 0/1。 */
function bitsToBytes(language: 'javascript' | 'python', bitString: string): string {
  const padded = bitString.padEnd(Math.ceil(bitString.length / 8) * 8, '0');
  const bytes: string[] = [];
  for (let i = 0; i < padded.length; i += 8) {
    bytes.push(String(parseInt(padded.slice(i, i + 8), 2)));
  }
  return language === 'javascript'
    ? `Uint8Array.from([${bytes.join(',')}])`
    : `bytes([${bytes.join(',')}])`;
}

function compressProgram(language: 'javascript' | 'python', coeffs: number[], slen: number): string {
  return generate(language, (workspace) => {
    const block = workspace.newBlock('falcon_compress');
    connect(workspace, block, 'COEFFS', JSON.stringify(coeffs));
    connect(workspace, block, 'SLEN', String(slen));
    connect(workspace, block, 'N', String(coeffs.length));
    return block;
  });
}

function decompressProgram(language: 'javascript' | 'python', bitString: string, n: number): string {
  return generate(language, (workspace) => {
    const block = workspace.newBlock('falcon_decompress');
    connect(workspace, block, 'STR', bitsToBytes(language, bitString));
    connect(workspace, block, 'SLEN', String(bitString.length));
    connect(workspace, block, 'N', String(n));
    return block;
  });
}

/** Bytes 结果在 JS 侧是 Uint8Array，统一成 0/1 位串再比较。 */
function jsBits(result: unknown, slen: number): string {
  const bytes = Array.from(result as Uint8Array);
  return bytes.map((byte) => byte.toString(2).padStart(8, '0')).join('').slice(0, slen);
}

/** Python 侧结果是 list[int]，同样展开成 0/1 位串。 */
function pyBits(result: unknown, slen: number): string {
  return (result as number[]).map((byte) => byte.toString(2).padStart(8, '0')).join('').slice(0, slen);
}

describe('falcon_compress / falcon_decompress 块契约', () => {
  it('两个块都登记在 FALCON_BLOCK_TYPES 与 ALL_BLOCK_TYPES 里', async () => {
    const { ALL_BLOCK_TYPES } = await import('@/blocks');
    const { FALCON_BLOCK_TYPES } = await import('@/blocks/falcon');
    for (const type of ['falcon_compress', 'falcon_decompress']) {
      expect(FALCON_BLOCK_TYPES).toContain(type);
      expect(ALL_BLOCK_TYPES).toContain(type);
    }
  });

  it('端口与输出类型符合规格约束', () => {
    const workspace = new Blockly.Workspace();
    try {
      const compress = workspace.newBlock('falcon_compress');
      expect(compress.outputConnection?.getCheck()).toEqual(['Bytes']);
      expect(
        compress.inputList
          .filter((input) => input.name)
          .map((input) => [input.name, input.connection?.getCheck() ?? null]),
      ).toEqual([
        ['COEFFS', ['IntList']],
        ['SLEN', ['Number']],
        ['N', ['Number']],
      ]);

      const decompress = workspace.newBlock('falcon_decompress');
      expect(decompress.outputConnection?.getCheck()).toEqual(['IntList']);
      expect(
        decompress.inputList
          .filter((input) => input.name)
          .map((input) => [input.name, input.connection?.getCheck() ?? null]),
      ).toEqual([
        ['STR', ['Bytes']],
        ['SLEN', ['Number']],
        ['N', ['Number']],
      ]);
    } finally {
      workspace.dispose();
    }
  });

  it('两个生成器都注册了两个块类型', () => {
    for (const type of ['falcon_compress', 'falcon_decompress']) {
      expect(typeof javascriptGenerator.forBlock[type]).toBe('function');
      expect(typeof pythonGenerator.forBlock[type]).toBe('function');
    }
  });

  it('复现原文点名的编码：0 的规范编码是 000000001', () => {
    // 原文 §3.11.2：「only accept 000000001 – and not 100000001 – as a valid encoding of 0」。
    const slen = 9;
    const js = jsBits(runJs(compressProgram('javascript', [0], slen)), slen);
    const py = pyBits(runPy(compressProgram('python', [0], slen)), slen);
    expect(js).toBe('000000001');
    expect(py).toBe('000000001');
  });

  it('按原文编码规则逐位推导：符号 + 低 7 位 + 一元高位', () => {
    // 手推：[1, -1]，slen=18 →
    //   1  → 0 | 0000001 | 1  = 000000011
    //  -1  → 1 | 0000001 | 1  = 100000011
    const slen = 18;
    const expected = '000000011' + '100000011';
    expect(jsBits(runJs(compressProgram('javascript', [1, -1], slen)), slen)).toBe(expected);
    expect(pyBits(runPy(compressProgram('python', [1, -1], slen)), slen)).toBe(expected);
  });

  it('高位用一元编码：|s|=128 时 k=1，编码比 127 多一位', () => {
    // 127 → 0 1111111 1（k=0 个 0）；128 → 0 0000000 01（k=1 个 0）。
    const slen127 = 9;
    const slen128 = 10;
    expect(jsBits(runJs(compressProgram('javascript', [127], slen127)), slen127)).toBe('011111111');
    expect(jsBits(runJs(compressProgram('javascript', [128], slen128)), slen128)).toBe('0000000001');
  });

  it('超出 slen 时返回 ⊥（null/None），不静默截断', () => {
    // 编码 -1 需要 9 位，slen=8 装不下。
    expect(runJs(compressProgram('javascript', [-1], 8))).toBeNull();
    expect(runPy(compressProgram('python', [-1], 8))).toBeNull();
  });

  it('往返：Decompress(Compress(s, slen), slen, n) = s，两语言同值', () => {
    const cases: Array<{ coeffs: number[]; slen: number }> = [
      { coeffs: [0], slen: 9 },
      { coeffs: [1, -1], slen: 18 },
      { coeffs: [127, -128, 255, -255], slen: 44 },
      { coeffs: [1000, -1000, 3, -3, 0], slen: 75 },
      { coeffs: [12345, -6789], slen: 167 },
    ];
    for (const { coeffs, slen } of cases) {
      const jsValue = runJs(compressProgram('javascript', coeffs, slen));
      const jsBitsStr = jsBits(jsValue, slen);
      const fromJs = runJs(decompressProgram('javascript', jsBitsStr, coeffs.length));
      const fromPy = runPy(decompressProgram('python', jsBitsStr, coeffs.length));
      expect(fromJs).toEqual(coeffs);
      expect(fromPy).toEqual(coeffs);
    }
  });

  it('唯一性检查 1：容器字节数与 slen 不符时返回 ⊥', () => {
    // slen=16 需要 2 字节；只给 1 字节必须拒绝（原文第 1–2 行「Enforce fixed bitlength」）。
    const tooShort = generate('javascript', (workspace) => {
      const block = workspace.newBlock('falcon_decompress');
      connect(workspace, block, 'STR', 'Uint8Array.from([0x01])');
      connect(workspace, block, 'SLEN', '16');
      connect(workspace, block, 'N', '1');
      return block;
    });
    expect(runJs(tooShort)).toBeNull();

    // slen=16 给 1 字节的 Python 侧同样拒绝。
    const tooShortPy = generate('python', (workspace) => {
      const block = workspace.newBlock('falcon_decompress');
      connect(workspace, block, 'STR', 'bytes([0x01])');
      connect(workspace, block, 'SLEN', '16');
      connect(workspace, block, 'N', '1');
      return block;
    });
    expect(runPy(tooShortPy)).toBeNull();
  });

  it('唯一性检查 2：拒绝 1 0000000 1（负零）', () => {
    // 原文只接受 000000001 作为 0 的编码；符号位为 1 的零必须拒绝。
    const negativeZero = '100000001';
    expect(runJs(decompressProgram('javascript', negativeZero, 1))).toBeNull();
    expect(runPy(decompressProgram('python', negativeZero, 1))).toBeNull();
  });

  it('唯一性检查 3：拒绝尾部非零填充', () => {
    // s = [0] 编码 9 位后，slen=16 时后 7 位必须是 0；把最后一位改成 1 必须拒绝。
    const goodTail = '000000001' + '0000000';
    const badTail = '000000001' + '0000001';
    expect(runJs(decompressProgram('javascript', badTail, 1))).toBeNull();
    expect(runPy(decompressProgram('python', badTail, 1))).toBeNull();
    // 对照：同一宽度下合法的尾部仍解回 [0]。
    expect(runJs(decompressProgram('javascript', goodTail, 1))).toEqual([0]);
    expect(runPy(decompressProgram('python', goodTail, 1))).toEqual([0]);
  });
});
