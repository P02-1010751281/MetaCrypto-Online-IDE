/**
 * Falcon NTRUGen 生成器（JavaScript）— Algorithm 5，Falcon Specification v1.2 §3.8.2
 *
 * 与原文逐行对应：
 *
 *   1   : σ_{f,g} = 1.17·√(q/2n)            → 用式 (3.29) 的分解：`4096/n` 个 `SamplerZ(0, σ*)`
 *                                             相加，σ* = 1.17·√(q/8192)
 *   2–6 : 逐系数采样 f、g                    → f_i、g_i 交错消费同一条流（原文第 3–4 行次序）
 *   7   : NTT(f) 无零系数（f 模 q 可逆）      → 实现为 gcd(f, x^n+1) = 1 mod q（等价且不要求 2n | q−1）
 *   9–10: γ ≤ 1.17·√q                        → 用式 (3.9) 的内积（含 1/n 因子），FFT 域算
 *   12–14: NTRUSolve，⊥ 则 restart           → 调 `falconBigNtruSolveTry`，返回 `null` 即 restart
 *   15  : 返回 f, g, F, G                    → 一条 BigPoly，`[f | g | F | G]`
 *
 * 三处 restart 都按原文重试（原文只说 restart，不设上限）：实现上限 512 轮，失败抛错而
 * 不是返回未通过检查的样本。取 512 是因为 §4.4.2 的三条过滤合起来单轮通过率约 2%，64 轮
 * 会有约 1/4 的概率误报「采不出密钥」；512 轮把误报压到 0.001% 以下。
 *
 * 跨语言口径：`f`、`g` 是纯整数采样，同一段字节逐位相同；`F`、`G` 走 NTRUSolve 的 `fast` 规约
 * （按规格 §4.4 用双精度算 `k`），只保证满足式 (3.15)，不保证两种语言逐位一致。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

import { registerFalconSamplerZStream } from './stream';
import { registerFalconBigNtruSolveTry } from './ntrusolve';
import { registerFalconFftForward } from './fft-forward';

export function registerFalconBigNtruGen(): string {
  const sampler = registerFalconSamplerZStream();
  const solveTry = registerFalconBigNtruSolveTry();
  const fft = registerFalconFftForward();
  return javascriptGenerator.provideFunction_('falconBigNtruGen', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(n, q, stream) {',
    '  if (typeof n !== "number" || !Number.isInteger(n) || n < 2) {',
    '    throw new RangeError("falcon_ntrugen: n must be an integer power of two >= 2");',
    '  }',
    '  if ((n & (n - 1)) !== 0) {',
    '    throw new RangeError("falcon_ntrugen: n must be a power of two, got " + n);',
    '  }',
    '  if (n > 4096) {',
    '    throw new RangeError("falcon_ntrugen: n must be <= 4096 so that 4096/n samples per coefficient is an integer");',
    '  }',
    '  if (typeof q !== "number" || !Number.isInteger(q) || q <= 1) {',
    '    throw new RangeError("falcon_ntrugen: q must be an integer > 1");',
    '  }',
    '  var SIGMA_MIN = 1.277833697;',
    '  var SIGMA_MAX = 1.8205;',
    '  var k = 4096 / n;',
    '  var sigma = 1.17 * Math.sqrt(q / 8192);',
    '  if (!(sigma >= SIGMA_MIN && sigma <= SIGMA_MAX)) {',
    '    throw new RangeError(',
    '      "falcon_ntrugen: sigma* = 1.17*sqrt(q/8192) = " + sigma + " must lie in [" + SIGMA_MIN + ", " + SIGMA_MAX + "]"',
    '        + " because it is fed to SamplerZ; use q in roughly [9771, 19835]",',
    '    );',
    '  }',
    '  var qb = BigInt(q);',
    '',
    '  function invMod(a, m) {',
    '    var oldR = ((a % m) + m) % m;',
    '    var r = m;',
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
    '    if (oldR !== 1n) {',
    '      throw new RangeError("falcon_ntrugen: q must be prime (no modular inverse exists)");',
    '    }',
    '    return ((oldS % m) + m) % m;',
    '  }',
    '',
    '  function trim(a) {',
    '    var end = a.length;',
    '    while (end > 0 && a[end - 1] === 0n) { end -= 1; }',
    '    return a.slice(0, end);',
    '  }',
    '',
    '  function rem(a, b, m) {',
    '    var r = trim(a);',
    '    var db = b.length - 1;',
    '    var inv = invMod(b[db], m);',
    '    while (r.length > db) {',
    '      var shift = r.length - 1 - db;',
    '      var coeff = (r[r.length - 1] * inv) % m;',
    '      for (var i = 0; i <= db; i += 1) {',
    '        var idx = shift + i;',
    '        r[idx] = (((r[idx] - coeff * b[i]) % m) + m) % m;',
    '      }',
    '      r = trim(r);',
    '    }',
    '    return r;',
    '  }',
    '',
    '  function invertible(fc) {',
    '    var a = new Array(n + 1);',
    '    for (var i = 0; i <= n; i += 1) { a[i] = 0n; }',
    '    a[0] = 1n;',
    '    a[n] = 1n;',
    '    var b = trim(fc.map(function (v) { return ((BigInt(v) % qb) + qb) % qb; }));',
    '    while (b.length > 0) {',
    '      var r = rem(a, b, qb);',
    '      a = b;',
    '      b = r;',
    '    }',
    '    return a.length === 1;',
    '  }',
    '',
    '  function gamma2(fc, gc) {',
    '    var fh = ' + fft + '(fc);',
    '    var gh = ' + fft + '(gc);',
    '    var sumSq = 0;',
    '    for (var i = 0; i < n; i += 1) {',
    '      sumSq += fc[i] * fc[i] + gc[i] * gc[i];',
    '    }',
    '    var a2 = 0;',
    '    var b2 = 0;',
    '    var q2 = q * q;',
    '    for (var j = 0; j < fh.length; j += 2) {',
    '      var fr = fh[j];',
    '      var fi = fh[j + 1];',
    '      var gr = gh[j];',
    '      var gi = gh[j + 1];',
    '      var den = fr * fr + fi * fi + gr * gr + gi * gi;',
    '      if (!(den > 0)) { return Infinity; }',
    '      a2 += (q2 * (fr * fr + fi * fi)) / (den * den);',
    '      b2 += (q2 * (gr * gr + gi * gi)) / (den * den);',
    '    }',
    // γ = ∥B∥_GS（原文 Algorithm 5 第 9–10 行的注释原文）：第一行是 (g, −f)，
    // 第二行的 Gram-Schmidt 分量由 fG − gF = q 给出 (F,G) − ⟨…⟩ = q(f,g)/(ff⋆+gg⋆)，
    // 其范数平方就是 a2/n + b2/n。原文 (3.28) 把两个分量分别放进 max，那只覆盖了
    // 分量各自的界；按 ∥B∥_GS 的定义（也是参考实现的口径）两者必须相加。
    '    return Math.max(sumSq, (a2 + b2) / n);',
    '  }',
    '',
    '  var bound = 1.17 * 1.17 * q;',
    '  for (var attempt = 0; attempt < 512; attempt += 1) {',
    '    var fc = new Array(n);',
    '    var gc = new Array(n);',
    // §4.4.2 Filtering：Res(f, φ) 与 Res(g, φ) 必须为奇。GF(2) 上 x^n+1 = (x+1)^n，
    // 所以「f 模 2 可逆」等价于 f(1) ≠ 0，即系数和为奇；偶数则重采。
    '    var parF = 0;',
    '    var parG = 0;',
    '    for (var i2 = 0; i2 < n; i2 += 1) {',
    '      var sf = 0;',
    '      for (var d = 0; d < k; d += 1) { sf += ' + sampler + '(0, sigma, stream); }',
    '      fc[i2] = sf;',
    '      parF += sf;',
    '      var sg = 0;',
    '      for (var e = 0; e < k; e += 1) { sg += ' + sampler + '(0, sigma, stream); }',
    '      gc[i2] = sg;',
    '      parG += sg;',
    '    }',
    '    if ((parF & 1) === 0 || (parG & 1) === 0) { continue; }',
    // 代价从低到高：范数检查只做一次 FFT，BigInt 求逆与 NTRUSolve 最贵。
    '    if (gamma2(fc, gc) > bound) { continue; }',
    '    if (!invertible(fc)) { continue; }',
    '    var fBig = new Array(n);',
    '    var gBig = new Array(n);',
    '    for (var i3 = 0; i3 < n; i3 += 1) {',
    '      fBig[i3] = BigInt(fc[i3]);',
    '      gBig[i3] = BigInt(gc[i3]);',
    '    }',
    '    var solved = ' + solveTry + '(fBig, gBig, q);',
    '    if (solved === null) { continue; }',
    '    var out = new Array(4 * n);',
    '    for (var i5 = 0; i5 < n; i5 += 1) {',
    '      out[i5] = fBig[i5];',
    '      out[n + i5] = gBig[i5];',
    '    }',
    '    for (var i4 = 0; i4 < 2 * n; i4 += 1) { out[2 * n + i4] = solved[i4]; }',
    '    return out;',
    '  }',
    '  throw new RangeError(',
    '    "falcon_ntrugen: no sample passed the parity / gamma / invertibility / NTRUSolve checks in 512 attempts; supply a longer random stream",',
    '  );',
    '}',
  ]);
}

javascriptGenerator.forBlock['falcon_ntrugen'] = function (
  block: Block,
): [string, Order] {
  const parts = (['N', 'Q', 'STREAM'] as const).map(
    (port) => javascriptGenerator.valueToCode(block, port, Order.ATOMIC) || '0',
  );
  const fn = registerFalconBigNtruGen();
  return [fn + '(' + parts.join(', ') + ')', Order.FUNCTION_CALL];
};
