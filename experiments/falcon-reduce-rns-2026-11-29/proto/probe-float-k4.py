"""按原文 mergefft 递推（不是 radix-2）实现 fft/invfft，测 float-k 路径的真实耗时。"""
import math, random, time

def fft(a):
    n = len(a)
    if n == 1:
        return [complex(a[0], 0.0)]
    even = a[0::2]; odd = a[1::2]
    e = fft(even); o = fft(odd)
    m = n // 2
    out = [0j] * n
    for k in range(m):
        ang = (2 * k + 1) * math.pi / n
        z = complex(math.cos(ang), math.sin(ang))
        zt = z * o[k]
        out[k] = e[k] + zt
        out[k + m] = e[k] - zt
    return out

def inv_fft_unrounded(v):
    n = len(v)
    if n == 1:
        return [v[0]]
    m = n // 2
    e = [0j] * m; o = [0j] * m
    for k in range(m):
        ang = (2 * k + 1) * math.pi / n
        z = complex(math.cos(ang), math.sin(ang))
        e[k] = (v[k] + v[k + m]) / 2
        o[k] = (v[k] - v[k + m]) / (2 * z)
    ce = inv_fft_unrounded(e); co = inv_fft_unrounded(o)
    out = [0.0] * n
    for i in range(m):
        out[2 * i] = ce[i].real
        out[2 * i + 1] = co[i].real
    return out

def round_half_away(x):
    return int(math.floor(x + 0.5)) if x >= 0 else -int(math.floor(-x + 0.5))

def nemul(a, b, n):
    out = [0] * n
    for i, ai in enumerate(a):
        if ai == 0: continue
        for j, bj in enumerate(b):
            if bj == 0: continue
            k = i + j
            if k < n: out[k] += ai * bj
            else: out[k - n] -= ai * bj
    return out

def reduce_float(f, g, F, G, n, maxiter=20):
    fh, gh = fft(f), fft(g)
    fch = [z.conjugate() for z in fh]; gch = [z.conjugate() for z in gh]
    den = [fh[i] * fch[i] + gh[i] * gch[i] for i in range(n)]
    t_fft = t_inv = t_k = 0.0
    for it in range(maxiter):
        t0 = time.perf_counter(); Fh = fft(F); Gh = fft(G); t_fft += time.perf_counter() - t0
        num = [Fh[i] * fch[i] + Gh[i] * gch[i] for i in range(n)]
        kh = [num[i] / den[i] for i in range(n)]
        t1 = time.perf_counter(); kc = inv_fft_unrounded(kh); t_inv += time.perf_counter() - t1
        t2 = time.perf_counter()
        k = [round_half_away(z) for z in kc]
        t_k += time.perf_counter() - t2
        if all(x == 0 for x in k):
            return F, G, it, t_fft * 1e3, t_inv * 1e3, t_k * 1e3
        F = [a - b for a, b in zip(F, nemul(k, f, n))]
        G = [a - b for a, b in zip(G, nemul(k, g, n))]
    return F, G, maxiter, t_fft * 1e3, t_inv * 1e3, t_k * 1e3

q = 12289
random.seed(7)
print(f"{'n':>5} {'轮':>3} {'不变量':>6} {'范数降':>6} {'4x前向FFT':>10} {'逆FFT':>8} {'总ms':>8}")
for n in (64, 128, 256, 512, 1024):
    sigma = 1.17 * math.sqrt(q / (2 * n))
    f = [max(-4, min(4, round(random.gauss(0, sigma)))) for _ in range(n)]
    g = [max(-4, min(4, round(random.gauss(0, sigma)))) for _ in range(n)]
    if f[0] == 0: f[0] = 1
    F = [random.randint(-200, 200) for _ in range(n)]
    G = [random.randint(-200, 200) for _ in range(n)]
    before = [a - b for a, b in zip(nemul(f, G, n), nemul(g, F, n))]
    t0 = time.perf_counter()
    Fr, Gr, it, tf, ti, tk = reduce_float(f, g, F, G, n)
    total = (time.perf_counter() - t0) * 1e3
    after = [a - b for a, b in zip(nemul(f, Gr, n), nemul(g, Fr, n))]
    nb = sum(x * x for x in F) + sum(x * x for x in G)
    na = sum(x * x for x in Fr) + sum(x * x for x in Gr)
    print(f"{n:5d} {it:3d} {str(before == after):>6} {str(na <= nb):>6} {tf:10.1f} {ti:8.1f} {total:8.1f}")
