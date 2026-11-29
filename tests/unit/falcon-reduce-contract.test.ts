// @vitest-environment jsdom
/**
 * Falcon Reduce 块契约（Falcon Specification v1.2 §3.8.2，Algorithm 7）。
 *
 * 判据分六层：
 *   1. **块签名**：四个 BigPoly 输入、一个 BigPoly 输出，双生成器入口都存在。
 *   2. **不变量**：规约前后 `f·G − g·F`（Z[x]/(x^n+1)）逐系数完全不变。
 *      这条不依赖任何参考实现，只要 k 或更新式写错就必然破裂。
 *   3. **范数下降**：`‖(F,G)‖²` 严格减小。
 *   4. **收敛轮数**：独立参考实现报告 1 轮，且第一轮 k 非零、第二轮 k 为零；
 *      再调一次输出完全不变（幂等）。
 *   5. **独立参考实现对拍**：测试内嵌一段只用 `fractions.Fraction` 的 Python，
 *      结构与生成器刻意不同（递归扩展欧几里得 + `math.floor/ceil` 舍入），
 *      逐位比对输出与 k。
 *   6. **大系数与不可逆例外**：`10^40` 量级输入两语言逐位相同；
 *      `ff⋆ + gg⋆ = 0` 时抛错；输出降回 IntList 抛越界错误。
 *
 * 所有整数都以字符串跨语言传输，避免 JSON 把 Python 大整数转成 `number`。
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
import '@/generators/python/falcon/bigpoly';
import '@/generators/python/falcon/reduce';
import { FALCON_REDUCE_BLOCK_TYPES } from '@/blocks/falcon/reduce';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

Object.assign(Blockly.Msg, englishBlockly);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

type Language = 'javascript' | 'python';

function literal(workspace: Blockly.Workspace, expression: string): Blockly.Block {
  const block = workspace.newBlock('data_value');
  block.setFieldValue(expression, 'NUM');
  return block;
}

function makeProgram(
  language: Language,
  build: (workspace: Blockly.Workspace) => Blockly.Block,
): string {
  const workspace = new Blockly.Workspace();
  try {
    const definition = workspace.newBlock('procedures_defreturn');
    definition.setFieldValue('probe', 'NAME');
    const result = build(workspace);
    definition.getInput('RETURN')!.connection!.connect(result.outputConnection!);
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

function runPy(program: string, tail: string): unknown {
  const dir = mkdtempSync(join(tmpdir(), 'falcon-reduce-'));
  try {
    const file = join(dir, 'probe.py');
    writeFileSync(file, `${program}\n\n${tail}`, 'utf8');
    return JSON.parse(execFileSync(pythonCommand, [file], { encoding: 'utf8' }).trim());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const PY_STRINGS = 'import json\nprint(json.dumps([str(value) for value in probe()]))\n';
const PY_ERROR_NAME =
  'import json\ntry:\n    probe()\n    print(json.dumps("no-error"))\nexcept Exception as exc:\n    print(json.dumps(type(exc).__name__))\n';

function integerLiteral(language: Language, values: bigint[]): string {
  if (language === 'javascript') {
    return `[${values.map((value) => `${value}n`).join(', ')}]`;
  }
  return `[${values.map((value) => value.toString()).join(', ')}]`;
}

type Vector = bigint[];

function reduceProgram(
  language: Language,
  f: Vector,
  g: Vector,
  F: Vector,
  G: Vector,
  mode: 'exact' | 'fast' = 'exact',
): string {
  return makeProgram(language, (workspace) => {
    const block = workspace.newBlock('falcon_reduce');
    block.setFieldValue(mode, 'MODE');
    const ports: Array<[string, Vector]> = [['F', F], ['G', G], ['f', f], ['g', g]];
    for (const [port, values] of ports) {
      block.getInput(port)!.connection!.connect(
        literal(workspace, integerLiteral(language, values)).outputConnection!,
      );
    }
    return block;
  });
}

/** 生成器输出：JS 的 bigint[] 与 Python 的 int[] 统一为字符串数组。 */
function reduceOutput(language: Language, program: string): string[] {
  if (language === 'javascript') {
    return (runJs(program) as bigint[]).map((value) => value.toString());
  }
  return runPy(program, PY_STRINGS) as string[];
}

