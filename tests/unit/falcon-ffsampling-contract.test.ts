// @vitest-environment node
/**
 * Falcon ffSampling（Algorithm 11）契约测试。
 *
 * 原文给的是**采样过程**，没有 KAT，所以判据分三层：
 *
 *   1. 结构：`z ∈ FFT(Z[x]/(x^n+1))²`。n = 2 时 `z = a + b·x` 的 FFT 必须是 `[a, b, a, −b]`
 *      （a、b 为整数）；n = 4 时用测试侧朴素反 DFT 验证系数接近整数。
 *   2. 逐点对照：n = 2 的递归只有两层，可以在测试侧**独立重写**一遍（split t1 →
 *      两次 SamplerZ → merge → `t′0 = t0 + (t1 − z1)⊙ℓ` → split → 两次 SamplerZ → merge），
 *      用同一条随机流与生成代码逐值比对。ℓ = 0 与 ℓ ≠ 0 各一组，后者专门钉住位移项。
 *   3. 跨语言：同一段字节、同一组输入，JavaScript 与 Python 给出同一组 z。
 *
 * 树是**合成**的：叶子 `D00 = D11 = (σ/σ′)²`，入口归一化后 `σ′ = σ/√D00` 正是目标值，
 * 因此测试不依赖 Keygen，同时覆盖「σ 归一化」这条边界。
 *
 * 注意：这里**不**用「s = t − z 的方差等于 σ′²」作判据。递归是在 split 基上逐层采样的，
 * merge 会把两个独立样本相加，自然基下的方差是 σ′² 的倍数；写那条断言只能得到一个
 * 看起来对、实际与算法无关的数字。
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as englishBlockly from 'blockly/msg/en';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import '@/blocks/data/number';
import '@/blocks/falcon/ffsampling';
import '@/blocks/falcon/stream';
import '@/generators/javascript';
import '@/generators/python';
import '@/generators/javascript/falcon/ffsampling';
import '@/generators/javascript/falcon/stream';
import '@/generators/javascript/falcon/fft';
import '@/generators/javascript/falcon/fft-forward';
import '@/generators/python/falcon/ffsampling';
import '@/generators/python/falcon/stream';
import '@/generators/python/falcon/fft';
import '@/generators/python/falcon/fft-forward';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

Object.assign(Blockly.Msg, englishBlockly);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

type Language = 'javascript' | 'python';

const SEED = 'falcon-ffsampling-contract-v1';
const BYTES = 400000;

const JS_BYTES = 'function __bytes(n) { return __shake(n); }\n';
const PY_BYTES = `def __bytes(n):
    import hashlib
    return hashlib.shake_256(b'${SEED}').digest(n)


`;

const shake = (n: number): Uint8Array =>
  new Uint8Array(createHash('shake256', { outputLength: n }).update(SEED).digest());

function listLiteral(values: readonly number[]): string {
  return `[${values.map((value) => (Number.isInteger(value) ? value.toFixed(1) : String(value))).join(', ')}]`;
}

interface Case {
  tree: number[];
  t0: number[];
  t1: number[];
  sigma: number;
}

function program(language: Language, input: Case, bytes = BYTES): string {
  const workspace = new Blockly.Workspace();
  try {
    const definition = workspace.newBlock('procedures_defreturn');
    definition.setFieldValue('probe', 'NAME');
    const text = (expression: string): Blockly.Block => {
      const literal = workspace.newBlock('data_value');
      literal.setFieldValue(expression, 'NUM');
      return literal;
    };
    const block = workspace.newBlock('falcon_ffsampling');
    const ports: Array<[string, string]> = [
      ['TREE', listLiteral(input.tree)],
      ['T0', listLiteral(input.t0)],
      ['T1', listLiteral(input.t1)],
      ['SIGMA', String(input.sigma)],
    ];
    for (const [port, expression] of ports) {
      block.getInput(port)!.connection!.connect(text(expression).outputConnection!);
    }
    const stream = workspace.newBlock('falcon_stream_new');
    stream.getInput('DATA')!.connection!.connect(text(`__bytes(${bytes})`).outputConnection!);
    block.getInput('STREAM')!.connection!.connect(stream.outputConnection!);
    definition.getInput('RETURN')!.connection!.connect(block.outputConnection!);
    const code =
      language === 'javascript'
        ? javascriptGenerator.workspaceToCode(workspace)
        : pythonGenerator.workspaceToCode(workspace);
    return language === 'javascript' ? JS_BYTES + code : PY_BYTES + code;
  } finally {
    workspace.dispose();
  }
}

function runJs(code: string, tail = 'return probe();'): unknown {
  return new Function('__shake', `${code}\n${tail}`)(shake);
}

function runPy(code: string, tail: string): unknown {
  const dir = mkdtempSync(join(tmpdir(), 'falcon-ffsampling-'));
  try {
    const file = join(dir, 'probe.py');
    writeFileSync(file, `${code}\n\n${tail}`, 'utf8');
    const stdout = execFileSync(pythonCommand, [file], { encoding: 'utf8', timeout: 300_000 });
    return JSON.parse(stdout.trim().split('\n').pop() as string);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const PY_FLOATS = 'import json\nprint(json.dumps([float(v) for v in probe()]))\n';
const PY_ERROR_NAME =
  'import json\ntry:\n    probe()\n    print(json.dumps("no-error"))\nexcept Exception as exc:\n    print(json.dumps(type(exc).__name__))\n';

function values(language: Language, code: string): number[] {
  if (language === 'javascript') {
    return runJs(code) as number[];
  }
  return runPy(code, PY_FLOATS) as number[];
}

/** n = 2 的合成树：ℓ 任意，两个叶子归一化到同一个 σ′。 */
function tree2(ell: readonly number[], leafGram: number): number[] {
  return [ell[0], ell[1], ell[2], ell[3], leafGram, leafGram];
}

