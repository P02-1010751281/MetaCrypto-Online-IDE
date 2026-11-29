/**
 * Falcon Keygen 生成器（JavaScript）— Algorithm 4，Falcon Specification v1.2 §3.8.1
 *
 * 与原文逐行对应：
 *
 *   1    : f, g, F, G ← NTRUGen(ϕ, q)        → 调 `falconBigNtruGen`，不重写采样与 NTRU 求解
 *   2    : B ← [[g, −f], [G, −F]]            → `falcon_gram` 里按这四个分量取 FFT
 *   3–4  : B̂ ← FFT(B)、G ← B̂ × B̂*           → `falcon_gram`，输出 [G00 | G10 | G11]
 *   9–10 : h ← g f^{-1} mod q、pk ← h        → `falcon_keygen` 内的扩展欧几里得
 *   5–7  : ﬀLDL* 与叶子归一化                 → 既有 `falcon_ffldl` 与 `falcon_ffsampling`
 *
 * ## h 的求逆为什么不走 NTT
 *
 * Falcon 参考实现用 `modpoly_inv_ntt`，前提是 `q ≡ 1 mod 2n`（Falcon-512 的
 * `12289 = 12·1024 + 1` 满足）。本块不用这个前提：在 `Zq[x]/(x^n+1)` 上做扩展
 * 欧几里得，得到 `gcd(f, x^n+1) = c`（非零常数）后取 `f^{-1} = s·c^{-1}`。
 * 两条路径对满足前提的 `q` 结果相同，但本块对任意素数 `q` 都成立。
 * `f` 可逆已由 `falcon_ntrugen` 第 7 行的检查保证；这里仍对 `gcd = 0` 抛错，
 * 防止调用方把非 NTRUGen 来源的 f 直接接进来。
 *
 * ## 为什么 `falcon_gram` 要求约化后的系数
 *
 * 第 3 行把 B 的四个分量搬进双精度 FFT。`NTRUSolve` 的原始输出系数有几千 bit，
 * 必须先用 Algorithm 7 规约（`falcon_ntrusolve` 的 `fast` 路径已做）。系数超过 2^53 时
 * 本块抛错，不静默舍入——静默舍入会给出一个不满足 `f·G − g·F = q` 的 Gram 矩阵，
 * 而下游 `ﬀLDL*` 不会发现。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

import { registerFalconBigNtruGen } from './ntrugen';
import { registerFalconFftForward } from './fft-forward';

export function registerFalconKeyGen(): string {
  const ntruGen = registerFalconBigNtruGen();
  return javascriptGenerator.provideFunction_('falconKeyGen', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(n, q, stream) {',
    '  var kg = ' + ntruGen + '(n, q, stream);',
    '  if (!Array.isArray(kg) || kg.length !== 4 * n) {',
    '    throw new RangeError("falcon_keygen: NTRUGen must return 4n coefficients");',
    '  }',
    '  var qb = BigInt(q);',
    '',
    '  function reduce(v) { return ((v % qb) + qb) % qb; }',
    '',
    '  function trim(a) {',
    '    var end = a.length;',
    '    while (end > 0 && a[end - 1] === 0n) { end -= 1; }',
    '    return a.slice(0, end);',
    '  }',
    '',
    '  function invert(a) {',
    '    var oldR = reduce(a);',
    '    var r = qb;',
    '    var oldS = 1n;',
    '    var s = 0n;',
    '    while (r !== 0n) {',
    '      var quo = oldR / r;',
    '      var nr = oldR - quo * r;',
    '      oldR = r;',
    '      r = nr;',
    '      var ns = oldS - quo * s;',
    '      oldS = s;',
    '      s = ns;',
    '    }',
    '    if (oldR !== 1n) { throw new RangeError("falcon_keygen: q must be prime (no modular inverse exists)"); }',
    '    return reduce(oldS);',
    '  }',
    '',
    // 多项式除法（Zq[x] 内），返回 [商, 余数]，均已 trim。
    '  function divRem(a, b) {',
    '    var rest = a.slice();',
    '    var db = b.length - 1;',
    '    var invLead = invert(b[db]);',
    '    var qlen = rest.length - db;',
    '    var quo = new Array(qlen > 0 ? qlen : 0).fill(0n);',
    '    for (var k = rest.length - 1; k >= db; k -= 1) {',
    '      if (rest[k] === 0n) { continue; }',
    '      var coeff = reduce((rest[k] * invLead) % qb);',
    '      quo[k - db] = coeff;',
    '      for (var i = 0; i <= db; i += 1) {',
    '        var idx = k - db + i;',
    '        rest[idx] = reduce(rest[idx] - coeff * b[i]);',
    '      }',
    '    }',
    '    return [trim(quo), trim(rest)];',
    '  }',
    '',
    // 长度 outLen（= n）的负循环乘法 mod (x^n+1, q)：x^(n+t) ≡ −x^t。
    '  function mulNeg(a, b, outLen) {',
    '    var out = new Array(outLen).fill(0n);',
    '    for (var i = 0; i < a.length; i += 1) {',
    '      if (a[i] === 0n) { continue; }',
    '      for (var j = 0; j < b.length; j += 1) {',
    '        if (b[j] === 0n) { continue; }',
    '        var k = i + j;',
    '        var term = a[i] * b[j];',
    '        if (k < outLen) { out[k] += term; } else { out[k - outLen] -= term; }',
    '      }',
    '    }',
    '    for (var t = 0; t < outLen; t += 1) { out[t] = reduce(out[t]); }',
    '    return out;',
    '  }',
    '',
    '  var fMod = trim(kg.slice(0, n).map(reduce));',
    '  var gMod = trim(kg.slice(n, 2 * n).map(reduce));',
    '  if (fMod.length === 0) {',
    '    throw new RangeError("falcon_keygen: f is zero mod q, so it has no inverse");',
    '  }',
    '  var phi = new Array(n + 1).fill(0n);',
    '  phi[0] = 1n;',
    '  phi[n] = 1n;',
    '  var r0 = phi;',
    '  var r1 = fMod;',
    '  var s0 = [0n];',
    '  var s1 = [1n];',
    '  while (r1.length > 0) {',
    '    var qr = divRem(r0, r1);',
    '    var prod = mulNeg(qr[0], s1, n);',
    '    var next = new Array(n);',
    '    for (var i2 = 0; i2 < n; i2 += 1) {',
    '      next[i2] = reduce((i2 < s0.length ? s0[i2] : 0n) - prod[i2]);',
    '    }',
    '    r0 = r1;',
    '    r1 = qr[1];',
    '    s0 = s1;',
    '    s1 = trim(next);',
    '  }',
    '  if (r0.length !== 1 || r0[0] === 0n) {',
    '    throw new RangeError("falcon_keygen: gcd(f, x^n+1) is not a unit mod q, so f is not invertible");',
    '  }',
    '  var cinv = invert(r0[0]);',
    '  var finv = new Array(n).fill(0n);',
    '  for (var j2 = 0; j2 < s0.length && j2 < n; j2 += 1) { finv[j2] = reduce(s0[j2] * cinv); }',
    '  var h = mulNeg(trim(kg.slice(n, 2 * n).map(reduce)), finv, n);',
    '  var out = new Array(5 * n);',
    '  for (var i3 = 0; i3 < 4 * n; i3 += 1) { out[i3] = kg[i3]; }',
    '  for (var i4 = 0; i4 < n; i4 += 1) { out[4 * n + i4] = h[i4]; }',
    '  return out;',
    '}',
  ]);
}

export function registerFalconGram(): string {
  const fft = registerFalconFftForward();
  return javascriptGenerator.provideFunction_('falconGram', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(sk, n) {',
    '  if (!Array.isArray(sk)) { throw new TypeError("falcon_gram: sk must be an array of coefficients"); }',
    '  if (typeof n !== "number" || !Number.isInteger(n) || n < 2 || (n & (n - 1)) !== 0) {',
    '    throw new RangeError("falcon_gram: n must be an integer power of two >= 2");',
    '  }',
    '  if (sk.length < 4 * n) {',
    '    throw new RangeError("falcon_gram: sk must have at least 4n coefficients, got " + sk.length);',
    '  }',
    '  var LIMIT = 9007199254740991;',
    '  function toNumber(v, idx) {',
    '    if (typeof v === "bigint") {',
    '      if (v > 9007199254740991n || v < -9007199254740991n) {',
    '        throw new RangeError(',
    '          "falcon_gram: coefficient " + idx + " does not fit in a double; reduce f, g, F, G first (Algorithm 7)"',
    '        );',
    '      }',
    '      return Number(v);',
    '    }',
    '    if (typeof v !== "number" || !isFinite(v) || !Number.isInteger(v)) {',
    '      throw new TypeError("falcon_gram: coefficient " + idx + " is not an integer");',
    '    }',
    '    if (Math.abs(v) > LIMIT) {',
    '      throw new RangeError(',
    '        "falcon_gram: coefficient " + idx + " does not fit in a double; reduce f, g, F, G first (Algorithm 7)"',
    '      );',
    '    }',
    '    return v;',
    '  }',
    '  var coeffs = new Array(4 * n);',
    '  for (var i = 0; i < 4 * n; i += 1) { coeffs[i] = toNumber(sk[i], i); }',
    '  var fh = ' + fft + '(coeffs.slice(0, n));',
    '  var gh = ' + fft + '(coeffs.slice(n, 2 * n));',
    '  var Fh = ' + fft + '(coeffs.slice(2 * n, 3 * n));',
    '  var Gh = ' + fft + '(coeffs.slice(3 * n, 4 * n));',
    '  var out = new Array(6 * n);',
    '  for (var k = 0; k < n; k += 1) {',
    '    var fr = fh[2 * k];',
    '    var fi = fh[2 * k + 1];',
    '    var gr = gh[2 * k];',
    '    var gi = gh[2 * k + 1];',
    '    var Fr = Fh[2 * k];',
    '    var Fi = Fh[2 * k + 1];',
    '    var Gr = Gh[2 * k];',
    '    var Gi = Gh[2 * k + 1];',
    '    out[2 * k] = gr * gr + gi * gi + fr * fr + fi * fi;',
    '    out[2 * k + 1] = 0;',
    '    out[2 * n + 2 * k] = Gr * gr + Gi * gi + Fr * fr + Fi * fi;',
    '    out[2 * n + 2 * k + 1] = Gi * gr - Gr * gi + Fi * fr - Fr * fi;',
    '    out[4 * n + 2 * k] = Gr * Gr + Gi * Gi + Fr * Fr + Fi * Fi;',
    '    out[4 * n + 2 * k + 1] = 0;',
    '  }',
    '  return out;',
    '}',
  ]);
}

javascriptGenerator.forBlock['falcon_keygen'] = function (
  block: Block,
): [string, Order] {
  const parts = (['N', 'Q', 'STREAM'] as const).map(
    (port) => javascriptGenerator.valueToCode(block, port, Order.ATOMIC) || '0',
  );
  const fn = registerFalconKeyGen();
  return [fn + '(' + parts.join(', ') + ')', Order.FUNCTION_CALL];
};

javascriptGenerator.forBlock['falcon_gram'] = function (
  block: Block,
): [string, Order] {
  const sk = javascriptGenerator.valueToCode(block, 'SK', Order.ATOMIC) || '[]';
  const n = javascriptGenerator.valueToCode(block, 'N', Order.ATOMIC) || '0';
  const fn = registerFalconGram();
  return [fn + '(' + sk + ', ' + n + ')', Order.FUNCTION_CALL];
};