/** 测试自己的 `Z[x]/(x^n+1)` 乘法，不经过任何生成器。 */
function negacyclic(a: Vector, b: Vector): Vector {
  const n = a.length;
  const out: Vector = new Array(n).fill(0n);
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      const k = i + j;
      if (k < n) out[k] += a[i] * b[j];
      else out[k - n] -= a[i] * b[j];
    }
  }
  return out;
}

function subtract(a: Vector, b: Vector): Vector {
  return a.map((value, index) => value - b[index]);
}

function invariant(f: Vector, g: Vector, F: Vector, G: Vector): string[] {
  return subtract(negacyclic(f, G), negacyclic(g, F)).map(String);
}

function normSquared(F: Vector, G: Vector): bigint {
  return [...F, ...G].reduce((sum, value) => sum + value * value, 0n);
}

function rng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state;
  };
}

function poly(n: number, seed: number, span: number): Vector {
  const random = rng(seed);
  return Array.from({ length: n }, () => BigInt((random() % (2 * span + 1)) - span));
}

function strings(values: Vector): string[] {
  return values.map(String);
}

type ReferenceResult = {
  F: string[];
  G: string[];
  rounds: number;
  kFirst: string[];
  kFinal: string[];
};

/** 独立参考实现（递归扩展欧几里得 + math.floor/ceil 舍入）。 */
const REFERENCE_SCRIPT = `
from fractions import Fraction
import math

def _trim(p):
    q = list(p)
    while q and q[-1] == 0:
        q.pop()
    return q

def _add(a, b):
    n = max(len(a), len(b))
    return _trim([(a[i] if i < len(a) else 0) + (b[i] if i < len(b) else 0) for i in range(n)])

def _sub(a, b):
    n = max(len(a), len(b))
    return _trim([(a[i] if i < len(a) else 0) - (b[i] if i < len(b) else 0) for i in range(n)])

def _mul(a, b):
    if not a or not b:
        return []
    acc = [Fraction(0)] * (len(a) + len(b) - 1)
    for i, x in enumerate(a):
        for j, y in enumerate(b):
            acc[i + j] += x * y
    return _trim(acc)

def _divmod(a, b):
    a = _trim(a)
    b = _trim(b)
    if not b:
        raise ZeroDivisionError("poly")
    q = [Fraction(0)] * max(0, len(a) - len(b) + 1)
    while len(a) >= len(b):
        shift = len(a) - len(b)
        c = a[-1] / b[-1]
        q[shift] += c
        a = _trim([a[k] - (c * b[k - shift] if shift <= k < shift + len(b) else 0)
                   for k in range(len(a))])
    return _trim(q), a

def _egcd(a, b):
    b = _trim(b)
    if not b:
        return _trim(a), [Fraction(1)], [Fraction(0)]
    q, r = _divmod(a, b)
    g, s, t = _egcd(b, r)
    return g, t, _sub(s, _mul(q, t))

def _negacyclic(a, b):
    n = len(a)
    out = [0] * n
    for i in range(n):
        for j in range(n):
            k = i + j
            if k < n:
                out[k] += a[i] * b[j]
            else:
                out[k - n] -= a[i] * b[j]
    return out

def _adj(a):
    return [a[0]] + [-a[len(a) - i] for i in range(1, len(a))]

def _round_half(x):
    if x >= 0:
        return math.floor(x + Fraction(1, 2))
    return math.ceil(x - Fraction(1, 2))

def _inverse(a, phi):
    g, s, _t = _egcd(a, phi)
    g = _trim(g)
    if len(g) != 1 or g[0] == 0:
        return None
    return _trim(_divmod([c / g[0] for c in s], phi)[1])

def reduce_ref(f, g, F, G):
    n = len(f)
    phi = [Fraction(0)] * (n + 1)
    phi[0] = Fraction(1)
    phi[n] = Fraction(1)
    rounds = 0
    k_first = None
    k_final = None
    while True:
        num = _add(_negacyclic(F, _adj(f)), _negacyclic(G, _adj(g)))
        den = _add(_negacyclic(f, _adj(f)), _negacyclic(g, _adj(g)))
        if all(x == 0 for x in den):
            raise ZeroDivisionError("den")
        inv = _inverse([Fraction(x) for x in den], phi)
        if inv is None:
            raise ZeroDivisionError("not invertible")
        k = [_round_half(x) for x in _negacyclic([Fraction(x) for x in num], inv)]
        if rounds == 0:
            k_first = k
        k_final = k
        if all(x == 0 for x in k):
            return F, G, rounds, k_first, k_final
        kf = _negacyclic(k, f)
        kg = _negacyclic(k, g)
        F = [F[i] - kf[i] for i in range(n)]
        G = [G[i] - kg[i] for i in range(n)]
        rounds += 1
`;

