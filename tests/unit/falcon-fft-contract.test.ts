// @vitest-environment jsdom
/**
 * Falcon splitfft / mergefft 块契约（Falcon Specification v1.2 §3.6，
 * Algorithm 1 / Algorithm 2）。
 *
 * 判据分五层，分别给不同证据：
 *   1. **块签名**：端口名与连接类型、输出类型；两个生成器都注册了入口。
 *   2. **往返恒等**：原文断言 split 与 merge 互逆，即 `mergefft(splitfft(x)) = x`。
 *      **只有整段平移不变、且只在 {−1, 0, +1} 或同一常数上取值的向量**才逐位相等
 *      （全 0、常数、±1 交替，以及它们的整数倍）——这类序列的 FFT 落在少数几个
 *      精确可表示的根上，往返的每一步乘除都不产生舍入。一般整数斜坡、整数混合与
 *      任意浮点输入在双精度下只是近似恒等（两次乘除各引入一次舍入），
 *      按**后向误差** `|Δ| / (ε·max(1, |x|))` 计上界，实测最坏 3.00 ε·scale。
 *   3. **与朴素 DFT 定义一致**：`splitfft(FFT(f)) = (FFT(f0), FFT(f1))`，
 *      其中 `f0 = Σ a_{2i}x^i`、`f1 = Σ a_{2i+1}x^i`（原文 eq. 3.20–3.21）。
 *      参考值由测试内嵌的**独立 Python 实现**按 eq. (3.19) 直接求值算出，
 *      不经过任何被测生成器。
 *   4. **跨语言**：同一输入在两侧执行，逐元素比较并报告实测最大误差。
 *
 *      ⚠ **这一条判的是「数值等价（≤ 8ε）」而不是逐位相等。**
 *      这是 libm 平台差异，不是实现缺陷，也不是判据被放宽。原因与证据：
 *
 *        - 两侧按同一约定算角度（`(2k+1)*Math.PI/n` / `(2k+1)*math.pi/n`），
 *          再用**各自标准库**的 `cos/sin`。同一角度上两份 libm 会给出不同的
 *          double，这是实现定义的行为，源码层面无法消除。
 *        - 实测角度样本（本机）：n≤32 共 1144 个三角函数值有 47 个不一致；
 *          n=512 有 42/1024；n=1024 有 91/2048。最大绝对差 1.11e-16（约 1 ulp）。
 *        - 逐 ulp 的三角函数差经一次乘加放大到结果上，16 组向量里 10 组仍逐位相等，
 *          其余最大偏差 **1.50 ε·scale**（ε = 2.220446049250313e-16）。
 *        - 因此本文件断言 `|Δ| ≤ 8 ε·scale`，并在失败消息里打印实测值。
 *
 *      要做到逐位相等只能两侧各写一份**相同**的三角函数级数核（不用 libm），
 *      那会把「同一公式、同一运算次序」这条约定换成「同一份手写实现」，
 *      并且与生成器注释里「不要用查表/角度减半等其它路径」的自洽性一起变复杂。
 *      经裁决**不采用**手写核。后来者读到这条不应把它当成实现 bug 去「修」成 `===`。
 *   5. **非法输入**：长度不是正的 4 倍数、含 NaN/±Infinity 时两侧抛错。
 *
 * 布局（`src/blocks/falcon/fft.ts` 的约定）：splitfft 的输出长度**等于**输入长度
 * `L = 2n = 4m`，前半段 FFT(f0)、后半段 FFT(f1)；mergefft 接同一布局并还原。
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
import '@/generators/javascript';
import '@/generators/javascript/falcon/fft';
import '@/generators/python';
import '@/generators/python/falcon/fft';
import { FALCON_FFT_BLOCK_TYPES } from '@/blocks/falcon/fft';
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
  const dir = mkdtempSync(join(tmpdir(), 'falcon-fft-'));
  try {
    const file = join(dir, 'probe.py');
    writeFileSync(file, `${program}\n\n${tail}`, 'utf8');
    const stdout = execFileSync(pythonCommand, [file], { encoding: 'utf8' });
    return JSON.parse(stdout.trim());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** 数组字面量在 JS 与 Python 里同形，可直接透传 `data_value`。 */
function listLiteral(values: number[]): string {
  return `[${values.map((v) => JSON.stringify(v)).join(',')}]`;
}

function splitCode(
  language: 'javascript' | 'python',
  literal: string,
): string {
  return generate(language, (workspace) => {
    const block = workspace.newBlock('falcon_splitfft');
    connect(workspace, block, 'FFT', literal);
    return block;
  });
}