/** n = 4 的合成树：根 ℓ 8 个实数 + 两个 m = 2 子树（各 4 + 2）。 */
function tree4(rootEll: readonly number[], childEll: readonly number[], leafGram: number): number[] {
  return [
    ...rootEll,
    ...childEll,
    leafGram,
    leafGram,
    ...childEll,
    leafGram,
    leafGram,
  ];
}

/** 朴素反 DFT：`1/n Σ ẑ_k ζ_k^{−j}`，ζ_k = exp(iπ(2k+1)/n)。 */
function inverseDft(spectrum: readonly number[]): number[] {
  const n = spectrum.length / 2;
  const out: number[] = [];
  for (let j = 0; j < n; j += 1) {
    let re = 0;
    for (let k = 0; k < n; k += 1) {
      const angle = (-Math.PI * (2 * k + 1) * j) / n;
      re += spectrum[2 * k] * Math.cos(angle) - spectrum[2 * k + 1] * Math.sin(angle);
    }
    out.push(re / n);
  }
  return out;
}

interface Closures {
  ffs: (tree: number[], t0: number[], t1: number[], sigma: number, stream: unknown) => number[];
  stream: (data: Uint8Array) => unknown;
  bytes: (n: number) => Uint8Array;
  split: (values: number[]) => number[];
  merge: (values: number[]) => number[];
  sampler: (mu: number, sigma: number, stream: unknown) => number;
}

function closures(): Closures {
  const code = program('javascript', {
    tree: tree2([0, 0, 0, 0], 1),
    t0: [0, 0, 0, 0],
    t1: [0, 0, 0, 0],
    sigma: 1.4,
  });
  return new Function(
    '__shake',
    `${code}\nreturn { ffs: falconFfSampling, stream: falconRandomStreamNew, bytes: __bytes,`
      + ' split: falconSplitFft, merge: falconMergeFft, sampler: falconSamplerZStream };',
  )(shake) as Closures;
}

