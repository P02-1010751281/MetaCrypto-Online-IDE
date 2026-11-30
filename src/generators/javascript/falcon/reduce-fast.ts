/**
 * Falcon Reduce 生成器（JavaScript）— `fast` 路径
 * Falcon Specification v1.2 §3.8.2 Algorithm 7 + §4.4「Babai's Reduction」。
 *
 * ## 与 `reduce.ts`（exact 路径）的分工
 *
 * 两条路径实现同一个 Algorithm 7，差别只在 `k` 怎么算：
 *
 *   - `exact`（`registerFalconBigReduce`）：`k` 用精确有理数，`Q[x]` 扩展欧几里得求逆。
 *     代价集中在求逆（实测占 84–100%），n≥64 时不可用；但两语言**逐位相等**；
 *   - `fast`（本文件）：按规格 §4.4 用浮点 FFT 求 `k`，减法仍是精确整数。
 *     规格明文允许低精度 `k`：
 *
 *         Algorithm 7 line 5:  while k ≠ 0
 *           ▷ Multiple iterations may be needed, e.g. if k is computed in small precision.
 *
 *     以及 §4.4 的两条要求：`k` 在 FFT 域算、取整回系数域；`kf`/`kg` 的减法
 *     「must be exact, and is performed on the integer values, not the floating-point
 *     approximations」。
 *
 * ## 终止判据取自规格，不是自定阈值
 *
 * §4.4 原文：「it is applied repeatedly **as long as it works**, i.e. the maximum size
 * is indeed reduced」。因此循环终止条件是**最大幅值不再下降**，不是 `k = 0`。
 * 这与 exact 路径不同：exact 路径 `k` 精确，一轮就到 `k = 0`。
 *
 * ## 跨语言口径
 *
 * 本路径**不承诺** JS 与 Python 逐位相等。`k` 依赖 `Math.cos/Math.sin`，而 V8 与
 * CPython 的 libm 在同一角度上可差 1 ulp（实测 508 个 Falcon 角度中 cos 差 18 处、
 * sin 差 17 处，最大 1.11e-16），导致个别系数取整分叉。测试因此只断言：
 * 不变量 `f·G − g·F` 逐系数不变、范数不增、终止时最大幅值确实下降。
 * 逐位相等由 exact 路径的用例承担。
 *
 * ## 缩放
 *
 * §4.4 要求「maximum coefficient of Ḟ and Ǧ is about 2^30 times the maximum coefficient
 * of ḟ and ġ」。实现上用**二进制指数**缩放（只移位，不做除法），因此不引入额外误差：
 *
 *   - `f, g` 归一到最大幅值落在 `[1, 2)`；
 *   - `F, G` 归一到最大幅值落在 `[2^29, 2^30)`；
 *   - 求出 `k` 后按两者的指数差还原成整数。
 */
import { javascriptGenerator } from 'blockly/javascript';

import { registerFalconBigPolyBigIntArray } from './bigpoly';
import { registerFalconRnsNegacyclicMul } from './rns';
import { registerFalconMergeFft, registerFalconSplitFft } from './fft';

/** 把整数数组按 `2^e` 缩放到 double：只取高 53 位，避免大整数转 float 溢出。 */
export function registerFalconFastToFloat(): string {
  return javascriptGenerator.provideFunction_('falconFastToFloat', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values, shift) {',
    '  var out = new Array(values.length);',
    '  for (var i = 0; i < values.length; i += 1) {',
    '    var v = values[i];',
    '    if (v === 0n) { out[i] = 0; continue; }',
    '    if (shift <= 0) {',
    '      out[i] = Number(v) * Math.pow(2, -shift);',
    '    } else {',
    '      var dropped = shift - 53;',
    '      if (dropped <= 0) {',
    '        out[i] = Number(v) * Math.pow(2, -shift);',
    '      } else {',
    '        out[i] = Number(v >> BigInt(dropped)) * Math.pow(2, -(shift - dropped));',
    '      }',
    '    }',
    '  }',
    '  return out;',
    '}',
  ]);
}

/**
 * 把 double 还原成整数：`round(v · 2^shift)`，保留 `v` 的全部有效位。
 * 用 `frexp` 语义（尾数落在 `[0.5, 1)`）取出 53 bit 尾数与指数，再移位。
 */
