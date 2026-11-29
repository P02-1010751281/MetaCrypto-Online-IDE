/**
 * Falcon Keygen 生成器（Python）— Algorithm 4，Falcon Specification v1.2 §3.8.1
 *
 * 与 `src/generators/javascript/falcon/keygen.ts` 逐行对应，差别只有语言层面：
 * Python 整数任意精度，`%` 直接给出非负余数，因此不需要 `BigInt` 包装；
 * 其余校验、循环次序与折叠下标逐字相同。
 *
 * 原文行号对照：
 *   1    : NTRUGen → `falcon_big_ntrugen`
 *   2–4  : B̂ 与 G = B̂ × B̂*  → `falcon_gram`
 *   9–10 : h = g·f^{-1} mod q → 扩展欧几里得，不要求 q ≡ 1 mod 2n
 *   5–7  : ﬀLDL* 与归一化     → 既有 `falcon_ffldl` 与 `falcon_ffsampling`
 *
 * `falcon_gram` 同样拒绝 |系数| > 2^53：Python 的 FFT 走 float，超过双精度整数范围
 * 后会静默丢位，与 JS 侧口径不一致。两侧都在入口抛错。
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';

import { registerFalconBigNtruGen } from './ntrugen';
import { registerFalconFftForward } from './fft-forward';

export function registerFalconKeyGen(): string {
  const ntruGen = registerFalconBigNtruGen();
  return pythonGenerator.provideFunction_('falcon_keygen', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(n, q, stream):',
    '    kg = ' + ntruGen + '(n, q, stream)',
    '    if not isinstance(kg, list) or len(kg) != 4 * n:',
    '        raise ValueError("falcon_keygen: NTRUGen must return 4n coefficients")',
    '',
    '    def reduce(v):',
    '        return v % q',
    '',
    '    def trim(a):',
    '        end = len(a)',
    '        while end > 0 and a[end - 1] == 0:',
    '            end -= 1',
    '        return a[:end]',
    '',
    '    def invert(a):',
    '        old_r, r = a % q, q',
    '        old_s, s = 1, 0',
    '        while r != 0:',
    '            quo = old_r // r',
    '            old_r, r = r, old_r - quo * r',
    '            old_s, s = s, old_s - quo * s',
    '        if old_r != 1:',
    '            raise ValueError("falcon_keygen: q must be prime (no modular inverse exists)")',
    '        return old_s % q',
    '',
    '    def div_rem(a, b):',
    '        rest = list(a)',
    '        db = len(b) - 1',
    '        inv_lead = invert(b[db])',
    '        qlen = len(rest) - db',
    '        quo = [0] * qlen if qlen > 0 else []',
    '        for k in range(len(rest) - 1, db - 1, -1):',
    '            if rest[k] == 0:',
    '                continue',
    '            coeff = (rest[k] * inv_lead) % q',
    '            quo[k - db] = coeff',
    '            for i in range(db + 1):',
    '                idx = k - db + i',
    '                rest[idx] = (rest[idx] - coeff * b[i]) % q',
    '        return trim(quo), trim(rest)',
    '',
    '    def mul_neg(a, b, out_len):',
    '        out = [0] * out_len',
    '        for i, ai in enumerate(a):',
    '            if ai == 0:',
    '                continue',
    '            for j, bj in enumerate(b):',
    '                if bj == 0:',
    '                    continue',
    '                k = i + j',
    '                term = ai * bj',
    '                if k < out_len:',
    '                    out[k] += term',
    '                else:',
    '                    out[k - out_len] -= term',
    '        return [reduce(v) for v in out]',
    '',
    '    f_mod = trim([reduce(v) for v in kg[:n]])',
    '    if not f_mod:',
    '        raise ValueError("falcon_keygen: f is zero mod q, so it has no inverse")',
    '    phi = [0] * (n + 1)',
    '    phi[0] = 1',
    '    phi[n] = 1',
    '    r0, r1 = phi, f_mod',
    '    s0, s1 = [0], [1]',
    '    while r1:',
    '        quo, rem = div_rem(r0, r1)',
    '        prod = mul_neg(quo, s1, n)',
    '        nxt = [reduce((s0[i] if i < len(s0) else 0) - prod[i]) for i in range(n)]',
    '        r0, r1 = r1, rem',
    '        s0, s1 = s1, trim(nxt)',
    '    if len(r0) != 1 or r0[0] == 0:',
    '        raise ValueError(',
    '            "falcon_keygen: gcd(f, x^n+1) is not a unit mod q, so f is not invertible"',
    '        )',
    '    c_inv = invert(r0[0])',
    '    finv = [0] * n',
    '    for j in range(min(len(s0), n)):',
    '        finv[j] = reduce(s0[j] * c_inv)',
    '    h = mul_neg(trim([reduce(v) for v in kg[n:2 * n]]), finv, n)',
    '    return list(kg[:4 * n]) + list(h)',
    '',
  ]);
}

export function registerFalconGram(): string {
  const fft = registerFalconFftForward();
  return pythonGenerator.provideFunction_('falcon_gram', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(sk, n):',
    '    if not isinstance(sk, list):',
    '        raise TypeError("falcon_gram: sk must be an array of coefficients")',
    '    if isinstance(n, bool) or not isinstance(n, int) or n < 2 or (n & (n - 1)) != 0:',
    '        raise ValueError("falcon_gram: n must be an integer power of two >= 2")',
    '    if len(sk) < 4 * n:',
    '        raise ValueError(',
    '            "falcon_gram: sk must have at least 4n coefficients, got %d" % len(sk)',
    '        )',
    '    LIMIT = 9007199254740991',
    '',
    '    def to_number(v, idx):',
    '        if isinstance(v, bool) or not isinstance(v, int):',
    '            raise TypeError("falcon_gram: coefficient %d is not an integer" % idx)',
    '        if v > LIMIT or v < -LIMIT:',
    '            raise ValueError(',
    '                "falcon_gram: coefficient %d does not fit in a double; reduce f, g, F, G first (Algorithm 7)"',
    '                % idx',
    '            )',
    '        return v',
    '',
    '    coeffs = [to_number(sk[i], i) for i in range(4 * n)]',
    '    fh = ' + fft + '(coeffs[0:n])',
    '    gh = ' + fft + '(coeffs[n:2 * n])',
    '    Fh = ' + fft + '(coeffs[2 * n:3 * n])',
    '    Gh = ' + fft + '(coeffs[3 * n:4 * n])',
    '    out = [0.0] * (6 * n)',
    '    for k in range(n):',
    '        fr, fi = fh[2 * k], fh[2 * k + 1]',
    '        gr, gi = gh[2 * k], gh[2 * k + 1]',
    '        Fr, Fi = Fh[2 * k], Fh[2 * k + 1]',
    '        Gr, Gi = Gh[2 * k], Gh[2 * k + 1]',
    '        out[2 * k] = gr * gr + gi * gi + fr * fr + fi * fi',
    '        out[2 * k + 1] = 0.0',
    '        out[2 * n + 2 * k] = Gr * gr + Gi * gi + Fr * fr + Fi * fi',
    '        out[2 * n + 2 * k + 1] = Gi * gr - Gr * gi + Fi * fr - Fr * fi',
    '        out[4 * n + 2 * k] = Gr * Gr + Gi * Gi + Fr * Fr + Fi * Fi',
    '        out[4 * n + 2 * k + 1] = 0.0',
    '    return out',
    '',
  ]);
}

pythonGenerator.forBlock['falcon_keygen'] = function (
  block: Block,
): [string, Order] {
  const parts = (['N', 'Q', 'STREAM'] as const).map(
    (port) => pythonGenerator.valueToCode(block, port, Order.ATOMIC) || '0',
  );
  const fn = registerFalconKeyGen();
  return [`${fn}(${parts.join(', ')})`, Order.FUNCTION_CALL];
};

pythonGenerator.forBlock['falcon_gram'] = function (
  block: Block,
): [string, Order] {
  const sk = pythonGenerator.valueToCode(block, 'SK', Order.ATOMIC) || '[]';
  const n = pythonGenerator.valueToCode(block, 'N', Order.ATOMIC) || '0';
  const fn = registerFalconGram();
  return [`${fn}(${sk}, ${n})`, Order.FUNCTION_CALL];
};
