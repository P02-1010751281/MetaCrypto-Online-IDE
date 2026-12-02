"""完整 B+C 路径：浮点 k + RNS/NTT 精确 k*f + 幅值终止判据。
   与朴素 O(n^2) 版对照，验证正确性并测性能。"""
import math, random, time, sys
sys.path.insert(0, 'proto')
from rns import gen_primes, find_psi, negacyclic_mul_mod, crt

def fft(a):
    n = len(a)
    if n == 1: return [complex(a[0], 0.0)]
    e = fft(a[0::2]); o = fft(a[1::2]); m = n//2
    out = [0j]*n
    for k in range(m):
        ang = (2*k+1)*math.pi/n
        z = complex(math.cos(ang), math.sin(ang))
        zt = z*o[k]
        out[k] = e[k]+zt; out[k+m] = e[k]-zt
    return out

def inv_fft(v):
    n = len(v)
    if n == 1: return [v[0]]
    m = n//2; e = [0j]*m; o = [0j]*m
    for k in range(m):
        ang = (2*k+1)*math.pi/n
        z = complex(math.cos(ang), math.sin(ang))
        e[k] = (v[k]+v[k+m])/2
        o[k] = (v[k]-v[k+m])/(2*z)
    ce = inv_fft(e); co = inv_fft(o)
    out = [0.0]*n
    for i in range(m):
        out[2*i] = ce[i].real; out[2*i+1] = co[i].real
    return out

def nemul(a, b, n):
    out = [0]*n
    for i, ai in enumerate(a):
        if ai == 0: continue
        for j, bj in enumerate(b):
            if bj == 0: continue
            k = i+j
            if k < n: out[k] += ai*bj
            else: out[k-n] -= ai*bj
    return out

def maxmag(*vs):
    m = 0
    for v in vs:
        for x in v:
            if abs(x) > m: m = abs(x)
    return m

def to_f(x, e):
    if x == 0: return 0.0
    sh = e - 53
    if sh <= 0: return math.ldexp(float(x), -e)
    return math.ldexp(float(x >> sh), -(e - sh))

def from_f(v, e):
    if v == 0.0: return 0
    if not math.isfinite(v): raise OverflowError("non-finite k")
    m, ex = math.frexp(v)
    mant = int(round(m * (1 << 53)))
    e2 = ex - 53 + e
    if e2 >= 0: return mant << e2
    return (mant >> (-e2)) if mant >= 0 else -((-mant) >> (-e2))

def rns_mul(a, b, n, primes):
    """多素数 RNS/NTT 负循环乘。"""
    psis = [find_psi(p, n) for p in primes]
    per = []
    for p, psi in zip(primes, psis):
        ar = [x % p for x in a]; br = [x % p for x in b]
        per.append(negacyclic_mul_mod(ar, br, p, psi))
    return [crt([per[j][i] for j in range(len(primes))], primes) for i in range(n)]

def reduce_bc(f, g, F, G, n, primes=None, use_rns=False, maxiter=400):
    rounds = 0
    while rounds < maxiter:
        mF = maxmag(F, G); mf = maxmag(f, g)
        if mF == 0: return F, G, rounds
        bf = max(1, mf.bit_length()); bF = max(1, mF.bit_length())
        ef = bf - 1; eF = bF - 1 - 30
        fs = [to_f(x, ef) for x in f]; gs = [to_f(x, ef) for x in g]
        Fs = [to_f(x, eF) for x in F]; Gs = [to_f(x, eF) for x in G]
        fh, gh = fft(fs), fft(gs)
        fch = [z.conjugate() for z in fh]; gch = [z.conjugate() for z in gh]
        den = [fh[i]*fch[i] + gh[i]*gch[i] for i in range(n)]
        Fh, Gh = fft(Fs), fft(Gs)
        num = [Fh[i]*fch[i] + Gh[i]*gch[i] for i in range(n)]
        kc = inv_fft([num[i]/den[i] for i in range(n)])
        k = [from_f(z, eF - ef) for z in kc]
        if all(x == 0 for x in k): return F, G, rounds
        if use_rns and primes:
            kf = rns_mul(k, f, n, primes); kg = rns_mul(k, g, n, primes)
        else:
            kf = nemul(k, f, n); kg = nemul(k, g, n)
        Fn = [a-b for a, b in zip(F, kf)]; Gn = [a-b for a, b in zip(G, kg)]
        if maxmag(Fn, Gn) >= mF: return Fn, Gn, rounds + 1
        F, G = Fn, Gn
        rounds += 1
    return F, G, rounds

q = 12289
random.seed(17)
print("=== 正确性：RNS vs 朴素（同一输入必须逐位相同）===")
for n in (16, 32, 64):
    primes = gen_primes(n, 40)
    for trial in range(3):
        f = [1]+[0]*(n-1)
        g = [random.randint(-4,4) for _ in range(n)]
        if all(x==0 for x in g): g[0]=1
        hb = 200
        h = [random.randint(-(2**(hb-1)), 2**(hb-1)) for _ in range(n)]
        F = h[:]; G = [a+b for a,b in zip([q]+[0]*(n-1), nemul(h,g,n))]
        F1,G1,r1 = reduce_bc(f,g,F,G,n, use_rns=False)
        F2,G2,r2 = reduce_bc(f,g,F,G,n, primes=primes, use_rns=True)
        print(f"  n={n:3d} trial={trial}: 逐位一致={F1==F2 and G1==G2}  轮={r1}/{r2}  末位={maxmag(F1,G1).bit_length()}")
