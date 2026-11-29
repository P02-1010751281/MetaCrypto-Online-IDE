/**
 * Falcon Reduce 生成器（JavaScript）— Falcon Specification v1.2 §3.8.2，Algorithm 7
 *
 * ## 精确有理数
 *
 * 系数可达几千位，浮点会静默算错 `k`。本生成器用 `BigInt` 分子/分母自建小有理数：
 * 每个值规范化为 `{ n, d }`（`d > 0`、`gcd(|n|, d) = 1`、零为 `{ n: 0n, d: 1n }`）。
 * 四则运算后立即归一化；没有浮点参与，也没有对 BigInt 的截断除法误用
 * （`BigInt` 的 `/` 只在 GCD 已整除、或舍入公式的分子分母均为正时使用）。
 *
 * ## 算法逐条对应原文
 *
 *   1. `den = ff⋆ + gg⋆`、`num = Ff⋆ + Gg⋆`（negacyclic 乘法，整数）；
 *   2. 用扩展欧几里得在 Q[x] 上求 `den` 模 `ϕ = x^n + 1` 的逆，**跟踪 den 的系数 s**
 *      （`g = s·den + t·ϕ`），再除以常数 `g`；
 *   3. `k = round(num · den^{-1})`，逐系数 round-half-away-from-zero；
 *   4. `F ← F − kf`、`G ← G − kg`；
 *   5. `k = 0` 时返回，最多 64 轮。
 *
 * `den` 不是常数多项式，所以 k 必须做多项式求逆/除法，不能写成逐系数除以 `den[0]`。
 * JS 与 Python 两侧的运算次序逐条对齐；精确算术下结果按整数逐位相等。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';
import { registerFalconBigPolyBigIntArray } from './bigpoly';
import { registerFalconBigReduceFast } from './reduce-fast';

/** BigInt 最大公约数（取绝对值；`gcd(0, 0) = 0`）。 */
export function registerFalconBigGcd(): string {
  return javascriptGenerator.provideFunction_('falconBigGcd', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b) {',
    '  if (a < 0n) { a = -a; }',
    '  if (b < 0n) { b = -b; }',
    '  while (b !== 0n) {',
    '    var t = a % b;',
    '    a = b;',
    '    b = t;',
    '  }',
    '  return a;',
    '}',
  ]);
}

/** 规范化有理数 `n/d`：d > 0、约到最简、零统一为 0/1。 */
export function registerFalconBigRat(): string {
  const gcd = registerFalconBigGcd();
  return javascriptGenerator.provideFunction_('falconBigRat', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(num, den) {',
    '  if (den === 0n) {',
    '    throw new RangeError("falcon_reduce: rational denominator is zero");',
    '  }',
    '  if (num === 0n) {',
    '    return { n: 0n, d: 1n };',
    '  }',
    '  if (den < 0n) {',
    '    num = -num;',
    '    den = -den;',
    '  }',
    '  var g = ' + gcd + '(num, den);',
    '  return { n: num / g, d: den / g };',
    '}',
  ]);
}

export function registerFalconBigRatAdd(): string {
  const rat = registerFalconBigRat();
  return javascriptGenerator.provideFunction_('falconBigRatAdd', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b) {',
    '  if (a.n === 0n) { return b; }',
    '  if (b.n === 0n) { return a; }',
    '  return ' + rat + '(a.n * b.d + b.n * a.d, a.d * b.d);',
    '}',
  ]);
}

export function registerFalconBigRatSub(): string {
  const rat = registerFalconBigRat();
  return javascriptGenerator.provideFunction_('falconBigRatSub', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b) {',
    '  if (b.n === 0n) { return a; }',
    '  return ' + rat + '(a.n * b.d - b.n * a.d, a.d * b.d);',
    '}',
  ]);
}

export function registerFalconBigRatMul(): string {
  const rat = registerFalconBigRat();
  return javascriptGenerator.provideFunction_('falconBigRatMul', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b) {',
    '  return ' + rat + '(a.n * b.n, a.d * b.d);',
    '}',
  ]);
}