export function registerFalconFastFromFloat(): string {
  return javascriptGenerator.provideFunction_('falconFastFromFloat', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value, shift) {',
    '  if (value === 0 || !isFinite(value)) {',
    '    if (!isFinite(value)) { throw new RangeError("falcon_reduce: non-finite k"); }',
    '    return 0n;',
    '  }',
    '  var abs = Math.abs(value);',
    '  var exp = Math.floor(Math.log2(abs)) + 1;',
    '  var mant = value / Math.pow(2, exp);',
    '  while (Math.abs(mant) >= 1) { mant /= 2; exp += 1; }',
    '  while (Math.abs(mant) < 0.5) { mant *= 2; exp -= 1; }',
    '  var mantInt = BigInt(Math.round(mant * Math.pow(2, 53)));',
    '  var e2 = exp - 53 + shift;',
    '  if (e2 >= 0) { return mantInt << BigInt(e2); }',
    '  var neg = mantInt < 0n;',
    '  var mag = neg ? -mantInt : mantInt;',
    '  var drop = BigInt(-e2);',
    '  var shifted = mag >> drop;',
    // 低位必须做「四舍五入」而不是直接丢弃：截断会让 k 的每个系数系统性偏小
    // （平均 −0.5），而 k·(f,g) 误差方向固定，逐轮一致累加，最终把 (F,G) 抬到
    // 约 2 倍长度。§4.4 只允许 k 的精度低，不允许它有系统偏置。
    '  if ((mag - (shifted << drop)) >= (1n << (drop - 1n))) { shifted += 1n; }',
    '  return neg ? -shifted : shifted;',
    '}',
  ]);
}

/** 最大幅值（用于终止判据与缩放指数）。 */
export function registerFalconFastMaxMag(): string {
  return javascriptGenerator.provideFunction_('falconFastMaxMag', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b) {',
    '  var best = 0n;',
    '  var i;',
    '  for (i = 0; i < a.length; i += 1) {',
    '    var va = a[i] < 0n ? -a[i] : a[i];',
    '    if (va > best) { best = va; }',
    '  }',
    '  for (i = 0; i < b.length; i += 1) {',
    '    var vb = b[i] < 0n ? -b[i] : b[i];',
    '    if (vb > best) { best = vb; }',
    '  }',
    '  return best;',
    '}',
  ]);
}

/** 正整数二进制位宽（0 记作 0）。 */
export function registerFalconFastBitLength(): string {
  return javascriptGenerator.provideFunction_('falconFastBitLength', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value) {',
    '  if (value === 0n) { return 0; }',
    '  return value.toString(2).length;',
    '}',
  ]);
}

/**
 * 一维实数的递归 FFT：输入 `n` 个实数，输出扁平 `[re0, im0, re1, im1, …]`，
 * 其中 `out[2k] + out[2k+1]·i = f(ζ_k)`、`ζ_k = exp(i(2k+1)π/n)`。
 * 复用 `falconMergeFft`，与 `falcon_fft` 块共用同一套 ζ 次序。
 */
export function registerFalconFastFft(): string {
  const mergeFft = registerFalconMergeFft();
  return javascriptGenerator.provideFunction_('falconFastFft', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values) {',
    '  function rec(part) {',
    '    if (part.length === 1) { return [part[0], 0]; }',
    '    var even = [];',
    '    var odd = [];',
    '    for (var i = 0; i < part.length; i += 1) {',
    '      if (i % 2 === 0) { even.push(part[i]); } else { odd.push(part[i]); }',
    '    }',
    '    return ' + mergeFft + '(rec(even).concat(rec(odd)));',
    '  }',
    '  return rec(values);',
    '}',
  ]);
}

/** 逆 FFT：输入扁平复数谱，输出 `n` 个实部（不取整）。 */
export function registerFalconFastInvFft(): string {
  const splitFft = registerFalconSplitFft();
  return javascriptGenerator.provideFunction_('falconFastInvFft', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(spectrum) {',
    '  function rec(part) {',
    '    if (part.length === 2) { return [part[0]]; }',
    '    var halves = ' + splitFft + '(part);',
    '    var half = part.length / 2;',
    '    var f0 = rec(halves.slice(0, half));',
    '    var f1 = rec(halves.slice(half));',
    '    var out = new Array(f0.length * 2);',
    '    for (var i = 0; i < f0.length; i += 1) {',
    '      out[2 * i] = f0[i];',
    '      out[2 * i + 1] = f1[i];',
    '    }',
    '    return out;',
    '  }',
    '  return rec(spectrum);',
    '}',
  ]);
}

/**
 * Algorithm 7 的 `fast` 实现：浮点 `k` + 精确整数减法 + 幅值终止判据。
 * 返回 `[F_reduced, G_reduced]` 的拼接（长度 `2n`）。
 */
