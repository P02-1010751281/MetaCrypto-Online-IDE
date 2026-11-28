// @vitest-environment jsdom
/**
 * Falcon HashToPoint 块契约（Falcon Specification v1.2 §3.7，Algorithm 3）。
 *
 * 判据分三层，分别给不同证据：
 *   1. **块签名**：`STR`（String|Bytes）/ `Q` / `N` → `IntList`；JavaScript 与 Python
 *      两个生成器都注册了入口。
 *   2. **已知答案**：期望系数由**独立的标准库实现**（Python `hashlib.shake_256` + 原文规则）
 *      预先算出后写死，不是由被测生成器反推。四组参数覆盖低模数 `q=97` 与高拒绝率
 *      `q=40000`（`k=1`，约 39% 的 16 位抽取会被丢弃），后者能把 `t < kq` 这条检查压到实跑上。
 *   3. **跨语言同值**：JavaScript 侧是手写 Keccak 海绵，Python 侧是 `hashlib`，两套 SHAKE-256
 *      实现给出同一系数序列，才是差分证据；再查长度、值域、确定性与前缀一致性。
 *
 * 位序依据原文 §3.7：`big-endian convention is used to interpret a chunk of b bits ...
 * the first of the b bits has numerical weight 2^{b−1}`，故 `t = (b0 << 8) | b1`。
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

function connect(
  workspace: Blockly.Workspace,
  block: Blockly.Block,
  name: string,
  expression: string,
): void {
  block.getInput(name)!.connection!.connect(value(workspace, expression).outputConnection!);
}

/** 把 `str` 的返回块连到 `probe()` 的返回口并生成目标语言代码。 */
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

function runJs(program: string): unknown {
  return new Function(`${program}\nreturn probe();`)();
}

