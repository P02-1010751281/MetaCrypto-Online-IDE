/**
 * Falcon NTRUGen 生成器（Python）— Algorithm 5，Falcon Specification v1.2 §3.8.2
 *
 * 与 `src/generators/javascript/falcon/ntrugen.ts` 逐行对应，差别只有语言层面：
 * Python 整数任意精度，`//` 与 `%` 直接给出非负余数；`math.sqrt` 与 JS 的
 * `Math.sqrt` 都是正确舍入，因此 `σ*` 在两语言里是同一个 double。
 *
 * 原文行号对照：
 *   1   : σ* = 1.17·√(q/8192)，`4096/n` 个 SamplerZ 求和得到 σ_{f,g}（式 3.29）
 *   2–6 : f、g 逐系数交错采样，共享同一条流的游标
 *   7   : f 模 q 可逆 ⇔ gcd(f, x^n+1) = 1（与 NTT 无零系数等价）
 *   9–10: γ ≤ 1.17·√q，内积用式 (3.9)（含 1/n 因子）
 *   12–14: NTRUSolve 返回 None（原文 ⊥）则 restart
 *
 * 跨语言口径：`f`、`g` 是纯整数采样，同一段字节逐位相同；`F`、`G` 走 NTRUSolve 的 `fast` 规约
 * （按规格 §4.4 用双精度算 `k`），只保证满足式 (3.15)，不保证两种语言逐位一致。
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';

import { registerFalconSamplerZOnStream } from './stream';
import { registerFalconBigNtruSolveTry } from './ntrusolve';
import { registerFalconFftForward } from './fft-forward';

export function registerFalconBigNtruGen(): string {
  const sampler = registerFalconSamplerZOnStream();
  const solveTry = registerFalconBigNtruSolveTry();
  const fft = registerFalconFftForward();
  return pythonGenerator.provideFunction_('falcon_big_ntrugen', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(n, q, stream):',
    '    import math',
    '    if isinstance(n, bool) or not isinstance(n, int) or n < 2:',
    '        raise ValueError("falcon_ntrugen: n must be an integer power of two >= 2")',
    '    if (n & (n - 1)) != 0:',
    '        raise ValueError("falcon_ntrugen: n must be a power of two")',
    '    if n > 4096:',
    '        raise ValueError(',
    '            "falcon_ntrugen: n must be <= 4096 so that 4096/n samples per coefficient is an integer"',
    '        )',
    '    if isinstance(q, bool) or not isinstance(q, int) or q <= 1:',
    '        raise ValueError("falcon_ntrugen: q must be an integer > 1")',
    '    SIGMA_MIN = 1.277833697',
    '    SIGMA_MAX = 1.8205',
    '    k = 4096 // n',
    '    sigma = 1.17 * math.sqrt(q / 8192)',
    '    if not (SIGMA_MIN <= sigma <= SIGMA_MAX):',
    '        raise ValueError(',
    '            "falcon_ntrugen: sigma* = 1.17*sqrt(q/8192) = %r must lie in [%r, %r]"',
    '            " because it is fed to SamplerZ; use q in roughly [9771, 19835]"',
    '            % (sigma, SIGMA_MIN, SIGMA_MAX)',
    '        )',
    '',
    '    def inv_mod(a, m):',
    '        old_r, r = a % m, m',
    '        old_s, s = 1, 0',
    '        while r != 0:',
    '            quo = old_r // r',
    '            old_r, r = r, old_r - quo * r',
    '            old_s, s = s, old_s - quo * s',
    '        if old_r != 1:',
    '            raise ValueError("falcon_ntrugen: q must be prime (no modular inverse exists)")',
    '        return old_s % m',
    '',
    '    def trim(a):',
    '        end = len(a)',
    '        while end > 0 and a[end - 1] == 0:',
    '            end -= 1',
    '        return a[:end]',
    '',
    '    def rem(a, b, m):',
    '        r = trim(a)',
    '        db = len(b) - 1',
    '        inv = inv_mod(b[db], m)',
    '        while len(r) > db:',
    '            shift = len(r) - 1 - db',
    '            coeff = (r[-1] * inv) % m',
    '            for i in range(db + 1):',
    '                idx = shift + i',
    '                r[idx] = (r[idx] - coeff * b[i]) % m',
    '            r = trim(r)',
    '        return r',
    '',
    '    def invertible(fc):',
    '        a = [0] * (n + 1)',
    '        a[0] = 1',
    '        a[n] = 1',
    '        b = trim([v % q for v in fc])',
    '        while b:',
    '            r = rem(a, b, q)',
    '            a, b = b, r',
    '        return len(a) == 1',
    '',
    '    def gamma2(fc, gc):',
    '        fh = ' + fft + '(fc)',
    '        gh = ' + fft + '(gc)',
    '        sum_sq = 0',
    '        for i in range(n):',
    '            sum_sq += fc[i] * fc[i] + gc[i] * gc[i]',
    '        a2 = 0.0',
    '        b2 = 0.0',
    '        q2 = q * q',
    '        for j in range(0, len(fh), 2):',
    '            fr = fh[j]',
    '            fi = fh[j + 1]',
    '            gr = gh[j]',
    '            gi = gh[j + 1]',
    '            den = fr * fr + fi * fi + gr * gr + gi * gi',
    '            if den <= 0:',
    '                return float("inf")',
    '            a2 += (q2 * (fr * fr + fi * fi)) / (den * den)',
    '            b2 += (q2 * (gr * gr + gi * gi)) / (den * den)',
    // γ = ∥B∥_GS：第二行的 Gram-Schmidt 分量范数平方是 a2/n + b2/n（见 JS 侧注释）。
    '        return max(float(sum_sq), (a2 + b2) / n)',
    '',
    '    bound = 1.17 * 1.17 * q',
    '    for _ in range(512):',
    '        fc = []',
    '        gc = []',
    '        for _i in range(n):',
    '            sf = 0',
    '            for _d in range(k):',
    '                sf += ' + sampler + '(0, sigma, stream)',
    '            fc.append(sf)',
    '            sg = 0',
    '            for _e in range(k):',
    '                sg += ' + sampler + '(0, sigma, stream)',
    '            gc.append(sg)',
    // §4.4.2 Filtering：Res(f, φ) 与 Res(g, φ) 必须为奇；GF(2) 上 x^n+1 = (x+1)^n，
    // 等价于系数和为奇。
    '        if sum(fc) % 2 == 0 or sum(gc) % 2 == 0:',
    '            continue',
    // 代价从低到高：范数检查只做一次 FFT，BigInt 求逆与 NTRUSolve 最贵。
    '        if gamma2(fc, gc) > bound:',
    '            continue',
    '        if not invertible(fc):',
    '            continue',
    '        solved = ' + solveTry + '(fc, gc, q)',
    '        if solved is None:',
    '            continue',
    '        return [int(v) for v in fc] + [int(v) for v in gc] + list(solved)',
    '    raise ValueError(',
    '        "falcon_ntrugen: no sample passed the parity / gamma / invertibility / NTRUSolve checks"',
    '        " in 512 attempts; supply a longer random stream"',
    '    )',
    '',
  ]);
}

pythonGenerator.forBlock['falcon_ntrugen'] = function (
  block: Block,
): [string, Order] {
  const parts = (['N', 'Q', 'STREAM'] as const).map(
    (port) => pythonGenerator.valueToCode(block, port, Order.ATOMIC) || '0',
  );
  const fn = registerFalconBigNtruGen();
  return [`${fn}(${parts.join(', ')})`, Order.FUNCTION_CALL];
};
