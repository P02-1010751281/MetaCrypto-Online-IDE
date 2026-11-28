// @vitest-environment jsdom
/**
 * Falcon BaseSampler 块契约（Falcon Specification v1.2 §3.9.3，Algorithm 12）。
 *
 * 判据分四层，每层给不同的证据：
 *   1. **块签名**：`RANDOMBYTES`（`Bytes`）→ `Number`；两个生成器都注册了入口，
 *      `FALCON_BASESAMPLER_BLOCK_TYPES` 的导出值与块类型名一致。
 *   2. **已知答案**：`u = 0 → 18`、`u = 2^72 − 1 → 0`，以及一组带**字节序判别力**的
 *      9 字节向量（大端与小端结果不同）。期望值由**独立的 Python 参考实现**（只用标准库、
 *      照原文公式、RCDT 写死）现算，再与两侧生成代码逐条比对，不由被测生成器反推。
 *   3. **表边界与单调性**：`u = RCDT[i]` 时严格小于不计数（`z0 = i`），
 *      `u = RCDT[i] − 1` 得 `i + 1`、`u = RCDT[i] + 1` 得 `i`；`u` 递增时 `z0` 单调不增
 *      且落在 `[0, 18]`。
 *   4. **非法输入**：不是 9 字节时两侧都抛错，不返回可疑值。
 *
 * 跨语言同值是差分证据：同一批输入在 JavaScript（`BigInt`）与 Python（原生 `int`）两侧
 * 必须给出同一个整数，两侧各写一遍实现，共用一处笔误不会同时出现在两边。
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
import '@/blocks/falcon/basesampler';
import '@/generators/javascript';
import '@/generators/javascript/falcon/basesampler';
import '@/generators/python';
import '@/generators/python/falcon/basesampler';
import { FALCON_BASESAMPLER_BLOCK_TYPES } from '@/blocks/falcon/basesampler';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

Object.assign(Blockly.Msg, englishBlockly);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON ||
  (process.platform === 'win32' ? 'python' : 'python3');

/** 原文 `UniformBits(72)` 需要的随机字节数。 */
const RANDOM_BYTES = 9;

/**
 * 原文 Table 3.1 第 5 列 `RCDT[i]`（i = 0..17），缩放因子 2^72。
 *
 * 以十进制字符串保存：值超过 `Number.MAX_SAFE_INTEGER`，用 `number` 会静默丢精度，
 * 而这里正是要钉住的是 72 位整数的精确值。18 项覆盖算法循环的全部下标（RCDT[18] = 0
 * 不参与比较）。
 */
const RCDT_DECIMAL = [
  '3024686241123004913666',
  '1564742784480091954050',
  '636254429462080897535',
  '199560484645026482916',
  '47667343854657281903',
  '8595902006365044063',
  '1163297957344668388',
  '117656387352093658',
  '8867391802663976',
  '496969357462633',
  '20680885154299',
  '638331848991',
  '14602316184',
  '247426747',
  '3104126',
  '28824',
  '198',
  '1',
] as const;

const RCDT = RCDT_DECIMAL.map((value) => BigInt(value));

/** 72 位无符号整数按大端拆成 9 字节。 */
function toBytes(value: bigint): number[] {
  const bytes: number[] = [];
  let rest = value;
  for (let index = 0; index < RANDOM_BYTES; index += 1) {
    bytes.unshift(Number(rest & 0xffn));
    rest >>= 8n;
  }
  return bytes;
}

/** 生成该语言下 9 字节字面量表达式：`Uint8Array.from([...])` / `bytes([...])`。 */
function byteLiteral(language: 'javascript' | 'python', bytes: number[]): string {
  const list = bytes
    .map((byte) => `0x${byte.toString(16).padStart(2, '0')}`)
    .join(', ');
  return language === 'javascript'
    ? `Uint8Array.from([${list}])`
    : `bytes([${list}])`;
}

interface ProbeBatch {
  /** 整段生成代码（含 `provideFunction_` 内嵌的 BaseSampler 实现）。 */
  program: string;
  /** 每个探针的调用表达式，顺序与输入一致。 */
  calls: string[];
}

/**
 * 一批输入各建一个 `procedures_defreturn` 探针，返回整段生成代码。
 * 直接写在顶层会被生成器当成语句丢弃，所以包一层函数让表达式成为返回值。
 */
