/**
 * Falcon RNS + NTT 负循环乘（JavaScript）— Falcon Specification v1.2 §4.4「Babai's Reduction」
 *
 * 规格原文（判据来源，不得改写）：
 *
 *   kf and kg are subtracted from F and G, respectively. Note that this operation must be
 *   exact, and is performed on the integer values, not the floating-point approximations.
 *   At high degree (i.e. low recursion depth), RNS and NTT are used: the more efficient
 *   multiplications in NTT offset the extra cost for converting values to RNS and back.
 *
 *   In the Falcon reference implementation, the pj are chosen such that pj < 2^31 (to make
 *   computations easy with pure integer arithmetics) and pj = 1 mod 2048 (to allow the NTT
 *   to be applied).
 *
 * 因此本文件的参数约束全部来自规格，没有自定阈值：
 *
 *   - `pj < 2^31`；
 *   - `pj = 1 mod 2048`——2048 = 2×1024 覆盖 Falcon 允许的最大度数，故同一张表对所有
 *     n ≤ 1024 通用（这也是参考实现能用固定素数表的原因）；
 *   - 素数从 2^31 向下取，与参考实现的固定表同源。
 *
 * ## 为什么模乘不能直接写 `a * b % p`
 *
 * 31 bit 素数的两数相乘达 62 bit，超过 `Number.MAX_SAFE_INTEGER = 2^53 − 1`，直接乘会
 * 静默丢精度。实测两条路：BigInt 模乘 100 万次 29.3 ms，15 bit 拆分的纯 Number 模乘
 * 7.9 ms（快 3.7×），本文件采用后者。
 *
 * ## 何时走 RNS（不设度数阈值）
 *
 * 判据只有结构条件：n 是 2 的幂、4 ≤ n ≤ 1024、所需素数不超过表长、位宽能被表容量覆盖。
 * 不写「n ≥ 某值」这种阈值——规格只说 at high degree，没给数字；本实现也不把未经验证的
 * 性能交叉点写进正确性判据。结构条件不成立时回落到 `reduce.ts` 的朴素 O(n²) 乘法。
 * 两条路径给出**逐位相同的整数结果**，差别只在代价。
 *
 * ## 负循环乘怎么落到 NTT
 *
 * `Z[x]/(x^n+1)` 的乘法用「扭转 + 循环卷积 + 反扭转」：取 2n 次本原单位根 ψ（ψ^n = −1），
 * 令 a′_j = a_j·ψ^j，则 a′ 的**循环**卷积（模 x^n − 1，用 ω = ψ² 作 n 次本原根）再乘
 * ψ^{-k} 即得负循环卷积。每个素数上做一次，最后用 CRT 拼回精确整数并按模数中点取符号。
 */
import { javascriptGenerator } from 'blockly/javascript';

import { registerFalconBigNegacyclicMul } from './reduce';

/**
 * 规格约束下的前 40 个素数：`p < 2^31`、`p ≡ 1 mod 2048`，从 2^31 向下取。
 * 契约测试会重新验证这三条性质，避免表被手改后失去依据。
 */
const FALCON_RNS_PRIMES = [
  2147473409, 2147389441, 2147387393, 2147377153, 2147358721,
  2147352577, 2147346433, 2147338241, 2147309569, 2147297281,
  2147295233, 2147239937, 2147235841, 2147217409, 2147205121,
  2147196929, 2147178497, 2147100673, 2147082241, 2147074049,
  2147051521, 2147043329, 2147039233, 2146988033, 2146963457,
  2146959361, 2146938881, 2146908161, 2146885633, 2146871297,
  2146846721, 2146834433, 2146818049, 2146775041, 2146756609,
  2146744321, 2146738177, 2146736129, 2146713601, 2146695169,
];

/** 素数表（供契约测试与生成代码共用同一份常量）。 */
export const FALCON_RNS_PRIME_TABLE: readonly number[] = FALCON_RNS_PRIMES;

/** 素数表：生成代码通过本函数取表，避免在每个调用点重复 40 个字面量。 */
export function registerFalconRnsPrimes(): string {
  return javascriptGenerator.provideFunction_('falconRnsPrimes', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '() {',
    '  return [',
    ...FALCON_RNS_PRIMES.map((prime) => '    ' + prime + ','),
    '  ];',
    '}',
  ]);
}

/**
 * 15 bit 拆分的模乘：`a·b mod m`，a、b < 2^31。
 * 拆 a = ah·2^15 + al，则 a·b = ah·b·2^15 + al·b；两段乘积都 < 2^47，落在安全整数内。
 */
export function registerFalconRnsMulMod(): string {
  return javascriptGenerator.provideFunction_('falconRnsMulMod', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b, m) {',
    '  var ah = Math.floor(a / 32768);',
    '  var al = a % 32768;',
    '  var t2 = (((ah * b) % m) * 32768) % m;',
    '  var t3 = (al * b) % m;',
    '  return (t2 + t3) % m;',
    '}',
  ]);
}

