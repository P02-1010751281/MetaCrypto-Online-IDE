// @vitest-environment jsdom
/**
 * Falcon LDL⋆ / ﬀLDL⋆ 块契约（Falcon Specification v1.2 §3.8.3，Algorithm 8 / 9）。
 *
 * 证据分五层，每层给不同的判据：
 *   1. **块签名**：三个输入与输出都是 `FftPoly`；两个生成器都注册了入口。
 *   2. **代数恒等式**：用生成器自己的输出重建 `G = L·D·L⋆`，逐点比 `G00`、`G10`、`G01`、`G11`。
 *      这条最强：它不依赖任何参考实现，只要分解写错就必然破裂。
 *   3. **独立参考实现**：`REFERENCE_SCRIPT` 只用 Python 标准库 `complex`/`cmath`
 *      照原文公式重算 `L10`、`D00`、`D11` 与整棵树，与被测生成器互为对照。
 *      参考实现用 `cmath.exp` 求根、生成器用半角递推，两条路径不同才有意义。
 *   4. **结构与正定性**：展平长度 = `n·(2·log₂n+1)`、叶子数 = `n`、`D` 实部为正；`LDL⋆` 长度 `6n`。
 *   5. **跨语言**：同一工作区生成的 JS 与 Python 逐位相等（按 IEEE-754 位模式比较，
 *      不是近似相等）。
 *
 * ## 为什么「虚部为 0」不写成 `=== 0`
 *
 * 实测 `D00`/`D11` 的虚部在 n ≤ 1024 的每一层都恰好是 0，但这是浮点运算的结果而非
 * 可依赖的恒等式（换平台或换运算次序会变成 ~1e-17）。断言写成 `|im| ≤ 1e-12 · scale`：
 * 实现真写错（例如漏掉共轭，虚部会跳到 O(1)）时变红，又不会被舍入差异误伤。
 *
 * ## 为什么输入必须由多项式 FFT 构造
 *
 * 原文 `Require` 要求 `G` 是 full-rank self-adjoint Gram matrix，四个分量都是**多项式**
 * 的 FFT 取值；随手填复数会让下一层不再自伴、`ﬀLDL⋆` 在基例抛错（实测）。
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
import '@/blocks/falcon/ldl';
import '@/generators/javascript';
import '@/generators/python';
import '@/generators/javascript/falcon/ldl';
import '@/generators/python/falcon/ldl';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

Object.assign(Blockly.Msg, englishBlockly);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

type Triple = { g00: number[]; g10: number[]; g11: number[] };

/**
 * 由 `B = [[g, −f], [G, −F]]`（Falcon keygen 的实际形状）算 `G = B̂·B̂⋆`。
 *
 * 为什么必须这样构造，而不是每个 FFT 点各取随机复数：原文要求输入是**多项式**矩阵的
 * FFT，即每个分量都是某个实系数多项式在根上的取值。随手取的复数不满足这一约束，
 * `D00`/`D11` 到下一层就不再自伴，`ﬀLDL⋆` 会在基例上炸掉（实测会抛
 * 「base-node diagonal values differ」）。用四个实系数多项式取 FFT 再组合，
 * 才保证每层都自伴、`D` 全为正，与 `ﬀLDL⋆` 的 `Require` 一致。
 *
 * ζ 用与实现相同的半角根表：这里只负责造输入，不参与被测运算；
 * 与实现共享根约定是刻意的，否则自伴性会被两套根定义的差异破坏。
 */
function makeGram(n: number, seed: number): Triple {
  let s = seed >>> 0;
  const rnd = (): number => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s % 17) - 8;
  };
  const table = rootTable(n);
  const polys = Array.from({ length: 4 }, () => Array.from({ length: n }, rnd));
  const [fh, gh, Fh, Gh] = polys.map((p) => fftValues(p, table));
  const g00: number[] = [];
  const g10: number[] = [];
  const g11: number[] = [];
  for (let k = 0; k < n; k += 1) {
    const mag = (z: Cx) => z[0] * z[0] + z[1] * z[1];
    g00.push(mag(gh[k]) + mag(fh[k]), 0);
    g11.push(mag(Gh[k]) + mag(Fh[k]), 0);
    // G01 = g·conj(G) + f·conj(F)（B 的第一行是 (g, −f)），G10 = conj(G01)。
    const g1 = cxMul(gh[k], cxConj(Gh[k]));
    const g2 = cxMul(fh[k], cxConj(Fh[k]));
    g10.push(g1[0] + g2[0], -(g1[1] + g2[1]));
  }
  return { g00, g10, g11 };
}

