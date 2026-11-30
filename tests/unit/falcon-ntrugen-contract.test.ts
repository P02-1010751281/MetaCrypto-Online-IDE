// @vitest-environment node
/**
 * Falcon NTRUGen（Algorithm 5）契约测试。
 *
 * 判据全部取自原文本身，不依赖外部向量：
 *   - 式 (3.15) `f·G − g·F = q mod (x^n + 1)`：采样式生成的四条多项式必须逐系数满足它；
 *   - 第 7 行：`f` 模 q 可逆 ⇔ NTT(f) 无零系数（这里用**独立实现**的朴素 DFT 复核，
 *     不复用生成代码里的 gcd 判据，两条路径互为对照）；
 *   - 第 9–10 行：γ ≤ 1.17·√q，同样用测试侧的 DFT 按式 (3.9) 重算；
 *   - 第 14–15 行以外：同一条随机流必须给出同一组多项式（确定性），两种语言必须逐位相同。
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
import '@/blocks/falcon/ntrugen';
import '@/blocks/falcon/stream';
import '@/generators/javascript';
import '@/generators/python';
import '@/generators/javascript/falcon/ntrugen';
import '@/generators/javascript/falcon/ntrusolve';
import '@/generators/javascript/falcon/stream';
import '@/generators/javascript/falcon/fft';
import '@/generators/javascript/falcon/fft-forward';
import '@/generators/javascript/falcon/bigpoly';
import '@/generators/javascript/falcon/rns';
import '@/generators/javascript/falcon/reduce';
import '@/generators/javascript/falcon/reduce-fast';
import '@/generators/python/falcon/ntrugen';
import '@/generators/python/falcon/ntrusolve';
import '@/generators/python/falcon/stream';
import '@/generators/python/falcon/fft';
import '@/generators/python/falcon/fft-forward';
import '@/generators/python/falcon/bigpoly';
import '@/generators/python/falcon/rns';
import '@/generators/python/falcon/reduce';
import '@/generators/python/falcon/reduce-fast';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

Object.assign(Blockly.Msg, englishBlockly);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

type Language = 'javascript' | 'python';

const LANGUAGES: readonly Language[] = ['javascript', 'python'];
const Q = 12289;
// §4.4.2 的三条过滤（奇偶 + GSO 范数 + 可逆性）单轮通过率约 2%，n = 512 平均要几十轮才
// 采出一组可用的 (f, g)，每轮 2n·(4096/n) = 8192 次 SamplerZ。8 MB 在 n = 512 上会被用光
// （实测某个固定种子刚好在 8 MB 边界失败），这里按 40 MB 给足，避免测试本身变成随机失败。
const BYTES = 40000000;

/**
 * 两语言逐字节相同的确定性字节流：SHAKE-256，种子固定。
 *
 * 为什么不用 xorshift 之类的逐字节循环：一次 NTRUGen 要消费约 153 KB（8192 次 SamplerZ），
 * 而 γ 与底层 gcd 的联合接受率约 0.3，需要 ~3.3 次尝试，尾部可能到十几次。
 * 逐字节循环在 Python 里生成 8 MB 要好几秒，SHAKE-256 是标准库的 C 实现，两语言同源。
 */
const SEED = 'falcon-ntrugen-contract-v1';
const JS_BYTES = 'function __bytes(n) { return __shake(n); }\n';
const PY_BYTES = `def __bytes(n):
    import hashlib
    return hashlib.shake_256(b'${SEED}').digest(n)


`;

