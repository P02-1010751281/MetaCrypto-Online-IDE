/**
 * Falcon RNS + NTT 负循环乘（Python）— Falcon Specification v1.2 §4.4「Babai's Reduction」
 *
 * 与 `src/generators/javascript/falcon/rns.ts` 逐条对应，只有语言层面的差别：
 *
 *   - Python 整数是任意精度，模乘直接写 `(a * b) % p`，不需要 15 bit 拆分；
 *   - 素数表、扭转、NTT、CRT 的判据与运算次序两侧完全一致，因此对同一输入给出
 *     **逐位相同**的整数结果（契约测试断言这一点）。
 *
 * 参数约束取自规格，没有自定阈值：`pj < 2^31`、`pj = 1 mod 2048`（2048 = 2×1024，
 * 覆盖 Falcon 最大度数，故同一张表对所有 n ≤ 1024 通用）、从 2^31 向下取。
 *
 * 何时走 RNS 只看结构条件（n 是 2 的幂、4 ≤ n ≤ 1024、位宽能被子容量覆盖），
 * 不写「n ≥ 某值」的性能阈值；条件不成立时回落到朴素 O(n²)，结果逐位相同。
 */
import { pythonGenerator } from 'blockly/python';

import { registerFalconBigNegacyclicMul } from './reduce';

/** 与 JS 侧同一张表：`p < 2^31`、`p ≡ 1 mod 2048`，从 2^31 向下取的 40 个素数。 */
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

/** 素数表：生成代码通过本函数取表。 */
export function registerFalconRnsPrimes(): string {
  return pythonGenerator.provideFunction_('falcon_rns_primes', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '():',
    '    return [',
    ...FALCON_RNS_PRIMES.map((prime) => '        ' + prime + ','),
    '    ]',
    '',
  ]);
}

/** 模幂：指数是普通 Python 整数。 */
export function registerFalconRnsPowMod(): string {
  return pythonGenerator.provideFunction_('falcon_rns_pow_mod', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, e, m):',
    '    return pow(a, e, m)',
    '',
  ]);
}

/**
 * 找 2n 次本原单位根 ψ：ψ^n = −1（mod p）。
 * p ≡ 1 mod 2n 保证存在；依次试小底数 g，取 ψ = g^((p−1)/(2n))，用 ψ^n = −1 判定。
 */
export function registerFalconRnsFindPsi(): string {
  const powMod = registerFalconRnsPowMod();
  return pythonGenerator.provideFunction_('falcon_rns_find_psi', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(p, n):',
    '    e = (p - 1) // (2 * n)',
    '    for g in range(2, 4096):',
    '        psi = ' + powMod + '(g, e, p)',
    '        if psi > 1 and ' + powMod + '(psi, n, p) == p - 1:',
    '            return psi',
    '    raise ValueError("falcon_reduce: no primitive 2n-th root of unity")',
    '',
  ]);
}

/** 长度 n（2 的幂）的循环 NTT：根为 n 次本原根 root，invert 时取逆。 */
export function registerFalconRnsNtt(): string {
  const powMod = registerFalconRnsPowMod();
  return pythonGenerator.provideFunction_('falcon_rns_ntt', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, p, root, invert):',
    '    n = len(a)',
    '    arr = list(a)',
    '    j = 0',
    '    for i in range(1, n):',
    '        k = n >> 1',
    '        while j & k:',
    '            j ^= k',
    '            k >>= 1',
    '        j ^= k',
    '        if i < j:',
    '            arr[i], arr[j] = arr[j], arr[i]',
    '    base = ' + powMod + '(root, p - 2, p) if invert else root',
    '    length = 2',
    '    while length <= n:',
    '        wlen = ' + powMod + '(base, n // length, p)',
    '        for start in range(0, n, length):',
    '            w = 1',
    '            half = length >> 1',
    '            for offset in range(half):',
    '                u = arr[start + offset]',
    '                v = (arr[start + offset + half] * w) % p',
    '                arr[start + offset] = (u + v) % p',
    '                arr[start + offset + half] = (u - v + p) % p',
    '                w = (w * wlen) % p',
    '        length <<= 1',
    '    if invert:',
    '        ninv = ' + powMod + '(n, p - 2, p)',
    '        for i in range(n):',
    '            arr[i] = (arr[i] * ninv) % p',
    '    return arr',
    '',
  ]);
}

