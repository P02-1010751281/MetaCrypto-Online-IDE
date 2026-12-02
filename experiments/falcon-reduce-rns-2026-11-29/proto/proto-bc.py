"""B+C 正确形态：
   B: 终止判据 = 最大位宽不再下降（原文 "as long as it works"）
   C: k 在浮点 FFT 域求（§4.4 式 4.6），还原成整数；k*f 用精确整数乘
   不变量 fG-gF 对任意整数 k 都成立，只有 k 的「相对精度」影响下降速度。"""
import math, random, time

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

def maxbit(*vs):
    m = 0
    for v in vs:
        for x in v:
            b = abs(x).bit_length()
            if b > m: m = b
    return m

def to_f(x, e):
    """x * 2^-e 的 double 近似（取高 53 位，不 overflow）。"""
    if x == 0: return 0.0
    sh = e - 53
    if sh <= 0: return math.ldexp(float(x), -e)
    return math.ldexp(float(x >> sh), -(e - sh))

def from_f(v, e):
    """把 double v 还原成整数 round(v * 2^e)，保留 v 的全部有效位（53 bit）。"""
    if v == 0.0: return 0
    if not math.isfinite(v): raise OverflowError("non-finite k")
    m, ex = math.frexp(v)          # v = m*2^ex, 0.5<=|m|<1
    mant = int(round(m * (1 << 53)))  # 53 bit 尾数
    e2 = ex - 53 + e                # 真实二进制指数
    if e2 >= 0: return mant << e2
    # 向下移位：丢掉的都是 v 的无效低位
    return (mant >> (-e2)) if mant >= 0 else -((-mant) >> (-e2))

def reduce_bc(f, g, F, G, n, target_bits=None, maxiter=400):
    """B+C 主循环。target_bits: 降到该位宽即认为已达目标（None 表示降到不动为止）。"""
    hist = []
    for it in range(maxiter):
        bF = maxbit(F, G); bf = maxbit(f, g)
        if bF == 0: return F, G, it, hist
        if target_bits is not None and bF <= target_bits:
            return F, G, it, hist
        # f,g 归一到 O(1)：ef = bf-1
        ef = max(0, bf - 1)
        fs = [to_f(x, ef) for x in f]; gs = [to_f(x, ef) for x in g]
        # F,G 缩到 2^30 量级：eF = bF-1-30
        eF = max(0, bF - 1 - 30)
        Fs = [to_f(x, eF) for x in F]; Gs = [to_f(x, eF) for x in G]
        fh, gh = fft(fs), fft(gs)
        fch = [z.conjugate() for z in fh]; gch = [z.conjugate() for z in gh]
        den = [fh[i]*fch[i] + gh[i]*gch[i] for i in range(n)]
        Fh, Gh = fft(Fs), fft(Gs)
        num = [Fh[i]*fch[i] + Gh[i]*gch[i] for i in range(n)]
        kc = inv_fft([num[i]/den[i] for i in range(n)])
        # k = kc * 2^(eF - ef)
        sh = eF - ef
        k = [from_f(z, sh) for z in kc]
        if all(x == 0 for x in k): return F, G, it+1, hist
        Fn = [a - b for a, b in zip(F, nemul(k, f, n))]
        Gn = [a - b for a, b in zip(G, nemul(k, g, n))]
        bN = maxbit(Fn, Gn)
        hist.append((bF, bN))
        if bN >= bF:                      # B: 位宽不再下降就停
            return Fn, Gn, it+1, hist
        F, G = Fn, Gn
    return F, G, maxiter, hist

random.seed(17)
TABLE = [(0,4,20),(2,24,78),(4,102,303),(6,401,1189),(8,1577,4703)]
print(f"{'深度':>4} {'n':>5} {'f,g位':>6} {'F,G位':>7} {'轮':>5} {'不变量':>6} {'范数降':>6} {'末位宽':>7} {'ms':>9}")
for depth, bf, bF in TABLE:
    n = 1024 >> depth
    sigma = 1.17*math.sqrt(12289/(2*n))
    f = [max(-4,min(4,round(random.gauss(0,sigma)))) for _ in range(n)]
    g = [max(-4,min(4,round(random.gauss(0,sigma)))) for _ in range(n)]
    if f[0]==0: f[0]=1
    if bf > 4:
        B = 2**(bf-4)
        f = [x*random.randint(B//2,B) if x else 0 for x in f]
        g = [x*random.randint(B//2,B) if x else 0 for x in g]
        if f[0]==0: f[0]=1
    BB = 2**(bF-1)
    F = [random.randint(-BB,BB) for _ in range(n)]
    G = [random.randint(-BB,BB) for _ in range(n)]
    inv_b = [a-b for a,b in zip(nemul(f,G,n), nemul(g,F,n))]
    t0 = time.perf_counter()
    Fr, Gr, it, hist = reduce_bc(f,g,F,G,n, target_bits=max(bf, 1))
    dt = (time.perf_counter()-t0)*1e3
    inv_a = [a-b for a,b in zip(nemul(f,Gr,n), nemul(g,Fr,n))]
    nb = sum(x*x for x in F)+sum(x*x for x in G)
    na = sum(x*x for x in Fr)+sum(x*x for x in Gr)
    print(f"{depth:4d} {n:5d} {bf:6d} {bF:7d} {it:5d} {str(inv_b==inv_a):>6} {str(na<=nb):>6} {maxbit(Fr,Gr):7d} {dt:9.1f}")
    if hist: print(f"      前3轮位宽: {hist[:3]}  末3轮: {hist[-3:]}")
