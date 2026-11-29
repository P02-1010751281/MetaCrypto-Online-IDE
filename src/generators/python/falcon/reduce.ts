/**
 * Falcon Reduce 生成器（Python）— Falcon Specification v1.2 §3.8.2，Algorithm 7
 *
 * 与 `src/generators/javascript/falcon/reduce.ts` 逐条对应：
 *
 *   - 有理数用 `fractions.Fraction`（任意精度分子/分母，自动约分）；
 *   - `ff⋆ + gg⋆` 的逆用扩展欧几里得在 Q[x] 上求，跟踪 den 的系数；
 *   - `k` 逐系数 round-half-away-from-zero，`F ← F − kf`、`G ← G − kg`；
 *   - `k = 0` 时返回，最多 64 轮；`den` 不可逆时抛错。
 *
 * 两个目标语言都走精确算术，同一输入下 `k` 与输出系数逐位相等；
 * 运算次序（先算 adj、再算 num/den、先求逆再卷乘）在两侧保持一致。
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';
import { registerFalconBigPolyBigIntArray } from './bigpoly';
import { registerFalconBigReduceFast } from './reduce-fast';

/** 有理数构造：分母为零抛错，其余交给 `Fraction` 自动约分。 */
export function registerFalconBigRat(): string {
  return pythonGenerator.provideFunction_('falcon_big_rat', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(num, den):',
    '    from fractions import Fraction',
    '    if den == 0:',
    '        raise ValueError("falcon_reduce: rational denominator is zero")',
    '    return Fraction(num, den)',
    '',
  ]);
}

export function registerFalconBigRatAdd(): string {
  const rat = registerFalconBigRat();
  return pythonGenerator.provideFunction_('falcon_big_rat_add', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b):',
    '    if a == 0:',
    '        return b',
    '    if b == 0:',
    '        return a',
    '    return ' + rat + '(a.numerator * b.denominator + b.numerator * a.denominator,',
    '                     a.denominator * b.denominator)',
    '',
  ]);
}

export function registerFalconBigRatSub(): string {
  const rat = registerFalconBigRat();
  return pythonGenerator.provideFunction_('falcon_big_rat_sub', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b):',
    '    if b == 0:',
    '        return a',
    '    return ' + rat + '(a.numerator * b.denominator - b.numerator * a.denominator,',
    '                     a.denominator * b.denominator)',
    '',
  ]);
}

export function registerFalconBigRatMul(): string {
  const rat = registerFalconBigRat();
  return pythonGenerator.provideFunction_('falcon_big_rat_mul', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b):',
    '    return ' + rat + '(a.numerator * b.numerator, a.denominator * b.denominator)',
    '',
  ]);
}

export function registerFalconBigRatDiv(): string {
  const rat = registerFalconBigRat();
  return pythonGenerator.provideFunction_('falcon_big_rat_div', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b):',
    '    if b == 0:',
    '        raise ValueError("falcon_reduce: division by zero rational")',
    '    return ' + rat + '(a.numerator * b.denominator, a.denominator * b.numerator)',
    '',
  ]);
}

/** 去掉末尾的零系数。 */
export function registerFalconBigPolyTrim(): string {
  return pythonGenerator.provideFunction_('falcon_big_poly_trim', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(p):',
    '    out = list(p)',
    '    while out and out[-1] == 0:',
    '        out.pop()',
    '    return out',
    '',
  ]);
}

export function registerFalconBigPolySub(): string {
  const trim = registerFalconBigPolyTrim();
  const zero = registerFalconBigRat();
  const sub = registerFalconBigRatSub();
  return pythonGenerator.provideFunction_('falcon_big_poly_sub', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b):',
    '    z = ' + zero + '(0, 1)',
    '    length = max(len(a), len(b))',
    '    out = []',
    '    for i in range(length):',
    '        out.append(' + sub + '(a[i] if i < len(a) else z, b[i] if i < len(b) else z))',
    '    return ' + trim + '(out)',
    '',
  ]);
}

export function registerFalconBigPolyMul(): string {
  const trim = registerFalconBigPolyTrim();
  const zero = registerFalconBigRat();
  const add = registerFalconBigRatAdd();
  const mul = registerFalconBigRatMul();
  return pythonGenerator.provideFunction_('falcon_big_poly_mul', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b):',
    '    z = ' + zero + '(0, 1)',
    '    if not a or not b:',
    '        return []',
    '    out = [z] * (len(a) + len(b) - 1)',
    '    for i in range(len(a)):',
    '        if a[i] == 0:',
    '            continue',
    '        for j in range(len(b)):',
    '            out[i + j] = ' + add + '(out[i + j], ' + mul + '(a[i], b[j]))',
    '    return ' + trim + '(out)',
    '',
  ]);
}

