sk = None
g00 = None
g10 = None
g11 = None
tree = None
pk = None
sig = None

def shake_input_bytes(value):
    if isinstance(value, str): return value.encode("utf-8")
    if isinstance(value, (bytes, bytearray)): return bytes(value)
    if not isinstance(value, (list, tuple)) or any(isinstance(byte, bool) or not isinstance(byte, (int, float)) or not 0 <= byte <= 255 or int(byte) != byte for byte in value): raise ValueError("SHAKE input must be UTF-8 text or a byte array of integers from 0 to 255")
    return bytes(int(byte) for byte in value)

def xof_shake128(seed, out_len=168):
    if isinstance(out_len, bool) or not isinstance(out_len, (int, float)) or not 0 <= out_len <= 9007199254740991 or int(out_len) != out_len: raise ValueError("SHAKE output length must be a non-negative safe integer number of bytes")
    out_len = int(out_len)
    import hashlib
    seed = shake_input_bytes(seed)
    return hashlib.shake_128(seed).digest(out_len)

class FalconRandomStream:
    def __init__(self, data):
        if not isinstance(data, (bytes, bytearray, list, tuple)):
            raise TypeError("RandomStream: data must be bytes, bytearray or a list of bytes")
        values = list(data)
        for i, b in enumerate(values):
            if isinstance(b, bool) or not isinstance(b, int) or b < 0 or b > 255:
                raise ValueError("RandomStream: byte %d is not an integer in [0, 255]" % i)
        self.data = bytes(values)
        self.pos = 0

