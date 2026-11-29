/**
 * Falcon NTRUSolve 生成器（Python）— Algorithm 6，Falcon Specification v1.2 §3.8.2
 *
 * 与 `src/generators/javascript/falcon/ntrusolve.ts` 逐行对应，差别只有语言层面：
 * Python 整数任意精度，扩展欧几里得直接用 `//` 与 `%`；多项式乘法复用
 * `rns.ts` 的 `falcon_rns_negacyclic_mul`（结构条件不成立时它自己回落到朴素 O(n²)）。
 *
 * 原文行号对照：
 *   1、3–5：n = 1 处用扩展欧几里得解 `u·f − v·g = gcd`，gcd ≠ 1 时 abort
 *   8–9：`f′ = N(f)`、`g′ = N(g)`（式 3.25：`N(f) = f0² − x·f1²`）
 *   10：环次数减半递归
 *   11–12：`F = F′(x²)·g(−x)`、`G = G′(x²)·f(−x)`
 *   13：`Reduce(f, g, F, G)`（复用 fast 路径）
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';

import { registerFalconBigPolyBigIntArray } from './bigpoly';
import { registerFalconRnsNegacyclicMul } from './rns';
import { registerFalconBigReduceFast } from './reduce-fast';

/** `f(−x)`：奇数项取负。 */
export function registerFalconBigNegX(): string {
  return pythonGenerator.provideFunction_('falcon_big_neg_x', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a):',
    '    return [a[i] if i % 2 == 0 else -a[i] for i in range(len(a))]',
    '',
  ]);
}

/** 域范数 N(f)：长度 n → n/2，式 (3.25) `N(f) = f0² − x·f1²`。 */
export function registerFalconBigNorm(): string {
  const mul = registerFalconRnsNegacyclicMul();
  return pythonGenerator.provideFunction_('falcon_big_norm', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a):',
    '    n = len(a)',
    '    if n < 2 or n % 2 != 0:',
    '        raise ValueError("falcon_ntrusolve: norm needs an even length")',
    '    m = n // 2',
    '    f0 = [a[2 * i] for i in range(m)]',
    '    f1 = [a[2 * i + 1] for i in range(m)]',
    '    p = ' + mul + '(f0, f0)',
    '    q = ' + mul + '(f1, f1)',
    '    out = [0] * m',
    '    out[0] = p[0] + q[m - 1]',
    '    for j in range(1, m):',
    '        out[j] = p[j] - q[j - 1]',
    '    return out',
    '',
  ]);
}

/** `F′(x²)`：长度 m 升维到 2m，奇数位补 0。 */
export function registerFalconBigLiftEven(): string {
  return pythonGenerator.provideFunction_('falcon_big_lift_even', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a):',
    '    out = [0] * (2 * len(a))',
    '    for i in range(len(a)):',
    '        out[2 * i] = a[i]',
    '    return out',
    '',
  ]);
}

/**
 * Algorithm 6 本体。返回 `[F, G]` 的拼接（长度 `2n`）。
 * 递归是内部函数 `solve`，`q` 由外层捕获；每层环次数减半。
 */
function buildNtruSolveLines(soft: boolean): string[] {
  const intList = registerFalconBigPolyBigIntArray();
  const negX = registerFalconBigNegX();
  const norm = registerFalconBigNorm();
  const liftEven = registerFalconBigLiftEven();
  const mul = registerFalconRnsNegacyclicMul();
  const reduceFast = registerFalconBigReduceFast();
  return [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(f, g, q):',
    '    fb = ' + intList + '(f, "falcon_ntrusolve f")',
    '    gb = ' + intList + '(g, "falcon_ntrusolve g")',
    '    qb = int(q)',
    '    n = len(fb)',
    '    if n < 1:',
    '        raise ValueError("falcon_ntrusolve: polynomials must be non-empty")',
    '    if len(gb) != n:',
    '        raise ValueError("falcon_ntrusolve: f and g must have the same length n")',
    '    if (n & (n - 1)) != 0:',
    '        raise ValueError("falcon_ntrusolve: n must be a power of two")',
    '    if qb <= 0:',
    '        raise ValueError("falcon_ntrusolve: q must be positive")',
    '    def egcd(a, b):',
    '        old_r, r = a, b',
    '        old_s, s = 1, 0',
    '        old_t, t = 0, 1',
    '        while r != 0:',
    '            quo = old_r // r',
    '            old_r, r = r, old_r - quo * r',
    '            old_s, s = s, old_s - quo * s',
    '            old_t, t = t, old_t - quo * t',
    '        return old_r, old_s, old_t',
    '    def solve(fa, ga):',
    '        m = len(fa)',
    '        if m == 1:',
    '            d, u, v = egcd(fa[0], ga[0])',
    '            v = -v',
    '            if d < 0:',
    '                d, u, v = -d, -u, -v',
    ...(soft
      ? ['            if d != 1:', '                return None']
      : [
          '            if d != 1:',
          '                raise ValueError(',
          '                    "falcon_ntrusolve: gcd(f, g) != 1 at the bottom level, so the equation has no solution"',
          '                )',
        ]),
    '            return [v * qb, u * qb]',
    '        half = solve(' + norm + '(fa), ' + norm + '(ga))',
    ...(soft ? ['        if half is None:', '            return None'] : []),
    '        upper_f = ' + mul + '(' + liftEven + '(half[: m // 2]), ' + negX + '(ga))',
    '        upper_g = ' + mul + '(' + liftEven + '(half[m // 2 :]), ' + negX + '(fa))',
    '        return ' + reduceFast + '(upper_f, upper_g, fa, ga)',
    '    return solve(fb, gb)',
    '',
  ];
}

/** Algorithm 6 本体：`f, g` 是 BigPoly，返回 `[F | G]`（长度 `2n`）。 */
export function registerFalconBigNtruSolve(): string {
  return pythonGenerator.provideFunction_(
    'falcon_big_ntrusolve',
    buildNtruSolveLines(false),
  );
}

/**
 * 可空变体：底层 `gcd(f, g) ≠ 1` 时返回 `None`，对应原文第 3–4 行的 `abort and return ⊥`。
 *
 * 只给 `NTRUGen`（Algorithm 5 第 12–14 行）用：那里 `(F, G) = ⊥` 是 **restart**，
 * 不是调用错误。参数校验（n 不是 2 的幂、q ≤ 0 等）仍然抛错，不吞成 `None`。
 */
export function registerFalconBigNtruSolveTry(): string {
  return pythonGenerator.provideFunction_(
    'falcon_big_ntrusolve_try',
    buildNtruSolveLines(true),
  );
}

pythonGenerator.forBlock['falcon_ntrusolve'] = function (
  block: Block,
): [string, Order] {
  const parts = (['f', 'g', 'q'] as const).map(
    (port) => pythonGenerator.valueToCode(block, port, Order.ATOMIC) || '0',
  );
  const fn = registerFalconBigNtruSolve();
  return [`${fn}(${parts.join(', ')})`, Order.FUNCTION_CALL];
};