/** Q[x] 上的带余除法：返回 `[q, r]`，`a = q·b + r`、`deg r < deg b`。 */
export function registerFalconBigPolyDivMod(): string {
  const trim = registerFalconBigPolyTrim();
  const zero = registerFalconBigRat();
  const add = registerFalconBigRatAdd();
  const sub = registerFalconBigRatSub();
  const mul = registerFalconBigRatMul();
  const div = registerFalconBigRatDiv();
  return pythonGenerator.provideFunction_('falcon_big_poly_divmod', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b):',
    '    z = ' + zero + '(0, 1)',
    '    r = ' + trim + '(a)',
    '    d = ' + trim + '(b)',
    '    if not d:',
    '        raise ValueError("falcon_reduce: polynomial division by zero")',
    '    q = [z] * max(0, len(r) - len(d) + 1)',
    '    while len(r) >= len(d):',
    '        shift = len(r) - len(d)',
    '        c = ' + div + '(r[-1], d[-1])',
    '        q[shift] = ' + add + '(q[shift], c)',
    '        for j in range(len(d)):',
    '            r[j + shift] = ' + sub + '(r[j + shift], ' + mul + '(c, d[j]))',
    '        r = ' + trim + '(r)',
    '    return [' + trim + '(q), r]',
    '',
  ]);
}

/** 扩展欧几里得：返回 `[g, s, t]`，满足 `g = s·a + t·b`。 */
export function registerFalconBigPolyXgcd(): string {
  const trim = registerFalconBigPolyTrim();
  const zero = registerFalconBigRat();
  const divMod = registerFalconBigPolyDivMod();
  const sub = registerFalconBigPolySub();
  const mul = registerFalconBigPolyMul();
  return pythonGenerator.provideFunction_('falcon_big_poly_xgcd', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b):',
    '    z = ' + zero + '(0, 1)',
    '    one = ' + zero + '(1, 1)',
    '    r0 = ' + trim + '(a)',
    '    r1 = ' + trim + '(b)',
    '    s0 = [one]',
    '    s1 = [z]',
    '    t0 = [z]',
    '    t1 = [one]',
    '    while r1:',
    '        q, r = ' + divMod + '(r0, r1)',
    '        r0, r1 = r1, r',
    '        s0, s1 = s1, ' + sub + '(s0, ' + mul + '(q, s1))',
    '        t0, t1 = t1, ' + sub + '(t0, ' + mul + '(q, t1))',
    '    return [r0, s0, t0]',
    '',
  ]);
}

/** 求 `a^{-1} mod phi`（Q[x] 中）；gcd 不是非零常数时抛错。 */
export function registerFalconBigPolyInvMod(): string {
  const trim = registerFalconBigPolyTrim();
  const zero = registerFalconBigRat();
  const xgcd = registerFalconBigPolyXgcd();
  const divMod = registerFalconBigPolyDivMod();
  const mul = registerFalconBigRatMul();
  const div = registerFalconBigRatDiv();
  return pythonGenerator.provideFunction_('falcon_big_poly_inv_mod', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, phi):',
    '    g, s, _t = ' + xgcd + '(a, phi)',
    '    g = ' + trim + '(g)',
    '    if len(g) != 1 or g[0] == 0:',
    '        raise ValueError("falcon_reduce: ff* + gg* is not invertible in Q[x]/(x^n+1)")',
    '    scale = ' + div + '(' + zero + '(1, 1), g[0])',
    '    scaled = [' + mul + '(value, scale) for value in s]',
    '    _q, r = ' + divMod + '(scaled, phi)',
    '    return ' + trim + '(r)',
    '',
  ]);
}

/** `Z[x]/(x^n+1)` 的系数乘法：高次项回绕取负。 */
export function registerFalconBigNegacyclicMul(): string {
  return pythonGenerator.provideFunction_('falcon_big_negacyclic_mul', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b):',
    '    n = len(a)',
    '    out = [0] * n',
    '    for i in range(n):',
    '        if a[i] == 0:',
    '            continue',
    '        for j in range(n):',
    '            k = i + j',
    '            if k < n:',
    '                out[k] += a[i] * b[j]',
    '            else:',
    '                out[k - n] -= a[i] * b[j]',
    '    return out',
    '',
  ]);
}

/** Q 系数版本的 negacyclic 乘法。 */
export function registerFalconBigNegacyclicMulRat(): string {
  const zero = registerFalconBigRat();
  const add = registerFalconBigRatAdd();
  const sub = registerFalconBigRatSub();
  const mul = registerFalconBigRatMul();
  return pythonGenerator.provideFunction_('falcon_big_negacyclic_mul_rat', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b):',
    '    z = ' + zero + '(0, 1)',
    '    n = len(a)',
    '    out = [z] * n',
    '    for i in range(n):',
    '        if a[i] == 0:',
    '            continue',
    '        for j in range(n):',
    '            k = i + j',
    '            term = ' + mul + '(a[i], b[j])',
    '            if k < n:',
    '                out[k] = ' + add + '(out[k], term)',
    '            else:',
    '                out[k - n] = ' + sub + '(out[k - n], term)',
    '    return out',
    '',
  ]);
}

