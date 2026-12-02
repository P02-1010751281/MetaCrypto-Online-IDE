import math, random, sys
sys.path.insert(0, 'proto')
from full import (fft, inv_fft, nemul, maxmag, to_f, from_f, rns_mul, pick_primes, bits_for)
from rns import gen_primes, find_psi

q=12289
random.seed(23)
n=16
pool = gen_primes(n, 200)
f=[1]+[0]*(n-1)
g=[random.randint(-4,4) for _ in range(n)]
if all(x==0 for x in g): g[0]=1
hb=200
h=[random.randint(-(2**(hb-1)), 2**(hb-1)) for _ in range(n)]
F0=h[:]; G0=[a+b for a,b in zip([q]+[0]*(n-1), nemul(h,g,n))]

def one_round(f,g,F,G,use_rns,primes=None,psis=None):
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
    if all(x==0 for x in k): return F,G,k,'k=0'
    if use_rns:
        kf=rns_mul(k,f,n,primes,psis); kg=rns_mul(k,g,n,primes,psis)
    else:
        kf=nemul(k,f,n); kg=nemul(k,g,n)
    Fn=[a-b for a,b in zip(F,kf)]; Gn=[a-b for a,b in zip(G,kg)]
    stop = maxmag(Fn,Gn) >= mF
    return Fn,Gn,k,('stop' if stop else 'go')

Fn, Gn = F0[:], G0[:]
Fr, Gr = F0[:], G0[:]
for r in range(6):
    pn=Fr; ps=None
    # 朴素
    Fn2,Gn2,k1,st1 = one_round(f,g,Fn,Gn,False)
    # RNS
    need=max(bits_for(k1,f,n), bits_for(k1,g,n))
    pr=pick_primes(n,need,pool); psi=[find_psi(p,n) for p in pr]
    Fr2,Gr2,k2,st2 = one_round(f,g,Fr,Gr,True,pr,psi)
    same_k = k1==k2
    same_res = maxmag([a-b for a,b in zip(Fn2,Fr2)],[a-b for a,b in zip(Gn2,Gr2)])==0
    print(f"轮{r}: k一致={same_k} 结果一致={same_res} 状态={st1}/{st2} 位宽={maxmag(Fn2,Gn2).bit_length()}/{maxmag(Fr2,Gr2).bit_length()} 素数={len(pr)}")
    if not same_res:
        for i in range(n):
            if Fn2[i]!=Fr2[i]:
                print(f"  第一处差异 F[{i}]: 朴素={Fn2[i]} rns={Fr2[i]} diff={Fn2[i]-Fr2[i]}")
                print(f"    |diff| bit = {abs(Fn2[i]-Fr2[i]).bit_length()}  素数容量={sum(p.bit_length() for p in pr)}")
                break
        break
    if st1=='stop' or st2=='stop': break
    Fn,Gn=Fn2,Gn2
    Fr,Gr=Fr2,Gr2
