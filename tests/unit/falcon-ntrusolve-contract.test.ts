// @vitest-environment node
/**
 * Falcon NTRUSolve（Algorithm 6）契约测试。
 *
 * 判据取自原文本身，不依赖任何外部向量：式 (3.15) `f·G − g·F = q mod (x^n + 1)`
 * 是**可逐系数验证的恒等式**——递归、域范数、升维或 Reduce 任一处算错，等式立刻破裂。
 *
 * 另外钉住原文写明的失败语义：
 *   - 第 3–4 行：底层 `gcd(f, g) ≠ 1` 时 abort（本块抛错，不返回部分结果）；
 *   - Require：`n` 必须是 2 的幂。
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
import '@/blocks/falcon/ntrusolve';
import '@/blocks/falcon/reduce';
import '@/generators/javascript';
import '@/generators/python';
import '@/generators/javascript/falcon/bigpoly';
import '@/generators/javascript/falcon/ntrusolve';
import '@/generators/javascript/falcon/reduce';
import '@/generators/javascript/falcon/reduce-fast';
import '@/generators/python/falcon/bigpoly';
import '@/generators/python/falcon/ntrusolve';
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

function solveProgram(language: Language, f: Vector, g: Vector, q: bigint): string {
  const workspace = new Blockly.Workspace();
  try {
    const definition = workspace.newBlock('procedures_defreturn');
    definition.setFieldValue('probe', 'NAME');
    const block = workspace.newBlock('falcon_ntrusolve');
    const ports: Array<[string, string]> = [
      ['f', integerLiteral(language, f)],
      ['g', integerLiteral(language, g)],
      ['q', q.toString()],
    ];
    for (const [port, expression] of ports) {
      block
        .getInput(port)!
        .connection!.connect(literal(workspace, expression).outputConnection!);
    }
    definition.getInput('RETURN')!.connection!.connect(block.outputConnection!);
    return language === 'javascript'
      ? javascriptGenerator.workspaceToCode(workspace)
      : pythonGenerator.workspaceToCode(workspace);
  } finally {
    workspace.dispose();
  }
}

const PY_VALUES = 'import json\nprint(json.dumps([str(value) for value in probe()]))\n';
const PY_ERROR_NAME =
  'import json\ntry:\n    probe()\n    print(json.dumps("no-error"))\nexcept Exception as exc:\n    print(json.dumps(type(exc).__name__))\n';

function runJs(program: string): bigint[] {
  return new Function(`${program}\nreturn probe();`)() as bigint[];
}

function runPy(program: string, tail: string): unknown {
  const dir = mkdtempSync(join(tmpdir(), 'falcon-ntrusolve-'));
  try {
    const file = join(dir, 'probe.py');
    writeFileSync(file, `${program}\n\n${tail}`, 'utf8');
    const stdout = execFileSync(pythonCommand, [file], { encoding: 'utf8', timeout: 300_000 });
    return JSON.parse(stdout.trim().split('\n').pop() as string);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function solveOutput(language: Language, program: string): Vector {
  if (language === 'javascript') {
    return runJs(program) as Vector;
  }
  return (runPy(program, PY_VALUES) as string[]).map((value) => BigInt(value));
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
      const index = i + j;
      if (index < n) {
        out[index] += a[i] * b[j];
      } else {
        out[index - n] -= a[i] * b[j];
      }
    }
  }
  return out;
}

/** 式 (3.15) 的左边：`f·G − g·F`，逐系数。 */
function identityResidual(f: Vector, g: Vector, F: Vector, G: Vector): Vector {
  const left = negacyclic(f, G);
  const right = negacyclic(g, F);
  return left.map((value, index) => value - right[index]);
}

function expectedResidual(n: number, q: bigint): Vector {
  return Array.from({ length: n }, (_, index) => (index === 0 ? q : 0n));
}

function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state;
  };
}

function smallPoly(n: number, seed: number, span: number): Vector {
  const random = rng(seed);
  return Array.from({ length: n }, () => BigInt((random() % span) - (span >> 1)));
}

/**
 * 两组可解实例：
 *   - f = 1（底层 gcd(1, N(g)) = 1 必成立）；
 *   - g = 1（底层 gcd(N(f), 1) = 1 必成立，此时 f 非平凡，域范数真的被算到）。
 */
