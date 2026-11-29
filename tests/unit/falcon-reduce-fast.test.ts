/**
 * `falcon_reduce` 的 fast 路径契约（规格 §4.4「Babai's Reduction」）。
 *
 * ## 为什么单独成文件
 *
 * `falcon-reduce-contract.test.ts` 承担 exact 路径的**跨语言逐位相等**断言。fast 路径
 * 按规格用浮点 `k`，`Math.cos`/`math.sin` 在 V8 与 CPython 间可差 1 ulp（实测 508 个
 * Falcon 角度中 cos 18 处、sin 17 处不同，最大 1.11e-16），因此**不能**断言逐位相等。
 *
 * 两条路径各自承担一种判据：exact 证明两语言实现一致，fast 证明规格真正要求的性质
 * （不变量、范数、幅值下降、幂等）。混在一个文件里会让「放宽哪一条」变得看不见。
 *
 * ## fast 路径断言的三条依据
 *
 *   1. `f·G − g·F` 逐系数不变 —— 减法用精确整数（规格：「this operation must be exact」）；
 *   2. 最大幅值严格下降 —— 规格：「applied repeatedly as long as it works, i.e. the
 *      maximum size is indeed reduced」；
 *   3. 幂等 —— 已规约的向量再喂一次不应改变。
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
import '@/blocks/falcon/bigpoly';
import '@/blocks/falcon/reduce';
import '@/generators/javascript';
import '@/generators/python';
import '@/generators/javascript/falcon/bigpoly';
import '@/generators/javascript/falcon/reduce';
import '@/generators/javascript/falcon/reduce-fast';
import '@/generators/python/falcon/bigpoly';
import '@/generators/python/falcon/reduce';
import '@/generators/python/falcon/reduce-fast';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

Object.assign(Blockly.Msg, englishBlockly);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

type Language = 'javascript' | 'python';
type Vector = bigint[];

const LANGUAGES: readonly Language[] = ['javascript', 'python'];
const NTRU_Q = 12289n;

function literal(workspace: Blockly.Workspace, expression: string): Blockly.Block {
  const block = workspace.newBlock('data_value');
  block.setFieldValue(expression, 'NUM');
  return block;
}

function integerLiteral(language: Language, values: Vector): string {
  if (language === 'javascript') {
    return `[${values.map((value) => `${value}n`).join(', ')}]`;
  }
  return `[${values.map((value) => value.toString()).join(', ')}]`;
}

function reduceProgram(
  language: Language,
  f: Vector,
  g: Vector,
  F: Vector,
  G: Vector,
  mode: 'exact' | 'fast',
): string {
  const workspace = new Blockly.Workspace();
  try {
    const definition = workspace.newBlock('procedures_defreturn');
    definition.setFieldValue('probe', 'NAME');
    const block = workspace.newBlock('falcon_reduce');
    block.setFieldValue(mode, 'MODE');
    const ports: Array<[string, Vector]> = [['F', F], ['G', G], ['f', f], ['g', g]];
    for (const [port, values] of ports) {
      block
        .getInput(port)!
        .connection!.connect(
          literal(workspace, integerLiteral(language, values)).outputConnection!,
        );
    }
    definition.getInput('RETURN')!.connection!.connect(block.outputConnection!);
    return language === 'javascript'
      ? javascriptGenerator.workspaceToCode(workspace)
      : pythonGenerator.workspaceToCode(workspace);
  } finally {
    workspace.dispose();
  }
}

const PY_STRINGS = 'import json\nprint(json.dumps([str(value) for value in probe()]))\n';
const PY_ERROR_NAME =
  'import json\ntry:\n    probe()\n    print(json.dumps("no-error"))\nexcept Exception as exc:\n    print(json.dumps(type(exc).__name__))\n';

function runJs(program: string): bigint[] {
  return new Function(`${program}\nreturn probe();`)() as bigint[];
}

function runPy(program: string, tail: string): unknown {
  const dir = mkdtempSync(join(tmpdir(), 'falcon-reduce-fast-'));
  try {
    const file = join(dir, 'probe.py');
    writeFileSync(file, `${program}\n\n${tail}`, 'utf8');
    return JSON.parse(execFileSync(pythonCommand, [file], { encoding: 'utf8' }).trim());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function reduceOutput(language: Language, program: string): string[] {
  if (language === 'javascript') {
    return runJs(program).map(String);
  }
  return runPy(program, PY_STRINGS) as string[];
}

function failureOf(language: Language, program: string): string {
  if (language === 'javascript') {
    try {
      runJs(program);
      return 'no-error';
    } catch (error) {
      return (error as Error).constructor.name;
    }
  }
  return runPy(program, PY_ERROR_NAME) as string;
}

/** 测试自己的 `Z[x]/(x^n+1)` 乘法，不经过任何生成器。 */
function negacyclic(a: Vector, b: Vector): Vector {
  const n = a.length;
  const out: Vector = new Array(n).fill(0n);
  for (let i = 0; i < n; i += 1) {
    if (a[i] === 0n) {
      continue;
    }
    for (let j = 0; j < n; j += 1) {
      if (b[j] === 0n) {
        continue;
      }
      const k = i + j;
      if (k < n) {
        out[k] += a[i] * b[j];
      } else {
        out[k - n] -= a[i] * b[j];
      }
    }
  }
  return out;
}

function invariant(f: Vector, g: Vector, F: Vector, G: Vector): string[] {
  const left = negacyclic(f, G);
  const right = negacyclic(g, F);
  return left.map((value, index) => (value - right[index]).toString());
}

function maxMagnitude(a: Vector, b: Vector): bigint {
  let best = 0n;
  for (const value of [...a, ...b]) {
    const magnitude = value < 0n ? -value : value;
    if (magnitude > best) {
      best = magnitude;
    }
  }
  return best;
}