function mergeCode(
  language: 'javascript' | 'python',
  literal: string,
): string {
  return generate(language, (workspace) => {
    const block = workspace.newBlock('falcon_mergefft');
    connect(workspace, block, 'PARTS', literal);
    return block;
  });
}

const splitJs = (values: number[]): number[] =>
  runJs(splitCode('javascript', listLiteral(values))) as number[];
const splitPy = (values: number[]): number[] =>
  runPy(splitCode('python', listLiteral(values))) as number[];
const mergeJs = (values: number[]): number[] =>
  runJs(mergeCode('javascript', listLiteral(values))) as number[];
const mergePy = (values: number[]): number[] =>
  runPy(mergeCode('python', listLiteral(values))) as number[];

const EPS = Number.EPSILON;

function maxAbsDiff(actual: number[], expected: number[]): number {
  let worst = 0;
  for (let i = 0; i < expected.length; i += 1) {
    worst = Math.max(worst, Math.abs(actual[i] - expected[i]));
  }
  return worst;
}

/**
 * 后向误差，以「单位舍入 × 输入幅值」为 1 个单位。
 *
 * 不用 ulp：FFT 向量里常有接近 0 的分量，ulp 距离在那里会退化成天文数字
 * （0.0 与 1e-17 在 ulp 度量下相差 2^52 以上），度量本身比被度量的误差更不稳定。
 * 这个量直接对应「结果等于把输入扰动了一个相对量 ε·ratio 之后算出来的」。
 */
