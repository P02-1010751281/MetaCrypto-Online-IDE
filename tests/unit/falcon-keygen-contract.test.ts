// @vitest-environment node
/**
 * Falcon Keygen（Algorithm 4）契约测试。
 *
 * 判据全部取自原文本身，不依赖外部向量：
 *   - 第 1 行：`f·G − g·F = q`（式 3.15）——直接复用 NTRUGen 的判据，证明 Keygen 没有改坏材料；
 *   - 第 9 行：`h = g·f^{-1} mod q`，等价判据 `h·f ≡ g mod (x^n+1, q)`，用**测试侧独立**
 *     的朴素负循环乘法复核，不复用生成代码里的扩展欧几里得；
 *   - 第 2–4 行：`G00 = |ĝ|² + |f̂|²`、`G10 = Ĝ·conj(ĝ) + F̂·conj(f̂)`、`G11 = |Ĝ|² + |F̂|²`，
 *     用**测试侧独立**的朴素 DFT（ζ_k = exp(iπ(2k+1)/n)）重算，与生成代码的 mergefft 路径互为对照；
 *   - 第 5 行：Gram 输出喂给 `falcon_ffldl` 后，叶子是 Gram 对角元（正实数），
 *     且 `∏ 叶子（2n 个对角元）= det(G) = q²`——这条恒等式同时走过 FFT、Gram 与 LDL 三步。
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
import '@/blocks/falcon/keygen';
import '@/blocks/falcon/ldl';
import '@/blocks/falcon/stream';
import '@/generators/javascript';
import '@/generators/python';
import '@/generators/javascript/falcon/keygen';
import '@/generators/javascript/falcon/ldl';
import '@/generators/javascript/falcon/ntrugen';
import '@/generators/javascript/falcon/ntrusolve';
import '@/generators/javascript/falcon/stream';
import '@/generators/javascript/falcon/fft';
import '@/generators/javascript/falcon/fft-forward';
import '@/generators/javascript/falcon/bigpoly';
import '@/generators/javascript/falcon/rns';
import '@/generators/javascript/falcon/reduce';
import '@/generators/javascript/falcon/reduce-fast';
import '@/generators/python/falcon/keygen';
import '@/generators/python/falcon/ldl';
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

const Q = 12289;
const BYTES = 8000000;
const SEED = 'falcon-keygen-contract-v1';
const JS_BYTES = 'function __bytes(n) { return __shake(n); }\n';
const PY_BYTES = `def __bytes(n):
    import hashlib
    return hashlib.shake_256(b'${SEED}').digest(n)


`;

const shake = (n: number): Uint8Array =>
  new Uint8Array(createHash('shake256', { outputLength: n }).update(SEED).digest());

function emit(language: Language, workspace: Blockly.Workspace): string {
  const code =
    language === 'javascript'
      ? javascriptGenerator.workspaceToCode(workspace)
      : pythonGenerator.workspaceToCode(workspace);
  return language === 'javascript' ? JS_BYTES + code : PY_BYTES + code;
}

/** 在给定工作区里搭 `keygen(n, q, __bytes(BYTES))` 并接到 probe 的返回值。 */
function buildKeygen(workspace: Blockly.Workspace, n: number, q: number): Blockly.Block {
  const text = (expression: string): Blockly.Block => {
    const literal = workspace.newBlock('data_value');
    literal.setFieldValue(expression, 'NUM');
    return literal;
  };
  const gen = workspace.newBlock('falcon_keygen');
  gen.getInput('N')!.connection!.connect(text(String(n)).outputConnection!);
  gen.getInput('Q')!.connection!.connect(text(String(q)).outputConnection!);
  const stream = workspace.newBlock('falcon_stream_new');
  stream.getInput('DATA')!.connection!.connect(text(`__bytes(${BYTES})`).outputConnection!);
  gen.getInput('STREAM')!.connection!.connect(stream.outputConnection!);
  return gen;
}

function keygenProgram(language: Language, n: number, q: number): string {
  const workspace = new Blockly.Workspace();
  try {
    const definition = workspace.newBlock('procedures_defreturn');
    definition.setFieldValue('probe', 'NAME');
    definition.getInput('RETURN')!.connection!.connect(
      buildKeygen(workspace, n, q).outputConnection!,
    );
    return emit(language, workspace);
  } finally {
    workspace.dispose();
  }
}