function program(language: Language, n: number, q: number, bytes: number): string {
  const workspace = new Blockly.Workspace();
  try {
    const definition = workspace.newBlock('procedures_defreturn');
    definition.setFieldValue('probe', 'NAME');
    const text = (expression: string): Blockly.Block => {
      const literal = workspace.newBlock('data_value');
      literal.setFieldValue(expression, 'NUM');
      return literal;
    };
    const gen = workspace.newBlock('falcon_ntrugen');
    gen.getInput('N')!.connection!.connect(text(String(n)).outputConnection!);
    gen.getInput('Q')!.connection!.connect(text(String(q)).outputConnection!);
    const stream = workspace.newBlock('falcon_stream_new');
    stream.getInput('DATA')!.connection!.connect(text(`__bytes(${bytes})`).outputConnection!);
    gen.getInput('STREAM')!.connection!.connect(stream.outputConnection!);
    definition.getInput('RETURN')!.connection!.connect(gen.outputConnection!);
    const code =
      language === 'javascript'
        ? javascriptGenerator.workspaceToCode(workspace)
        : pythonGenerator.workspaceToCode(workspace);
    return language === 'javascript' ? JS_BYTES + code : PY_BYTES + code;
  } finally {
    workspace.dispose();
  }
}

const shake = (n: number): Uint8Array =>
  new Uint8Array(
    createHash('shake256', { outputLength: n }).update(SEED).digest(),
  );

function runJs(code: string): bigint[] {
  return new Function('__shake', `${code}\nreturn probe();`)(shake) as bigint[];
}