const ONES = (n: number): Vector => [1n, ...new Array(n - 1).fill(0n)];
const CASES = [
  ...[2, 4, 8].map((n) => ({ n, f: ONES(n), g: smallPoly(n, n * 7919, 5) })),
  ...[4, 8, 16].map((n) => ({ n, f: smallPoly(n, n * 104729, 5), g: ONES(n) })),
];

describe('falcon_ntrusolve 块契约', () => {
  it('块签名：f / g 为 BigPoly、q 为 Number，输出一个 BigPoly', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('falcon_ntrusolve');
      expect(block.outputConnection?.getCheck()).toEqual(['BigPoly']);
      for (const port of ['f', 'g']) {
        expect(block.getInput(port)?.connection?.getCheck()).toEqual(['BigPoly']);
      }
      expect(block.getInput('q')?.connection?.getCheck()).toEqual(['Number']);
    } finally {
      workspace.dispose();
    }
  });

  it('两个生成器都有该块的入口', () => {
    expect(typeof javascriptGenerator.forBlock['falcon_ntrusolve']).toBe('function');
    expect(typeof pythonGenerator.forBlock['falcon_ntrusolve']).toBe('function');
  });

  it('n = 1：扩展欧几里得解出 u·f − v·g = 1，返回 (vq, uq) 且两语言逐位相同', () => {
    const f = [3n];
    const g = [5n];
    const expected = (() => {
      // 3·2 − 5·1 = 1 → u = 2, v = 1 → (F, G) = (q, 2q)
      return [NTRU_Q.toString(), (2n * NTRU_Q).toString()];
    })();
    for (const language of LANGUAGES) {
      const output = solveOutput(language, solveProgram(language, f, g, NTRU_Q));
      expect(output.map(String), language).toEqual(expected);
    }
  });

  it('n = 2/4/8：f·G − g·F 逐系数等于 q（式 3.15），且输出长度为 2n', () => {
    for (const { n, f, g } of CASES) {
      for (const language of LANGUAGES) {
        const output = solveOutput(language, solveProgram(language, f, g, NTRU_Q));
        expect(output, `${n} ${language} length`).toHaveLength(2 * n);
        const F = output.slice(0, n);
        const G = output.slice(n);
        expect(identityResidual(f, g, F, G), `${n} ${language} identity`).toEqual(
          expectedResidual(n, NTRU_Q),
        );
      }
    }
  });

  it('解出后 (F, G) 已被规约：最大幅值小于 q 本身（不是未约减的大解）', () => {
    for (const { n, f, g } of CASES) {
      for (const language of LANGUAGES) {
        const output = solveOutput(language, solveProgram(language, f, g, NTRU_Q));
        const largest = output.reduce((best, value) => {
          const magnitude = value < 0n ? -value : value;
          return magnitude > best ? magnitude : best;
        }, 0n);
        expect(largest, `${n} ${language} magnitude`).toBeLessThan(NTRU_Q);
      }
    }
  });

  it('n = 512 / 1024（Falcon 真实度数）：式 (3.15) 仍然逐系数成立', { timeout: 300_000 }, () => {
    for (const n of [512, 1024]) {
      // f = 1 + 2x（稀疏、非平凡范数），g = 1：底层 gcd 必为 1，可解。
      const f: Vector = [1n, 2n, ...new Array(n - 2).fill(0n)];
      const g: Vector = ONES(n);
      for (const language of LANGUAGES) {
        const output = solveOutput(language, solveProgram(language, f, g, NTRU_Q));
        expect(output, `${n} ${language} length`).toHaveLength(2 * n);
        const F = output.slice(0, n);
        const G = output.slice(n);
        expect(identityResidual(f, g, F, G), `${n} ${language} identity`).toEqual(
          expectedResidual(n, NTRU_Q),
        );
      }
    }
  });

  it('底层 gcd ≠ 1 时两侧抛错，不返回部分结果（原文第 3–4 行的 abort）', () => {
    const f = [2n];
    const g = [2n];
    expect(failureOf('javascript', solveProgram('javascript', f, g, NTRU_Q))).toBe('RangeError');
    expect(failureOf('python', solveProgram('python', f, g, NTRU_Q))).toBe('ValueError');
  });

  it('n 不是 2 的幂时两侧抛错（原文 Require）', () => {
    const f: Vector = [1n, 0n, 0n];
    const g: Vector = [1n, 1n, 1n];
    expect(failureOf('javascript', solveProgram('javascript', f, g, NTRU_Q))).toBe('RangeError');
    expect(failureOf('python', solveProgram('python', f, g, NTRU_Q))).toBe('ValueError');
  });
});
