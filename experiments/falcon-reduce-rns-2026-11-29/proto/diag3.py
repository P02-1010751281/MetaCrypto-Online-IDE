import math, random, sys
sys.path.insert(0,'proto')
from full2 import (fft,inv_fft,nemul,maxmag,to_f,from_f,bound_strict,crt_signed,rns_mul,pick_primes_for)
from rns import gen_primes, find_psi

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

def kcompute(f,g,F,G,n):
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
    return [from_f(z,eF-ef) for z in kc]

k=kcompute(f,g,F,G,n)
kf_n=nemul(k,f,n); kg_n=nemul(k,g,n)
bd=max(bound_strict(k,f),bound_strict(k,g))
pr,need=pick_primes_for(n,bd,pool)
psis=[find_psi(p,n) for p in pr]
kf_r=rns_mul(k,f,n,pr,psis); kg_r=rns_mul(k,g,n,pr,psis)
print("轮0: k*f 一致=", kf_n==kf_r, " k*g 一致=", kg_n==kg_r)
print("   bound=", bd, "容量=", sum(p.bit_length() for p in pr), "need=", need)
print("   max|kg_n| 位=", maxmag(kg_n).bit_length(), "  容量-1=", sum(p.bit_length() for p in pr)-1)

Fn=[a-b for a,b in zip(F,kf_n)]; Gn=[a-b for a,b in zip(G,kg_n)]
print("   朴素后位宽=", maxmag(Fn,Gn).bit_length(), " 原 mF位=", mFb:=maxmag(F,G).bit_length())

# 找出 kg 差异
if kg_n!=kg_r:
    for i in range(n):
        if kg_n[i]!=kg_r[i]:
            print(f"   kg 差异[{i}]: naive={kg_n[i]}")
            print(f"              rns  ={kg_r[i]}")
            print(f"     naive 位={abs(kg_n[i]).bit_length()}  容量={sum(p.bit_length() for p in pr)}")
            break
