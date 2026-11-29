// @vitest-environment jsdom
/**
 * Falcon fft / invfft 块契约（Falcon Specification v1.2 §3.5 式 (3.18)/(3.19)；
 * 递归路径 §3.6 Algorithm 1/2；取整 §3.8.2 Algorithm 7）。
 *
 * 判据分六层，各层给不同证据：
 *
 *   1. **块签名**：端口名与连接类型、输出类型；两个生成器都注册了入口；生成代码里
 *      确实调用既有的 `falconMergeFft` / `falconSplitFft`（「必须用递归 mergefft /
 *      splitfft 构造」这条规格的可观察形式——若改成直接 DFT 求和，这一条先红）。
 *   2. **与既有 splitfft 一致**：`splitfft(fft(a))` 的前半段 = `fft(a 的偶系数)`、
 *      后半段 = `fft(a 的奇系数)`，两侧都在 ε·scale 量级内（本机实测最坏 1.45ε·scale，
 *      断言上界 8ε·scale）。
 *      这条同时验证三件事：ζ 次序与既有 mergefft 一致、长度约定 2n 正确、两个块的
 *      输出真的能直接接进同族块。
 *   3. **往返**：`invfft(fft(a))` 对**整数**向量精确等于 a（取整把 ~1e-14 的浮点噪声
 *      吸掉，.5 边界距离 0.5，实测 n ≤ 512 全部精确）；并且检查长度关系
 *      `len(fft(a)) == 2·len(a)`、`len(invfft(v)) == len(v)/2`，别与 splitfft 的
 *      「L → L」混淆。
 *   4. **与独立参考对拍**：参考实现在测试内嵌的 Python 里按 (3.18)/(3.19) **直接求和**，
 *      每一项用 `cmath.exp` 单独算 `a_i·exp(i·i(2k+1)π/n)`——与生成器的递归合并是两条
 *      不同的数值路径。上界取 `8·n·ε·Σ|a_i|`：参考实现自己按 n 项累加，误差随 n 线性增长
 *      （生成器的递归只随 log₂n 增长），所以这个上界是「参考侧误差」的界，不是放宽。
 *      本机实测最坏 5.6e-13（n=64 随机整数，同一条目的上界 1.8e-11）。
 *   5. **非法输入**：长度不是 2 的幂、含 NaN/±Infinity、非数值、空数组，两侧抛错；
 *      并给出正例（长度 1、2 合法），证明拒绝没有误伤合法边界。
 *   6. **跨语言**：同一工作区分别生成 JS 与 Python 后执行，逐元素比较。
 *
 *      ⚠ 第 2、6 层判的是**数值等价（≤ 8ε·scale）而不是逐位相等**，与
 *      `tests/unit/falcon-fft-contract.test.ts` 同口径：两侧按同一约定算角度
 *      （`(2k+1)*Math.PI/n` / `(2k+1)*math.pi/n`）再取各自 libm 的 `cos/sin`，
 *      部分角度上两份 libm 差 1 ulp（约 1.11e-16），经一次乘加放大到结果上。
 *      要做到逐位相等只能两侧共用一份手写三角核，那会把「同一公式、同一运算次序」
 *      换成「同一份实现」，经裁决不采用。后来者不要把它当 bug「修」成 `===`。
 *      本机实测：`fft` 跨语言最坏 0.86ε·scale（n=512），断言上界 8ε·scale。
 *      invFFT 的输出是整数，跨语言断言相等（若某值恰在 .5 边界上会翻转，但整数系数
 *      向量距边界 0.5，实测无翻转）。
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
import '@/blocks/falcon/fft';
import '@/blocks/falcon/fft-forward';
import '@/generators/javascript';
import '@/generators/javascript/falcon/fft';
import '@/generators/javascript/falcon/fft-forward';
import '@/generators/python';
import '@/generators/python/falcon/fft';
import '@/generators/python/falcon/fft-forward';
import { FALCON_FFT_FORWARD_BLOCK_TYPES } from '@/blocks/falcon/fft-forward';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

Object.assign(Blockly.Msg, englishBlockly);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON ||
  (process.platform === 'win32' ? 'python' : 'python3');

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
  block
    .getInput(name)!
    .connection!.connect(value(workspace, expression).outputConnection!);
}

/** 把块挂进 `probe()` 的返回口并生成目标语言代码。 */
function generate(
  language: 'javascript' | 'python',
  build: (workspace: Blockly.Workspace) => Blockly.Block,
): string {
  const workspace = new Blockly.Workspace();
  try {
    const definition = workspace.newBlock('procedures_defreturn');
    definition.setFieldValue('probe', 'NAME');
    const call = build(workspace);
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

const PY_JSON_TAIL =
  'import json\n_v = probe()\nprint(json.dumps(list(_v) if isinstance(_v, (bytes, bytearray, tuple)) else _v))\n';

/** Python 侧落临时文件执行：`python3 -c` 会被引号与换行破坏。 */
function runPy(program: string, tail = PY_JSON_TAIL): unknown {
  const dir = mkdtempSync(join(tmpdir(), 'falcon-fft-forward-'));
  try {
    const file = join(dir, 'probe.py');
    writeFileSync(file, `${program}\n\n${tail}`, 'utf8');
    const stdout = execFileSync(pythonCommand, [file], { encoding: 'utf8' });
    return JSON.parse(stdout.trim());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** 在 Python 侧执行并报告异常类名；不抛错时返回 `"no-error"`。 */
function pythonErrorKind(program: string): string {
  const tail = [
    'import json, sys',
    'try:',
    '    probe()',
    '    print(json.dumps("no-error"))',
    'except (ValueError, TypeError):',
    '    print(json.dumps(type(sys.exc_info()[1]).__name__))',
    '',
  ].join('\n');
  return runPy(program, tail) as string;
}

/** 在 JS 侧执行并报告异常类名；不抛错时返回 `"no-error"`。 */
function jsErrorKind(program: string): string {
  try {
    runJs(program);
    return 'no-error';
  } catch (error) {
    if (error instanceof RangeError) {
      return 'RangeError';
    }
    if (error instanceof TypeError) {
      return 'TypeError';
    }
    return 'other';
  }
}

/** 数组字面量在 JS 与 Python 里同形（整数/浮点），可直接透传 `data_value`。 */
function listLiteral(values: number[]): string {
  return `[${values.map((v) => JSON.stringify(v)).join(',')}]`;
}

function fftBlock(workspace: Blockly.Workspace, literal: string): Blockly.Block {
  const block = workspace.newBlock('falcon_fft');
  connect(workspace, block, 'COEFFS', literal);
  return block;
}

function fftCode(language: 'javascript' | 'python', literal: string): string {
  return generate(language, (workspace) => fftBlock(workspace, literal));
}

function invFftCode(language: 'javascript' | 'python', literal: string): string {
  return generate(language, (workspace) => {
    const block = workspace.newBlock('falcon_invfft');
    connect(workspace, block, 'FFT', literal);
    return block;
  });
}

/** 同一个工作区里 `invfft(fft(a))`：顺带验证两个块能直接对接。 */
function roundTripCode(
  language: 'javascript' | 'python',
  literal: string,
): string {
  return generate(language, (workspace) => {
    const inv = workspace.newBlock('falcon_invfft');
    inv
      .getInput('FFT')!
      .connection!.connect(fftBlock(workspace, literal).outputConnection!);
    return inv;
  });
}

/** 同一个工作区里 `splitfft(fft(a))`：与既有同族块的组合。 */
function splitOfFftCode(
  language: 'javascript' | 'python',
  literal: string,
): string {
  return generate(language, (workspace) => {
    const split = workspace.newBlock('falcon_splitfft');
    split
      .getInput('FFT')!
      .connection!.connect(fftBlock(workspace, literal).outputConnection!);
    return split;
  });
}

const fftJs = (values: number[]): number[] =>
  runJs(fftCode('javascript', listLiteral(values))) as number[];
const fftPy = (values: number[]): number[] =>
  runPy(fftCode('python', listLiteral(values))) as number[];
const invFftJs = (values: number[]): number[] =>
  runJs(invFftCode('javascript', listLiteral(values))) as number[];
const invFftPy = (values: number[]): number[] =>
  runPy(invFftCode('python', listLiteral(values))) as number[];
const roundTripJs = (values: number[]): number[] =>
  runJs(roundTripCode('javascript', listLiteral(values))) as number[];
const roundTripPy = (values: number[]): number[] =>
  runPy(roundTripCode('python', listLiteral(values))) as number[];
const splitOfFftJs = (values: number[]): number[] =>
  runJs(splitOfFftCode('javascript', listLiteral(values))) as number[];
const splitOfFftPy = (values: number[]): number[] =>
  runPy(splitOfFftCode('python', listLiteral(values))) as number[];

const EPS = Number.EPSILON;

function maxAbsDiff(actual: number[], expected: number[]): number {
  let worst = 0;
  for (let i = 0; i < expected.length; i += 1) {
    worst = Math.max(worst, Math.abs(actual[i] - expected[i]));
  }
  return worst;
}

/**
 * 后向误差，以「单位舍入 × 给定 scale」为 1 个单位。
 * 不用 ulp：FFT 向量里常有接近 0 的分量，ulp 距离在那里会退化成天文数字。
 */
function backwardError(
  actual: number[],
  expected: number[],
  scale: number,
): number {
  return maxAbsDiff(actual, expected) / (EPS * Math.max(1, scale));
}

/** 确定性伪随机：同一序列在每轮运行中相同，失败可复现。 */
function randomVector(length: number, scale: number, seed: number): number[] {
  let state = seed;
  const out: number[] = [];
  for (let i = 0; i < length; i += 1) {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    out.push(((state / 0x7fffffff) * 2 - 1) * scale);
  }
  return out;
}

/** 确定性整数向量：把伪随机值取整到 [−span, span]，用于「往返应精确」的判据。 */
function randomIntVector(length: number, span: number, seed: number): number[] {
  return randomVector(length, 1, seed).map((v) => {
    const rounded = Math.round(v * span);
    // `Math.round(-0.3)` 是 −0，会与生成器输出的 +0 在 toStrictEqual 下不相等；
    // 这不是数值差异，归一成 +0 以免掩盖真正的错误。
    return rounded === 0 ? 0 : rounded;
  });
}

/** 整数系数向量（往返应当在取整后**精确**回到原值）。 */
const INT_VECTORS: Array<{ name: string; values: number[] }> = [
  { name: 'n=1', values: [7] },
  { name: 'n=2 混合', values: [3, -5] },
  { name: 'n=4 混合', values: [1, -2, 3, -4] },
  { name: 'n=8 混合', values: [5, 0, -3, 2, -1, 4, -2, 1] },
  { name: 'n=64 随机整数', values: randomIntVector(64, 5, 101) },
  { name: 'n=512 随机整数', values: randomIntVector(512, 5, 202) },
];

/** 非整数系数：FFT 侧合法（`IntList` 是语义标签，运行时只查有限实数）。 */
const FLOAT_VECTORS: Array<{ name: string; values: number[] }> = [
  { name: 'n=4 小数', values: [0.5, -1.25, 2.75, -0.125] },
  { name: 'n=16 随机小数', values: randomVector(16, 1, 303) },
  { name: 'n=64 随机小数', values: randomVector(64, 1, 404) },
  { name: 'n=128 大幅值', values: randomVector(128, 1e3, 505) },
];

describe('falcon_fft / falcon_invfft 块契约', () => {
  it('块签名：端口名、连接类型、输出类型，双语言生成器都有入口且调用同族函数', () => {
    expect([...FALCON_FFT_FORWARD_BLOCK_TYPES]).toEqual([
      'falcon_fft',
      'falcon_invfft',
    ]);
    const workspace = new Blockly.Workspace();
    try {
      const forward = workspace.newBlock('falcon_fft');
      expect(forward.getInput('COEFFS')!.connection!.getCheck()).toEqual([
        'IntList',
      ]);
      expect(forward.outputConnection!.getCheck()).toEqual(['FftPoly']);
      const inverse = workspace.newBlock('falcon_invfft');
      expect(inverse.getInput('FFT')!.connection!.getCheck()).toEqual([
        'FftPoly',
      ]);
      expect(inverse.outputConnection!.getCheck()).toEqual(['IntList']);
    } finally {
      workspace.dispose();
    }
    for (const type of FALCON_FFT_FORWARD_BLOCK_TYPES) {
      expect(
        typeof javascriptGenerator.forBlock[type],
        `${type} 缺 JS 入口`,
      ).toBe('function');
      expect(
        typeof pythonGenerator.forBlock[type],
        `${type} 缺 Python 入口`,
      ).toBe('function');
    }
    // 规格要求「必须用递归 mergefft / splitfft 构造」：生成代码里必须出现同族函数。
    expect(fftCode('javascript', '[1]')).toContain('falconMergeFft');
    expect(fftCode('python', '[1]')).toContain('falcon_merge_fft');
    expect(invFftCode('javascript', '[1, 0]')).toContain('falconSplitFft');
    expect(invFftCode('python', '[1, 0]')).toContain('falcon_split_fft');
  });

  it('与既有 splitfft 一致：splitfft(fft(a)) 的前后半段 = fft(偶系数)/fft(奇系数)', () => {
    const report: string[] = [];
    for (const vector of [...INT_VECTORS, ...FLOAT_VECTORS]) {
      if (vector.values.length < 2) {
        continue; // n=1 时 splitfft 无定义（长度 2 不是 4 的倍数）
      }
      const n = vector.values.length;
      const even = vector.values.filter((_, i) => i % 2 === 0);
      const odd = vector.values.filter((_, i) => i % 2 === 1);
      const expectedJs = [...fftJs(even), ...fftJs(odd)];
      const expectedPy = [...fftPy(even), ...fftPy(odd)];

      const jsParts = splitOfFftJs(vector.values);
      const pyParts = splitOfFftPy(vector.values);
      expect(jsParts, `splitfft(fft) JS 长度 ${vector.name}`).toHaveLength(2 * n);
      expect(pyParts, `splitfft(fft) PY 长度 ${vector.name}`).toHaveLength(2 * n);

      const scale = Math.max(1, ...expectedJs.map(Math.abs));
      const jsErr = backwardError(jsParts, expectedJs, scale);
      const pyErr = backwardError(pyParts, expectedPy, scale);
      report.push(
        `${vector.name}: jsErr=${jsErr.toFixed(2)}ε pyErr=${pyErr.toFixed(2)}ε scale=${scale}`,
      );
      expect(jsErr, `JS splitfft∘fft ${report.at(-1)}`).toBeLessThanOrEqual(8);
      expect(pyErr, `PY splitfft∘fft ${report.at(-1)}`).toBeLessThanOrEqual(8);
    }
    expect(report.length).toBeGreaterThan(0);
  });

  it('往返：整数向量上 invfft(fft(a)) 精确回到 a，长度关系 2n → n', () => {
    for (const vector of INT_VECTORS) {
      const n = vector.values.length;
      const spectrum = fftJs(vector.values);
      expect(spectrum, `JS fft 长度 ${vector.name}`).toHaveLength(2 * n);

      const jsBack = roundTripJs(vector.values);
      const pyBack = roundTripPy(vector.values);
      expect(jsBack, `JS 往返 ${vector.name}`).toStrictEqual(vector.values);
      expect(pyBack, `PY 往返 ${vector.name}`).toStrictEqual(vector.values);
      expect(invFftJs(spectrum), `JS invfft 长度 ${vector.name}`).toHaveLength(n);
      expect(invFftPy(spectrum), `PY invfft 长度 ${vector.name}`).toHaveLength(n);
    }
  });

  it('与独立参考对拍：不递归的直接求和（cmath.exp）与生成器输出一致', () => {
    const report: string[] = [];
    const vectors = [...INT_VECTORS, ...FLOAT_VECTORS].filter(
      (v) => v.values.length <= 64,
    );
    for (const vector of vectors) {
      const n = vector.values.length;
      const reference = referenceFft(vector.values);
      const jsOut = fftJs(vector.values);
      const pyOut = fftPy(vector.values);
      expect(jsOut, `fft 长度 ${vector.name}`).toHaveLength(2 * n);

      const sumAbs = vector.values.reduce((acc, v) => acc + Math.abs(v), 0);
      const bound = 8 * n * EPS * Math.max(sumAbs, 1);
      const jsAbs = maxAbsDiff(jsOut, reference);
      const pyAbs = maxAbsDiff(pyOut, reference);
      report.push(
        `${vector.name}: jsAbs=${jsAbs.toExponential(3)} pyAbs=${pyAbs.toExponential(3)} bound=${bound.toExponential(3)}`,
      );
      expect(jsAbs, `JS 对拍 ${report.at(-1)}`).toBeLessThanOrEqual(bound);
      expect(pyAbs, `PY 对拍 ${report.at(-1)}`).toBeLessThanOrEqual(bound);
    }
    expect(report).toHaveLength(vectors.length);
  });

  it('合法边界正例：n=1 与 n=2 两个块都能生成并执行', () => {
    expect(fftJs([7])).toStrictEqual([7, 0]);
    expect(fftPy([7])).toStrictEqual([7, 0]);
    expect(invFftJs([7, 0])).toStrictEqual([7]);
    expect(invFftPy([7, 0])).toStrictEqual([7]);
    // n=2：ζ_0 = exp(iπ/2) = i、ζ_1 = exp(i3π/2) = −i，
    // 所以 f(ζ_0) = 3 − 5i 落在 out[0..1]、f(−ζ_0) = 3 + 5i 落在 out[2..3]。
    expect(fftJs([3, -5])).toHaveLength(4);
    expect(invFftJs(fftJs([3, -5]))).toStrictEqual([3, -5]);
  });

  it('非法输入：长度不是 2 的幂、含 NaN/±Infinity、非数值，两侧抛对应错误', () => {
    // 长度非法：空数组；3、5、6 不是 2 的幂。两个块都要抛值错。
    const badLengths: number[][] = [
      [],
      [1, 2, 3],
      [1, 2, 3, 4, 5],
      [1, 2, 3, 4, 5, 6],
    ];
    for (const values of badLengths) {
      const literal = listLiteral(values);
      const label = `长度 ${values.length}`;
      expect(jsErrorKind(fftCode('javascript', literal)), `JS fft ${label}`).toBe('RangeError');
      expect(jsErrorKind(invFftCode('javascript', literal)), `JS invfft ${label}`)
        .toBe('RangeError');
      expect(pythonErrorKind(fftCode('python', literal)), `PY fft ${label}`).toBe('ValueError');
      expect(pythonErrorKind(invFftCode('python', literal)), `PY invfft ${label}`)
        .toBe('ValueError');
    }

    // 元素非法：NaN / ±Infinity 抛值错，字符串与布尔抛类型错（两侧同类对应）。
    // 每行：名字、JS 字面量、Python 字面量、JS 异常类、Python 异常类。
    const badElements: Array<[string, string, string, string, string]> = [
      ['NaN', '[0, 1, NaN, 2]', '[0, 1, float("nan"), 2]', 'RangeError', 'ValueError'],
      ['+Infinity', '[0, 1, Infinity, 2]', '[0, 1, float("inf"), 2]', 'RangeError', 'ValueError'],
      ['-Infinity', '[0, 1, -Infinity, 2]', '[0, 1, float("-inf"), 2]', 'RangeError', 'ValueError'],
      ['字符串', '[0, "x", 1, 2]', '[0, "x", 1, 2]', 'TypeError', 'TypeError'],
      ['布尔', '[true, false, 1, 2]', '[True, False, 1, 2]', 'TypeError', 'TypeError'],
    ];
    for (const [name, jsLiteral, pyLiteral, jsKind, pyKind] of badElements) {
      expect(jsErrorKind(fftCode('javascript', jsLiteral)), `JS fft ${name}`).toBe(jsKind);
      expect(jsErrorKind(invFftCode('javascript', jsLiteral)), `JS invfft ${name}`).toBe(jsKind);
      expect(pythonErrorKind(fftCode('python', pyLiteral)), `PY fft ${name}`).toBe(pyKind);
      expect(pythonErrorKind(invFftCode('python', pyLiteral)), `PY invfft ${name}`)
        .toBe(pyKind);
    }
  });

  it('跨语言：同一工作区生成的 JS 与 Python 数值等价（实测上界写进断言消息）', () => {
    const report: string[] = [];
    for (const vector of [...INT_VECTORS, ...FLOAT_VECTORS]) {
      const jsOut = fftJs(vector.values);
      const pyOut = fftPy(vector.values);
      const scale = Math.max(1, ...jsOut.map(Math.abs));
      const err = backwardError(pyOut, jsOut, scale);
      report.push(`${vector.name}: fft=${err.toFixed(2)}ε scale=${scale}`);
      expect(err, `fft 跨语言 ${report.at(-1)}`).toBeLessThanOrEqual(8);
    }

    for (const vector of INT_VECTORS) {
      const jsBack = roundTripJs(vector.values);
      const pyBack = roundTripPy(vector.values);
      expect(pyBack, `invfft 跨语言整数输出 ${vector.name}`).toStrictEqual(jsBack);
    }
    expect(report).toHaveLength(INT_VECTORS.length + FLOAT_VECTORS.length);
  });
});

/**
 * 独立参考实现：按 (3.18)/(3.19) **直接求和**，每一项单独取 `cmath.exp`。
 * 不调用本仓库任何生成器，也不复制生成器的递归代码——两条数值路径才有对拍价值。
 */
function referenceFft(coeffs: number[]): number[] {
  const script = REFERENCE_SCRIPT.replace('__COEFFS__', JSON.stringify(coeffs));
  const stdout = execFileSync(pythonCommand, ['-c', script], { encoding: 'utf8' });
  return JSON.parse(stdout.trim()) as number[];
}

const REFERENCE_SCRIPT = `
import cmath, json, math
coeffs = __COEFFS__
n = len(coeffs)
out = []
for k in range(n):
    acc = 0j
    for i, a in enumerate(coeffs):
        acc += a * cmath.exp(1j * i * (2 * k + 1) * math.pi / n)
    out.extend([acc.real, acc.imag])
print(json.dumps(out))
`;