/** 扭转：逐项乘 ψ^j（invert 时乘 ψ^{-j}）。 */
export function registerFalconRnsTwist(): string {
  const powMod = registerFalconRnsPowMod();
  return pythonGenerator.provideFunction_('falcon_rns_twist', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, psi, p, invert):',
    '    n = len(a)',
    '    base = ' + powMod + '(psi, p - 2, p) if invert else psi',
    '    out = [0] * n',
    '    w = 1',
    '    for j in range(n):',
    '        out[j] = (a[j] * w) % p',
    '        w = (w * base) % p',
    '    return out',
    '',
  ]);
}

/** 单个素数上的负循环乘：输入输出都是已取模到 [0, p) 的整数。 */
export function registerFalconRnsModNegacyclic(): string {
  const ntt = registerFalconRnsNtt();
  const twist = registerFalconRnsTwist();
  return pythonGenerator.provideFunction_('falcon_rns_mod_negacyclic', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, b, p, psi):',
    '    at = ' + twist + '(a, psi, p, False)',
    '    bt = ' + twist + '(b, psi, p, False)',
    '    root = (psi * psi) % p',
    '    ah = ' + ntt + '(at, p, root, False)',
    '    bh = ' + ntt + '(bt, p, root, False)',
    '    prod = [(ah[i] * bh[i]) % p for i in range(len(a))]',
    '    back = ' + ntt + '(prod, p, root, True)',
    '    return ' + twist + '(back, psi, p, True)',
    '',
  ]);
}

/**
 * `k·f` 在 `Z[x]/(x^n+1)` 中的精确乘积。
 * 结构条件不成立时回落到朴素 O(n²)；RNS 只换乘法方式，结果逐位相同。
 * 界：`|(k·f)[i]| ≤ n·max|k|·max|f|`，按该界取位宽再加 2 bit，贪心取素数到乘积超过 2^位宽。
 */
export function registerFalconRnsNegacyclicMul(): string {
  const primes = registerFalconRnsPrimes();
  const modMul = registerFalconRnsModNegacyclic();
  const findPsi = registerFalconRnsFindPsi();
  const naive = registerFalconBigNegacyclicMul();
  return pythonGenerator.provideFunction_('falcon_rns_negacyclic_mul', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(k, f):',
    '    n = len(k)',
    '    if n != len(f):',
    '        raise ValueError("falcon_reduce: negacyclic product needs equal lengths")',
    '    if n == 0:',
    '        return []',
    '    if n < 4 or n > 1024 or (n & (n - 1)) != 0:',
    '        return ' + naive + '(k, f)',
    '    max_k = 0',
    '    max_f = 0',
    '    for i in range(n):',
    '        if abs(k[i]) > max_k:',
    '            max_k = abs(k[i])',
    '        if abs(f[i]) > max_f:',
    '            max_f = abs(f[i])',
    '    if max_k == 0 or max_f == 0:',
    '        return [0] * n',
    '    bits = max_k.bit_length() + max_f.bit_length() + n.bit_length() + 2',
    '    target = 1 << bits',
    '    chosen = []',
    '    modulus = 1',
    '    for p in ' + primes + '():',
    '        if modulus >= target:',
    '            break',
    '        chosen.append(p)',
    '        modulus *= p',
    '    if modulus < target:',
    '        return ' + naive + '(k, f)',
    '    residues = []',
    '    for p in chosen:',
    '        kp = [k[i] % p for i in range(n)]',
    '        fp = [f[i] % p for i in range(n)]',
    '        residues.append(' + modMul + '(kp, fp, p, ' + findPsi + '(p, n)))',
    '    weights = []',
    '    for p in chosen:',
    '        mi = modulus // p',
    '        weights.append(mi * pow(mi % p, p - 2, p))',
    '    half = modulus >> 1',
    '    out = []',
    '    for i in range(n):',
    '        acc = 0',
    '        for j in range(len(chosen)):',
    '            acc += residues[j][i] * weights[j]',
    '        acc %= modulus',
    '        if acc > half:',
    '            acc -= modulus',
    '        out.append(acc)',
    '    return out',
    '',
  ]);
}