export function registerFalconBigRatDiv(): string {
  const rat = registerFalconBigRat();
  return javascriptGenerator.provideFunction_('falconBigRatDiv', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b) {',
    '  if (b.n === 0n) {',
    '    throw new RangeError("falcon_reduce: division by zero rational");',
    '  }',
    '  return ' + rat + '(a.n * b.d, a.d * b.n);',
    '}',
  ]);
}

/** 去掉末尾的零系数。 */
export function registerFalconBigPolyTrim(): string {
  return javascriptGenerator.provideFunction_('falconBigPolyTrim', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(p) {',
    '  var out = p.slice();',
    '  while (out.length > 0 && out[out.length - 1].n === 0n) { out.pop(); }',
    '  return out;',
    '}',
  ]);
}

export function registerFalconBigPolySub(): string {
  const trim = registerFalconBigPolyTrim();
  const sub = registerFalconBigRatSub();
  return javascriptGenerator.provideFunction_('falconBigPolySub', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b) {',
    '  var zero = { n: 0n, d: 1n };',
    '  var len = Math.max(a.length, b.length);',
    '  var out = new Array(len);',
    '  for (var i = 0; i < len; i += 1) {',
    '    out[i] = ' + sub + '(i < a.length ? a[i] : zero, i < b.length ? b[i] : zero);',
    '  }',
    '  return ' + trim + '(out);',
    '}',
  ]);
}

export function registerFalconBigPolyMul(): string {
  const trim = registerFalconBigPolyTrim();
  const add = registerFalconBigRatAdd();
  const mul = registerFalconBigRatMul();
  return javascriptGenerator.provideFunction_('falconBigPolyMul', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b) {',
    '  if (a.length === 0 || b.length === 0) { return []; }',
    '  var out = new Array(a.length + b.length - 1);',
    '  for (var i = 0; i < out.length; i += 1) { out[i] = { n: 0n, d: 1n }; }',
    '  for (var i = 0; i < a.length; i += 1) {',
    '    if (a[i].n === 0n) { continue; }',
    '    for (var j = 0; j < b.length; j += 1) {',
    '      out[i + j] = ' + add + '(out[i + j], ' + mul + '(a[i], b[j]));',
    '    }',
    '  }',
    '  return ' + trim + '(out);',
    '}',
  ]);
}

/** Q[x] 上的带余除法：返回 `[q, r]`，`a = q·b + r`、`deg r < deg b`。 */
export function registerFalconBigPolyDivMod(): string {
  const trim = registerFalconBigPolyTrim();
  const add = registerFalconBigRatAdd();
  const sub = registerFalconBigRatSub();
  const mul = registerFalconBigRatMul();
  const div = registerFalconBigRatDiv();
  return javascriptGenerator.provideFunction_('falconBigPolyDivMod', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b) {',
    '  var r = ' + trim + '(a);',
    '  var d = ' + trim + '(b);',
    '  if (d.length === 0) {',
    '    throw new RangeError("falcon_reduce: polynomial division by zero");',
    '  }',
    '  var q = new Array(Math.max(0, r.length - d.length + 1));',
    '  for (var i = 0; i < q.length; i += 1) { q[i] = { n: 0n, d: 1n }; }',
    '  while (r.length >= d.length) {',
    '    var shift = r.length - d.length;',
    '    var c = ' + div + '(r[r.length - 1], d[d.length - 1]);',
    '    q[shift] = ' + add + '(q[shift], c);',
    '    for (var j = 0; j < d.length; j += 1) {',
    '      r[j + shift] = ' + sub + '(r[j + shift], ' + mul + '(c, d[j]));',
    '    }',
    '    r = ' + trim + '(r);',
    '  }',
    '  return [' + trim + '(q), r];',
    '}',
  ]);
}