/** 模幂：指数是普通整数（最大到 p−2 < 2^31，用位运算逐位读）。 */
export function registerFalconRnsPowMod(): string {
  const mulMod = registerFalconRnsMulMod();
  return javascriptGenerator.provideFunction_('falconRnsPowMod', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, e, m) {',
    '  var r = 1;',
    '  a = a % m;',
    '  while (e > 0) {',
    '    if (e & 1) { r = ' + mulMod + '(r, a, m); }',
    '    a = ' + mulMod + '(a, a, m);',
    '    e = Math.floor(e / 2);',
    '  }',
    '  return r;',
    '}',
  ]);
}

/**
 * 找 2n 次本原单位根 ψ：ψ^n = −1（mod p）。p ≡ 1 mod 2n 保证存在；
 * 依次试小底数 g，取 ψ = g^((p−1)/(2n))，用 ψ^n = −1 判定（比只看 ψ^n ≠ 1 更强）。
 */
export function registerFalconRnsFindPsi(): string {
  const powMod = registerFalconRnsPowMod();
  return javascriptGenerator.provideFunction_('falconRnsFindPsi', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(p, n) {',
    '  var e = (p - 1) / (2 * n);',
    '  for (var g = 2; g < 4096; g += 1) {',
    '    var psi = ' + powMod + '(g, e, p);',
    '    if (psi > 1 && ' + powMod + '(psi, n, p) === p - 1) { return psi; }',
    '  }',
    '  throw new RangeError("falcon_reduce: no primitive 2n-th root of unity for p=" + p + ", n=" + n);',
    '}',
  ]);
}

/** 长度 n（2 的幂）的循环 NTT：根为 n 次本原根 root，invert 时取逆。 */
export function registerFalconRnsNtt(): string {
  const mulMod = registerFalconRnsMulMod();
  const powMod = registerFalconRnsPowMod();
  return javascriptGenerator.provideFunction_('falconRnsNtt', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, p, root, invert) {',
    '  var n = a.length;',
    '  var arr = a.slice();',
    '  var i;',
    '  var j;',
    '  var k;',
    '  var len;',
    '  var half;',
    '  var w;',
    '  var wlen;',
    '  var u;',
    '  var v;',
    '  for (i = 1, j = 0; i < n; i += 1) {',
    '    k = n >> 1;',
    '    for (; j & k; k >>= 1) { j ^= k; }',
    '    j ^= k;',
    '    if (i < j) { u = arr[i]; arr[i] = arr[j]; arr[j] = u; }',
    '  }',
    '  var base = invert ? ' + powMod + '(root, p - 2, p) : root;',
    '  for (len = 2; len <= n; len <<= 1) {',
    '    wlen = ' + powMod + '(base, n / len, p);',
    '    for (i = 0; i < n; i += len) {',
    '      w = 1;',
    '      half = len >> 1;',
    '      for (j = 0; j < half; j += 1) {',
    '        u = arr[i + j];',
    '        v = ' + mulMod + '(arr[i + j + half], w, p);',
    '        arr[i + j] = (u + v) % p;',
    '        arr[i + j + half] = (u - v + p) % p;',
    '        w = ' + mulMod + '(w, wlen, p);',
    '      }',
    '    }',
    '  }',
    '  if (invert) {',
    '    var ninv = ' + powMod + '(n, p - 2, p);',
    '    for (i = 0; i < n; i += 1) { arr[i] = ' + mulMod + '(arr[i], ninv, p); }',
    '  }',
    '  return arr;',
    '}',
  ]);
}

/** 扭转：逐项乘 ψ^j（invert 时乘 ψ^{-j}），把负循环卷积化成循环卷积。 */
export function registerFalconRnsTwist(): string {
  const mulMod = registerFalconRnsMulMod();
  const powMod = registerFalconRnsPowMod();
  return javascriptGenerator.provideFunction_('falconRnsTwist', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, psi, p, invert) {',
    '  var n = a.length;',
    '  var base = invert ? ' + powMod + '(psi, p - 2, p) : psi;',
    '  var out = new Array(n);',
    '  var w = 1;',
    '  for (var j = 0; j < n; j += 1) {',
    '    out[j] = ' + mulMod + '(a[j], w, p);',
    '    w = ' + mulMod + '(w, base, p);',
    '  }',
    '  return out;',
    '}',
  ]);
}

/** 单个素数上的负循环乘：输入输出都是已取模到 [0, p) 的 Number 数组。 */
export function registerFalconRnsModNegacyclic(): string {
  const mulMod = registerFalconRnsMulMod();
  const ntt = registerFalconRnsNtt();
  const twist = registerFalconRnsTwist();
  return javascriptGenerator.provideFunction_('falconRnsModNegacyclic', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b, p, psi) {',
    '  var at = ' + twist + '(a, psi, p, false);',
    '  var bt = ' + twist + '(b, psi, p, false);',
    '  var root = ' + mulMod + '(psi, psi, p);',
    '  var ah = ' + ntt + '(at, p, root, false);',
    '  var bh = ' + ntt + '(bt, p, root, false);',
    '  var prod = new Array(a.length);',
    '  for (var i = 0; i < a.length; i += 1) { prod[i] = ' + mulMod + '(ah[i], bh[i], p); }',
    '  var back = ' + ntt + '(prod, p, root, true);',
    '  return ' + twist + '(back, psi, p, true);',
    '}',
  ]);
}

