/**
 * Falcon NTRUSolve 生成器（JavaScript）— Algorithm 6，Falcon Specification v1.2 §3.8.2
 *
 * 结构与原文逐行对应：
 *
 *   1: if n = 1                                  → 扩展欧几里得，`u·f − v·g = gcd`
 *   3–4: gcd ≠ 1 → abort                         → 抛 `RangeError`，不返回部分结果
 *   5: (F, G) ← (vq, uq)
 *   8–9: f′ ← N(f), g′ ← N(g)                    → 式 (3.25)：`N(f) = f0² − x·f1²`
 *  10: 递归一层                                   → 环次数减半
 *  11–12: F ← F′(x²)·g(−x)、G ← G′(x²)·f(−x)      → 升维后与 `g(−x)`/`f(−x)` 在 Z[x]/(x^n+1) 中相乘
 *  13: Reduce(f, g, F, G)                       → 复用 `fast` 路径（规格 §4.4 的近似规约）
 *
 * 系数是任意精度：`BigInt` 全程参与，没有一处转 `number`。
 * 多项式乘法复用 `rns.ts` 的 RNS + NTT（结构条件不成立时它自己回落到朴素 O(n²)）。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

import { registerFalconBigPolyBigIntArray } from './bigpoly';
import { registerFalconRnsNegacyclicMul } from './rns';
import { registerFalconBigReduceFast } from './reduce-fast';

/** `f(−x)`：奇数项取负。 */
export function registerFalconBigNegX(): string {
  return javascriptGenerator.provideFunction_('falconBigNegX', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a) {',
    '  var out = new Array(a.length);',
    '  for (var i = 0; i < a.length; i += 1) {',
    '    out[i] = (i % 2 === 0) ? a[i] : -a[i];',
    '  }',
    '  return out;',
    '}',
  ]);
}

/**
 * 域范数 N(f)：长度 n → n/2，按式 (3.25) `N(f) = f0² − x·f1²`，
 * 其中 `f0`、`f1` 是偶数项与奇数项（`f(x) = f0(x²) + x·f1(x²)`）。
 * `x·q` 在 K = Z[x]/(x^{n/2}+1) 中把末项折回首项并取负（`x^{n/2} = −1`）。
 */
export function registerFalconBigNorm(): string {
  const mul = registerFalconRnsNegacyclicMul();
  return javascriptGenerator.provideFunction_('falconBigNorm', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a) {',
    '  var n = a.length;',
    '  if (n < 2 || n % 2 !== 0) {',
    '    throw new RangeError("falcon_ntrusolve: norm needs an even length, got " + n);',
    '  }',
    '  var m = n / 2;',
    '  var f0 = new Array(m);',
    '  var f1 = new Array(m);',
    '  for (var i = 0; i < m; i += 1) {',
    '    f0[i] = a[2 * i];',
    '    f1[i] = a[2 * i + 1];',
    '  }',
    '  var p = ' + mul + '(f0, f0);',
    '  var q = ' + mul + '(f1, f1);',
    '  var out = new Array(m);',
    // N = p − x·q；x·q 的首项是 −q[m−1]，其余是 q[i−1]
    '  out[0] = p[0] + q[m - 1];',
    '  for (var j = 1; j < m; j += 1) {',
    '    out[j] = p[j] - q[j - 1];',
    '  }',
    '  return out;',
    '}',
  ]);
}

/** `F′(x²)`：把长度 m 的多项式升维成长度 2m，奇数位补 0。 */
export function registerFalconBigLiftEven(): string {
  return javascriptGenerator.provideFunction_('falconBigLiftEven', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a) {',
    '  var m = a.length;',
    '  var out = new Array(2 * m);',
    '  for (var i = 0; i < m; i += 1) {',
    '    out[2 * i] = a[i];',
    '    out[2 * i + 1] = 0n;',
    '  }',
    '  return out;',
    '}',
  ]);
}

/**
 * Algorithm 6 本体。返回 `[F, G]` 的拼接（长度 `2n`）。
 *
 * 递归实现成一个内部函数 `solve`，`q` 从外层作用域捕获；每层把环次数减半，
 * 到 n = 1 时用扩展欧几里得解 `u·f − v·g = gcd`，再逐层升维并用 Reduce 收小。
 */