def falcon_sampler_z_stream(mu, sigma, stream):
    RCDT = [3024686241123004913666, 1564742784480091954050, 636254429462080897535,
        199560484645026482916, 47667343854657281903, 8595902006365044063,
        1163297957344668388, 117656387352093658, 8867391802663976,
        496969357462633, 20680885154299, 638331848991, 14602316184,
        247426747, 3104126, 28824, 198, 1]
    COEF = [0x00000004741183A3, 0x00000036548CFC06, 0x0000024FDCBF140A,
        0x0000171D939DE045, 0x0000D00CF58F6F84, 0x000680681CF796E3,
        0x002D82D8305B0FEA, 0x011111110E066FD0, 0x0555555555070F00,
        0x155555555581FF00, 0x400000000002B400, 0x7FFFFFFFFFFF4800,
        0x8000000000000000]
    LN2 = 0.6931471805599453
    SIGMA_MIN = 1.277833697
    SIGMA_MAX = 1.8205
    INV_2SIGMA2 = 1 / (2 * SIGMA_MAX * SIGMA_MAX)
    if isinstance(mu, bool) or not isinstance(mu, (int, float)):
        raise TypeError("SamplerZ: mu must be a number")
    if mu != mu or mu in (float("inf"), float("-inf")):
        raise ValueError("SamplerZ: mu must be finite")
    if not (SIGMA_MIN <= sigma <= SIGMA_MAX):
        raise ValueError("SamplerZ: sigma must lie in [1.277833697, 1.8205]")
    if not isinstance(stream, FalconRandomStream):
        raise TypeError("SamplerZ: stream must be a FalconRandomStream")
    data = stream.data

    def nxt():
        if stream.pos >= len(data):
            raise ValueError("SamplerZ: random stream exhausted")
        v = data[stream.pos]
        stream.pos += 1
        return v

    def approx_exp(x, ccs):
        y = COEF[0]
        z = int(x * 9223372036854775808)
        for c in COEF[1:]:
            y = c - ((z * y) >> 63)
        zc = int(ccs * 9223372036854775808) << 1
        return (zc * y) >> 63

    def ber_exp(x, ccs, take):
        s = int(x / LN2)
        r = x - s * LN2
        if s > 63:
            s = 63
        z = (approx_exp(r, ccs) - 1) >> s
        for i in range(56, -8, -8):
            w = take() - ((z >> i) & 0xFF)
            if w != 0:
                return w < 0
        return False

    base = int(mu // 1)
    frac = mu - base
    dss = 1 / (2 * sigma * sigma)
    ccs = SIGMA_MIN / sigma
    for _ in range(1000):
        u = 0
        for _k in range(9):
            u = (u << 8) | nxt()
        z0 = 0
        for e in RCDT:
            if u < e:
                z0 += 1
        b = nxt() & 1
        z = b + (2 * b - 1) * z0
        x = (z - frac) * (z - frac) * dss - (z0 * z0) * INV_2SIGMA2
        if x < 0:
            x = 0.0
        if ber_exp(x, ccs, nxt):
            return z + base
    raise ValueError("SamplerZ: no acceptance within 1000 iterations")

def falcon_bigpoly_bigint_array(values, name):
    if isinstance(values, (bytes, bytearray, str)) or not isinstance(values, (list, tuple)):
        raise TypeError(name + ": expected a BigPoly coefficient list")
    out = []
    for index, value in enumerate(values):
        if isinstance(value, bool) or not isinstance(value, int):
            raise TypeError(name + ": coefficient %d is not an int" % index)
        out.append(value)
    return out

def falcon_big_neg_x(a):
    return [a[i] if i % 2 == 0 else -a[i] for i in range(len(a))]

def falcon_rns_primes():
    return [
        2147473409,
        2147389441,
        2147387393,
        2147377153,
        2147358721,
        2147352577,
        2147346433,
        2147338241,
        2147309569,
        2147297281,
        2147295233,
        2147239937,
        2147235841,
        2147217409,
        2147205121,
        2147196929,
        2147178497,
        2147100673,
        2147082241,
        2147074049,
        2147051521,
        2147043329,
        2147039233,
        2146988033,
        2146963457,
        2146959361,
        2146938881,
        2146908161,
        2146885633,
        2146871297,
        2146846721,
        2146834433,
        2146818049,
        2146775041,
        2146756609,
        2146744321,
        2146738177,
        2146736129,
        2146713601,
        2146695169,
    ]

def falcon_rns_pow_mod(a, e, m):
    return pow(a, e, m)

def falcon_rns_ntt(a, p, root, invert):
    n = len(a)
    arr = list(a)
    j = 0
    for i in range(1, n):
        k = n >> 1
        while j & k:
            j ^= k
            k >>= 1
        j ^= k
        if i < j:
            arr[i], arr[j] = arr[j], arr[i]
    base = falcon_rns_pow_mod(root, p - 2, p) if invert else root
    length = 2
    while length <= n:
        wlen = falcon_rns_pow_mod(base, n // length, p)
        for start in range(0, n, length):
            w = 1
            half = length >> 1
            for offset in range(half):
                u = arr[start + offset]
                v = (arr[start + offset + half] * w) % p
                arr[start + offset] = (u + v) % p
                arr[start + offset + half] = (u - v + p) % p
                w = (w * wlen) % p
        length <<= 1
    if invert:
        ninv = falcon_rns_pow_mod(n, p - 2, p)
        for i in range(n):
            arr[i] = (arr[i] * ninv) % p
    return arr

def falcon_rns_twist(a, psi, p, invert):
    n = len(a)
    base = falcon_rns_pow_mod(psi, p - 2, p) if invert else psi
    out = [0] * n
    w = 1
    for j in range(n):
        out[j] = (a[j] * w) % p
        w = (w * base) % p
    return out

def falcon_rns_mod_negacyclic(a, b, p, psi):
    at = falcon_rns_twist(a, psi, p, False)
    bt = falcon_rns_twist(b, psi, p, False)
    root = (psi * psi) % p
    ah = falcon_rns_ntt(at, p, root, False)
    bh = falcon_rns_ntt(bt, p, root, False)
    prod = [(ah[i] * bh[i]) % p for i in range(len(a))]
    back = falcon_rns_ntt(prod, p, root, True)
    return falcon_rns_twist(back, psi, p, True)

def falcon_rns_find_psi(p, n):
    e = (p - 1) // (2 * n)
    for g in range(2, 4096):
        psi = falcon_rns_pow_mod(g, e, p)
        if psi > 1 and falcon_rns_pow_mod(psi, n, p) == p - 1:
            return psi
    raise ValueError("falcon_reduce: no primitive 2n-th root of unity")

def falcon_big_negacyclic_mul(a, b):
    n = len(a)
    out = [0] * n
    for i in range(n):
        if a[i] == 0:
            continue
        for j in range(n):
            k = i + j
            if k < n:
                out[k] += a[i] * b[j]
            else:
                out[k - n] -= a[i] * b[j]
    return out

def falcon_rns_negacyclic_mul(k, f):
    n = len(k)
    if n != len(f):
        raise ValueError("falcon_reduce: negacyclic product needs equal lengths")
    if n == 0:
        return []
    if n < 4 or n > 1024 or (n & (n - 1)) != 0:
        return falcon_big_negacyclic_mul(k, f)
    max_k = 0
    max_f = 0
    for i in range(n):
        if abs(k[i]) > max_k:
            max_k = abs(k[i])
        if abs(f[i]) > max_f:
            max_f = abs(f[i])
    if max_k == 0 or max_f == 0:
        return [0] * n
    bits = max_k.bit_length() + max_f.bit_length() + n.bit_length() + 2
    target = 1 << bits
    chosen = []
    modulus = 1
    for p in falcon_rns_primes():
        if modulus >= target:
            break
        chosen.append(p)
        modulus *= p
    if modulus < target:
        return falcon_big_negacyclic_mul(k, f)
    residues = []
    for p in chosen:
        kp = [k[i] % p for i in range(n)]
        fp = [f[i] % p for i in range(n)]
        residues.append(falcon_rns_mod_negacyclic(kp, fp, p, falcon_rns_find_psi(p, n)))
    weights = []
    for p in chosen:
        mi = modulus // p
        weights.append(mi * pow(mi % p, p - 2, p))
    half = modulus >> 1
    out = []
    for i in range(n):
        acc = 0
        for j in range(len(chosen)):
            acc += residues[j][i] * weights[j]
        acc %= modulus
        if acc > half:
            acc -= modulus
        out.append(acc)
    return out

def falcon_big_norm(a):
    n = len(a)
    if n < 2 or n % 2 != 0:
        raise ValueError("falcon_ntrusolve: norm needs an even length")
    m = n // 2
    f0 = [a[2 * i] for i in range(m)]
    f1 = [a[2 * i + 1] for i in range(m)]
    p = falcon_rns_negacyclic_mul(f0, f0)
    q = falcon_rns_negacyclic_mul(f1, f1)
    out = [0] * m
    out[0] = p[0] + q[m - 1]
    for j in range(1, m):
        out[j] = p[j] - q[j - 1]
    return out

def falcon_big_lift_even(a):
    out = [0] * (2 * len(a))
    for i in range(len(a)):
        out[2 * i] = a[i]
    return out

def falcon_fast_to_float(values, shift):
    out = []
    for v in values:
        if v == 0:
            out.append(0.0)
            continue
        if shift <= 0:
            out.append(float(v) * (2.0 ** -shift))
        else:
            dropped = shift - 53
            if dropped <= 0:
                out.append(float(v) * (2.0 ** -shift))
            else:
                out.append(float(v >> dropped) * (2.0 ** -(shift - dropped)))
    return out

def falcon_fast_from_float(value, shift):
    import math
    if value == 0.0:
        return 0
    if not math.isfinite(value):
        raise ValueError("falcon_reduce: non-finite k")
    mant, exp = math.frexp(value)
    mant_int = int(round(mant * (1 << 53)))
    e2 = exp - 53 + shift
    if e2 >= 0:
        return mant_int << e2
    neg = mant_int < 0
    mag = -mant_int if neg else mant_int
    drop = -e2
    shifted = mag >> drop
    if (mag - (shifted << drop)) >= (1 << (drop - 1)):
        shifted += 1
    return -shifted if neg else shifted

def falcon_fast_max_mag(a, b):
    best = 0
    for v in a:
        if abs(v) > best:
            best = abs(v)
    for v in b:
        if abs(v) > best:
            best = abs(v)
    return best

def falcon_fast_bit_length(value):
    if value == 0:
        return 0
    return value.bit_length()

def falcon_fft_real_array(values, name):
    import math
    if isinstance(values, (bytes, bytearray, str)) or not isinstance(values, (list, tuple)):
        raise TypeError(name + ": expected a flat real list [re0, im0, re1, im1, ...]")
    out = []
    for index, value in enumerate(values):
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise TypeError(name + ": element %d is not a number" % index)
        try:
            item = float(value)
        except OverflowError:
            raise ValueError(name + ": element %d is out of range" % index)
        if not math.isfinite(item):
            raise ValueError(name + ": element %d is not a finite real number" % index)
        out.append(item)
    if len(out) == 0 or len(out) % 4 != 0:
        raise ValueError(name + ": length must be a positive multiple of 4 "
                         + "(flat [re, im] pairs of an even-degree FFT), got %d" % len(out))
    return out

def falcon_merge_fft(parts):
    import math
    halves = falcon_fft_real_array(parts, "mergefft")
    length = len(halves)
    n = length // 2
    m = n // 2
    out = [0.0] * length
    for k in range(n):
        angle = (2 * k + 1) * math.pi / n
        c = math.cos(angle)
        s = math.sin(angle)
        j = k % m
        f0r = halves[2 * j]
        f0i = halves[2 * j + 1]
        f1r = halves[2 * m + 2 * j]
        f1i = halves[2 * m + 2 * j + 1]
        out[2 * k] = f0r + ((c * f1r) - (s * f1i))
        out[2 * k + 1] = f0i + ((c * f1i) + (s * f1r))
    return out

def falcon_fast_fft(values):
    def rec(part):
        if len(part) == 1:
            return [part[0], 0.0]
        even = part[0::2]
        odd = part[1::2]
        merged = falcon_merge_fft(rec(even) + rec(odd))
        return merged
    return rec(values)

def falcon_split_fft(values):
    import math
    fft = falcon_fft_real_array(values, "splitfft")
    length = len(fft)
    n = length // 2
    m = n // 2
    out = [0.0] * length
    for k in range(m):
        angle = (2 * k + 1) * math.pi / n
        c = math.cos(angle)
        s = math.sin(angle)
        j = k + m
        fr = fft[2 * k]
        fi = fft[2 * k + 1]
        gr = fft[2 * j]
        gi = fft[2 * j + 1]
        dr = fr - gr
        di = fi - gi
        den = 2 * ((c * c) + (s * s))
        out[2 * k] = (fr + gr) / 2
        out[2 * k + 1] = (fi + gi) / 2
        out[2 * m + 2 * k] = ((dr * c) + (di * s)) / den
        out[2 * m + 2 * k + 1] = ((di * c) - (dr * s)) / den
    return out

def falcon_fast_inv_fft(spectrum):
    def rec(part):
        if len(part) == 2:
            return [part[0]]
        halves = falcon_split_fft(part)
        half = len(part) // 2
        f0 = rec(halves[:half])
        f1 = rec(halves[half:])
        out = [0.0] * (len(f0) * 2)
        for i in range(len(f0)):
            out[2 * i] = f0[i]
            out[2 * i + 1] = f1[i]
        return out
    return rec(spectrum)

def falcon_big_reduce_fast(F, G, f, g):
    Fb = [int(value) for value in F]
    Gb = [int(value) for value in G]
    fb = [int(value) for value in f]
    gb = [int(value) for value in g]
    n = len(fb)
    if n < 1:
        raise ValueError("falcon_reduce: polynomials must be non-empty")
    if len(Fb) != n or len(Gb) != n or len(gb) != n:
        raise ValueError("falcon_reduce: all four polynomials must have the same length n")
    rounds = 0
    while True:
        if rounds >= 4096:
            raise ValueError("falcon_reduce: reduction did not converge within 4096 rounds")
        magF = falcon_fast_max_mag(Fb, Gb)
        magf = falcon_fast_max_mag(fb, gb)
        if magF == 0:
            return Fb + Gb
        if magf == 0:
            raise ValueError("falcon_reduce: f and g are both zero, so k is undefined")
        shiftF = falcon_fast_bit_length(magf) - 1
        shiftBig = falcon_fast_bit_length(magF) - 1 - 30
        fs = falcon_fast_to_float(fb, shiftF)
        gs = falcon_fast_to_float(gb, shiftF)
        Fs = falcon_fast_to_float(Fb, shiftBig)
        Gs = falcon_fast_to_float(Gb, shiftBig)
        fh = falcon_fast_fft(fs)
        gh = falcon_fast_fft(gs)
        Fh = falcon_fast_fft(Fs)
        Gh = falcon_fast_fft(Gs)
        den = [0.0] * (2 * n)
        num = [0.0] * (2 * n)
        den_zero = True
        for i in range(n):
            fr = fh[2 * i]
            fi = fh[2 * i + 1]
            gr = gh[2 * i]
            gi = gh[2 * i + 1]
            d = fr * fr + fi * fi + gr * gr + gi * gi
            if d != 0.0:
                den_zero = False
            den[2 * i] = d
            den[2 * i + 1] = 0.0
            Fr = Fh[2 * i]
            Fi = Fh[2 * i + 1]
            Gr = Gh[2 * i]
            Gi = Gh[2 * i + 1]
            num[2 * i] = Fr * fr + Fi * fi + Gr * gr + Gi * gi
            num[2 * i + 1] = Fi * fr - Fr * fi + Gi * gr - Gr * gi
        if den_zero:
            raise ValueError("falcon_reduce: ff* + gg* is zero, so it is not invertible")
        quo = [0.0] * (2 * n)
        for i in range(n):
            quo[2 * i] = num[2 * i] / den[2 * i]
            quo[2 * i + 1] = num[2 * i + 1] / den[2 * i]
        k_real = falcon_fast_inv_fft(quo)
        shiftK = shiftBig - shiftF
        k = []
        k_zero = True
        for i in range(n):
            value = falcon_fast_from_float(k_real[i], shiftK)
            if value != 0:
                k_zero = False
            k.append(value)
        if k_zero:
            return Fb + Gb
        kf = falcon_rns_negacyclic_mul(k, fb)
        kg = falcon_rns_negacyclic_mul(k, gb)
        nextF = [Fb[i] - kf[i] for i in range(n)]
        nextG = [Gb[i] - kg[i] for i in range(n)]
        nextMag = falcon_fast_max_mag(nextF, nextG)
        if nextMag >= magF:
            return nextF + nextG
        Fb = nextF
        Gb = nextG
        rounds += 1

def falcon_big_ntrusolve_try(f, g, q):
    fb = falcon_bigpoly_bigint_array(f, "falcon_ntrusolve f")
    gb = falcon_bigpoly_bigint_array(g, "falcon_ntrusolve g")
    qb = int(q)
    n = len(fb)
    if n < 1:
        raise ValueError("falcon_ntrusolve: polynomials must be non-empty")
    if len(gb) != n:
        raise ValueError("falcon_ntrusolve: f and g must have the same length n")
    if (n & (n - 1)) != 0:
        raise ValueError("falcon_ntrusolve: n must be a power of two")
    if qb <= 0:
        raise ValueError("falcon_ntrusolve: q must be positive")
    def egcd(a, b):
        old_r, r = a, b
        old_s, s = 1, 0
        old_t, t = 0, 1
        while r != 0:
            quo = old_r // r
            old_r, r = r, old_r - quo * r
            old_s, s = s, old_s - quo * s
            old_t, t = t, old_t - quo * t
        return old_r, old_s, old_t
    def solve(fa, ga):
        m = len(fa)
        if m == 1:
            d, u, v = egcd(fa[0], ga[0])
            v = -v
            if d < 0:
                d, u, v = -d, -u, -v
            if d != 1:
                return None
            return [v * qb, u * qb]
        half = solve(falcon_big_norm(fa), falcon_big_norm(ga))
        if half is None:
            return None
        upper_f = falcon_rns_negacyclic_mul(falcon_big_lift_even(half[: m // 2]), falcon_big_neg_x(ga))
        upper_g = falcon_rns_negacyclic_mul(falcon_big_lift_even(half[m // 2 :]), falcon_big_neg_x(fa))
        return falcon_big_reduce_fast(upper_f, upper_g, fa, ga)
    return solve(fb, gb)

def falcon_fft_reals(values, name, min_length):
    import math
    if isinstance(values, (bytes, bytearray, str)) or not isinstance(values, (list, tuple)):
        raise TypeError(name + ": expected a flat real list [re0, im0, re1, im1, ...]")
    out = []
    for index, value in enumerate(values):
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise TypeError(name + ": element %d is not a number" % index)
        try:
            item = float(value)
        except OverflowError:
            raise ValueError(name + ": element %d is out of range" % index)
        if not math.isfinite(item):
            raise ValueError(name + ": element %d is not a finite real number" % index)
        out.append(item)
    rest = len(out)
    while rest > 1:
        if rest % 2 != 0:
            rest = -1
            break
        rest = rest // 2
    if rest != 1 or len(out) < min_length:
        raise ValueError(name + ": length must be a power of two >= %d, got %d"
                         % (min_length, len(out)))
    return out

def falcon_fft_forward(values):
    coeffs = falcon_fft_reals(values, "fft", 1)
    def rec(part):
        if len(part) == 1:
            return [part[0], 0.0]
        even = part[0::2]
        odd = part[1::2]
        return falcon_merge_fft(rec(even) + rec(odd))
    return rec(coeffs)

def falcon_big_ntrugen(n, q, stream):
    import math
    if isinstance(n, bool) or not isinstance(n, int) or n < 2:
        raise ValueError("falcon_ntrugen: n must be an integer power of two >= 2")
    if (n & (n - 1)) != 0:
        raise ValueError("falcon_ntrugen: n must be a power of two")
    if n > 4096:
        raise ValueError(
            "falcon_ntrugen: n must be <= 4096 so that 4096/n samples per coefficient is an integer"
        )
    if isinstance(q, bool) or not isinstance(q, int) or q <= 1:
        raise ValueError("falcon_ntrugen: q must be an integer > 1")
    SIGMA_MIN = 1.277833697
    SIGMA_MAX = 1.8205
    k = 4096 // n
    sigma = 1.17 * math.sqrt(q / 8192)
    if not (SIGMA_MIN <= sigma <= SIGMA_MAX):
        raise ValueError(
            "falcon_ntrugen: sigma* = 1.17*sqrt(q/8192) = %r must lie in [%r, %r]"
            " because it is fed to SamplerZ; use q in roughly [9771, 19835]"
            % (sigma, SIGMA_MIN, SIGMA_MAX)
        )

    def inv_mod(a, m):
        old_r, r = a % m, m
        old_s, s = 1, 0
        while r != 0:
            quo = old_r // r
            old_r, r = r, old_r - quo * r
            old_s, s = s, old_s - quo * s
        if old_r != 1:
            raise ValueError("falcon_ntrugen: q must be prime (no modular inverse exists)")
        return old_s % m

    def trim(a):
        end = len(a)
        while end > 0 and a[end - 1] == 0:
            end -= 1
        return a[:end]

    def rem(a, b, m):
        r = trim(a)
        db = len(b) - 1
        inv = inv_mod(b[db], m)
        while len(r) > db:
            shift = len(r) - 1 - db
            coeff = (r[-1] * inv) % m
            for i in range(db + 1):
                idx = shift + i
                r[idx] = (r[idx] - coeff * b[i]) % m
            r = trim(r)
        return r

    def invertible(fc):
        a = [0] * (n + 1)
        a[0] = 1
        a[n] = 1
        b = trim([v % q for v in fc])
        while b:
            r = rem(a, b, q)
            a, b = b, r
        return len(a) == 1

    def gamma2(fc, gc):
        fh = falcon_fft_forward(fc)
        gh = falcon_fft_forward(gc)
        sum_sq = 0
        for i in range(n):
            sum_sq += fc[i] * fc[i] + gc[i] * gc[i]
        a2 = 0.0
        b2 = 0.0
        q2 = q * q
        for j in range(0, len(fh), 2):
            fr = fh[j]
            fi = fh[j + 1]
            gr = gh[j]
            gi = gh[j + 1]
            den = fr * fr + fi * fi + gr * gr + gi * gi
            if den <= 0:
                return float("inf")
            a2 += (q2 * (fr * fr + fi * fi)) / (den * den)
            b2 += (q2 * (gr * gr + gi * gi)) / (den * den)
        return max(float(sum_sq), (a2 + b2) / n)

    bound = 1.17 * 1.17 * q
    for _ in range(512):
        fc = []
        gc = []
        for _i in range(n):
            sf = 0
            for _d in range(k):
                sf += falcon_sampler_z_stream(0, sigma, stream)
            fc.append(sf)
            sg = 0
            for _e in range(k):
                sg += falcon_sampler_z_stream(0, sigma, stream)
            gc.append(sg)
        if sum(fc) % 2 == 0 or sum(gc) % 2 == 0:
            continue
        if gamma2(fc, gc) > bound:
            continue
        if not invertible(fc):
            continue
        solved = falcon_big_ntrusolve_try(fc, gc, q)
        if solved is None:
            continue
        return [int(v) for v in fc] + [int(v) for v in gc] + list(solved)
    raise ValueError(
        "falcon_ntrugen: no sample passed the parity / gamma / invertibility / NTRUSolve checks"
        " in 512 attempts; supply a longer random stream"
    )

def falcon_keygen(n, q, stream):
    kg = falcon_big_ntrugen(n, q, stream)
    if not isinstance(kg, list) or len(kg) != 4 * n:
        raise ValueError("falcon_keygen: NTRUGen must return 4n coefficients")

    def reduce(v):
        return v % q

    def trim(a):
        end = len(a)
        while end > 0 and a[end - 1] == 0:
            end -= 1
        return a[:end]

    def invert(a):
        old_r, r = a % q, q
        old_s, s = 1, 0
        while r != 0:
            quo = old_r // r
            old_r, r = r, old_r - quo * r
            old_s, s = s, old_s - quo * s
        if old_r != 1:
            raise ValueError("falcon_keygen: q must be prime (no modular inverse exists)")
        return old_s % q

    def div_rem(a, b):
        rest = list(a)
        db = len(b) - 1
        inv_lead = invert(b[db])
        qlen = len(rest) - db
        quo = [0] * qlen if qlen > 0 else []
        for k in range(len(rest) - 1, db - 1, -1):
            if rest[k] == 0:
                continue
            coeff = (rest[k] * inv_lead) % q
            quo[k - db] = coeff
            for i in range(db + 1):
                idx = k - db + i
                rest[idx] = (rest[idx] - coeff * b[i]) % q
        return trim(quo), trim(rest)

    def mul_neg(a, b, out_len):
        out = [0] * out_len
        for i, ai in enumerate(a):
            if ai == 0:
                continue
            for j, bj in enumerate(b):
                if bj == 0:
                    continue
                k = i + j
                term = ai * bj
                if k < out_len:
                    out[k] += term
                else:
                    out[k - out_len] -= term
        return [reduce(v) for v in out]

    f_mod = trim([reduce(v) for v in kg[:n]])
    if not f_mod:
        raise ValueError("falcon_keygen: f is zero mod q, so it has no inverse")
    phi = [0] * (n + 1)
    phi[0] = 1
    phi[n] = 1
    r0, r1 = phi, f_mod
    s0, s1 = [0], [1]
    while r1:
        quo, rem = div_rem(r0, r1)
        prod = mul_neg(quo, s1, n)
        nxt = [reduce((s0[i] if i < len(s0) else 0) - prod[i]) for i in range(n)]
        r0, r1 = r1, rem
        s0, s1 = s1, trim(nxt)
    if len(r0) != 1 or r0[0] == 0:
        raise ValueError(
            "falcon_keygen: gcd(f, x^n+1) is not a unit mod q, so f is not invertible"
        )
    c_inv = invert(r0[0])
    finv = [0] * n
    for j in range(min(len(s0), n)):
        finv[j] = reduce(s0[j] * c_inv)
    h = mul_neg(trim([reduce(v) for v in kg[n:2 * n]]), finv, n)
    return list(kg[:4 * n]) + list(h)

def falcon_gram(sk, n):
    if not isinstance(sk, list):
        raise TypeError("falcon_gram: sk must be an array of coefficients")
    if isinstance(n, bool) or not isinstance(n, int) or n < 2 or (n & (n - 1)) != 0:
        raise ValueError("falcon_gram: n must be an integer power of two >= 2")
    if len(sk) < 4 * n:
        raise ValueError(
            "falcon_gram: sk must have at least 4n coefficients, got %d" % len(sk)
        )
    LIMIT = 9007199254740991

    def to_number(v, idx):
        if isinstance(v, bool) or not isinstance(v, int):
            raise TypeError("falcon_gram: coefficient %d is not an integer" % idx)
        if v > LIMIT or v < -LIMIT:
            raise ValueError(
                "falcon_gram: coefficient %d does not fit in a double; reduce f, g, F, G first (Algorithm 7)"
                % idx
            )
        return v

    coeffs = [to_number(sk[i], i) for i in range(4 * n)]
    fh = falcon_fft_forward(coeffs[0:n])
    gh = falcon_fft_forward(coeffs[n:2 * n])
    Fh = falcon_fft_forward(coeffs[2 * n:3 * n])
    Gh = falcon_fft_forward(coeffs[3 * n:4 * n])
    out = [0.0] * (6 * n)
    for k in range(n):
        fr, fi = fh[2 * k], fh[2 * k + 1]
        gr, gi = gh[2 * k], gh[2 * k + 1]
        Fr, Fi = Fh[2 * k], Fh[2 * k + 1]
        Gr, Gi = Gh[2 * k], Gh[2 * k + 1]
        out[2 * k] = gr * gr + gi * gi + fr * fr + fi * fi
        out[2 * k + 1] = 0.0
        out[2 * n + 2 * k] = Gr * gr + Gi * gi + Fr * fr + Fi * fi
        out[2 * n + 2 * k + 1] = Gi * gr - Gr * gi + Fi * fr - Fr * fi
        out[4 * n + 2 * k] = Gr * Gr + Gi * Gi + Fr * Fr + Fi * Fi
        out[4 * n + 2 * k + 1] = 0.0
    return out

def falcon_ldl_core():
    import math
    BASE_TOL = 1e-9

    def roots(m):
        t = [0.0, 1.0, 0.0, -1.0]
        cur = 2
        while cur < m:
            nxt = [0.0] * (4 * cur)
            for j in range(cur):
                a = t[2 * j]
                b = t[2 * j + 1]
                r = math.sqrt(a * a + b * b)
                hf = (r - a) / 2
                if hf < 0:
                    hf = 0.0
                y = math.sqrt(hf)
                hg = (r + a) / 2
                if hg < 0:
                    hg = 0.0
                x = math.sqrt(hg) if y == 0 else b / (2 * y)
                nxt[2 * j] = x
                nxt[2 * j + 1] = y
                nxt[2 * (j + cur)] = -x
                nxt[2 * (j + cur) + 1] = -y
            t = nxt
            cur *= 2
        for k in range(m):
            re = t[2 * k]
            im = t[2 * k + 1]
            for _ in range(3):
                pr = 1.0
                pi = 0.0
                br = re
                bi = im
                e = m
                while e > 0:
                    if e & 1:
                        nr = pr * br - pi * bi
                        ni = pr * bi + pi * br
                        pr = nr
                        pi = ni
                    sr = br * br - bi * bi
                    si = 2 * br * bi
                    br = sr
                    bi = si
                    e >>= 1
                dd = re * re + im * im
                qr = (pr * re + pi * im) / dd
                qi = (pi * re - pr * im) / dd
                qr *= m
                qi *= m
                sq = qr * qr + qi * qi
                er = pr + 1.0
                ei = pi
                dr = (er * qr + ei * qi) / sq
                di = (ei * qr - er * qi) / sq
                re -= dr
                im -= di
            t[2 * k] = re
            t[2 * k + 1] = im
        return t

    def split_fft(v, m):
        hh = m // 2
        t = roots(m)
        f0 = [0.0] * (2 * hh)
        f1 = [0.0] * (2 * hh)
        for k in range(hh):
            ar = v[2 * k]
            ai = v[2 * k + 1]
            br = v[2 * (k + hh)]
            bi = v[2 * (k + hh) + 1]
            zr = t[2 * k]
            zi = t[2 * k + 1]
            f0[2 * k] = (ar + br) / 2
            f0[2 * k + 1] = (ai + bi) / 2
            dr = ar - br
            di = ai - bi
            den = 2 * ((zr * zr) + (zi * zi))
            f1[2 * k] = ((dr * zr) + (di * zi)) / den
            f1[2 * k + 1] = ((di * zr) - (dr * zi)) / den
        return f0, f1

    def conjugate(v):
        out = [0.0] * len(v)
        for i in range(0, len(v), 2):
            out[i] = v[i]
            out[i + 1] = -v[i + 1]
        return out

    def check_triple(g00, g10, g11, name):
        sets = (g00, g10, g11)
        labels = ("G00", "G10", "G11")
        for s in range(3):
            v = sets[s]
            if not isinstance(v, (list, tuple)):
                raise TypeError(name + ": " + labels[s] +
                    " must be a flat real array [re0, im0, re1, im1, ...]")
            for i in range(len(v)):
                x = v[i]
                if isinstance(x, bool) or not isinstance(x, (int, float)):
                    raise TypeError(name + ": " + labels[s] + "[" + str(i) +
                        "] is not a number")
                x = float(x)
                if x != x or x == float("inf") or x == float("-inf"):
                    raise ValueError(name + ": " + labels[s] + "[" + str(i) +
                        "] is not finite")
        length = len(g00)
        if len(g10) != length or len(g11) != length:
            raise ValueError(name +
                ": G00, G10 and G11 must all have the same length")
        if length < 4 or length % 4 != 0:
            raise ValueError(name +
                ": input length must be a positive multiple of 4 (flat [re, im] pairs), got " + str(length))
        n = length // 2
        if (n & (n - 1)) != 0:
            raise ValueError(name +
                ": the ring degree n = length / 2 must be a power of two, got " + str(n))
        return n, [float(x) for x in g00], [float(x) for x in g10], [float(x) for x in g11]

    def decompose(g00, g10, g11, n, name):
        d00 = [0.0] * (2 * n)
        l10 = [0.0] * (2 * n)
        d11 = [0.0] * (2 * n)
        for k in range(n):
            r0 = g00[2 * k]
            i0 = g00[2 * k + 1]
            r1 = g10[2 * k]
            i1 = g10[2 * k + 1]
            r2 = g11[2 * k]
            i2 = g11[2 * k + 1]
            if r0 == 0 and i0 == 0:
                raise ValueError(name + ": G00 is zero at FFT point " + str(k) +
                    ", the LDL* decomposition is undefined there")
            den = r0 * r0 + i0 * i0
            lr = (r1 * r0 + i1 * i0) / den
            li = (i1 * r0 - r1 * i0) / den
            mag = lr * lr + li * li
            sr = mag * r0
            si = mag * i0
            d00[2 * k] = r0
            d00[2 * k + 1] = i0
            l10[2 * k] = lr
            l10[2 * k + 1] = li
            d11[2 * k] = r2 - sr
            d11[2 * k + 1] = i2 - si
        return l10, d00, d11

    def base_value(pair, name):
        r0 = pair[0]
        i0 = pair[1]
        r1 = pair[2]
        i1 = pair[3]
        scale = max(1.0, abs(r0), abs(r1))
        tol = BASE_TOL * scale
        if not (abs(i0) <= tol) or not (abs(i1) <= tol):
            raise ValueError(name +
                ": a base-node diagonal value has a non-negligible imaginary part; G is not a self-adjoint Gram matrix")
        if not (abs(r0 - r1) <= tol):
            raise ValueError(name +
                ": the two base-node diagonal values differ; G is not a self-adjoint Gram matrix")
        return r0

    def build_tree(g00, g10, g11, m, out):
        l10, d00, d11 = decompose(g00, g10, g11, m, "ffLDL")
        out.extend(l10)
        if m == 2:
            out.append(base_value(d00, "ffLDL"))
            out.append(base_value(d11, "ffLDL"))
            return out
        lf0, lf1 = split_fft(d00, m)
        rf0, rf1 = split_fft(d11, m)
        build_tree(lf0, conjugate(lf1), lf0, m // 2, out)
        build_tree(rf0, conjugate(rf1), rf0, m // 2, out)
        return out

    def ldl(g00, g10, g11):
        n, v00, v10, v11 = check_triple(g00, g10, g11, "LDL")
        l10, d00, d11 = decompose(v00, v10, v11, n, "LDL")
        out = [0.0] * (6 * n)
        for i in range(2 * n):
            out[i] = l10[i]
            out[2 * n + i] = d00[i]
            out[4 * n + i] = d11[i]
        return out

    def ffldl(g00, g10, g11):
        n, v00, v10, v11 = check_triple(g00, g10, g11, "ffLDL")
        out = []
        build_tree(v00, v10, v11, n, out)
        lg = 0
        t = n
        while t > 1:
            lg += 1
            t >>= 1
        expected = n * (2 * lg + 1)
        if len(out) != expected:
            raise ValueError("ffLDL: flattened length " + str(len(out)) +
                " does not match n * (2 * log2(n) + 1) = " + str(expected))
        return out

    return {"ldl": ldl, "ffldl": ffldl}

def falcon_inv_fft_forward(values):
    import math
    spectrum = falcon_fft_reals(values, "invfft", 2)
    def rec(part):
        if len(part) == 2:
            return [part[0]]
        halves = falcon_split_fft(part)
        half = len(part) // 2
        f0 = rec(halves[0:half])
        f1 = rec(halves[half:])
        out = [0.0] * (2 * len(f0))
        for i in range(len(f0)):
            out[2 * i] = f0[i]
            out[2 * i + 1] = f1[i]
        return out
    coeffs = rec(spectrum)
    out = []
    for value in coeffs:
        out.append(math.floor(value + 0.5))
    return out

def xof_shake256(seed, out_len=168):
    if isinstance(out_len, bool) or not isinstance(out_len, (int, float)) or not 0 <= out_len <= 9007199254740991 or int(out_len) != out_len: raise ValueError("SHAKE output length must be a non-negative safe integer number of bytes")
    out_len = int(out_len)
    import hashlib
    seed = shake_input_bytes(seed)
    return hashlib.shake_256(seed).digest(out_len)

def falcon_hash_to_point(s, q, n):
    if isinstance(q, bool) or not isinstance(q, int) or q < 1 or q > 65536: raise ValueError("HashToPoint: q must be an integer in [1, 65536]")
    if isinstance(n, bool) or not isinstance(n, int) or n < 1: raise ValueError("HashToPoint: n must be a positive integer")
    limit = (65536 // q) * q
    need = 2 * n
    for _ in range(64):
        buf = xof_shake256(s, out_len=need)
        out = []
        for i in range(0, need - 1, 2):
            t = (buf[i] << 8) | buf[i + 1]
            if t < limit:
                out.append(t % q)
                if len(out) == n: return out
        need *= 2
    raise RuntimeError("HashToPoint: failed to collect n coefficients from SHAKE-256")

def falcon_compress(coeffs, slen, n):
    if not isinstance(coeffs, (list, tuple)): raise TypeError("Falcon Compress: s must be a list")
    if len(coeffs) != n: raise ValueError("Falcon Compress: expected %d coefficients, got %d" % (n, len(coeffs)))
    if not isinstance(slen, int) or isinstance(slen, bool) or slen < 0: raise ValueError("Falcon Compress: slen must be a non-negative integer")
    bits = []
    for i, si in enumerate(coeffs):
        if isinstance(si, bool) or not isinstance(si, int): raise TypeError("Falcon Compress: coefficient %d is not an integer" % i)
        bits.append(1 if si < 0 else 0)
        value = abs(si)
        for j in range(6, -1, -1):
            bits.append((value >> j) & 1)
        k = value >> 7
        bits.extend([0] * k)
        bits.append(1)
        if len(bits) > slen: return None
    while len(bits) < slen: bits.append(0)
    out = bytearray((slen + 7) // 8)
    for b, bit in enumerate(bits):
        if bit: out[b >> 3] |= 0x80 >> (b & 7)
    return bytes(out)

def falcon_ff_sampling(tree, t0, t1, sigma, stream):
    import math
    if not isinstance(tree, (list, tuple)):
        raise TypeError("falcon_ffsampling: tree must be a flat FftPoly list")
    if not isinstance(t0, (list, tuple)) or not isinstance(t1, (list, tuple)):
        raise TypeError("falcon_ffsampling: t0 and t1 must be FftPoly lists")
    n = len(t0) // 2
    if n < 2 or (n & (n - 1)) != 0:
        raise ValueError(
            "falcon_ffsampling: degree n = |t0|/2 must be a power of two >= 2, got %d" % n
        )
    if len(t1) != 2 * n:
        raise ValueError("falcon_ffsampling: t0 and t1 must have the same length 2n")
    log = 0
    while (1 << log) < n:
        log += 1
    expected = n * (2 * log + 1)
    if len(tree) != expected:
        raise ValueError(
            "falcon_ffsampling: tree length must be n*(2*log2(n)+1) = %d, got %d"
            % (expected, len(tree))
        )
    if isinstance(sigma, bool) or not isinstance(sigma, (int, float)) or sigma <= 0:
        raise ValueError("falcon_ffsampling: sigma must be a finite positive number")
    sigma = float(sigma)
    SIGMA_MIN = 1.298280334 if n >= 1024 else 1.277833697
    SIGMA_MAX = 1.8205
    cursor = [0]

    def leaf():
        value = tree[cursor[0]]
        cursor[0] += 1
        if not isinstance(value, (int, float)) or isinstance(value, bool) or not (value > 0):
            raise ValueError(
                "falcon_ffsampling: leaf Gram value must be a finite positive number"
            )
        normalized = sigma / math.sqrt(value)
        if not (SIGMA_MIN <= normalized <= SIGMA_MAX):
            raise ValueError(
                "falcon_ffsampling: normalized leaf sigma %r is outside [%r, %r]"
                " the tree probably does not come from the matching sigma"
                % (normalized, SIGMA_MIN, SIGMA_MAX)
            )
        return {"sigma": normalized}

    def node(m):
        start = cursor[0]
        cursor[0] += 2 * m
        part = tree[start:start + 2 * m]
        if len(part) != 2 * m:
            raise ValueError("falcon_ffsampling: tree ended before the expected node")
        if m == 2:
            return {"l": part, "left": leaf(), "right": leaf()}
        return {"l": part, "left": node(m // 2), "right": node(m // 2)}

    root = node(n)
    if cursor[0] != len(tree):
        raise ValueError(
            "falcon_ffsampling: tree has %d trailing values" % (len(tree) - cursor[0])
        )

    def rec(m, a, b, current):
        if m == 1:
            z1 = falcon_sampler_z_stream(a[0], current["sigma"], stream)
            z2 = falcon_sampler_z_stream(b[0], current["sigma"], stream)
            return [z1, 0.0, z2, 0.0]
        halves = falcon_split_fft(b)
        b0 = list(halves[:m])
        b1 = list(halves[m:2 * m])
        z_right_pair = rec(m // 2, b0, b1, current["right"])
        z_right = falcon_merge_fft(z_right_pair)
        shifted = [0.0] * (2 * m)
        for k2 in range(m):
            dr = b[2 * k2] - z_right[2 * k2]
            di = b[2 * k2 + 1] - z_right[2 * k2 + 1]
            lr2 = current["l"][2 * k2]
            li2 = current["l"][2 * k2 + 1]
            shifted[2 * k2] = a[2 * k2] + (dr * lr2 - di * li2)
            shifted[2 * k2 + 1] = a[2 * k2 + 1] + (dr * li2 + di * lr2)
        halves2 = falcon_split_fft(shifted)
        a0 = list(halves2[:m])
        a1 = list(halves2[m:2 * m])
        z_left_pair = rec(m // 2, a0, a1, current["left"])
        z_left = falcon_merge_fft(z_left_pair)
        return list(z_left) + list(z_right)

    return rec(n, list(t0), list(t1), root)

def falcon_sign(msg, sk, tree, sigma, bound, slen, q, n, stream):
    if not isinstance(sk, list):
        raise TypeError("falcon_sign: sk must be an array of coefficients")
    if isinstance(n, bool) or not isinstance(n, int) or n < 2 or (n & (n - 1)) != 0:
        raise ValueError("falcon_sign: n must be an integer power of two >= 2")
    if isinstance(q, bool) or not isinstance(q, int) or q < 2 or q > 65536:
        raise ValueError("falcon_sign: q must be an integer in [2, 65536]")
    if isinstance(slen, bool) or not isinstance(slen, int) or slen <= 0 or (slen % 8) != 0:
        raise ValueError("falcon_sign: slen must be a positive multiple of 8")
    if isinstance(bound, bool) or not isinstance(bound, int) or bound < 0:
        raise ValueError("falcon_sign: bound must be a non-negative integer")
    if not hasattr(stream, "data") or not hasattr(stream, "pos"):
        raise TypeError("falcon_sign: stream must be a Falcon random stream")
    if len(sk) < 4 * n:
        raise ValueError(
            "falcon_sign: sk must have at least 4n coefficients, got %d" % len(sk)
        )
    LIMIT = 9007199254740991
    coeffs = []
    for i0 in range(4 * n):
        raw = sk[i0]
        if isinstance(raw, bool) or not isinstance(raw, int):
            raise TypeError("falcon_sign: sk coefficient %d is not an integer" % i0)
        if raw > LIMIT or raw < -LIMIT:
            raise ValueError("falcon_sign: sk coefficient %d does not fit in a double" % i0)
        coeffs.append(raw)
    fh = falcon_fft_forward(coeffs[0:n])
    gh = falcon_fft_forward(coeffs[n:2 * n])
    Fh = falcon_fft_forward(coeffs[2 * n:3 * n])
    Gh = falcon_fft_forward(coeffs[3 * n:4 * n])
    logn = n.bit_length() - 1
    header = 48 | logn
    NONCE = 40
    s_bytes = slen // 8
    total = 1 + NONCE + s_bytes
    if isinstance(msg, str):
        msg_bytes = msg.encode("utf-8")
    elif isinstance(msg, (bytes, bytearray)):
        msg_bytes = bytes(msg)
    else:
        raise TypeError("falcon_sign: msg must be a string or bytes")
    invq = 1.0 / q

    for _attempt in range(64):
        if stream.pos + NONCE > len(stream.data):
            raise ValueError(
                "falcon_sign: the random stream is exhausted while drawing the 40-byte nonce"
            )
        nonce = stream.data[stream.pos:stream.pos + NONCE]
        stream.pos += NONCE
        c = falcon_hash_to_point(bytes(nonce) + msg_bytes, q, n)
        ch = falcon_fft_forward(c)
        t0 = [0.0] * (2 * n)
        t1 = [0.0] * (2 * n)
        for k in range(n):
            cr = ch[2 * k]
            ci = ch[2 * k + 1]
            f_r = fh[2 * k]
            f_i = fh[2 * k + 1]
            F_r = Fh[2 * k]
            F_i = Fh[2 * k + 1]
            t0[2 * k] = -(cr * F_r - ci * F_i) * invq
            t0[2 * k + 1] = -(cr * F_i + ci * F_r) * invq
            t1[2 * k] = (cr * f_r - ci * f_i) * invq
            t1[2 * k + 1] = (cr * f_i + ci * f_r) * invq
        for _inner in range(64):
            z = falcon_ff_sampling(tree, t0, t1, sigma, stream)
            if not isinstance(z, list) or len(z) != 4 * n:
                raise ValueError("falcon_sign: ffSampling must return 4n values")
            s0 = [0.0] * (2 * n)
            s1 = [0.0] * (2 * n)
            for k2 in range(n):
                d0r = t0[2 * k2] - z[2 * k2]
                d0i = t0[2 * k2 + 1] - z[2 * k2 + 1]
                d1r = t1[2 * k2] - z[2 * n + 2 * k2]
                d1i = t1[2 * k2 + 1] - z[2 * n + 2 * k2 + 1]
                gR = gh[2 * k2]
                gI = gh[2 * k2 + 1]
                GR = Gh[2 * k2]
                GI = Gh[2 * k2 + 1]
                fR2 = fh[2 * k2]
                fI2 = fh[2 * k2 + 1]
                FR2 = Fh[2 * k2]
                FI2 = Fh[2 * k2 + 1]
                s0[2 * k2] = (d0r * gR - d0i * gI) + (d1r * GR - d1i * GI)
                s0[2 * k2 + 1] = (d0r * gI + d0i * gR) + (d1r * GI + d1i * GR)
                s1[2 * k2] = -((d0r * fR2 - d0i * fI2) + (d1r * FR2 - d1i * FI2))
                s1[2 * k2 + 1] = -(d0r * fI2 + d0i * fR2 + d1r * FI2 + d1i * FR2)
            c0 = falcon_inv_fft_forward(s0)
            c1 = falcon_inv_fft_forward(s1)
            norm = 0
            s2 = [0] * n
            for i2 in range(n):
                norm += c0[i2] * c0[i2] + c1[i2] * c1[i2]
                s2[i2] = c1[i2]
            if norm > bound:
                continue
            packed = falcon_compress(s2, slen, n)
            if packed is None:
                break
            return bytes([header]) + bytes(nonce) + bytes(packed)
    raise ValueError(
        "falcon_sign: no signature passed the norm check and the encoding check in 64 nonces; "
        "supply a longer random stream or check that the tree matches sigma"
    )

def falcon_decompress(str_in, slen, n):
    if not isinstance(str_in, (bytes, bytearray)): raise TypeError("Falcon Decompress: str must be bytes")
    if not isinstance(slen, int) or isinstance(slen, bool) or slen < 0: raise ValueError("Falcon Decompress: slen must be a non-negative integer")
    if len(str_in) != (slen + 7) // 8: return None
    def at(pos):
        return (str_in[pos >> 3] >> (7 - (pos & 7))) & 1
    pos = 0
    out = []
    for _ in range(n):
        if pos + 8 > slen: return None
        sign = at(pos)
        low = 0
        for j in range(7):
            low = (low << 1) | at(pos + 1 + j)
        pos += 8
        k = 0
        while pos < slen and at(pos) == 0:
            k += 1
            pos += 1
        if pos >= slen: return None
        pos += 1
        value = low + 128 * k
        if value == 0 and sign == 1: return None
        out.append(-value if sign == 1 else value)
    while pos < slen:
        if at(pos) != 0: return None
        pos += 1
    return out

def falcon_negacyclic_mul(a, b, q, n):
    if not isinstance(a, (list, tuple)) or not isinstance(b, (list, tuple)): raise TypeError("NegacyclicMul: operands must be integer lists")
    if len(a) != n or len(b) != n: raise ValueError("NegacyclicMul: both operands must have n coefficients")
    out = [0] * n
    for i in range(n):
        if a[i] == 0: continue
        for j in range(n):
            k = i + j
            term = a[i] * b[j]
            if k < n: out[k] += term
            else: out[k - n] -= term
    return [v % q for v in out]

def falcon_normalize(a, q):
    half = q // 2
    return [(v % q) - q if (v % q) > half else (v % q) for v in a]

def falcon_verify(msg, sig, pk, bound, q, n):
    if not isinstance(sig, (bytes, bytearray)): raise TypeError("Falcon Verify: sig must be bytes")
    if not isinstance(pk, (list, tuple)): raise TypeError("Falcon Verify: pk must be an integer list")
    if len(pk) != n: raise ValueError("Falcon Verify: pk must have n coefficients")
    if isinstance(bound, bool) or not isinstance(bound, int) or bound < 0: raise ValueError("Falcon Verify: bound must be a non-negative integer")
    nonce_len = 40
    if len(sig) < 1 + nonce_len: return False
    s_bytelen = len(sig) - 1 - nonce_len
    slen = 8 * s_bytelen
    nonce = bytes(sig[1:1 + nonce_len])
    msg_bytes = msg.encode("utf-8") if isinstance(msg, str) else (bytes(msg) if not isinstance(msg, (bytes, bytearray)) else bytes(msg))
    c = falcon_hash_to_point(nonce + msg_bytes, q, n)
    s2 = falcon_decompress(bytes(sig[1 + nonce_len:]), slen, n)
    if s2 is None: return False
    prod = falcon_negacyclic_mul(s2, pk, q, n)
    s1 = falcon_normalize([(v - prod[i]) % q for i, v in enumerate(c)], q)
    total = sum(v * v for v in s1) + sum(v * v for v in s2)
    return total <= bound


# Keygen (Falcon v1.2, Alg. 4, lines 1/9/10). Inputs: n Number, q Number, stream RandomStream. Output: one BigPoly of length 5n = [f | g | F | G | h]. h = g*f^-1 mod q, computed by extended Euclid in Z_q[x]/(x^n+1) and then reduced to [0, q). Pair with falcon_gram -> falcon_ffldl to obtain the LDL tree, and with falcon_ffsampling (which normalizes the leaves) for signing.

def FalconKey4() -> list[int]:
    """
    Crypto function: FalconKey4
    """

    return falcon_keygen(4, 12289, (FalconRandomStream(xof_shake128("falcon-fullchain-demo", out_len=8000000))))

# Gram matrix (Falcon v1.2, Alg. 4, lines 2-4). Inputs: sk BigPoly [f|g|F|G|h] (>= 4n coefficients), n Number. Output: one FftPoly of length 6n = [G00 | G10 | G11], with B = [[g, -f], [G, -F]] and G = B*B^T. Rejects coefficients whose magnitude exceeds 2^53.

def FalconGram4(sk: bigpoly) -> list[float]:
    """
    Crypto function: FalconGram4
    """

    return falcon_gram(sk, 4)

# ffLDL* (Falcon v1.2, Alg. 9), preorder flattening. Inputs: three FftPoly flat [re,im,...] of length 2n each (n a power of two >= 2). Output: one FftPoly of length n*(2*log2(n)+1). Per node of degree m: L10 (2m values), then left, then right; base case m = 2 adds L10 (4) plus D00 (1) and D11 (1). Leaf count is exactly n. NOTE: this is the UNNORMALIZED LDL tree (Keygen line 5). Falcon tree normalization (Keygen lines 6-7, leaf.value <- sigma/sqrt(leaf.value)) is NOT applied, so the leaves hold Gram-matrix diagonal entries, not standard deviations in [sigma_min, sigma_max]. Do not feed this straight into ffSampling without normalizing the leaves first.

def FalconTree4(g00: fft_poly, g10: fft_poly, g11: fft_poly) -> list[float]:
    """
    Crypto function: FalconTree4
    """

    return falcon_ldl_core()["ffldl"](g00, g10, g11)

# Sign (Falcon v1.2, Alg. 10). Inputs: m, sk BigPoly [f|g|F|G|h], tree FftPoly, sigma Number, bound Number (floor(beta^2)), slen Number (8*sbytelen-328, multiple of 8), q, n, stream. Output: Bytes of 1+40+slen/8 bytes = header (0x30|logn) + 40-byte nonce + compressed s2. Inner loop: ffSampling then norm check in the coefficient domain; outer loop: fresh nonce when Compress returns the bottom symbol. 64 attempts each, then throws.

def FalconSign4(sk: bigpoly, tree: fft_poly) -> bytes:
    """
    Crypto function: FalconSign4
    """

    return falcon_sign("falcon full chain demo", sk, tree, 169.12636271781224, 1000000, 512, 12289, 4, (FalconRandomStream(xof_shake128("falcon-fullchain-sign", out_len=400000))))


def FalconVerify4(pk: list[int], sig: bytes):
    """
    Crypto function: FalconVerify4
    """

    return falcon_verify("falcon full chain demo", sig, pk, 1000000, 12289, 4)