function runReference(payload: {
  n: number;
  f: string[];
  g: string[];
  F: string[];
  G: string[];
}): ReferenceResult {
  const dir = mkdtempSync(join(tmpdir(), 'falcon-reduce-ref-'));
  try {
    const file = join(dir, 'reference.py');
    const tail = `
import json, sys
payload = json.loads(sys.argv[1])
result = reduce_ref(
    [int(v) for v in payload["f"]], [int(v) for v in payload["g"]],
    [int(v) for v in payload["F"]], [int(v) for v in payload["G"]])
print(json.dumps({
    "F": [str(v) for v in result[0]],
    "G": [str(v) for v in result[1]],
    "rounds": result[2],
    "kFirst": [str(v) for v in result[3]],
    "kFinal": [str(v) for v in result[4]],
}))
`;
    writeFileSync(file, `${REFERENCE_SCRIPT}\n${tail}`, 'utf8');
    const stdout = execFileSync(pythonCommand, [file, JSON.stringify(payload)], {
      encoding: 'utf8',
    });
    return JSON.parse(stdout.trim()) as ReferenceResult;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const CASES = [4, 8, 16].map((n) => ({
  n,
  f: poly(n, 0x1234 + n, 3),
  g: poly(n, 0x5678 + n, 3),
  F: poly(n, 0x9abc + n, 10),
  G: poly(n, 0xdef0 + n, 10),
}));

describe('falcon_reduce 块契约', () => {
  it('块签名：四个 BigPoly 输入、一个 BigPoly 输出，双语言生成器都有入口', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('falcon_reduce');
      for (const port of ['F', 'G', 'f', 'g']) {
        expect(block.getInput(port)!.connection!.getCheck(), port).toEqual(['BigPoly']);
      }
      expect(block.outputConnection!.getCheck()).toEqual(['BigPoly']);
    } finally {
      workspace.dispose();
    }
    expect([...FALCON_REDUCE_BLOCK_TYPES]).toEqual(['falcon_reduce']);
    expect(typeof javascriptGenerator.forBlock['falcon_reduce']).toBe('function');
    expect(typeof pythonGenerator.forBlock['falcon_reduce']).toBe('function');
  });

  it('不变量与范数下降：f·G − g·F 逐系数不变，‖(F,G)‖² 严格减小（n = 4/8/16）', () => {
    for (const testCase of CASES) {
      const { n, f, g, F, G } = testCase;
      const before = invariant(f, g, F, G);
      const beforeNorm = normSquared(F, G);
      for (const language of ['javascript', 'python'] as const) {
        const output = reduceOutput(language, reduceProgram(language, f, g, F, G));
        expect(output, `${n} ${language} length`).toHaveLength(2 * n);
        const reducedF = output.slice(0, n).map(BigInt);
        const reducedG = output.slice(n).map(BigInt);
        expect(invariant(f, g, reducedF, reducedG), `${n} ${language} invariant`).toEqual(before);
        expect(normSquared(reducedF, reducedG) < beforeNorm, `${n} ${language} norm`).toBe(true);
      }
    }
  });

  it('收敛轮数与独立参考对拍：1 轮收敛，输出与参考实现逐位相同', () => {
    for (const testCase of CASES) {
      const { n, f, g, F, G } = testCase;
      const reference = runReference({
        n,
        f: strings(f),
        g: strings(g),
        F: strings(F),
        G: strings(G),
      });
      expect(reference.rounds, `${n} rounds`).toBe(1);
      expect(reference.kFirst.some((value) => value !== '0'), `${n} first k nonzero`).toBe(true);
      expect(reference.kFinal.every((value) => value === '0'), `${n} final k zero`).toBe(true);

      const expected = [...reference.F, ...reference.G];
      for (const language of ['javascript', 'python'] as const) {
        expect(reduceOutput(language, reduceProgram(language, f, g, F, G)), `${n} ${language}`).toEqual(
          expected,
        );
      }

      // 第一轮更新式：F' = F − k·f、G' = G − k·g，k 来自独立参考。
      const kFirst = reference.kFirst.map(BigInt);
      const kf = negacyclic(kFirst, f);
      const kg = negacyclic(kFirst, g);
      expect(subtract(F, kf).map(String), `${n} F update`).toEqual(reference.F);
      expect(subtract(G, kg).map(String), `${n} G update`).toEqual(reference.G);
    }
  });

  it('k = 0 固定点：对已规约结果再调一次完全不变，参考实现报告 0 轮', () => {
    for (const testCase of CASES) {
      const { n, f, g, F, G } = testCase;
      const once = reduceOutput('javascript', reduceProgram('javascript', f, g, F, G));
      const reducedF = once.slice(0, n).map(BigInt);
      const reducedG = once.slice(n).map(BigInt);

      for (const language of ['javascript', 'python'] as const) {
        const twice = reduceOutput(
          language,
          reduceProgram(language, f, g, reducedF, reducedG),
        );
        expect(twice, `${n} ${language} idempotent`).toEqual(once);
      }

      const fixedPoint = runReference({
        n,
        f: strings(f),
        g: strings(g),
        F: strings(reducedF),
        G: strings(reducedG),
      });
      expect(fixedPoint.rounds, `${n} fixed-point rounds`).toBe(0);
      expect(fixedPoint.kFinal.every((value) => value === '0'), `${n} fixed-point k`).toBe(true);
    }
  });

  it('大系数：10^40 量级输入两语言逐位相同，且结果降回 IntList 抛错', () => {
    const n = 8;
    const f = poly(n, 0xaaa1, 2);
    const g = poly(n, 0xbbb2, 2);
    const big = 10n ** 40n;
    const F = Array.from({ length: n }, (_, index) => big + BigInt(index * 7 - 11));
    const G = Array.from({ length: n }, (_, index) => -big - BigInt(index * 5 + 3));

    const jsOutput = reduceOutput('javascript', reduceProgram('javascript', f, g, F, G));
    const pyOutput = reduceOutput('python', reduceProgram('python', f, g, F, G));
    expect(jsOutput).toEqual(pyOutput);
    expect(jsOutput.some((value) => BigInt(value) > 9007199254740991n || BigInt(value) < -9007199254740991n)).toBe(
      true,
    );

    // reduce → to_intlist：两侧都必须抛越界错误，而不是静默丢精度。
    const demoteProgram = (language: Language): string =>
      makeProgram(language, (workspace) => {
        const reduce = workspace.newBlock('falcon_reduce');
        const ports: Array<[string, Vector]> = [
          ['F', F],
          ['G', G],
          ['f', f],
          ['g', g],
        ];
        for (const [port, values] of ports) {
          reduce.getInput(port)!.connection!.connect(
            literal(workspace, integerLiteral(language, values)).outputConnection!,
          );
        }
        const demote = workspace.newBlock('falcon_bigpoly_to_intlist');
        demote.getInput('POLY')!.connection!.connect(reduce.outputConnection!);
        return demote;
      });

    let jsError = 'no-error';
    try {
      runJs(demoteProgram('javascript'));
    } catch (error) {
      jsError = (error as Error).constructor.name;
    }
    expect(jsError).toBe('RangeError');
    const pyError = runPy(demoteProgram('python'), PY_ERROR_NAME) as unknown as string;
    expect(pyError).toBe('OverflowError');
  });

  it('不可逆例外：ff⋆ + gg⋆ = 0 时两侧抛错，不返回未规约结果', () => {
    const n = 4;
    const zero: Vector = new Array(n).fill(0n);
    const F = poly(n, 0x1111, 4);
    const G = poly(n, 0x2222, 4);

    const jsProgram = reduceProgram('javascript', zero, zero, F, G);
    let jsError = 'no-error';
    try {
      runJs(jsProgram);
    } catch (error) {
      jsError = (error as Error).constructor.name;
    }
    expect(jsError).toBe('RangeError');

    const pyError = runPy(reduceProgram('python', zero, zero, F, G), PY_ERROR_NAME) as unknown as string;
    expect(pyError).toBe('ValueError');
  });

  it('长度不一致：两侧拒绝，不补零也不截断', () => {
    const n = 4;
    const short: Vector = new Array(n - 1).fill(1n);
    const full = poly(n, 0x3333, 2);
    const jsProgram = reduceProgram('javascript', short, full, full, full);
    let jsError = 'no-error';
    try {
      runJs(jsProgram);
    } catch (error) {
      jsError = (error as Error).constructor.name;
    }
    expect(jsError).toBe('RangeError');

    const pyError = runPy(reduceProgram('python', short, full, full, full), PY_ERROR_NAME) as unknown as string;
    expect(pyError).toBe('ValueError');
  });
});