function backwardError(actual: number[], expected: number[]): number {
  const scale = Math.max(1, ...expected.map(Math.abs));
  return maxAbsDiff(actual, expected) / (EPS * scale);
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

/**
 * 逐位精确的向量：只在 {−1, 0, +1}（或同一常数）上取值、且整段平移不变的序列，
 * 其 FFT 落在少数几个精确可表示的根上，往返的每一步乘除都不产生舍入。
 * 一般整数斜坡**不**满足——它照样会舍入，因此不能放进这一组。
 */
const EXACT_VECTORS: Array<{ name: string; values: number[] }> = [
  { name: 'n=4 全 0', values: [0, 0, 0, 0, 0, 0, 0, 0] },
  { name: 'n=4 常数 1', values: [1, 1, 1, 1, 1, 1, 1, 1] },
  { name: 'n=4 ±1 交替', values: [1, -1, 1, -1, 1, -1, 1, -1] },
  { name: 'n=8 常数 7', values: new Array(16).fill(7) },
  { name: 'n=8 全 0', values: new Array(16).fill(0) },
  {
    name: 'n=8 ±1 交替',
    values: Array.from({ length: 16 }, (_, i) => (i % 2 ? -1 : 1)),
  },
  {
    name: 'n=512 常数 −3',
    values: new Array(1024).fill(-3),
  },
  {
    name: 'n=512 ±1 交替',
    values: Array.from({ length: 1024 }, (_, i) => (i % 2 ? -1 : 1)),
  },
];

/** 任意浮点与一般整数：往返只在后向误差意义下成立。 */
const RANDOM_VECTORS: Array<{ name: string; values: number[] }> = [
  { name: 'n=4 随机', values: randomVector(8, 1, 11) },
  { name: 'n=8 随机', values: randomVector(16, 1, 22) },
  { name: 'n=16 随机', values: randomVector(32, 1, 33) },
  { name: 'n=4 整数混合', values: [1, 2, -3, 4, -5, 6, 7, -8] },
  {
    name: 'n=512 整数斜坡',
    values: Array.from({ length: 1024 }, (_, i) => (i % 11) - 5),
  },
  { name: 'n=64 随机', values: randomVector(128, 1, 44) },
  { name: 'n=512 随机', values: randomVector(1024, 1, 55) },
  { name: 'n=1024 随机', values: randomVector(2048, 1, 66) },
  { name: 'n=512 大幅值', values: randomVector(1024, 1e3, 77) },
];

describe('falcon_splitfft / falcon_mergefft 块契约', () => {
  it('块签名：端口名、连接类型、输出类型，双语言生成器都有入口', () => {
    expect([...FALCON_FFT_BLOCK_TYPES]).toEqual([
      'falcon_splitfft',
      'falcon_mergefft',
    ]);
    const workspace = new Blockly.Workspace();
    try {
      const split = workspace.newBlock('falcon_splitfft');
      expect(split.getInput('FFT')!.connection!.getCheck()).toEqual(['FftPoly']);
      expect(split.outputConnection!.getCheck()).toEqual(['FftPoly']);
      const merge = workspace.newBlock('falcon_mergefft');
      expect(merge.getInput('PARTS')!.connection!.getCheck()).toEqual(['FftPoly']);
      expect(merge.outputConnection!.getCheck()).toEqual(['FftPoly']);
    } finally {
      workspace.dispose();
    }
    for (const type of FALCON_FFT_BLOCK_TYPES) {
      expect(typeof javascriptGenerator.forBlock[type], `${type} 缺 JS 入口`).toBe(
        'function',
      );
      expect(typeof pythonGenerator.forBlock[type], `${type} 缺 Python 入口`).toBe(
        'function',
      );
    }
  });

  it('往返恒等（逐位）：整数与特殊向量两侧 mergefft(splitfft(x)) 等于 x', () => {
    for (const vector of EXACT_VECTORS) {
      const jsParts = splitJs(vector.values);
      expect(jsParts, `JS splitfft 输出长度 ${vector.name}`).toHaveLength(
        vector.values.length,
      );
      expect(mergeJs(jsParts), `JS 往返 ${vector.name}`).toStrictEqual(vector.values);

      const pyParts = splitPy(vector.values);
      expect(pyParts, `PY splitfft 输出长度 ${vector.name}`).toHaveLength(
        vector.values.length,
      );
      expect(mergePy(pyParts), `PY 往返 ${vector.name}`).toStrictEqual(vector.values);
    }
  });

  it('往返恒等（后向误差）：任意浮点与一般整数输入两侧都在 8 个 ε 内回到原值', () => {
    const report: string[] = [];
    for (const vector of RANDOM_VECTORS) {
      const jsParts = splitJs(vector.values);
      const pyParts = splitPy(vector.values);
      expect(jsParts, `splitfft 输出长度 ${vector.name}`).toHaveLength(
        vector.values.length,
      );
      expect(pyParts).toHaveLength(vector.values.length);

      const jsErr = backwardError(mergeJs(jsParts), vector.values);
      const pyErr = backwardError(mergePy(pyParts), vector.values);
      report.push(`${vector.name}: jsErr=${jsErr.toFixed(2)} pyErr=${pyErr.toFixed(2)}`);
      expect(jsErr, `JS 往返 ${vector.name}（${report.at(-1)}）`).toBeLessThanOrEqual(8);
      expect(pyErr, `PY 往返 ${vector.name}（${report.at(-1)}）`).toBeLessThanOrEqual(8);
    }
    expect(report).toHaveLength(RANDOM_VECTORS.length);
  });

  it('跨语言：同一输入两侧输出逐元素比较，实测误差写进断言消息', () => {
    const report: string[] = [];
    for (const vector of [...EXACT_VECTORS, ...RANDOM_VECTORS]) {
      const jsParts = splitJs(vector.values);
      const pyParts = splitPy(vector.values);
      const scale = Math.max(1, ...vector.values.map(Math.abs));

      const splitAbs = maxAbsDiff(pyParts, jsParts);
      const mergeAbs = maxAbsDiff(mergePy(pyParts), mergeJs(jsParts));
      const splitErr = splitAbs / (EPS * scale);
      const mergeErr = mergeAbs / (EPS * scale);
      report.push(
        `${vector.name}: splitAbs=${splitAbs.toExponential(3)}(=${splitErr.toFixed(2)}ε) `
          + `mergeAbs=${mergeAbs.toExponential(3)}(=${mergeErr.toFixed(2)}ε) scale=${scale}`,
      );
      // 两侧都按 `(2k+1)*π/n` 取各自 libm 的 cos/sin；libm 在部分角度上差 1 ulp，
      // 差值随输入幅值放大，故按 ε·scale 的倍数计上界（实测同一量级的少数几倍）。
      expect(splitErr, `splitfft 跨语言 ${vector.name}（${report.at(-1)}）`)
        .toBeLessThanOrEqual(8);
      expect(mergeErr, `mergefft 跨语言 ${vector.name}（${report.at(-1)}）`)
        .toBeLessThanOrEqual(8);
    }
    expect(report).toHaveLength(EXACT_VECTORS.length + RANDOM_VECTORS.length);
  });

  it('与朴素 DFT 定义一致：splitfft(FFT(f)) = (FFT(f0), FFT(f1))，n=4 与 n=8', () => {
    for (const n of [4, 8]) {
      const coeffs = randomVector(n, 1, 100 + n);
      const reference = referenceSplit(coeffs);
      const scale = Math.max(1, ...reference.split.map(Math.abs));

      const jsParts = splitJs(reference.fft);
      const pyParts = splitPy(reference.fft);
      expect(jsParts, `JS splitfft 长度 n=${n}`).toHaveLength(2 * n);
      expect(pyParts, `PY splitfft 长度 n=${n}`).toHaveLength(2 * n);
      expect(maxAbsDiff(jsParts, reference.split), `JS 恒等式 n=${n}`).toBeLessThanOrEqual(
        1e-12 * scale,
      );
      expect(maxAbsDiff(pyParts, reference.split), `PY 恒等式 n=${n}`).toBeLessThanOrEqual(
        1e-12 * scale,
      );

      // 反向：把参考的 (FFT(f0), FFT(f1)) 交给 mergefft，应还原 FFT(f)。
      const jsMerged = mergeJs(reference.split);
      const pyMerged = mergePy(reference.split);
      expect(maxAbsDiff(jsMerged, reference.fft), `JS merge 恒等式 n=${n}`)
        .toBeLessThanOrEqual(1e-12 * scale);
      expect(maxAbsDiff(pyMerged, reference.fft), `PY merge 恒等式 n=${n}`)
        .toBeLessThanOrEqual(1e-12 * scale);
    }
  });

  it('非法输入：长度不是正的 4 倍数、含 NaN/±Infinity 时两侧抛错', () => {
    const invalidLengths: number[][] = [
      [],
      [1],
      [1, 0],
      [1, 0, 2, 0, 3, 0],
      [1, 0, 2],
    ];
    for (const values of invalidLengths) {
      const label = `长度 ${values.length}`;
      expect(() => splitJs(values), `JS split ${label}`).toThrow();
      expect(() => mergeJs(values), `JS merge ${label}`).toThrow();
      expect(pythonErrorKind(splitCode('python', listLiteral(values))), `PY split ${label}`)
        .toBe('ValueError');
      expect(pythonErrorKind(mergeCode('python', listLiteral(values))), `PY merge ${label}`)
        .toBe('ValueError');
    }

    const badLiterals = [
      { name: 'NaN', js: '[0, 1, NaN, 2]', py: '[0, 1, float("nan"), 2]' },
      { name: '+Infinity', js: '[0, 1, Infinity, 2]', py: '[0, 1, float("inf"), 2]' },
      { name: '-Infinity', js: '[0, 1, -Infinity, 2]', py: '[0, 1, float("-inf"), 2]' },
    ];
    for (const bad of badLiterals) {
      expect(() => runJs(splitCode('javascript', bad.js)), `JS split ${bad.name}`)
        .toThrow();
      expect(() => runJs(mergeCode('javascript', bad.js)), `JS merge ${bad.name}`)
        .toThrow();
      expect(pythonErrorKind(splitCode('python', bad.py)), `PY split ${bad.name}`)
        .toBe('ValueError');
      expect(pythonErrorKind(mergeCode('python', bad.py)), `PY merge ${bad.name}`)
        .toBe('ValueError');
    }
  });
});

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

/**
 * 独立参考实现：按原文 eq. (3.19) 直接求值 `f(ζ_k) = Σ a_i ζ_k^i`，
 * 再按 eq. (3.20) 拆奇偶系数并各自求值。不经过本仓库任何生成器。
 */
function referenceSplit(coeffs: number[]): { fft: number[]; split: number[] } {
  const script = REFERENCE_SCRIPT.replace('__COEFFS__', JSON.stringify(coeffs));
  const stdout = execFileSync(pythonCommand, ['-c', script], { encoding: 'utf8' });
  return JSON.parse(stdout.trim()) as { fft: number[]; split: number[] };
}

const REFERENCE_SCRIPT = `
import json, math
coeffs = __COEFFS__
def fft_of(a):
    m = len(a)
    out = []
    for k in range(m):
        angle = (2 * k + 1) * math.pi / m
        c = math.cos(angle)
        s = math.sin(angle)
        re = 0.0
        im = 0.0
        pr = 1.0
        pi = 0.0
        for coeff in a:
            re += coeff * pr
            im += coeff * pi
            pr, pi = pr * c - pi * s, pr * s + pi * c
        out.append(re)
        out.append(im)
    return out
f0 = coeffs[0::2]
f1 = coeffs[1::2]
print(json.dumps({"fft": fft_of(coeffs), "split": fft_of(f0) + fft_of(f1)}))
`;