function buildNtruSolveLines(soft: boolean): string[] {
  const bigArray = registerFalconBigPolyBigIntArray();
  const negX = registerFalconBigNegX();
  const norm = registerFalconBigNorm();
  const liftEven = registerFalconBigLiftEven();
  const mul = registerFalconRnsNegacyclicMul();
  const reduceFast = registerFalconBigReduceFast();
  return [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(f, g, q) {',
    '  var fb = ' + bigArray + '(f, "falcon_ntrusolve f");',
    '  var gb = ' + bigArray + '(g, "falcon_ntrusolve g");',
    '  var qb = BigInt(q);',
    '  var n = fb.length;',
    '  if (n < 1) { throw new RangeError("falcon_ntrusolve: polynomials must be non-empty"); }',
    '  if (gb.length !== n) {',
    '    throw new RangeError("falcon_ntrusolve: f and g must have the same length n");',
    '  }',
    '  if ((n & (n - 1)) !== 0) {',
    '    throw new RangeError("falcon_ntrusolve: n must be a power of two, got " + n);',
    '  }',
    '  if (qb <= 0n) { throw new RangeError("falcon_ntrusolve: q must be positive"); }',
    '  function egcd(a, b) {',
    '    var oldR = a;',
    '    var r = b;',
    '    var oldS = 1n;',
    '    var s = 0n;',
    '    var oldT = 0n;',
    '    var t = 1n;',
    '    while (r !== 0n) {',
    '      var quo = oldR / r;',
    '      var next = oldR - quo * r;',
    '      oldR = r;',
    '      r = next;',
    '      next = oldS - quo * s;',
    '      oldS = s;',
    '      s = next;',
    '      next = oldT - quo * t;',
    '      oldT = t;',
    '      t = next;',
    '    }',
    '    return [oldR, oldS, oldT];',
    '  }',
    '  function solve(fa, ga) {',
    '    var m = fa.length;',
    '    if (m === 1) {',
    '      var eg = egcd(fa[0], ga[0]);',
    '      var d = eg[0];',
    '      var u = eg[1];',
    '      var v = -eg[2];',
    '      if (d < 0n) { d = -d; u = -u; v = -v; }',
    '      if (d !== 1n) {',
    ...(soft
      ? ['        return null;']
      : [
          '        throw new RangeError(',
          '          "falcon_ntrusolve: gcd(f, g) = " + d.toString() + " at the bottom level, so the equation has no solution",',
          '        );',
        ]),
    '      }',
    '      return [v * qb, u * qb];',
    '    }',
    '    var half = solve(' + norm + '(fa), ' + norm + '(ga));',
    ...(soft ? ['    if (half === null) { return null; }'] : []),
    '    var upperF = ' + mul + '(' + liftEven + '(half.slice(0, m / 2)), ' + negX + '(ga));',
    '    var upperG = ' + mul + '(' + liftEven + '(half.slice(m / 2)), ' + negX + '(fa));',
    '    return ' + reduceFast + '(upperF, upperG, fa, ga);',
    '  }',
    '  return solve(fb, gb);',
    '}',
  ];
}

/** Algorithm 6 本体：`f, g` 是 BigPoly，返回 `[F | G]`（长度 `2n`）。 */
export function registerFalconBigNtruSolve(): string {
  return javascriptGenerator.provideFunction_(
    'falconBigNtruSolve',
    buildNtruSolveLines(false),
  );
}

/**
 * 可空变体：底层 `gcd(f, g) ≠ 1` 时返回 `null`，对应原文第 3–4 行的 `abort and return ⊥`。
 *
 * 只给 `NTRUGen`（Algorithm 5 第 12–14 行）用：那里 `(F, G) = ⊥` 是 **restart**，
 * 不是调用错误。参数校验（n 不是 2 的幂、q ≤ 0 等）仍然抛错，不吞成 `null`。
 */
export function registerFalconBigNtruSolveTry(): string {
  return javascriptGenerator.provideFunction_(
    'falconBigNtruSolveTry',
    buildNtruSolveLines(true),
  );
}

javascriptGenerator.forBlock['falcon_ntrusolve'] = function (
  block: Block,
): [string, Order] {
  const parts = (['f', 'g', 'q'] as const).map(
    (port) => javascriptGenerator.valueToCode(block, port, Order.ATOMIC) || '0',
  );
  const fn = registerFalconBigNtruSolve();
  return [fn + '(' + parts.join(', ') + ')', Order.FUNCTION_CALL];
};