/** Python 侧落临时文件执行：`python3 -c` 会被引号与换行破坏。 */
function runPy(program: string, tail = 'import json\n_v = probe()\nprint(json.dumps(list(_v) if isinstance(_v, (bytes, bytearray)) else _v))\n'): unknown {
  const dir = mkdtempSync(join(tmpdir(), 'falcon-h2p-'));
  try {
    const file = join(dir, 'probe.py');
    writeFileSync(file, `${program}\n\n${tail}`, 'utf8');
    const stdout = execFileSync(pythonCommand, [file], { encoding: 'utf8' });
    return JSON.parse(stdout.trim());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** `str` 位置的两种承载：字符串字面量与字节数组。 */
function strLiteral(language: 'javascript' | 'python', input: string | number[]): string {
  if (typeof input === 'string') return JSON.stringify(input);
  return language === 'javascript'
    ? `Uint8Array.from([${input.join(',')}])`
    : `bytes([${input.join(',')}])`;
}

function hashToPointProgram(
  language: 'javascript' | 'python',
  input: string | number[],
  q: number,
  n: number,
): string {
  return generate(language, (workspace) => {
    const block = workspace.newBlock('falcon_hash_to_point');
    connect(workspace, block, 'STR', strLiteral(language, input));
    connect(workspace, block, 'Q', String(q));
    connect(workspace, block, 'N', String(n));
    return block;
  });
}

/**
 * 已知答案：用 Python 标准库（`hashlib.shake_256`）按原文规则算出的前 n 个系数。
 * 生成方式与 `scripts` 无关，写死是为了让实现改动必然改变这里。
 */
const KNOWN_ANSWERS: Array<{ input: string | number[]; q: number; n: number; expected: number[] }> = [
  { input: '', q: 12289, n: 8, expected: [5816, 7463, 2984, 11537, 9019, 4074, 5180, 11040] },
  {
    input: 'Falcon HashToPoint test',
    q: 12289,
    n: 8,
    expected: [894, 6445, 5295, 4295, 11438, 4626, 7949, 380],
  },
  { input: 'abcd', q: 97, n: 8, expected: [10, 65, 69, 65, 57, 18, 43, 64] },
  {
    input: 'reject',
    q: 40000,
    n: 8,
    expected: [5453, 4763, 28191, 4954, 17138, 12665, 36893, 34713],
  },
  { input: [0, 1, 2, 255], q: 12289, n: 8, expected: [8638, 8406, 12061, 3478, 1033, 5165, 5927, 3681] },
];

describe('falcon_hash_to_point 块契约', () => {
  it('块签名：STR(String|Bytes)、Q、N → IntList，双语言生成器都有入口', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('falcon_hash_to_point');
      expect(block.getInput('STR')!.connection!.getCheck()).toEqual(['String', 'Bytes']);
      expect(block.getInput('Q')!.connection!.getCheck()).toEqual(['Number']);
      expect(block.getInput('N')!.connection!.getCheck()).toEqual(['Number']);
      expect(block.outputConnection!.getCheck()).toEqual(['IntList']);
    } finally {
      workspace.dispose();
    }
    expect(typeof javascriptGenerator.forBlock['falcon_hash_to_point']).toBe('function');
    expect(typeof pythonGenerator.forBlock['falcon_hash_to_point']).toBe('function');
  });

  it('已知答案：五组参数与标准库独立实现逐位一致（双语言各一遍）', () => {
    for (const vector of KNOWN_ANSWERS) {
      const js = hashToPointProgram('javascript', vector.input, vector.q, vector.n);
      const py = hashToPointProgram('python', vector.input, vector.q, vector.n);
      expect(runJs(js), `JS ${JSON.stringify(vector.input)} q=${vector.q}`).toEqual(vector.expected);
      expect(runPy(py), `PY ${JSON.stringify(vector.input)} q=${vector.q}`).toEqual(vector.expected);
    }
  });

  it('跨语言同值：n=64 与 n=512 两套实现逐项相同', () => {
    for (const n of [64, 512]) {
      const js = runJs(hashToPointProgram('javascript', '', 12289, n)) as number[];
      const py = runPy(hashToPointProgram('python', '', 12289, n)) as number[];
      expect(js).toHaveLength(n);
      expect(py).toEqual(js);
    }
  });

  it('前缀一致性：n=16 的前 8 个系数等于 n=8 的结果', () => {
    const short = runJs(hashToPointProgram('javascript', '', 12289, 8)) as number[];
    const long = runJs(hashToPointProgram('javascript', '', 12289, 16)) as number[];
    expect(long.slice(0, 8)).toEqual(short);
  });

  it('性质：系数落在 [0,q)、同输入同输出、改一个消息字节就变', () => {
    const program = hashToPointProgram('javascript', 'determinism', 12289, 32);
    const first = runJs(program) as number[];
    expect(first).toHaveLength(32);
    expect(first.every((c) => Number.isInteger(c) && c >= 0 && c < 12289)).toBe(true);
    expect(runJs(hashToPointProgram('javascript', 'determinism', 12289, 32))).toEqual(first);
    expect(runJs(hashToPointProgram('javascript', 'determinisn', 12289, 32))).not.toEqual(first);
  });

  it('高拒绝率参数 q=40000：实现与独立参考同值（t < kq 的丢弃真的发生）', () => {
    // q=40000 → k=1、kq=40000，16 位抽取约 39% 会被丢弃；随机取一段消息，
    // 若实现漏掉这条检查，系数分布与参考实现的序列都对不上。
    const input = 'rejection-sampling-40000';
    const js = runJs(hashToPointProgram('javascript', input, 40000, 24)) as number[];
    const py = runPy(hashToPointProgram('python', input, 40000, 24)) as number[];
    expect(js).toEqual(py);
    expect(js.every((c) => c >= 0 && c < 40000)).toBe(true);
    // 参考实现（Python 标准库 + 原文规则）现算一遍作为独立对照。
    const reference = execFileSync(pythonCommand, ['-c', REFERENCE_SCRIPT.replace('__INPUT__', JSON.stringify(input)).replace('__Q__', '40000').replace('__N__', '24')], { encoding: 'utf8' });
    expect(js).toEqual(JSON.parse(reference.trim()));
  });

  it('边界：q=65536 不丢弃（k=1，kq=2^16），q=1 全部为 0', () => {
    expect(runJs(hashToPointProgram('javascript', 'x', 65536, 4))).toEqual([51281, 4634, 48768, 38295]);
    expect(runJs(hashToPointProgram('javascript', 'x', 1, 4))).toEqual([0, 0, 0, 0]);
    expect(runPy(hashToPointProgram('python', 'x', 1, 4))).toEqual([0, 0, 0, 0]);
  });

  it('非法参数：q 越界或 n 非正整数时两侧都抛错，不返回可疑结果', () => {
    for (const [q, n] of [
      [0, 8],
      [65537, 8],
      [12289, 0],
    ] as Array<[number, number]>) {
      expect(() => runJs(hashToPointProgram('javascript', 'x', q, n))).toThrow();
      const code = hashToPointProgram('python', 'x', q, n);
      const outcome = runPy(
        code,
        'import json\ntry:\n    probe()\n    print(json.dumps("no-error"))\nexcept ValueError:\n    print(json.dumps("ValueError"))\n',
      );
      expect(outcome, `python q=${q} n=${n}`).toBe('ValueError');
    }
  });
});

/** 独立的参考实现：不经过本仓库任何生成器，只用 Python 标准库 + 原文规则。 */
const REFERENCE_SCRIPT = `
import hashlib, json
msg = __INPUT__.encode("utf-8")
q = __Q__
n = __N__
limit = (65536 // q) * q
need = 2 * n
while True:
    buf = hashlib.shake_256(msg).digest(need)
    out = []
    for i in range(0, need - 1, 2):
        t = (buf[i] << 8) | buf[i + 1]
        if t < limit:
            out.append(t % q)
            if len(out) == n:
                break
    if len(out) == n:
        break
    need *= 2
print(json.dumps(out))
`;