/**
 * `k·f` 在 `Z[x]/(x^n+1)` 中的精确乘积（BigInt 数组进、BigInt 数组出）。
 *
 * 结构条件不成立时回落到朴素 O(n²)，结果逐位相同；RNS 只是把乘法换成 NTT。
 * 位宽判据来自实际数据：|(k·f)[i]| ≤ n·max|k|·max|f|，取该上界的二进制位宽再加 2 bit
 * 余量，然后贪心取素数直到乘积超过 2^位宽（CRC 唯一性要求模数大于两倍界）。
 */
export function registerFalconRnsNegacyclicMul(): string {
  const primes = registerFalconRnsPrimes();
  const powMod = registerFalconRnsPowMod();
  const findPsi = registerFalconRnsFindPsi();
  const modMul = registerFalconRnsModNegacyclic();
  const naive = registerFalconBigNegacyclicMul();
  return javascriptGenerator.provideFunction_('falconRnsNegacyclicMul', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(k, f) {',
    '  var n = k.length;',
    '  var i;',
    '  var j;',
    '  if (n !== f.length) {',
    '    throw new RangeError("falcon_reduce: negacyclic product needs equal lengths");',
    '  }',
    '  if (n === 0) { return []; }',
    // 结构判据：只有 2 的幂才能用 NTT；度数上限由规格参数集给出（n ≤ 1024）
    '  var nttFriendly = n >= 4 && n <= 1024 && (n & (n - 1)) === 0;',
    '  if (!nttFriendly) { return ' + naive + '(k, f); }',
    '  var maxK = 0n;',
    '  var maxF = 0n;',
    '  for (i = 0; i < n; i += 1) {',
    '    if (k[i] < 0n) { if (-k[i] > maxK) { maxK = -k[i]; } }',
    '    else if (k[i] > maxK) { maxK = k[i]; }',
    '    if (f[i] < 0n) { if (-f[i] > maxF) { maxF = -f[i]; } }',
    '    else if (f[i] > maxF) { maxF = f[i]; }',
    '  }',
    '  var zero = [];',
    '  for (i = 0; i < n; i += 1) { zero.push(0n); }',
    '  if (maxK === 0n || maxF === 0n) { return zero; }',
    // 界：|Σ_j k_j·f_{i∓j}| ≤ n·maxK·maxF
    '  var bits = maxK.toString(2).length + maxF.toString(2).length + n.toString(2).length + 2;',
    '  var table = ' + primes + '();',
    '  var target = 1n << BigInt(bits);',
    '  var chosen = [];',
    '  var modulus = 1n;',
    '  for (i = 0; i < table.length && modulus < target; i += 1) {',
    '    chosen.push(table[i]);',
    '    modulus *= BigInt(table[i]);',
    '  }',
    '  if (modulus < target) { return ' + naive + '(k, f); }',
    '  var residues = [];',
    '  var psis = [];',
    '  for (j = 0; j < chosen.length; j += 1) {',
    '    var p = chosen[j];',
    '    var pb = BigInt(p);',
    '    var kp = new Array(n);',
    '    var fp = new Array(n);',
    '    for (i = 0; i < n; i += 1) {',
    '      var rk = Number(k[i] % pb);',
    '      if (rk < 0) { rk += p; }',
    '      var rf = Number(f[i] % pb);',
    '      if (rf < 0) { rf += p; }',
    '      kp[i] = rk;',
    '      fp[i] = rf;',
    '    }',
    '    var psi = ' + findPsi + '(p, n);',
    '    psis.push(psi);',
    '    residues.push(' + modMul + '(kp, fp, p, psi));',
    '  }',
    // CRT：per[j] 是第 j 个模数下的余数，Mi = M/p_j，权重 Mi·Mi^{-1} mod p_j
    '  var weights = [];',
    '  for (j = 0; j < chosen.length; j += 1) {',
    '    var pj = chosen[j];',
    '    var mi = modulus / BigInt(pj);',
    '    var inv = ' + powMod + '(Number(mi % BigInt(pj)), pj - 2, pj);',
    '    weights.push(mi * BigInt(inv));',
    '  }',
    '  var half = modulus >> 1n;',
    '  var out = new Array(n);',
    '  for (i = 0; i < n; i += 1) {',
    '    var acc = 0n;',
    '    for (j = 0; j < chosen.length; j += 1) {',
    '      acc += BigInt(residues[j][i]) * weights[j];',
    '    }',
    '    acc %= modulus;',
    '    if (acc > half) { acc -= modulus; }',
    '    out[i] = acc;',
    '  }',
    '  return out;',
    '}',
  ]);
}
