import math, random, sys
sys.path.insert(0,'proto')
from full2 import (fft,inv_fft,nemul,maxmag,to_f,from_f,bound_strict,crt_signed,rns_mul,pick_primes_for)
from rns import gen_primes, find_psi
from rns_fast import negacyclic_mul_fast

q=12289
random.seed(23)
n=8
pool=gen_primes(n,400)
f=[1]+[0]*(n-1)
g=[random.randint(-4,4) for _ in range(n)]
if all(x==0 for x in g): g[0]=1
hb=200
h=[random.randint(-(2**(hb-1)),2**(hb-1)) for _ in range(n)]
F=h[:]; G=[a+b for a,b in zip([q]+[0]*(n-1), nemul(h,g,n))]

# 第 0 轮
mF=maxmag(F,G); mf=maxmag(f,g)
bf=max(1,mf.bit_length()); bF=max(1,mF.bit_length())
ef=bf-1; eF=bF-1-30
fs=[to_f(x,ef) for x in f]; gs=[to_f(x,ef) for x in g]
Fs=[to_f(x,eF) for x in F]; Gs=[to_f(x,eF) for x in G]
fh,gh=fft(fs),fft(gs)
fch=[z.conjugate() for z in fh]; gch=[z.conjugate() for z in gh]
den=[fh[i]*fch[i]+gh[i]*gch[i] for i in range(n)]
Fh,Gh=fft(Fs),fft(Gs)
num=[Fh[i]*fch[i]+Gh[i]*gch[i] for i in range(n)]
kc=inv_fft([num[i]/den[i] for i in range(n)])
k=[from_f(z,eF-ef) for z in kc]
print("k =", k[:4], " 位宽=", maxmag(k).bit_length())
print("k*f 朴素=", nemul(k,f,n)[:4])

kf_n=nemul(k,f,n); kg_n=nemul(k,g,n)
bd=max(bound_strict(k,f), bound_strict(k,g))
print("bound_strict =", bd, " 位宽=", bd.bit_length())
pr,need=pick_primes_for(n,bd,pool)
print("选素数", len(pr), "个，容量", sum(p.bit_length() for p in pr), "需要", need)
psis=[find_psi(p,n) for p in pr]
for p,psi in zip(pr,psis):
    print(f"   p={p}  p%(2n)={p%(2*n)}  psi^n mod p={pow(psi,n,p)} (应={p-1})  psi^(2n)={pow(psi,2*n,p)}")
kf_r=rns_mul(k,f,n,pr,psis)
print("k*f RNS 一致 =", kf_n==kf_r)
if kf_n!=kf_r:
    for i in range(n):
        if kf_n[i]!=kf_r[i]:
            print(f"  [{i}] naive={kf_n[i]} rns={kf_r[i]}")
            break