/** 半角递推 + Newton 的根表，与生成器同一约定（只用于造输入）。 */
function rootTable(m: number): number[] {
  let t = [0, 1, 0, -1];
  let cur = 2;
  while (cur < m) {
    const next = new Array<number>(4 * cur);
    for (let j = 0; j < cur; j += 1) {
      const a = t[2 * j];
      const b = t[2 * j + 1];
      const r = Math.sqrt(a * a + b * b);
      const y = Math.sqrt(Math.max(0, (r - a) / 2));
      const x = y === 0 ? Math.sqrt(Math.max(0, (r + a) / 2)) : b / (2 * y);
      next[2 * j] = x;
      next[2 * j + 1] = y;
      next[2 * (j + cur)] = -x;
      next[2 * (j + cur) + 1] = -y;
    }
    t = next;
    cur *= 2;
  }
  return t;
}

/** `f(ζ_k) = Σ_j c_j ζ_k^j`。 */
function fftValues(coeffs: number[], table: number[]): Cx[] {
  const n = coeffs.length;
  const out: Cx[] = [];
  for (let k = 0; k < n; k += 1) {
    const zr = table[2 * k];
    const zi = table[2 * k + 1];
    let re = 0;
    let im = 0;
    let pr = 1;
    let pi = 0;
    for (let j = 0; j < n; j += 1) {
      re += coeffs[j] * pr;
      im += coeffs[j] * pi;
      const nr = pr * zr - pi * zi;
      const ni = pr * zi + pi * zr;
      pr = nr;
      pi = ni;
    }
    out.push([re, im]);
  }
  return out;
}

function value(workspace: Blockly.Workspace, expression: string): Blockly.Block {
  const block = workspace.newBlock('data_value');
  block.setFieldValue(expression, 'NUM');
  return block;
}

/** 浮点字面量：`NaN`/`±Infinity` 在 Python 里不是合法字面量，须写成 `float(...)`。 */
function literal(language: 'javascript' | 'python', flat: number[]): string {
  const values = flat.map((x) => {
    if (Number.isNaN(x)) return language === 'javascript' ? 'NaN' : 'float("nan")';
    if (x === Infinity) return language === 'javascript' ? 'Infinity' : 'float("inf")';
    if (x === -Infinity) return language === 'javascript' ? '-Infinity' : 'float("-inf")';
    return String(x);
  });
  return `[${values.join(',')}]`;
}

function tripleProgram(
  language: 'javascript' | 'python',
  blockType: 'falcon_ldl' | 'falcon_ffldl',
  gram: Triple,
): string {
  const workspace = new Blockly.Workspace();
  try {
    const definition = workspace.newBlock('procedures_defreturn');
    definition.setFieldValue('probe', 'NAME');
    const block = workspace.newBlock(blockType);
    const put = (name: string, flat: number[]) => {
      block.getInput(name)!.connection!.connect(
        value(workspace, literal(language, flat)).outputConnection!,
      );
    };
    put('G00', gram.g00);
    put('G10', gram.g10);
    put('G11', gram.g11);
    definition.getInput('RETURN')!.connection!.connect(block.outputConnection!);
    return language === 'javascript'
      ? javascriptGenerator.workspaceToCode(workspace)
      : pythonGenerator.workspaceToCode(workspace);
  } finally {
    workspace.dispose();
  }
}

function runJs(program: string): number[] {
  return new Function(`${program}\nreturn probe();`)() as number[];
}