export function registerFalconBigReduceFast(): string {
  const bigArray = registerFalconBigPolyBigIntArray();
  // §4.4「At high degree (i.e. low recursion depth), RNS and NTT are used」：
  // 结构条件成立时走多素数 + NTT，否则在 rns.ts 内回落到朴素 O(n²)，结果逐位相同。
  const negacyclic = registerFalconRnsNegacyclicMul();
  const toFloat = registerFalconFastToFloat();
  const fromFloat = registerFalconFastFromFloat();
  const maxMag = registerFalconFastMaxMag();
  const bitLength = registerFalconFastBitLength();
  const fftFn = registerFalconFastFft();
  const invFftFn = registerFalconFastInvFft();
  return javascriptGenerator.provideFunction_('falconBigReduceFast', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(F, G, f, g) {',
    '  var Fb = ' + bigArray + '(F, "falcon_reduce F");',
    '  var Gb = ' + bigArray + '(G, "falcon_reduce G");',
    '  var fb = ' + bigArray + '(f, "falcon_reduce f");',
    '  var gb = ' + bigArray + '(g, "falcon_reduce g");',
    '  var n = fb.length;',
    '  if (n < 1) { throw new RangeError("falcon_reduce: polynomials must be non-empty"); }',
    '  if (Fb.length !== n || Gb.length !== n || gb.length !== n) {',
    '    throw new RangeError("falcon_reduce: all four polynomials must have the same length n");',
    '  }',
    '  var rounds = 0;',
    '  while (true) {',
    '    if (rounds >= 4096) {',
    '      throw new RangeError("falcon_reduce: reduction did not converge within 4096 rounds");',
    '    }',
    '    var magF = ' + maxMag + '(Fb, Gb);',
    '    var magf = ' + maxMag + '(fb, gb);',
    '    if (magF === 0n) { return Fb.concat(Gb); }',
    '    if (magf === 0n) {',
    '      throw new RangeError("falcon_reduce: f and g are both zero, so k is undefined");',
    '    }',
    // §4.4：f,g 归一到 O(1)，F,G 缩放到 2^30 量级
    '    var shiftF = ' + bitLength + '(magf) - 1;',
    '    var shiftBig = ' + bitLength + '(magF) - 1 - 30;',
    '    var fs = ' + toFloat + '(fb, shiftF);',
    '    var gs = ' + toFloat + '(gb, shiftF);',
    '    var Fs = ' + toFloat + '(Fb, shiftBig);',
    '    var Gs = ' + toFloat + '(Gb, shiftBig);',
    '    var fh = ' + fftFn + '(fs);',
    '    var gh = ' + fftFn + '(gs);',
    '    var Fh = ' + fftFn + '(Fs);',
    '    var Gh = ' + fftFn + '(Gs);',
    '    var den = new Array(2 * n);',
    '    var num = new Array(2 * n);',
    '    var denZero = true;',
    '    for (var i = 0; i < n; i += 1) {',
    '      var fr = fh[2 * i];',
    '      var fi = fh[2 * i + 1];',
    '      var gr = gh[2 * i];',
    '      var gi = gh[2 * i + 1];',
    // ff⋆ + gg⋆ = |f|² + |g|²，纯实数
    '      var d = fr * fr + fi * fi + gr * gr + gi * gi;',
    '      if (d !== 0) { denZero = false; }',
    '      den[2 * i] = d;',
    '      den[2 * i + 1] = 0;',
    // Ff⋆ + Gg⋆
    '      var Fr = Fh[2 * i];',
    '      var Fi = Fh[2 * i + 1];',
    '      var Gr = Gh[2 * i];',
    '      var Gi = Gh[2 * i + 1];',
    '      num[2 * i] = Fr * fr + Fi * fi + Gr * gr + Gi * gi;',
    '      num[2 * i + 1] = Fi * fr - Fr * fi + Gi * gr - Gr * gi;',
    '    }',
    '    if (denZero) {',
    '      throw new RangeError("falcon_reduce: ff* + gg* is zero, so it is not invertible");',
    '    }',
    '    var quo = new Array(2 * n);',
    '    for (var i = 0; i < n; i += 1) {',
    '      quo[2 * i] = num[2 * i] / den[2 * i];',
    '      quo[2 * i + 1] = num[2 * i + 1] / den[2 * i];',
    '    }',
    '    var kReal = ' + invFftFn + '(quo);',
    '    var shiftK = shiftBig - shiftF;',
    '    var k = new Array(n);',
    '    var kZero = true;',
    '    for (var i = 0; i < n; i += 1) {',
    '      k[i] = ' + fromFloat + '(kReal[i], shiftK);',
    '      if (k[i] !== 0n) { kZero = false; }',
    '    }',
    '    if (kZero) { return Fb.concat(Gb); }',
    '    var kf = ' + negacyclic + '(k, fb);',
    '    var kg = ' + negacyclic + '(k, gb);',
    '    var nextF = new Array(n);',
    '    var nextG = new Array(n);',
    '    for (var i = 0; i < n; i += 1) {',
    '      nextF[i] = Fb[i] - kf[i];',
    '      nextG[i] = Gb[i] - kg[i];',
    '    }',
    '    var nextMag = ' + maxMag + '(nextF, nextG);',
    // §4.4「as long as it works」：最大幅值不再下降就停
    '    if (nextMag >= magF) { return nextF.concat(nextG); }',
    '    Fb = nextF;',
    '    Gb = nextG;',
    '    rounds += 1;',
    '  }',
    '}',
  ]);
}