/** 扩展欧几里得：返回 `[g, s, t]`，满足 `g = s·a + t·b`。 */
export function registerFalconBigPolyXgcd(): string {
  const trim = registerFalconBigPolyTrim();
  const divMod = registerFalconBigPolyDivMod();
  const sub = registerFalconBigPolySub();
  const mul = registerFalconBigPolyMul();
  return javascriptGenerator.provideFunction_('falconBigPolyXgcd', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b) {',
    '  var zero = { n: 0n, d: 1n };',
    '  var one = { n: 1n, d: 1n };',
    '  var r0 = ' + trim + '(a);',
    '  var r1 = ' + trim + '(b);',
    '  var s0 = [one];',
    '  var s1 = [zero];',
    '  var t0 = [zero];',
    '  var t1 = [one];',
    '  while (r1.length !== 0) {',
    '    var qr = ' + divMod + '(r0, r1);',
    '    var q = qr[0];',
    '    r0 = r1;',
    '    r1 = qr[1];',
    '    var ns = ' + sub + '(s0, ' + mul + '(q, s1));',
    '    s0 = s1;',
    '    s1 = ns;',
    '    var nt = ' + sub + '(t0, ' + mul + '(q, t1));',
    '    t0 = t1;',
    '    t1 = nt;',
    '  }',
    '  return [r0, s0, t0];',
    '}',
  ]);
}

/** 求 `a^{-1} mod phi`（Q[x] 中）；gcd 不是非零常数时抛错。 */
export function registerFalconBigPolyInvMod(): string {
  const trim = registerFalconBigPolyTrim();
  const xgcd = registerFalconBigPolyXgcd();
  const divMod = registerFalconBigPolyDivMod();
  const mul = registerFalconBigRatMul();
  const div = registerFalconBigRatDiv();
  return javascriptGenerator.provideFunction_('falconBigPolyInvMod', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, phi) {',
    '  var found = ' + xgcd + '(a, phi);',
    '  var g = ' + trim + '(found[0]);',
    '  if (g.length !== 1 || g[0].n === 0n) {',
    '    throw new RangeError("falcon_reduce: ff* + gg* is not invertible in Q[x]/(x^n+1)");',
    '  }',
    '  var scale = ' + div + '({ n: 1n, d: 1n }, g[0]);',
    '  var scaled = found[1].map(function (value) { return ' + mul + '(value, scale); });',
    '  var reduced = ' + divMod + '(scaled, phi);',
    '  return ' + trim + '(reduced[1]);',
    '}',
  ]);
}

/** `Z[x]/(x^n+1)` 的系数乘法：高次项回绕取负。 */
export function registerFalconBigNegacyclicMul(): string {
  return javascriptGenerator.provideFunction_('falconBigNegacyclicMul', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b) {',
    '  var n = a.length;',
    '  var out = new Array(n);',
    '  for (var i = 0; i < n; i += 1) { out[i] = 0n; }',
    '  for (var i = 0; i < n; i += 1) {',
    '    if (a[i] === 0n) { continue; }',
    '    for (var j = 0; j < n; j += 1) {',
    '      var k = i + j;',
    '      if (k < n) { out[k] += a[i] * b[j]; } else { out[k - n] -= a[i] * b[j]; }',
    '    }',
    '  }',
    '  return out;',
    '}',
  ]);
}

/** Q 系数版本的 negacyclic 乘法。 */
export function registerFalconBigNegacyclicMulRat(): string {
  const zeroRat = '({ n: 0n, d: 1n })';
  const add = registerFalconBigRatAdd();
  const sub = registerFalconBigRatSub();
  const mul = registerFalconBigRatMul();
  return javascriptGenerator.provideFunction_('falconBigNegacyclicMulRat', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b) {',
    '  var n = a.length;',
    '  var out = new Array(n);',
    '  for (var i = 0; i < n; i += 1) { out[i] = ' + zeroRat + '; }',
    '  for (var i = 0; i < n; i += 1) {',
    '    if (a[i].n === 0n) { continue; }',
    '    for (var j = 0; j < n; j += 1) {',
    '      var k = i + j;',
    '      var term = ' + mul + '(a[i], b[j]);',
    '      if (k < n) { out[k] = ' + add + '(out[k], term); }',
    '      else { out[k - n] = ' + sub + '(out[k - n], term); }',
    '    }',
    '  }',
    '  return out;',
    '}',
  ]);
}