function runPy(program: string, source?: string): number[] {
  const dir = mkdtempSync(join(tmpdir(), 'falcon-ldl-'));
  try {
    const file = join(dir, 'probe.py');
    const tail = source ?? 'import json\nprint(json.dumps(probe()))\n';
    writeFileSync(file, `${program}\n\n${tail}`, 'utf8');
    return JSON.parse(execFileSync(pythonCommand, [file], { encoding: 'utf8' }).trim());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** 逐位比较：把 double 按 IEEE-754 小端字节串比，`-0` 与 `0` 因此不等。 */
function bitMismatches(a: number[], b: number[]): number {
  if (a.length !== b.length) return Math.max(a.length, b.length);
  const buf = new ArrayBuffer(8);
  const view = new DataView(buf);
  let bad = 0;
  for (let i = 0; i < a.length; i += 1) {
    view.setFloat64(0, a[i]);
    const x = view.getBigUint64(0);
    view.setFloat64(0, b[i]);
    if (x !== view.getBigUint64(0)) bad += 1;
  }
  return bad;
}

type Cx = [number, number];
const cxMul = (x: Cx, y: Cx): Cx => [x[0] * y[0] - x[1] * y[1], x[0] * y[1] + x[1] * y[0]];
const cxAdd = (x: Cx, y: Cx): Cx => [x[0] + y[0], x[1] + y[1]];
const cxSub = (x: Cx, y: Cx): Cx => [x[0] - y[0], x[1] - y[1]];
const cxConj = (x: Cx): Cx => [x[0], -x[1]];
const magnitude = (x: Cx): number => Math.sqrt(x[0] * x[0] + x[1] * x[1]);

/** 扁平 `[re, im, …]` → `[re, im]` 数组对。 */
function pairs(flat: number[]): Cx[] {
  const out: Cx[] = [];
  for (let i = 0; i < flat.length; i += 2) out.push([flat[i], flat[i + 1]]);
  return out;
}

/**
 * 递归解析 ﬀLDL⋆ 的展平数组：返回节点数、叶子数、下一段起点。
 * 节点布局见 `src/blocks/falcon/ldl.ts`：每个节点先写该节点的 L10（2m 个数），
 * 基例 m = 2 再多写 D00、D11 各一个实数；内部节点随后接左、右子树。
 */
function parseTree(
  flat: number[],
  m: number,
  at = 0,
): { at: number; leaves: number; nodes: number } {
  let cursor = at + 2 * m;
  if (m === 2) {
    return { at: cursor + 2, leaves: 2, nodes: 1 };
  }
  const left = parseTree(flat, m / 2, cursor);
  cursor = left.at;
  const right = parseTree(flat, m / 2, cursor);
  return {
    at: right.at,
    leaves: left.leaves + right.leaves,
    nodes: 1 + left.nodes + right.nodes,
  };
}

describe('falcon_ldl / falcon_ffldl 块契约', () => {
  it('块签名：三路 FftPoly 输入、FftPoly 输出，双语言生成器都有入口', () => {
    const workspace = new Blockly.Workspace();
    try {
      for (const type of ['falcon_ldl', 'falcon_ffldl']) {
        const block = workspace.newBlock(type);
        for (const port of ['G00', 'G10', 'G11']) {
          expect(block.getInput(port)!.connection!.getCheck(), `${type}.${port}`).toEqual([
            'FftPoly',
          ]);
        }
        expect(block.outputConnection!.getCheck(), type).toEqual(['FftPoly']);
      }
    } finally {
      workspace.dispose();
    }
    for (const type of ['falcon_ldl', 'falcon_ffldl']) {
      expect(typeof javascriptGenerator.forBlock[type], `js ${type}`).toBe('function');
      expect(typeof pythonGenerator.forBlock[type], `py ${type}`).toBe('function');
    }
  });

  it('LDL 恒等式 G = L·D·L⋆：五种规模逐点成立（JS 与 Python 各一遍）', () => {
    for (const n of [2, 4, 8, 16, 64]) {
      const gram = makeGram(n, 7000 + n);
      for (const language of ['javascript', 'python'] as const) {
        const flat = language === 'javascript'
          ? runJs(tripleProgram(language, 'falcon_ldl', gram))
          : runPy(tripleProgram(language, 'falcon_ldl', gram));
        expect(flat, `${language} n=${n} length`).toHaveLength(6 * n);
        const l10 = pairs(flat.slice(0, 2 * n));
        const d00 = pairs(flat.slice(2 * n, 4 * n));
        const d11 = pairs(flat.slice(4 * n, 6 * n));
        const g00 = pairs(gram.g00);
        const g10 = pairs(gram.g10);
        const g11 = pairs(gram.g11);
        let worst = 0;
        let scale = 0;
        for (let k = 0; k < n; k += 1) {
          const scaleK = Math.max(1e-30, magnitude(g00[k]), magnitude(g11[k]));
          // (0,0): L·D·L⋆ 的 D00 必须原样回到 G00
          const e00 = magnitude(cxSub(d00[k], g00[k]));
          // (1,0): L10·D00 必须回到 G10
          const e10 = magnitude(cxSub(cxMul(l10[k], d00[k]), g10[k]));
          // (0,1): D00·L10⋆ 必须回到 G01 = conj(G10)，这条抓「漏共轭」
          const e01 = magnitude(cxSub(cxMul(cxConj(l10[k]), d00[k]), cxConj(g10[k])));
          // (1,1): L10·D00·L10⋆ + D11 必须回到 G11，这条抓「少减一项」
          const e11 = magnitude(
            cxSub(cxAdd(cxMul(cxMul(l10[k], d00[k]), cxConj(l10[k])), d11[k]), g11[k]),
          );
          worst = Math.max(worst, e00, e10, e01, e11);
          scale = Math.max(scale, scaleK);
        }
        expect(worst / scale, `${language} n=${n} identity residual`).toBeLessThan(1e-13);
      }
    }
  });

  it('独立参考实现：L10/D00/D11 与只用 complex 的原文直译逐点一致', () => {
    for (const n of [2, 4, 8, 16]) {
      const gram = makeGram(n, 4100 + n);
      const flat = runJs(tripleProgram('javascript', 'falcon_ldl', gram));
      const call = `reference(${JSON.stringify(gram)})`;
      const expected = runPy('', `import json\n${REFERENCE_SCRIPT}\nprint(json.dumps(${call}))\n`);
      let worst = 0;
      for (let i = 0; i < expected.length; i += 1) {
        worst = Math.max(worst, Math.abs(expected[i] - flat[i]));
      }
      const scale = Math.max(...flat.map(Math.abs));
      expect(worst / scale, `n=${n} vs reference`).toBeLessThan(1e-12);
    }
  });

  it('正定性：D00/D11 虚部可忽略且实部为正（报告实测最大虚部与最小实部）', () => {
    const observed: string[] = [];
    for (const n of [2, 8, 64, 512]) {
      const gram = makeGram(n, 9100 + n);
      const flat = runJs(tripleProgram('javascript', 'falcon_ldl', gram));
      const d00 = pairs(flat.slice(2 * n, 4 * n));
      const d11 = pairs(flat.slice(4 * n, 6 * n));
      const diagonal = [...d00, ...d11];
      const scale = Math.max(...diagonal.map(magnitude));
      const maxImag = Math.max(...diagonal.map((z) => Math.abs(z[1])));
      const minReal = Math.min(...diagonal.map((z) => z[0]));
      observed.push(`n=${n}: max|Im(D)|=${maxImag.toExponential(2)} min Re(D)=${minReal.toExponential(6)}`);
      // 虚部留容差而不是断言 === 0：见文件头「为什么虚部不写成 === 0」。
      expect(maxImag, `n=${n} max |Im(D)|`).toBeLessThanOrEqual(1e-12 * scale);
      expect(minReal, `n=${n} min Re(D) must be positive`).toBeGreaterThan(0);
    }
    expect(observed, observed.join('; ')).toHaveLength(4);
  });

  it('ﬀLDL⋆ 结构：长度 = n(2log₂n+1)、叶子数 = n、节点数 = n−1、D 为正', () => {
    for (const n of [2, 4, 8, 16, 64, 256]) {
      const gram = makeGram(n, 3300 + n);
      const flat = runJs(tripleProgram('javascript', 'falcon_ffldl', gram));
      const lg = Math.log2(n);
      expect(Number.isInteger(lg), `n=${n} power of two`).toBe(true);
      expect(flat, `n=${n} length`).toHaveLength(n * (2 * lg + 1));
      const shape = parseTree(flat, n);
      expect(shape.at, `n=${n} consumed exactly`).toBe(flat.length);
      expect(shape.leaves, `n=${n} leaves`).toBe(n);
      // 树节点数 = 1 + 2 + … + n/2 = n − 1（n = 2 时根即基例，也是 n − 1 = 1）。
      // 原文 T.leftchild ← D00、T.rightchild ← D11 里的两个叶子是**数值**不是节点，
      // 所以叶子数（n）与节点数（n − 1）不相等，不要混。
      expect(shape.nodes, `n=${n} node count`).toBe(n - 1);
      // 叶子是每个基例节点最后写的两个实数，必须为正
      const leaves: number[] = [];
      const collect = (m: number, at: number): number => {
        const cursor = at + 2 * m;
        if (m === 2) {
          leaves.push(flat[cursor], flat[cursor + 1]);
          return cursor + 2;
        }
        return collect(m / 2, collect(m / 2, cursor));
      };
      expect(collect(n, 0), `n=${n} cursor`).toBe(flat.length);
      expect(leaves, `n=${n} leaf count`).toHaveLength(n);
      expect(Math.min(...leaves), `n=${n} min leaf`).toBeGreaterThan(0);
    }
  });

  it('ﬀLDL⋆ 与独立参考树逐点一致（参考实现用 cmath.exp 求根，路径不同）', () => {
    for (const n of [2, 4, 8, 16]) {
      const gram = makeGram(n, 5500 + n);
      const flat = runJs(tripleProgram('javascript', 'falcon_ffldl', gram));
      const call = `reference_tree(${JSON.stringify(gram)})`;
      const expected = runPy('', `import json\n${REFERENCE_SCRIPT}\nprint(json.dumps(${call}))\n`);
      expect(expected, `n=${n} reference length`).toHaveLength(flat.length);
      const worst = Math.max(...expected.map((v, i) => Math.abs(v - flat[i])));
      const scale = Math.max(...flat.map(Math.abs));
      expect(worst / scale, `n=${n} tree vs reference`).toBeLessThan(1e-12);
    }
  });

  it('跨语言逐位相等：LDL 与 ﬀLDL⋆ 在 n = 2…512 上 0 处位差', () => {
    const report: string[] = [];
    for (const n of [2, 4, 8, 16, 64, 256, 512]) {
      const gram = makeGram(n, 8800 + n);
      for (const blockType of ['falcon_ldl', 'falcon_ffldl'] as const) {
        const js = runJs(tripleProgram('javascript', blockType, gram));
        const py = runPy(tripleProgram('python', blockType, gram));
        const bad = bitMismatches(js, py);
        report.push(`${blockType} n=${n}: ${bad} bit-mismatch`);
        expect(bad, `${blockType} n=${n} cross-language bit mismatch`).toBe(0);
      }
    }
    expect(report).toHaveLength(14);
  });

  it('非法输入：长度不一致、非 2 的幂、NaN/Infinity、G00 有 0 时两侧都抛错', () => {
    const base = makeGram(8, 1234);
    const cases: Array<{ name: string; gram: Triple; js: string; py: string }> = [
      { name: 'length mismatch', gram: { ...base, g10: base.g10.slice(0, 8) }, js: 'RangeError', py: 'ValueError' },
      { name: 'degree not a power of two', gram: { ...base, g00: base.g00.slice(0, 6), g10: base.g10.slice(0, 6), g11: base.g11.slice(0, 6) }, js: 'RangeError', py: 'ValueError' },
      { name: 'NaN element', gram: { ...base, g00: [NaN, ...base.g00.slice(1)] }, js: 'RangeError', py: 'ValueError' },
      { name: 'Infinity element', gram: { ...base, g11: [Infinity, ...base.g11.slice(1)] }, js: 'RangeError', py: 'ValueError' },
      { name: 'G00 zero at a point', gram: { ...base, g00: [0, 0, ...base.g00.slice(2)] }, js: 'RangeError', py: 'ValueError' },
    ];
    const caught: string[] = [];
    for (const testCase of cases) {
      for (const blockType of ['falcon_ldl', 'falcon_ffldl'] as const) {
        const program = tripleProgram('javascript', blockType, testCase.gram);
        let name = 'no-error';
        try {
          runJs(program);
        } catch (error) {
          name = (error as Error).constructor.name;
        }
        expect(name, `${testCase.name} JS ${blockType}`).toBe(testCase.js);
        caught.push(`${testCase.name}/${blockType}=${name}`);

        const python = tripleProgram('python', blockType, testCase.gram);
        const outcome = runPy(python, PY_ERROR_NAME);
        expect(outcome as unknown as string, `${testCase.name} PY ${blockType}`).toBe(testCase.py);
      }
    }
    expect(caught).toHaveLength(10);
  });

  it('确定性：同一输入两次调用逐位相同', () => {
    const gram = makeGram(16, 6060);
    for (const blockType of ['falcon_ldl', 'falcon_ffldl'] as const) {
      const program = tripleProgram('javascript', blockType, gram);
      expect(bitMismatches(runJs(program), runJs(program)), blockType).toBe(0);
    }
  });
});

/**
 * 独立的原文直译参考实现：只用 `complex` 与 `cmath`，不经过本仓库任何生成器。
 * 与生成器的差别是刻意的——这里用 `cmath.exp` 直接求根，生成器用半角递推，
 * 两条独立的数值路径在 1e-12 内一致才算证据。
 */
/** Python 侧探针：只把异常类名打出来，避免 stderr 噪声混进 JSON。 */
const PY_ERROR_NAME =
  'import json\ntry:\n    probe()\n    print(json.dumps("no-error"))\nexcept Exception as exc:\n    print(json.dumps(type(exc).__name__))\n';

const REFERENCE_SCRIPT = `
import cmath, math

def roots(m):
    return [cmath.exp(1j * math.pi * (2 * k + 1) / m) for k in range(m)]

def fft_values(coeffs):
    n = len(coeffs)
    z = roots(n)
    return [sum(complex(coeffs[j]) * (z[k] ** j) for j in range(n)) for k in range(n)]

def splitfft(v):
    m = len(v)
    h = m // 2
    z = roots(m)
    f0 = [(v[k] + v[k + h]) / 2 for k in range(h)]
    f1 = [(v[k] - v[k + h]) / (2 * z[k]) for k in range(h)]
    return f0, f1

def ldl_pointwise(g00, g10, g11):
    n = len(g00)
    l10 = [g10[k] / g00[k] for k in range(n)]
    d11 = [g11[k] - l10[k] * l10[k].conjugate() * g00[k] for k in range(n)]
    return l10, list(g00), d11

def unpack(gram):
    def grab(key):
        flat = gram[key]
        return [complex(flat[2 * k], flat[2 * k + 1]) for k in range(len(flat) // 2)]
    return grab('g00'), grab('g10'), grab('g11')

def reference(gram):
    l10, d00, d11 = ldl_pointwise(*unpack(gram))
    out = []
    for v in l10: out.extend([v.real, v.imag])
    for v in d00: out.extend([v.real, v.imag])
    for v in d11: out.extend([v.real, v.imag])
    return out

def reference_tree(gram):
    out = []
    def walk(a, b, c, m):
        l10, d00, d11 = ldl_pointwise(a, b, c)
        for v in l10: out.extend([v.real, v.imag])
        if m == 2:
            out.extend([d00[0].real, d11[0].real])
            return
        f0, f1 = splitfft(d00)
        walk(f0, [v.conjugate() for v in f1], f0, m // 2)
        f0, f1 = splitfft(d11)
        walk(f0, [v.conjugate() for v in f1], f0, m // 2)
    walk(*unpack(gram), len(gram['g00']) // 2)
    return out
`;
