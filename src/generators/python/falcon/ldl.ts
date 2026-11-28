/**
 * Falcon LDL⋆ / ﬀLDL⋆ 生成器（Python）— Falcon Specification v1.2 §3.8.3，
 * Algorithm 8 / Algorithm 9。
 *
 * 展平布局与本仓库 JavaScript 生成器逐条相同（见 `src/blocks/falcon/ldl.ts` 头注释）：
 * 输入三个 `TYPE_FFT_POLY`（扁平实数数组，长度 `2n`）→
 *   - `falcon_ldl` 输出长度 `6n`：`[L10 (2n) | D00 (2n) | D11 (2n)]`；
 *   - `falcon_ffldl` 输出长度 `n·(2·log₂n + 1)`：逐节点先写 `L10`，再左子树、右子树；
 *     基例 m = 2 写 `L10` 的 4 个数 + `D00`、`D11` 各 1 个数。
 *
 * ## 为什么不用 `cmath.exp` / `math.cos` 算 ζ
 *
 * CPython 的 libm 与 V8 的 libm 在部分角度上差 1 ulp（实测 n ≤ 1024 的 `(2k+1)π/n`
 * 上 cos 71 处、sin 68 处不一致），用三角函数会让两语言在低位分叉。改用与 JS 侧
 * **同序同式**的半角递推 + 3 轮 Newton 修正：只有 `+ − × ÷` 与 `math.sqrt`，
 * 前者按 IEEE-754 四则运算正确舍入、后者两个语言都要求正确舍入，故逐位相等
 * （实测 m ≤ 1024 的 4092 个分量 0 处差异，精度 1.6e-16）。
 *
 * ## 与 JavaScript 侧逐字对齐的运算次序
 *
 *   1. `L10 = ((a c + b d) + (b c − a d) i) / (c² + d²)`；
 *   2. `D11 = G11 − (|L10|²) · G00`，`|L10|² = lr² + li²`；
 *   3. `splitfft` 的 `f1` 分母写成 `2·(zr² + zi²)`，与 JS 相同；
 *   4. 不做 FMA、不重排、不把公共子表达式提到与 JS 不同的位置。
 *
 * 异常：输入非有限值 / 长度不一致 / 次数不是 2 的幂 / `G00` 某点为 0 时抛
 * `ValueError`；容器类型不对抛 `TypeError`。基例对角值出现不可忽略的虚部或两根不同值，
 * 说明输入不是自伴 Gram 矩阵，抛 `ValueError` 而不是静默取实部。
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';

function registerFalconLdl(): string {
  return pythonGenerator.provideFunction_('falcon_ldl_core', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '():',
    '    import math',
    '    BASE_TOL = 1e-9',
    '',
    '    def roots(m):',
    '        t = [0.0, 1.0, 0.0, -1.0]',
    '        cur = 2',
    '        while cur < m:',
    '            nxt = [0.0] * (4 * cur)',
    '            for j in range(cur):',
    '                a = t[2 * j]',
    '                b = t[2 * j + 1]',
    '                r = math.sqrt(a * a + b * b)',
    '                hf = (r - a) / 2',
    '                if hf < 0:',
    '                    hf = 0.0',
    '                y = math.sqrt(hf)',
    '                hg = (r + a) / 2',
    '                if hg < 0:',
    '                    hg = 0.0',
    '                x = math.sqrt(hg) if y == 0 else b / (2 * y)',
    '                nxt[2 * j] = x',
    '                nxt[2 * j + 1] = y',
    '                nxt[2 * (j + cur)] = -x',
    '                nxt[2 * (j + cur) + 1] = -y',
    '            t = nxt',
    '            cur *= 2',
    '        for k in range(m):',
    '            re = t[2 * k]',
    '            im = t[2 * k + 1]',
    '            for _ in range(3):',
    '                pr = 1.0',
    '                pi = 0.0',
    '                br = re',
    '                bi = im',
    '                e = m',
    '                while e > 0:',
    '                    if e & 1:',
    '                        nr = pr * br - pi * bi',
    '                        ni = pr * bi + pi * br',
    '                        pr = nr',
    '                        pi = ni',
    '                    sr = br * br - bi * bi',
    '                    si = 2 * br * bi',
    '                    br = sr',
    '                    bi = si',
    '                    e >>= 1',
    '                dd = re * re + im * im',
    '                qr = (pr * re + pi * im) / dd',
    '                qi = (pi * re - pr * im) / dd',
    '                qr *= m',
    '                qi *= m',
    '                sq = qr * qr + qi * qi',
    '                er = pr + 1.0',
    '                ei = pi',
    '                dr = (er * qr + ei * qi) / sq',
    '                di = (ei * qr - er * qi) / sq',
    '                re -= dr',
    '                im -= di',
    '            t[2 * k] = re',
    '            t[2 * k + 1] = im',
    '        return t',
    '',
    '    def split_fft(v, m):',
    '        hh = m // 2',
    '        t = roots(m)',
    '        f0 = [0.0] * (2 * hh)',
    '        f1 = [0.0] * (2 * hh)',
    '        for k in range(hh):',
    '            ar = v[2 * k]',
    '            ai = v[2 * k + 1]',
    '            br = v[2 * (k + hh)]',
    '            bi = v[2 * (k + hh) + 1]',
    '            zr = t[2 * k]',
    '            zi = t[2 * k + 1]',
    '            f0[2 * k] = (ar + br) / 2',
    '            f0[2 * k + 1] = (ai + bi) / 2',
    '            dr = ar - br',
    '            di = ai - bi',
    '            den = 2 * ((zr * zr) + (zi * zi))',
    '            f1[2 * k] = ((dr * zr) + (di * zi)) / den',
    '            f1[2 * k + 1] = ((di * zr) - (dr * zi)) / den',
    '        return f0, f1',
    '',
    '    def conjugate(v):',
    '        out = [0.0] * len(v)',
    '        for i in range(0, len(v), 2):',
    '            out[i] = v[i]',
    '            out[i + 1] = -v[i + 1]',
    '        return out',
    '',
    '    def check_triple(g00, g10, g11, name):',
    '        sets = (g00, g10, g11)',
    '        labels = ("G00", "G10", "G11")',
    '        for s in range(3):',
    '            v = sets[s]',
    '            if not isinstance(v, (list, tuple)):',
    '                raise TypeError(name + ": " + labels[s] +',
    '                    " must be a flat real array [re0, im0, re1, im1, ...]")',
    '            for i in range(len(v)):',
    '                x = v[i]',
    '                if isinstance(x, bool) or not isinstance(x, (int, float)):',
    '                    raise TypeError(name + ": " + labels[s] + "[" + str(i) +',
    '                        "] is not a number")',
    '                x = float(x)',
    '                if x != x or x == float("inf") or x == float("-inf"):',
    '                    raise ValueError(name + ": " + labels[s] + "[" + str(i) +',
    '                        "] is not finite")',
    '        length = len(g00)',
    '        if len(g10) != length or len(g11) != length:',
    '            raise ValueError(name +',
    '                ": G00, G10 and G11 must all have the same length")',
    '        if length < 4 or length % 4 != 0:',
    '            raise ValueError(name +',
    '                ": input length must be a positive multiple of 4 (flat [re, im] pairs), got " + str(length))',
    '        n = length // 2',
    '        if (n & (n - 1)) != 0:',
    '            raise ValueError(name +',
    '                ": the ring degree n = length / 2 must be a power of two, got " + str(n))',
    '        return n, [float(x) for x in g00], [float(x) for x in g10], [float(x) for x in g11]',
    '',
    '    def decompose(g00, g10, g11, n, name):',
    '        d00 = [0.0] * (2 * n)',
    '        l10 = [0.0] * (2 * n)',
    '        d11 = [0.0] * (2 * n)',
    '        for k in range(n):',
    '            r0 = g00[2 * k]',
    '            i0 = g00[2 * k + 1]',
    '            r1 = g10[2 * k]',
    '            i1 = g10[2 * k + 1]',
    '            r2 = g11[2 * k]',
    '            i2 = g11[2 * k + 1]',
    '            if r0 == 0 and i0 == 0:',
    '                raise ValueError(name + ": G00 is zero at FFT point " + str(k) +',
    '                    ", the LDL* decomposition is undefined there")',
    '            den = r0 * r0 + i0 * i0',
    '            lr = (r1 * r0 + i1 * i0) / den',
    '            li = (i1 * r0 - r1 * i0) / den',
    '            mag = lr * lr + li * li',
    '            sr = mag * r0',
    '            si = mag * i0',
    '            d00[2 * k] = r0',
    '            d00[2 * k + 1] = i0',
    '            l10[2 * k] = lr',
    '            l10[2 * k + 1] = li',
    '            d11[2 * k] = r2 - sr',
    '            d11[2 * k + 1] = i2 - si',
    '        return l10, d00, d11',
    '',
    '    def base_value(pair, name):',
    '        r0 = pair[0]',
    '        i0 = pair[1]',
    '        r1 = pair[2]',
    '        i1 = pair[3]',
    '        scale = max(1.0, abs(r0), abs(r1))',
    '        tol = BASE_TOL * scale',
    '        if not (abs(i0) <= tol) or not (abs(i1) <= tol):',
    '            raise ValueError(name +',
    '                ": a base-node diagonal value has a non-negligible imaginary part; G is not a self-adjoint Gram matrix")',
    '        if not (abs(r0 - r1) <= tol):',
    '            raise ValueError(name +',
    '                ": the two base-node diagonal values differ; G is not a self-adjoint Gram matrix")',
    '        return r0',
    '',
    '    def build_tree(g00, g10, g11, m, out):',
    '        l10, d00, d11 = decompose(g00, g10, g11, m, "ffLDL")',
    '        out.extend(l10)',
    '        if m == 2:',
    '            out.append(base_value(d00, "ffLDL"))',
    '            out.append(base_value(d11, "ffLDL"))',
    '            return out',
    '        lf0, lf1 = split_fft(d00, m)',
    '        rf0, rf1 = split_fft(d11, m)',
    '        build_tree(lf0, conjugate(lf1), lf0, m // 2, out)',
    '        build_tree(rf0, conjugate(rf1), rf0, m // 2, out)',
    '        return out',
    '',
    '    def ldl(g00, g10, g11):',
    '        n, v00, v10, v11 = check_triple(g00, g10, g11, "LDL")',
    '        l10, d00, d11 = decompose(v00, v10, v11, n, "LDL")',
    '        out = [0.0] * (6 * n)',
    '        for i in range(2 * n):',
    '            out[i] = l10[i]',
    '            out[2 * n + i] = d00[i]',
    '            out[4 * n + i] = d11[i]',
    '        return out',
    '',
    '    def ffldl(g00, g10, g11):',
    '        n, v00, v10, v11 = check_triple(g00, g10, g11, "ffLDL")',
    '        out = []',
    '        build_tree(v00, v10, v11, n, out)',
    '        lg = 0',
    '        t = n',
    '        while t > 1:',
    '            lg += 1',
    '            t >>= 1',
    '        expected = n * (2 * lg + 1)',
    '        if len(out) != expected:',
    '            raise ValueError("ffLDL: flattened length " + str(len(out)) +',
    '                " does not match n * (2 * log2(n) + 1) = " + str(expected))',
    '        return out',
    '',
    '    return {"ldl": ldl, "ffldl": ffldl}',
    '',
  ]);
}

pythonGenerator.forBlock['falcon_ldl'] = function (
  block: Block,
): [string, Order] {
  const g00 = pythonGenerator.valueToCode(block, 'G00', Order.ATOMIC) || '[]';
  const g10 = pythonGenerator.valueToCode(block, 'G10', Order.ATOMIC) || '[]';
  const g11 = pythonGenerator.valueToCode(block, 'G11', Order.ATOMIC) || '[]';
  const fn = registerFalconLdl();
  return [`${fn}()["ldl"](${g00}, ${g10}, ${g11})`, Order.FUNCTION_CALL];
};

pythonGenerator.forBlock['falcon_ffldl'] = function (
  block: Block,
): [string, Order] {
  const g00 = pythonGenerator.valueToCode(block, 'G00', Order.ATOMIC) || '[]';
  const g10 = pythonGenerator.valueToCode(block, 'G10', Order.ATOMIC) || '[]';
  const g11 = pythonGenerator.valueToCode(block, 'G11', Order.ATOMIC) || '[]';
  const fn = registerFalconLdl();
  return [`${fn}()["ffldl"](${g00}, ${g10}, ${g11})`, Order.FUNCTION_CALL];
};