function buildProbes(
  language: 'javascript' | 'python',
  inputs: number[][],
): ProbeBatch {
  const workspace = new Blockly.Workspace();
  try {
    const names = inputs.map((bytes, index) => {
      const name = `BaseSamplerT${index + 1}`;
      const definition = workspace.newBlock('procedures_defreturn');
      definition.setFieldValue(name, 'NAME');
      const call = workspace.newBlock('falcon_base_sampler');
      const argument = workspace.newBlock('data_value');
      argument.setFieldValue(byteLiteral(language, bytes), 'NUM');
      call
        .getInput('RANDOMBYTES')!
        .connection!.connect(argument.outputConnection!);
      definition
        .getInput('RETURN')!
        .connection!.connect(call.outputConnection!);
      return name;
    });
    const program =
      language === 'javascript'
        ? javascriptGenerator.workspaceToCode(workspace)
        : pythonGenerator.workspaceToCode(workspace);
    return { program, calls: names.map((name) => `${name}()`) };
  } finally {
    workspace.dispose();
  }
}

function runJs(batch: ProbeBatch): number[] {
  return new Function(
    `${batch.program}\nreturn [${batch.calls.join(', ')}];`,
  )() as number[];
}

/** Python 侧落临时文件执行：`python3 -c` 会被引号与换行破坏。 */
function runPy(batch: ProbeBatch): number[] {
  const dir = mkdtempSync(join(tmpdir(), 'falcon-basesampler-'));
  try {
    const file = join(dir, 'probe.py');
    writeFileSync(
      file,
      `${batch.program}\nimport json\nprint(json.dumps([${batch.calls.join(', ')}]))\n`,
      'utf8',
    );
    const stdout = execFileSync(pythonCommand, [file], { encoding: 'utf8' });
    return JSON.parse(stdout.trim()) as number[];
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** 同一批输入在两侧各跑一遍。 */
function runBoth(inputs: number[][]): { js: number[]; py: number[] } {
  return {
    js: runJs(buildProbes('javascript', inputs)),
    py: runPy(buildProbes('python', inputs)),
  };
}

/** 独立参考实现：不经过本仓库任何生成器，只用 Python 标准库 + 原文公式。 */
const REFERENCE_SCRIPT = `
import json
import sys

RCDT = [${RCDT_DECIMAL.join(', ')}]

def base_sampler(data):
    u = int.from_bytes(data, "big")
    return sum(1 for bound in RCDT if u < bound)

vectors = json.loads(sys.argv[1])
print(json.dumps([base_sampler(bytes(vector)) for vector in vectors]))
`;

function runReference(inputs: number[][]): number[] {
  const stdout = execFileSync(
    pythonCommand,
    ['-c', REFERENCE_SCRIPT, JSON.stringify(inputs)],
    { encoding: 'utf8' },
  );
  return JSON.parse(stdout.trim()) as number[];
}

/** 9 字节向量：期望值由独立参考实现算出，字节序判别项另注在大端/小端的差值上。 */
const KNOWN_VECTORS: Array<{ bytes: number[]; z0: number; why: string }> = [
  { bytes: toBytes(0n), z0: 18, why: 'u = 0：18 次比较全真' },
  { bytes: toBytes((1n << 72n) - 1n), z0: 0, why: 'u = 2^72 − 1：18 次比较全假' },
  {
    bytes: [0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
    z0: 5,
    why: '大端 u = 2^64；若装配成小端会得 17',
  },
  {
    bytes: [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01],
    z0: 17,
    why: '大端 u = 1；若装配成小端会得 5',
  },
  {
    bytes: [0x80, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
    z0: 1,
    why: '大端 u = 2^71；若装配成小端会得 17',
  },
  {
    bytes: [0x77, 0xc3, 0x96, 0xc4, 0x67, 0x36, 0x86, 0xb9, 0x9e],
    z0: 1,
    why: 'sha256("basesampler-1") 前 9 字节',
  },
  {
    bytes: [0xb9, 0x08, 0xed, 0xea, 0xf5, 0x0c, 0x45, 0xdb, 0xe4],
    z0: 0,
    why: 'sha256("basesampler-2") 前 9 字节',
  },
  {
    bytes: [0xce, 0xcf, 0x32, 0x76, 0x32, 0xaa, 0x1e, 0xd6, 0x9e],
    z0: 0,
    why: 'sha256("basesampler-3") 前 9 字节',
  },
  {
    bytes: [0x9a, 0xe8, 0x50, 0xce, 0x30, 0x53, 0xac, 0x5f, 0x0d],
    z0: 1,
    why: 'sha256("basesampler-4") 前 9 字节',
  },
];

/**
 * 表边界：`RCDT` 严格递减，所以 `u = RCDT[i]` 时前 i 项比较为真、第 i 项为假，
 * `z0 = i`；`u = RCDT[i] − 1` 时第 i 项也变真（`z0 = i + 1`），
 * `u = RCDT[i] + 1` 时第 i − 1 项变假（`z0 = i`）。54 组输入把「严格小于」
 * 与表里每一项都钉住。
 */
const BOUNDARY_INPUTS: number[][] = [];
const BOUNDARY_EXPECTED: number[] = [];
RCDT.forEach((bound, index) => {
  BOUNDARY_INPUTS.push(toBytes(bound - 1n), toBytes(bound), toBytes(bound + 1n));
  BOUNDARY_EXPECTED.push(index + 1, index, index);
});

/** 确定性伪随机输入：LCG 生成 72 位状态，再按大端拆字节。 */
function pseudoRandomInputs(count: number): number[][] {
  const inputs: number[][] = [];
  let state = 0x243f6a8885a308d3n;
  for (let index = 0; index < count; index += 1) {
    state =
      (state * 6364136223846793005n + 1442695040888963407n) &
      ((1n << 72n) - 1n);
    inputs.push(toBytes(state));
  }
  return inputs;
}

describe('falcon_base_sampler 块契约', () => {
  it('块签名：RANDOMBYTES(Bytes) → Number，双语言生成器都有入口', () => {
    expect(FALCON_BASESAMPLER_BLOCK_TYPES).toEqual(['falcon_base_sampler']);
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('falcon_base_sampler');
      const inputs = block.inputList
        .filter((input) => input.name)
        .map((input) => [input.name, input.connection?.getCheck() ?? null]);
      expect(inputs).toEqual([['RANDOMBYTES', ['Bytes']]]);
      expect(block.outputConnection?.getCheck()).toEqual(['Number']);
    } finally {
      workspace.dispose();
    }
    expect(Blockly.Blocks['falcon_base_sampler']).toBeDefined();
    expect(
      typeof javascriptGenerator.forBlock['falcon_base_sampler'],
    ).toBe('function');
    expect(typeof pythonGenerator.forBlock['falcon_base_sampler']).toBe(
      'function',
    );
  });

  it('已知答案：u = 0 → 18、u = 2^72 − 1 → 0（双语言）', () => {
    const boundary = KNOWN_VECTORS.slice(0, 2);
    const { js, py } = runBoth(boundary.map((vector) => vector.bytes));
    expect(js).toEqual([18, 0]);
    expect(py).toEqual([18, 0]);
  });

  it('已知答案：9 字节向量与独立 Python 参考实现一致（含字节序判别）', () => {
    const inputs = KNOWN_VECTORS.map((vector) => vector.bytes);
    const reference = runReference(inputs);
    const { js, py } = runBoth(inputs);
    expect(reference).toEqual(KNOWN_VECTORS.map((vector) => vector.z0));
    expect(js, 'JavaScript 侧').toEqual(reference);
    expect(py, 'Python 侧').toEqual(reference);
  });

  it('表边界：u = RCDT[i]、RCDT[i] ± 1 分别得 i、i + 1、i（18 项 × 双语言）', () => {
    const { js, py } = runBoth(BOUNDARY_INPUTS);
    expect(js).toEqual(BOUNDARY_EXPECTED);
    expect(py).toEqual(BOUNDARY_EXPECTED);
  });

  it('单调性：u 递增时 z0 单调不增，且 z0 ∈ [0, 18]', () => {
    const inputs = pseudoRandomInputs(64).sort((left, right) => {
      const a = BigInt(`0x${left.map((b) => b.toString(16).padStart(2, '0')).join('')}`);
      const b = BigInt(`0x${right.map((b) => b.toString(16).padStart(2, '0')).join('')}`);
      return a < b ? -1 : a > b ? 1 : 0;
    });
    const { js, py } = runBoth(inputs);
    expect(js).toEqual(py);
    for (const value of js) {
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(18);
    }
    const decreasing = js.every(
      (value, index) => index === 0 || js[index - 1] >= value,
    );
    expect(decreasing, `z0 序列应单调不增：${js.join(', ')}`).toBe(true);
  });

  it('双语言同值：同一批 24 组输入两侧结果完全相同', () => {
    const inputs = pseudoRandomInputs(24);
    const { js, py } = runBoth(inputs);
    expect(js).toHaveLength(24);
    expect(py).toEqual(js);
    expect(js).toEqual(runReference(inputs));
  });

  it('非法输入：不是 9 字节时两侧都抛错，不返回可疑值', () => {
    for (const length of [0, 8, 10, 18]) {
      const bytes = new Array<number>(length).fill(0);
      expect(
        () => runJs(buildProbes('javascript', [bytes])),
        `JavaScript ${length} 字节`,
      ).toThrow(/exactly 9 bytes/);
      const batch = buildProbes('python', [bytes]);
      const dir = mkdtempSync(join(tmpdir(), 'falcon-basesampler-bad-'));
      try {
        const file = join(dir, 'probe.py');
        writeFileSync(
          file,
          `${batch.program}\nimport json\ntry:\n    ${batch.calls[0]}\nexcept Exception as exc:\n    print(json.dumps(type(exc).__name__))\nelse:\n    print(json.dumps("no-error"))\n`,
          'utf8',
        );
        const outcome = execFileSync(pythonCommand, [file], {
          encoding: 'utf8',
        }).trim();
        expect(outcome, `Python ${length} 字节`).toBe('"ValueError"');
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });
});
