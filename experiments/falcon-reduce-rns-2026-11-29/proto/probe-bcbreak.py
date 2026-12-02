"""B+C（浮点 k）路径的耗时构成：FFT 占多少，k*f 的 O(n^2) 大数乘占多少。
   若 k*f 占大头，RNS/NTT 就有明确收益。"""
import math, random, time
exec(open('.tmp-build/proto-bc.py').read().split('random.seed(17)')[0])

q=12289
def maxmag(*vs):
    m=0
    for v in vs:
        for x in v:
            if abs(x)>m: m=abs(x)
    return m

def bc_round_timed(f,g,F,G,n):
    mF=maxmag(F,G); mf=maxmag(f,g)
    bf=max(1,mf.bit_length()); bF=max(1,mF.bit_length())
    ef=bf-1; eF=bF-1-30
    t={}
    t0=time.perf_counter()
    fs=[to_f(x,ef) for x in f]; gs=[to_f(x,ef) for x in g]
    Fs=[to_f(x,eF) for x in F]; Gs=[to_f(x,eF) for x in G]
    fh,gh=fft(fs),fft(gs)
    fch=[z.conjugate() for z in fh]; gch=[z.conjugate() for z in gh]
    den=[fh[i]*fch[i]+gh[i]*gch[i] for i in range(n)]
    Fh,Gh=fft(Fs),fft(Gs)
    num=[Fh[i]*fch[i]+Gh[i]*gch[i] for i in range(n)]
    t['fft']=time.perf_counter()-t0
    t0=time.perf_counter()
    kc=inv_fft([num[i]/den[i] for i in range(n)])
    k=[from_f(z,eF-ef) for z in kc]
    t['invfft+k']=time.perf_counter()-t0
    t0=time.perf_counter()
    kf=nemul(k,f,n); kg=nemul(k,g,n)
    t['k*f (O(n^2))']=time.perf_counter()-t0
    t0=time.perf_counter()
    Fn=[a-b for a,b in zip(F,kf)]; Gn=[a-b for a,b in zip(G,kg)]
    t['sub']=time.perf_counter()-t0
    return t, maxmag(Fn,Gn) < mF

random.seed(11)
print(f"{'n':>5} {'k位':>6} {'FFT':>8} {'逆FFT':>8} {'k*f':>10} {'减法':>7}   k*f占比")
for n in (64,128,256,512):
    sigma=1.17*math.sqrt(q/(2*n))
    f=[max(-4,min(4,round(random.gauss(0,sigma)))) for _ in range(n)]
    g=[max(-4,min(4,round(random.gauss(0,sigma)))) for _ in range(n)]
    if f[0]==0: f[0]=1
    hb=300
    h=[random.randint(-(2**(hb-1)),2**(hb-1)) for _ in range(n)]
    F=h[:]; G=[a+b for a,b in zip([q]+[0]*(n-1), nemul(h,g,n))]
    t,ok=bc_round_timed(f,g,F,G,n)
    tot=sum(t.values())
    kb=maxmag(F,G).bit_length()-maxmag(f,g).bit_length()
    print(f"{n:5d} {kb:6d} {t['fft']*1e3:8.1f} {t['invfft+k']*1e3:8.1f} {t['k*f (O(n^2))']*1e3:10.1f} {t['sub']*1e3:7.2f}   {100*t['k*f (O(n^2))']/tot:.0f}%")