describe('ffSampling 契约', () => {
  it('n=2：输出是整数多项式（z = a + b·x ⇒ FFT = [a, b, a, −b]）', () => {
    const input: Case = {
      tree: tree2([0.6, -0.3, 0.6, 0.3], 1),
      t0: [0.4, -1.2, 0.4, 1.2],
      t1: [-0.7, 0.9, -0.7, -0.9],
      sigma: 1.4,
    };
    const out = values('javascript', program('javascript', input));
    expect(out).toHaveLength(8);
    for (const half of [out.slice(0, 4), out.slice(4)]) {
      // FFT 域的两个共轭点上，整值多项式 `a + b·x` 满足 f(i) = a + bi、f(−i) = a − bi；
      // 实部相等、虚部相反。split/merge 的浮点运算会留下 ~1e-16 的噪声，按 1e-9 比。
      expect(Math.abs(half[0] - half[2])).toBeLessThan(1e-9);
      expect(Math.abs(half[1] + half[3])).toBeLessThan(1e-9);
      expect(Math.abs(half[0] - Math.round(half[0]))).toBeLessThan(1e-9);
      expect(Math.abs(half[1] - Math.round(half[1]))).toBeLessThan(1e-9);
    }
  });

  it('n=2 逐点对照（ℓ = 0）：等于测试侧独立重写的两步采样', () => {
    const sigma = 1.4;
    const ell = [0, 0, 0, 0];
    const t0 = [0.4, -1.2, 0.4, 1.2];
    const t1 = [-0.7, 0.9, -0.7, -0.9];
    const tree = tree2(ell, 1);
    const api = closures();
    const z = api.ffs(tree, t0, t1, sigma, api.stream(api.bytes(BYTES)));
    const reference = reference2(api, t0, t1, ell, sigma);
    expectClose(z, reference);
  });

  it('n=2 逐点对照（ℓ ≠ 0）：位移项 t′0 = t0 + (t1 − z1)⊙ℓ 接对了', () => {
    const sigma = 1.4;
    const ell = [0.6, -0.3, 0.6, 0.3];
    const t0 = [0.5, 0.25, -0.5, -0.25];
    const t1 = [-0.5, 0.75, 0.5, -0.75];
    const tree = tree2(ell, 1);
    const api = closures();
    const z = api.ffs(tree, t0, t1, sigma, api.stream(api.bytes(BYTES)));
    const reference = reference2(api, t0, t1, ell, sigma);
    expectClose(z, reference);
  });

  it('n=4：反变换回系数域是整数', () => {
    const tree = tree4([0.2, -0.1, 0.3, -0.2, 0.2, 0.1, 0.3, 0.2], [0.1, -0.05, 0.1, 0.05], 1);
    const input: Case = {
      tree,
      t0: [0.5, -0.25, 1.5, 0.75, -0.5, 0.25, 0.125, -1.25],
      t1: [-0.5, 0.25, 0.75, -1.5, 1.25, -0.125, 0.5, -0.75],
      sigma: 1.4,
    };
    const out = values('javascript', program('javascript', input));
    expect(out).toHaveLength(16);
    for (const half of [out.slice(0, 8), out.slice(8)]) {
      for (const coefficient of inverseDft(half)) {
        expect(Math.abs(coefficient - Math.round(coefficient))).toBeLessThan(1e-6);
      }
    }
  });

  it('跨语言：同一条流、同一组输入给出同一组 z（n=2 与 n=4）', () => {
    const cases: Case[] = [
      {
        tree: tree2([0.6, -0.3, 0.6, 0.3], 1),
        t0: [0.4, -1.2, 0.4, 1.2],
        t1: [-0.7, 0.9, -0.7, -0.9],
        sigma: 1.4,
      },
      {
        tree: tree4([0.2, -0.1, 0.3, -0.2, 0.2, 0.1, 0.3, 0.2], [0.1, -0.05, 0.1, 0.05], 1),
        t0: [0.5, -0.25, 1.5, 0.75, -0.5, 0.25, 0.125, -1.25],
        t1: [-0.5, 0.25, 0.75, -1.5, 1.25, -0.125, 0.5, -0.75],
        sigma: 1.4,
      },
    ];
    for (const input of cases) {
      const js = values('javascript', program('javascript', input));
      const py = values('python', program('python', input));
      expect(py.length).toBe(js.length);
      for (let i = 0; i < js.length; i += 1) {
        expect(Math.abs(py[i] - js[i]), `index ${i}`).toBeLessThan(1e-6);
      }
    }
  }, 180_000);

  it('参数校验：树长度不符 / t 长度不符 / σ 与树不匹配 都抛错', () => {
    const cases: Case[] = [
      { tree: [0, 0, 0, 0, 1], t0: [0, 0, 0, 0], t1: [0, 0, 0, 0], sigma: 1.4 },
      { tree: tree2([0, 0, 0, 0], 1), t0: [0, 0, 0, 0], t1: [0, 0], sigma: 1.4 },
      { tree: tree2([0, 0, 0, 0], 1), t0: [0, 0, 0, 0], t1: [0, 0, 0, 0], sigma: 100 },
    ];
    for (const input of cases) {
      for (const language of ['javascript', 'python'] as const) {
        const code = program(language, input);
        const name =
          language === 'javascript'
            ? (() => {
                try {
                  runJs(code);
                  return 'no-error';
                } catch (error) {
                  return (error as Error).constructor.name;
                }
              })()
            : (runPy(code, PY_ERROR_NAME) as string);
        expect(name, `${language} ${JSON.stringify(input)}`).not.toBe('no-error');
      }
    }
  }, 180_000);
});

/**
 * n = 2 的独立参考实现：严格按 Algorithm 11 的六步重写一遍，用同一条字节流。
 * 与生成代码共享 splitfft / mergefft / SamplerZ 三个闭包，但调用次序与数据流由本函数决定。
 */
function reference2(
  api: Closures,
  t0: number[],
  t1: number[],
  ell: number[],
  sigma: number,
): number[] {
  const stream = api.stream(api.bytes(BYTES));
  const mu = sigma; // 叶子 Gram = 1 ⇒ σ′ = σ/√1
  const halves = api.split(t1);
  const zRight = api.merge([
    api.sampler(halves[0], mu, stream),
    0,
    api.sampler(halves[2], mu, stream),
    0,
  ]);
  const shifted = t0.map((value, index) => value + (t1[index] - zRight[index]) * ell[index]);
  const halves2 = api.split(shifted);
  const zLeft = api.merge([
    api.sampler(halves2[0], mu, stream),
    0,
    api.sampler(halves2[2], mu, stream),
    0,
  ]);
  return [...zLeft, ...zRight];
}

function expectClose(actual: readonly number[], expected: readonly number[]): void {
  expect(actual.length).toBe(expected.length);
  for (let i = 0; i < expected.length; i += 1) {
    expect(Math.abs(actual[i] - expected[i]), `index ${i}`).toBeLessThan(1e-6);
  }
}