/** 伴随 `a⋆`：`adj[0] = a[0]`、`adj[i] = −a[n−i]`（i ≥ 1）。 */
export function registerFalconBigAdj(): string {
  return javascriptGenerator.provideFunction_('falconBigAdj', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a) {',
    '  var n = a.length;',
    '  var out = new Array(n);',
    '  out[0] = a[0];',
    '  for (var i = 1; i < n; i += 1) { out[i] = -a[n - i]; }',
    '  return out;',
    '}',
  ]);
}

/** round-half-away-from-zero；输入必须是 `{ n, d }` 有理数。 */
export function registerFalconBigRoundHalfAway(): string {
  return javascriptGenerator.provideFunction_('falconBigRoundHalfAway', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value) {',
    '  var p = value.n;',
    '  var q = value.d;',
    '  if (p >= 0n) { return (2n * p + q) / (2n * q); }',
    '  return -((-2n * p + q) / (2n * q));',
    '}',
  ]);
}

/** Algorithm 7 本体：输入 F, G, f, g，输出 `[F_reduced, G_reduced]` 的拼接。 */
export function registerFalconBigReduce(): string {
  const bigArray = registerFalconBigPolyBigIntArray();
  const rat = registerFalconBigRat();
  const negacyclic = registerFalconBigNegacyclicMul();
  const negacyclicRat = registerFalconBigNegacyclicMulRat();
  const adj = registerFalconBigAdj();
  const invMod = registerFalconBigPolyInvMod();
  const round = registerFalconBigRoundHalfAway();
  return javascriptGenerator.provideFunction_('falconBigReduce', [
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
    '  var zero = { n: 0n, d: 1n };',
    '  var one = { n: 1n, d: 1n };',
    '  var phi = new Array(n + 1);',
    '  for (var i = 0; i < n + 1; i += 1) { phi[i] = zero; }',
    '  phi[0] = one;',
    '  phi[n] = one;',
    '  var rounds = 0;',
    '  while (true) {',
    '    if (rounds >= 64) {',
    '      throw new RangeError("falcon_reduce: k did not reach 0 within 64 rounds");',
    '    }',
    '    var af = ' + adj + '(fb);',
    '    var ag = ' + adj + '(gb);',
    '    var numF = ' + negacyclic + '(Fb, af);',
    '    var numG = ' + negacyclic + '(Gb, ag);',
    '    var denF = ' + negacyclic + '(fb, af);',
    '    var denG = ' + negacyclic + '(gb, ag);',
    '    var num = new Array(n);',
    '    var den = new Array(n);',
    '    var denZero = true;',
    '    for (var i = 0; i < n; i += 1) {',
    '      num[i] = numF[i] + numG[i];',
    '      den[i] = denF[i] + denG[i];',
    '      if (den[i] !== 0n) { denZero = false; }',
    '    }',
    '    if (denZero) {',
    '      throw new RangeError("falcon_reduce: ff* + gg* is zero, so it is not invertible");',
    '    }',
    '    var numRat = num.map(function (value) { return ' + rat + '(value, 1n); });',
    '    var denRat = den.map(function (value) { return ' + rat + '(value, 1n); });',
    '    var inv = ' + invMod + '(denRat, phi);',
    '    var kRat = ' + negacyclicRat + '(numRat, inv);',
    '    var k = new Array(n);',
    '    var kZero = true;',
    '    for (var i = 0; i < n; i += 1) {',
    '      k[i] = ' + round + '(kRat[i]);',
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
    '    Fb = nextF;',
    '    Gb = nextG;',
    '    rounds += 1;',
    '  }',
    '}',
  ]);
}

javascriptGenerator.forBlock['falcon_reduce'] = function (
  block: Block,
): [string, Order] {
  const parts = (['F', 'G', 'f', 'g'] as const).map(
    (port) => javascriptGenerator.valueToCode(block, port, Order.ATOMIC) || '[]',
  );
  // MODE 缺省为 exact：与加入该字段前的既有工作区保持同一语义。
  const mode = block.getFieldValue('MODE') || 'exact';
  const fn =
    mode === 'fast' ? registerFalconBigReduceFast() : registerFalconBigReduce();
  return [fn + '(' + parts.join(', ') + ')', Order.FUNCTION_CALL];
};