function bitLength(value: bigint): number {
  return value === 0n ? 0 : value.toString(2).length;
}

function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state;
  };
}

/** 合法 NTRU 实例：f = 1 时 (F, G) = (h, q + h·g) 恒满足 f·G − g·F = q。 */
function instance(n: number): { f: Vector; g: Vector; F: Vector; G: Vector } {
  const random = rng(n * 7919);
  const f: Vector = new Array(n).fill(0n);
  f[0] = 1n;
  const g: Vector = Array.from({ length: n }, () => BigInt((random() % 7) - 3));
  // 用 some 而非 every：`every(v => v === 0n)` 在 TS 5.5+ 会被推断成类型谓词，
  // 把 `g` 收窄成 `0n[]`，下一行赋值就报 TS2322。
  if (!g.some((value) => value !== 0n)) {
    g[0] = 1n;
  }
  const h: Vector = Array.from(
    { length: n },
    () => BigInt(Math.floor(random() * 2 ** 40) - 2 ** 39),
  );
  const F: Vector = h.slice();
  const G: Vector = negacyclic(h, g).map((value, index) =>
    value + (index === 0 ? NTRU_Q : 0n),
  );
  return { f, g, F, G };
}

const CASES = [4, 8, 16, 32].map((n) => ({ n, ...instance(n) }));

describe('falcon_reduce 的 MODE 字段', () => {
  it('默认 exact，与加入该字段前的既有工作区同语义', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('falcon_reduce');
      expect(block.getFieldValue('MODE')).toBe('exact');
    } finally {
      workspace.dispose();
    }
  });

  it('两个选项的标签与取值稳定', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('falcon_reduce');
      const field = block.getField('MODE') as Blockly.FieldDropdown;
      expect(field.getOptions()).toEqual([
        ['exact (slow, cross-language bit-exact)', 'exact'],
        ['fast (spec §4.4 float k, RNS/NTT)', 'fast'],
      ]);
    } finally {
      workspace.dispose();
    }
  });

  it('两种模式都注册到两个生成器', () => {
    expect(typeof javascriptGenerator.forBlock['falcon_reduce']).toBe('function');
    expect(typeof pythonGenerator.forBlock['falcon_reduce']).toBe('function');
  });
});

describe('falcon_reduce fast 路径（规格 §4.4 浮点 k）', () => {
  it('不变量逐系数不变，且最大幅值严格下降', () => {
    for (const { n, f, g, F, G } of CASES) {
      const target = invariant(f, g, F, G);
      const before = maxMagnitude(F, G);
      for (const language of LANGUAGES) {
        const output = reduceOutput(language, reduceProgram(language, f, g, F, G, 'fast'));
        expect(output, `${n} ${language} length`).toHaveLength(2 * n);
        const reducedF = output.slice(0, n).map(BigInt);
        const reducedG = output.slice(n).map(BigInt);
        expect(invariant(f, g, reducedF, reducedG), `${n} ${language} invariant`).toEqual(
          target,
        );
        expect(
          maxMagnitude(reducedF, reducedG) < before,
          `${n} ${language} magnitude`,
        ).toBe(true);
      }
    }
  });

  it('与 exact 落在同一量级（位宽差不超过 2 bit）', () => {
    // 两条路径是同一个 Algorithm 7：exact 一轮到 k=0，fast 迭代到幅值不再下降，
    // 因此最终向量可以不同（规格只要求「reduced with respect to (f,g)」）。
    // 这里只约束量级，避免把「不同」误判成「错」。
    for (const { n, f, g, F, G } of CASES) {
      for (const language of LANGUAGES) {
        const exactOut = reduceOutput(language, reduceProgram(language, f, g, F, G, 'exact'));
        const fastOut = reduceOutput(language, reduceProgram(language, f, g, F, G, 'fast'));
        const exactMag = maxMagnitude(exactOut.slice(0, n).map(BigInt), exactOut.slice(n).map(BigInt));
        const fastMag = maxMagnitude(fastOut.slice(0, n).map(BigInt), fastOut.slice(n).map(BigInt));
        const gap = Math.abs(bitLength(exactMag) - bitLength(fastMag));
        expect(gap, `${n} ${language} magnitude gap`).toBeLessThanOrEqual(2);
      }
    }
  });

  it('幂等：把结果再喂一次不改变向量', () => {
    for (const { n, f, g, F, G } of CASES.slice(0, 3)) {
      for (const language of LANGUAGES) {
        const once = reduceOutput(language, reduceProgram(language, f, g, F, G, 'fast'));
        const twice = reduceOutput(
          language,
          reduceProgram(
            language,
            f,
            g,
            once.slice(0, n).map(BigInt),
            once.slice(n).map(BigInt),
            'fast',
          ),
        );
        expect(twice, `${n} ${language} idempotent`).toEqual(once);
      }
    }
  });

  it('不可逆与长度不一致时两侧拒绝', () => {
    const n = 4;
    const zeros: Vector = new Array(n).fill(0n);
    const { F, G } = CASES[0];
    expect(failureOf('javascript', reduceProgram('javascript', zeros, zeros, F, G, 'fast'))).toBe(
      'RangeError',
    );
    expect(failureOf('python', reduceProgram('python', zeros, zeros, F, G, 'fast'))).toBe(
      'ValueError',
    );
    const short: Vector = [1n, 2n];
    expect(failureOf('javascript', reduceProgram('javascript', F, G, short, short, 'fast'))).toBe(
      'RangeError',
    );
    expect(failureOf('python', reduceProgram('python', F, G, short, short, 'fast'))).toBe(
      'ValueError',
    );
  });
});