/** keygen → gram，probe 返回 Gram 的 6n 个浮点值。 */
function gramProgram(language: Language, n: number): string {
  const workspace = new Blockly.Workspace();
  try {
    const definition = workspace.newBlock('procedures_defreturn');
    definition.setFieldValue('probe', 'NAME');
    const literal = workspace.newBlock('data_value');
    literal.setFieldValue(String(n), 'NUM');
    const gram = workspace.newBlock('falcon_gram');
    gram.getInput('SK')!.connection!.connect(buildKeygen(workspace, n, Q).outputConnection!);
    gram.getInput('N')!.connection!.connect(literal.outputConnection!);
    definition.getInput('RETURN')!.connection!.connect(gram.outputConnection!);
    return emit(language, workspace);
  } finally {
    workspace.dispose();
  }
}

function runJs(code: string): unknown {
  return new Function('__shake', `${code}\nreturn probe();`)(shake);
}

const PY_VALUES =
  'import json\nprint(json.dumps([str(v) for v in probe()]))\n';
const PY_FLOATS =
  'import json\nprint(json.dumps([float(v) for v in probe()]))\n';

function runPy(code: string, tail: string): unknown {
  const dir = mkdtempSync(join(tmpdir(), 'falcon-keygen-'));
  try {
    const file = join(dir, 'probe.py');
    writeFileSync(file, `${code}\n\n${tail}`, 'utf8');
    const stdout = execFileSync(pythonCommand, [file], { encoding: 'utf8', timeout: 600_000 });
    return JSON.parse(stdout.trim().split('\n').pop() as string);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function keygenValues(language: Language, n: number): bigint[] {
  const code = keygenProgram(language, n, Q);
  if (language === 'javascript') {
    return runJs(code) as bigint[];
  }
  return (runPy(code, PY_VALUES) as string[]).map((value) => BigInt(value));
}

function gramValues(language: Language, n: number): number[] {
  const code = gramProgram(language, n);
  if (language === 'javascript') {
    return runJs(code) as number[];
  }
  return runPy(code, PY_FLOATS) as number[];
}

/** 负循环乘法 (x^n+1)，不取模：用于 f·G − g·F = q 的精确比较。 */
function mulNegacyclicExact(a: readonly bigint[], b: readonly bigint[]): bigint[] {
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

/** 负循环乘法 mod (x^n+1, q)：测试侧独立实现。 */
function mulNegacyclicMod(
  a: readonly bigint[],
  b: readonly bigint[],
  q: bigint,
): bigint[] {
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
  return out.map((value) => ((value % q) + q) % q);
}

/** 朴素 DFT：ζ_k = exp(iπ(2k+1)/n)。 */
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

function split(values: bigint[], n: number) {
  return {
    f: values.slice(0, n),
    g: values.slice(n, 2 * n),
    F: values.slice(2 * n, 3 * n),
    G: values.slice(3 * n, 4 * n),
    h: values.slice(4 * n, 5 * n),
  };
}

/** 第 1 行：f·G − g·F = q。 */
function expectNtruIdentity(values: bigint[], n: number, q: number): void {
  const { f, g, F, G } = split(values, n);
  const left = mulNegacyclicExact(f, G);
  const right = mulNegacyclicExact(g, F);
  const diff = left.map((value, index) => value - right[index]);
  // 这里不取模，直接比较整数差：f·G − g·F 的每一项都等于 q。
  const expected = new Array<bigint>(n).fill(0n);
  expected[0] = BigInt(q);
  expect(diff).toEqual(expected);
}

describe('Keygen 契约', () => {
  it('n=2：输出 5n 个系数，(3.15) 成立，h 在 [0,q) 且 h·f ≡ g', () => {
    const out = keygenValues('javascript', 2);
    expect(out).toHaveLength(10);
    expectNtruIdentity(out, 2, Q);
    const { f, g, h } = split(out, 2);
    for (const value of h) {
      expect(value).toBeGreaterThanOrEqual(0n);
      expect(value).toBeLessThan(BigInt(Q));
    }
    expect(mulNegacyclicMod(h, f, BigInt(Q))).toEqual(
      mulNegacyclicMod(g, [1n, 0n], BigInt(Q)),
    );
  });

  it('n=2：两种语言逐位相同（h 是纯整数运算）', () => {
    const js = keygenValues('javascript', 2);
    const py = keygenValues('python', 2);
    expect(py).toEqual(js);
  });

  it('n=4：恒等式与 h·f ≡ g 成立（递归范数被走到）', () => {
    const out = keygenValues('javascript', 4);
    expect(out).toHaveLength(20);
    expectNtruIdentity(out, 4, Q);
    const { f, g, h } = split(out, 4);
    expect(mulNegacyclicMod(h, f, BigInt(Q))).toEqual(mulNegacyclicMod(g, [1n, 0n, 0n, 0n], BigInt(Q)));
  });

  it('n=512：恒等式与 h·f ≡ g 成立（Falcon 真实度数）', () => {
    const out = keygenValues('javascript', 512);
    expect(out).toHaveLength(2560);
    expectNtruIdentity(out, 512, Q);
    const { f, g, h } = split(out, 512);
    const one = new Array<bigint>(512).fill(0n);
    one[0] = 1n;
    expect(mulNegacyclicMod(h, f, BigInt(Q))).toEqual(mulNegacyclicMod(g, one, BigInt(Q)));
  }, 300_000);

  it('n=512：两种语言的 f、g、h 逐位相同；F、G 各自满足 (3.15)', () => {
    // F、G 走 NTRUSolve 的 Reduce fast 路径（双精度 k），只要求各自满足 (3.15)；
    // h 只依赖 f、g 的整数值，因此两种语言必须逐位相同。
    const js = keygenValues('javascript', 512);
    const py = keygenValues('python', 512);
    expect(py.slice(0, 1024)).toEqual(js.slice(0, 1024));
    expect(py.slice(2048, 2560)).toEqual(js.slice(2048, 2560));
    expectNtruIdentity(js, 512, Q);
    expectNtruIdentity(py, 512, Q);
  }, 600_000);

  it('参数校验：n=3 / n=1 / q 越界 都抛错', () => {
    for (const [n, q] of [
      [3, Q],
      [1, Q],
      [2, 97],
    ] as const) {
      expect(() => {
        const code = keygenProgram('javascript', n, q);
        runJs(code);
      }, `n=${n} q=${q}`).toThrow();
    }
  }, 120_000);
});

/**
 * 把 keygen → gram 的 6n 个浮点值按 [G00 | G10 | G11] 切给 `falcon_ffldl`，返回展平的 LDL 树。
 * 这里用字面量喂三个输入端，是因为仓库没有「按区间切数组」的块；切片规则已在 `falcon_gram`
 * 的契约里钉住，本测试只关心树的值。
 */
function ffldlTree(gram: readonly number[], n: number): number[] {
  const workspace = new Blockly.Workspace();
  try {
    const definition = workspace.newBlock('procedures_defreturn');
    definition.setFieldValue('probe', 'NAME');
    const literal = (values: readonly number[]): Blockly.Block => {
      const block = workspace.newBlock('data_value');
      block.setFieldValue(JSON.stringify(values), 'NUM');
      return block;
    };
    const tree = workspace.newBlock('falcon_ffldl');
    tree.getInput('G00')!.connection!.connect(literal(gram.slice(0, 2 * n)).outputConnection!);
    tree.getInput('G10')!.connection!.connect(literal(gram.slice(2 * n, 4 * n)).outputConnection!);
    tree.getInput('G11')!.connection!.connect(literal(gram.slice(4 * n, 6 * n)).outputConnection!);
    definition.getInput('RETURN')!.connection!.connect(tree.outputConnection!);
    const code = emit('javascript', workspace);
    return runJs(code) as number[];
  } finally {
    workspace.dispose();
  }
}

/** 按先序布局收集叶子：内部节点写 2m 个数，基例写 4 个数再写 D00、D11。 */
function collectLeaves(tree: readonly number[], m: number, cursor: number, out: number[]): number {
  if (m === 2) {
    out.push(tree[cursor + 4], tree[cursor + 5]);
    return cursor + 6;
  }
  let next = cursor + 2 * m;
  next = collectLeaves(tree, m / 2, next, out);
  return collectLeaves(tree, m / 2, next, out);
}

describe('Gram → ffLDL 整链（Algorithm 4 第 2–5 行）', () => {
  it('n=4 / n=8：叶子数 = n，且 ∏ 叶子 = q^n（det(G) = q^{2n}）', () => {
    for (const n of [4, 8]) {
      const gram = gramValues('javascript', n);
      const tree = ffldlTree(gram, n);
      expect(tree).toHaveLength(n * (2 * Math.log2(n) + 1));
      const leaves: number[] = [];
      const cursor = collectLeaves(tree, n, 0, leaves);
      expect(cursor).toBe(tree.length);
      expect(leaves).toHaveLength(n);
      for (const value of leaves) expect(value).toBeGreaterThan(0);

      // ∏ 叶子 = q^n ⇔ 几何均值 = q。用对数求和避免 n 大时上溢。
      const logSum = leaves.reduce((acc, value) => acc + Math.log(value), 0);
      expect(Math.exp(logSum / n)).toBeCloseTo(Q, 6);
    }
  });

  it('n=512：叶子几何均值仍为 q（Falcon 真实度数）', () => {
    const n = 512;
    const tree = ffldlTree(gramValues('javascript', n), n);
    expect(tree).toHaveLength(n * (2 * Math.log2(n) + 1));
    const leaves: number[] = [];
    expect(collectLeaves(tree, n, 0, leaves)).toBe(tree.length);
    const logSum = leaves.reduce((acc, value) => acc + Math.log(value), 0);
    expect(Math.exp(logSum / n)).toBeCloseTo(Q, 6);

    // 原文 Algorithm 11 第 2 行称 σ′ 恒在 [σmin, σmax]（归一化 σ′ = σ/√叶子）。这条曾长期不
    // 成立：`falcon_reduce` 的 fast 路径把浮点 k 截断取整（(F,G) 长约 2 倍），`falcon_ntrugen`
    // 又缺 §4.4.2 的奇偶过滤、γ 取成逐项 max 而不是 ∥B∥_GS。三处修好后，本块与参考实现在同一
    // 组 (f,g) 上逐系数相同，n=512 的 6 把自产密钥 0/512 越界。这里把结论钉成回归判据。
    const SIGMA = 165.736617183;
    const normalized = leaves.map((value) => SIGMA / Math.sqrt(value));
    const outside = normalized.filter((s) => s < 1.277833697 || s > 1.8205);
    expect(outside).toEqual([]);
  }, 300_000);
});

describe('Gram 契约（Algorithm 4 第 2–4 行）', () => {
  it('n=4：G00 / G10 / G11 与测试侧独立 DFT 一致', () => {
    const out = keygenValues('javascript', 4);
    const { f, g, F, G } = split(out, 4);
    const gram = gramValues('javascript', 4);
    expect(gram).toHaveLength(24);

    const fh = dft(f.map(Number));
    const gh = dft(g.map(Number));
    const Fh = dft(F.map(Number));
    const Gh = dft(G.map(Number));

    for (let k = 0; k < 4; k += 1) {
      const [fr, fi] = fh[k];
      const [gr, gi] = gh[k];
      const [Fr, Fi] = Fh[k];
      const [Gr, Gi] = Gh[k];
      const g00 = gr * gr + gi * gi + fr * fr + fi * fi;
      const g10r = Gr * gr + Gi * gi + Fr * fr + Fi * fi;
      const g10i = Gi * gr - Gr * gi + Fi * fr - Fr * fi;
      const g11 = Gr * Gr + Gi * Gi + Fr * Fr + Fi * Fi;

      const scale = Math.max(1, Math.abs(g00), Math.abs(g11));
      expect(Math.abs(gram[2 * k] - g00)).toBeLessThan(1e-9 * scale);
      expect(gram[2 * k + 1]).toBe(0);
      expect(Math.abs(gram[8 + 2 * k] - g10r)).toBeLessThan(1e-9 * scale);
      expect(Math.abs(gram[8 + 2 * k + 1] - g10i)).toBeLessThan(1e-9 * scale);
      expect(Math.abs(gram[16 + 2 * k] - g11)).toBeLessThan(1e-9 * scale);
      expect(gram[16 + 2 * k + 1]).toBe(0);
    }
  });

  it('n=4：两种语言的 Gram 一致（相对误差 1e-12）', () => {
    const js = gramValues('javascript', 4);
    const py = gramValues('python', 4);
    expect(py).toHaveLength(js.length);
    const scale = Math.max(...js.map((value) => Math.abs(value)));
    for (let i = 0; i < js.length; i += 1) {
      expect(Math.abs(py[i] - js[i]), `index ${i}`).toBeLessThan(1e-12 * Math.max(1, scale));
    }
  });

  it('sk 太短 / n 非 2 的幂 / 系数超过 2^53 都抛错', () => {
    const build = (skExpression: string, n: string): string => {
      const workspace = new Blockly.Workspace();
      try {
        const definition = workspace.newBlock('procedures_defreturn');
        definition.setFieldValue('probe', 'NAME');
        const sk = workspace.newBlock('data_value');
        sk.setFieldValue(skExpression, 'NUM');
        const literal = workspace.newBlock('data_value');
        literal.setFieldValue(n, 'NUM');
        const gram = workspace.newBlock('falcon_gram');
        gram.getInput('SK')!.connection!.connect(sk.outputConnection!);
        gram.getInput('N')!.connection!.connect(literal.outputConnection!);
        definition.getInput('RETURN')!.connection!.connect(gram.outputConnection!);
        return emit('javascript', workspace);
      } finally {
        workspace.dispose();
      }
    };
    expect(() => runJs(build('[1,2,3]', '4'))).toThrow();
    expect(() => runJs(build('[1,2,3,4,5,6,7,8]', '3'))).toThrow();
    expect(() =>
      runJs(build('[9007199254740993,0,0,0,0,0,0,0]', '2')),
    ).toThrow();
  });
});