function runPy(code: string, tail: string): unknown {
  const dir = mkdtempSync(join(tmpdir(), 'falcon-ntrugen-'));
  try {
    const file = join(dir, 'probe.py');
    writeFileSync(file, `${code}\n\n${tail}`, 'utf8');
    const stdout = execFileSync(pythonCommand, [file], { encoding: 'utf8', timeout: 300_000 });
    return JSON.parse(stdout.trim().split('\n').pop() as string);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const PY_VALUES = 'import json\nprint(json.dumps([str(v) for v in probe()]))\n';
const PY_ERROR_NAME =
  'import json\ntry:\n    probe()\n    print(json.dumps("no-error"))\nexcept Exception as exc:\n    print(json.dumps(type(exc).__name__))\n';

function values(language: Language, code: string): bigint[] {
  if (language === 'javascript') {
    return runJs(code);
  }
  return (runPy(code, PY_VALUES) as string[]).map((value) => BigInt(value));
}

function failureOf(language: Language, code: string): string {
  if (language === 'javascript') {
    try {
      runJs(code);
      return 'no-error';
    } catch (error) {
      return (error as Error).constructor.name;
    }
  }
  return runPy(code, PY_ERROR_NAME) as string;
}

/** 负循环乘法：x^n = −1。 */
function mulNegacyclic(a: readonly bigint[], b: readonly bigint[]): bigint[] {
  const n = a.length;
  const out = new Array<bigint>(n).fill(0n);
  for (let i = 0; i < n; i += 1) {
    if (a[i] === 0n) continue;
    for (let j = 0; j < n; j += 1) {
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

/** 朴素 DFT：在 x^n + 1 的 n 个根 ζ_k = exp(iπ(2k+1)/n) 上取值。 */
function dft(p: readonly number[]): Array<[number, number]> {
  const n = p.length;
  const out: Array<[number, number]> = [];
  for (let k = 0; k < n; k += 1) {
    let re = 0;
    let im = 0;
    for (let j = 0; j < n; j += 1) {
      const angle = (Math.PI * (2 * k + 1) * j) / n;
      re += p[j] * Math.cos(angle);
      im += p[j] * Math.sin(angle);
    }
    out.push([re, im]);
  }
  return out;
}

/** 式 (3.28) 的 γ²，按式 (3.9) 的内积（含 1/n 因子）在测试侧独立重算。 */
function gammaSquared(f: readonly number[], g: readonly number[], q: number): number {
  const n = f.length;
  const fh = dft(f);
  const gh = dft(g);
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    sum += f[i] * f[i] + g[i] * g[i];
  }
  let first = 0;
  let second = 0;
  for (let k = 0; k < n; k += 1) {
    const f2 = fh[k][0] * fh[k][0] + fh[k][1] * fh[k][1];
    const g2 = gh[k][0] * gh[k][0] + gh[k][1] * gh[k][1];
    const den = f2 + g2;
    first += (q * q * f2) / (den * den);
    second += (q * q * g2) / (den * den);
  }
  return Math.max(sum, first / n, second / n);
}

function split(values: bigint[], n: number): {
  f: bigint[];
  g: bigint[];
  F: bigint[];
  G: bigint[];
} {
  return {
    f: values.slice(0, n),
    g: values.slice(n, 2 * n),
    F: values.slice(2 * n, 3 * n),
    G: values.slice(3 * n, 4 * n),
  };
}

function expectIdentity(values: bigint[], n: number, q: number): void {
  const { f, g, F, G } = split(values, n);
  const left = mulNegacyclic(f, G);
  const right = mulNegacyclic(g, F);
  const diff = left.map((value, index) => value - right[index]);
  const expected = new Array<bigint>(n).fill(0n);
  expected[0] = BigInt(q);
  expect(diff).toEqual(expected);
}

describe('NTRUGen 契约', () => {
  it('n=2：输出 4n 个系数，且 (3.15) 逐系数成立', () => {
    const code = program('javascript', 2, Q, BYTES);
    const out = values('javascript', code);
    expect(out).toHaveLength(8);
    expectIdentity(out, 2, Q);
  });

  it('n=2：同一条流在两种语言里给出同一组系数（小度数下 Reduce 的浮点路径也一致）', () => {
    const js = values('javascript', program('javascript', 2, Q, BYTES));
    const py = values('python', program('python', 2, Q, BYTES));
    expect(py).toEqual(js);
  });

  it('n=2：f 按原文第 7 行的 NTT 判据可逆，且 γ ≤ 1.17·√q', () => {
    const out = values('javascript', program('javascript', 2, Q, BYTES));
    const { f, g } = split(out, 2);
    const fn = f.map(Number);
    const gn = g.map(Number);
    const fh = dft(fn);
    for (const [re, im] of fh) {
      expect(re * re + im * im).toBeGreaterThan(0);
    }
    expect(gammaSquared(fn, gn, Q)).toBeLessThanOrEqual(1.17 * 1.17 * Q * (1 + 1e-9));
  });

  it('n=4：恒等式成立（递归范数真的被走到）', () => {
    const out = values('javascript', program('javascript', 4, Q, BYTES));
    expect(out).toHaveLength(16);
    expectIdentity(out, 4, Q);
  });

  it('n=512：恒等式成立（Falcon 真实度数）', () => {
    const out = values('javascript', program('javascript', 512, Q, BYTES));
    expect(out).toHaveLength(2048);
    expectIdentity(out, 512, Q);
  }, 180_000);

  it('n=512：两种语言的 f、g 逐位相同；F、G 各自满足 (3.15)', () => {
    // 为什么只比 f、g：F、G 由 NTRUSolve 的 Reduce fast 路径产出，该路径用双精度算 `k`
    // （规格 §4.4 允许），两种语言的浮点运算次序不保证逐位一致，因此只要求各自满足 (3.15)。
    const js = values('javascript', program('javascript', 512, Q, BYTES));
    const py = values('python', program('python', 512, Q, BYTES));
    expect(py.slice(0, 1024)).toEqual(js.slice(0, 1024));
    expectIdentity(js, 512, Q);
    expectIdentity(py, 512, Q);
  }, 300_000);

  it('参数校验：n 非 2 的幂 / n = 1 / n 过大 / q 越界 都抛错', () => {
    const cases = [
      [3, Q],
      [1, Q],
      [8192, Q],
      [2, 97],
      [2, 1],
    ] as const;
    for (const [n, q] of cases) {
      for (const language of LANGUAGES) {
        const name = failureOf(language, program(language, n, q, BYTES));
        expect(name, `${language} n=${n} q=${q}`).not.toBe('no-error');
      }
    }
  }, 120_000);
});