/** 伴随 `a⋆`：`adj[0] = a[0]`、`adj[i] = −a[n−i]`（i ≥ 1）。 */
export function registerFalconBigAdj(): string {
  return pythonGenerator.provideFunction_('falcon_big_adj', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a):',
    '    n = len(a)',
    '    out = [a[0]]',
    '    for i in range(1, n):',
    '        out.append(-a[n - i])',
    '    return out',
    '',
  ]);
}

/** round-half-away-from-zero；输入必须是 `Fraction`。 */
export function registerFalconBigRoundHalfAway(): string {
  return pythonGenerator.provideFunction_('falcon_big_round_half_away', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(value):',
    '    p = value.numerator',
    '    q = value.denominator',
    '    if p >= 0:',
    '        return (2 * p + q) // (2 * q)',
    '    return -((-2 * p + q) // (2 * q))',
    '',
  ]);
}

/** Algorithm 7 本体：输入 F, G, f, g，输出 `[F_reduced, G_reduced]` 的拼接。 */
export function registerFalconBigReduce(): string {
  const bigArray = registerFalconBigPolyBigIntArray();
  const zero = registerFalconBigRat();
  const rat = registerFalconBigRat();
  const negacyclic = registerFalconBigNegacyclicMul();
  const negacyclicRat = registerFalconBigNegacyclicMulRat();
  const adj = registerFalconBigAdj();
  const invMod = registerFalconBigPolyInvMod();
  const round = registerFalconBigRoundHalfAway();
  return pythonGenerator.provideFunction_('falcon_big_reduce', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(F, G, f, g):',
    '    Fb = ' + bigArray + '(F, "falcon_reduce F")',
    '    Gb = ' + bigArray + '(G, "falcon_reduce G")',
    '    fb = ' + bigArray + '(f, "falcon_reduce f")',
    '    gb = ' + bigArray + '(g, "falcon_reduce g")',
    '    n = len(fb)',
    '    if n < 1:',
    '        raise ValueError("falcon_reduce: polynomials must be non-empty")',
    '    if len(Fb) != n or len(Gb) != n or len(gb) != n:',
    '        raise ValueError("falcon_reduce: all four polynomials must have the same length n")',
    '    z = ' + zero + '(0, 1)',
    '    one = ' + zero + '(1, 1)',
    '    phi = [z] * (n + 1)',
    '    phi[0] = one',
    '    phi[n] = one',
    '    rounds = 0',
    '    while True:',
    '        if rounds >= 64:',
    '            raise ValueError("falcon_reduce: k did not reach 0 within 64 rounds")',
    '        af = ' + adj + '(fb)',
    '        ag = ' + adj + '(gb)',
    '        numF = ' + negacyclic + '(Fb, af)',
    '        numG = ' + negacyclic + '(Gb, ag)',
    '        denF = ' + negacyclic + '(fb, af)',
    '        denG = ' + negacyclic + '(gb, ag)',
    '        num = [numF[i] + numG[i] for i in range(n)]',
    '        den = [denF[i] + denG[i] for i in range(n)]',
    '        if all(value == 0 for value in den):',
    '            raise ValueError("falcon_reduce: ff* + gg* is zero, so it is not invertible")',
    '        numRat = [' + rat + '(value, 1) for value in num]',
    '        denRat = [' + rat + '(value, 1) for value in den]',
    '        inv = ' + invMod + '(denRat, phi)',
    '        kRat = ' + negacyclicRat + '(numRat, inv)',
    '        k = [' + round + '(value) for value in kRat]',
    '        if all(value == 0 for value in k):',
    '            return Fb + Gb',
    '        kf = ' + negacyclic + '(k, fb)',
    '        kg = ' + negacyclic + '(k, gb)',
    '        Fb = [Fb[i] - kf[i] for i in range(n)]',
    '        Gb = [Gb[i] - kg[i] for i in range(n)]',
    '        rounds += 1',
    '',
  ]);
}

pythonGenerator.forBlock['falcon_reduce'] = function (
  block: Block,
): [string, Order] {
  const parts = (['F', 'G', 'f', 'g'] as const).map(
    (port) => pythonGenerator.valueToCode(block, port, Order.ATOMIC) || '[]',
  );
  // MODE 缺省为 exact：与加入该字段前的既有工作区保持同一语义。
  const mode = block.getFieldValue('MODE') || 'exact';
  const fn =
    mode === 'fast' ? registerFalconBigReduceFast() : registerFalconBigReduce();
  return [`${fn}(${parts.join(', ')})`, Order.FUNCTION_CALL];
};