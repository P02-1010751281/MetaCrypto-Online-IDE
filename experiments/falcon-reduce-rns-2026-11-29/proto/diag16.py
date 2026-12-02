import math, random, sys
sys.path.insert(0, 'proto')
from full import (fft, inv_fft, nemul, maxmag, to_f, from_f, rns_mul, pick_primes, bits_for)
from rns import gen_primes, find_psi

q = 12289
random.seed(23)
n = 16
pool = gen_primes(n, 80)

# 复现第一组
f = [1]+[0]*(n-1)
g = [random.randint(-4,4) for _ in range(n)]
if all(x==0 for x in g): g[0]=1
hb = 200
h = [random.randint(-(2**(hb-1)), 2**(hb-1)) for _ in range(n)]
F = h[:]; G = [a+b for a,b in zip([q]+[0]*(n-1), nemul(h,g,n))]

# 单轮：算出 k，比较彼此
mF = maxmag(F,G); mf = maxmag(f,g)
bf = max(1, mf.bit_length()); bF = max(1, mF.bit_length())
ef = bf-1; eF = bF-1-30
fs=[to_f(x,ef) for x in f]; gs=[to_f(x,ef) for x in g]
Fs=[to_f(x,eF) for x in F]; Gs=[to_f(x,eF) for x in G]
fh,gh=fft(fs),fft(gs)
fch=[z.conjugate() for z in fh]; gch=[z.conjugate() for z in gh]
den=[fh[i]*fch[i]+gh[i]*gch[i] for i in range(n)]
Fh,Gh=fft(Fs),fft(Gs)
num=[Fh[i]*fch[i]+Gh[i]*gch[i] for i in range(n)]
kc=inv_fft([num[i]/den[i] for i in range(n)])
k=[from_f(z, eF-ef) for z in kc]
print("k 位宽 =", maxmag(k).bit_length())

kf_naive = nemul(k, f, n)
need = max(bits_for(k,f,n), bits_for(k,g,n))
print("需要 bit =", need)
primes = pick_primes(n, need, pool)
print("素数个数 =", len(primes), "总bit =", sum(p.bit_length() for p in primes))
psis = [find_psi(p,n) for p in primes]
kf_rns = rns_mul(k, f, n, primes, psis)
print("k*f 一致 =", kf_naive == kf_rns)
if kf_naive != kf_rns:
    for i in range(n):
        if kf_naive[i] != kf_rns[i]:
            print(f"  [{i}] naive={kf_naive[i]} rns={kf_rns[i]}  diff={kf_naive[i]-kf_rns[i]}  refbit={abs(kf_naive[i]).bit_length()}")
            break
# 检查 f 是否特殊
print("f =", f)
print("k[0..3] =", [x.bit_length() for x in k[:3]])
