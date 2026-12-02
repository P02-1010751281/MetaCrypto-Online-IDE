"""B + C 最终形态：浮点 k + 幅值终止 + RNS/NTT（精确容量判据 M > 2*bound）。"""
import math, random, time, sys
sys.path.insert(0,'proto')
from rns import gen_primes, find_psi
from rns_fast import negacyclic_mul_fast

def fft(a):
    n=len(a)
    if n==1: return [complex(a[0],0.0)]
    e=fft(a[0::2]); o=fft(a[1::2]); m=n//2; out=[0j]*n
    for k in range(m):
        ang=(2*k+1)*math.pi/n
        z=complex(math.cos(ang),math.sin(ang)); zt=z*o[k]
        out[k]=e[k]+zt; out[k+m]=e[k]-zt
    return out

def inv_fft(v):
    n=len(v)
    if n==1: return [v[0]]
    m=n//2; e=[0j]*m; o=[0j]*m
    for k in range(m):
        ang=(2*k+1)*math.pi/n
        z=complex(math.cos(ang),math.sin(ang))
        e[k]=(v[k]+v[k+m])/2; o[k]=(v[k]-v[k+m])/(2*z)
    ce=inv_fft(e); co=inv_fft(o); out=[0.0]*n
    for i in range(m):
        out[2*i]=ce[i].real; out[2*i+1]=co[i].real
    return out

def nemul(a,b,n):
    out=[0]*n
    for i,ai in enumerate(a):
        if ai==0: continue
        for j,bj in enumerate(b):
            if bj==0: continue
            k=i+j
            if k<n: out[k]+=ai*bj
            else: out[k-n]-=ai*bj
    return out

def maxmag(*vs):
    m=0
    for v in vs:
        for x in v:
            if abs(x)>m: m=abs(x)
    return m

def to_f(x,e):
    if x==0: return 0.0
    sh=e-53
    if sh<=0: return math.ldexp(float(x),-e)
    return math.ldexp(float(x>>sh),-(e-sh))

def from_f(v,e):
    if v==0.0: return 0
    if not math.isfinite(v): raise OverflowError("non-finite k")
    m,ex=math.frexp(v)
    mant=int(round(m*(1<<53)))
    e2=ex-53+e
    if e2>=0: return mant<<e2
    return (mant>>(-e2)) if mant>=0 else -((-mant)>>(-e2))

def bound_strict(a,b):
    ma=max((abs(x) for x in a),default=0); mb=max((abs(x) for x in b),default=0)
    sa=sum(abs(x) for x in a); sb=sum(abs(x) for x in b)
    return max(ma*sb, mb*sa)

def rns_mul(a,b,n,primes,psis,M):
    per=[]
    for p,psi in zip(primes,psis):
        per.append(negacyclic_mul_fast([x%p for x in a],[x%p for x in b],p,psi,n))
    out=[]
    for i in range(n):
        x=0
        for j,p in enumerate(primes):
            Mi=M//p
            x=(x+per[j][i]*Mi*pow(Mi,p-2,p))%M
        if x>M//2: x-=M
        out.append(x)
    return out

def pick_exact(bound_val, pool):
    target=2*bound_val; M=1; out=[]
    for p in pool:
        out.append(p); M*=p
        if M>target: return out,M
    raise ValueError("池不足")

def reduce_bc(f,g,F,G,n,use_rns,pool=None):
    rounds=0; primes=None; psis=None; M=None
    while rounds<400:
        mF=maxmag(F,G); mf=maxmag(f,g)
        if mF==0: return F,G,rounds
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
        if all(x==0 for x in k): return F,G,rounds
        if use_rns:
            need=max(bound_strict(k,f), bound_strict(k,g))
            if primes is None or M is None or M <= 2*need:
                primes,M=pick_exact(need, pool)
                psis=[find_psi(p,n) for p in primes]
            kf=rns_mul(k,f,n,primes,psis,M); kg=rns_mul(k,g,n,primes,psis,M)
        else:
            kf=nemul(k,f,n); kg=nemul(k,g,n)
        Fn=[a-b for a,b in zip(F,kf)]; Gn=[a-b for a,b in zip(G,kg)]
        if maxmag(Fn,Gn)>=mF: return Fn,Gn,rounds+1
        F,G=Fn,Gn; rounds+=1
    return F,G,rounds

if __name__=="__main__":
    q=12289
    random.seed(23)
    print("=== 正确性：朴素 vs RNS 逐位一致 ===")
    allok=True
    for n in (8,16,32,64):
        pool=gen_primes(n,600)
        for trial in range(3):
            f=[1]+[0]*(n-1)
            g=[random.randint(-4,4) for _ in range(n)]
            if all(x==0 for x in g): g[0]=1
            hb=200
            h=[random.randint(-(2**(hb-1)),2**(hb-1)) for _ in range(n)]
            F=h[:]; G=[a+b for a,b in zip([q]+[0]*(n-1), nemul(h,g,n))]
            F1,G1,r1=reduce_bc(f,g,F,G,n,False)
            F2,G2,r2=reduce_bc(f,g,F,G,n,True,pool)
            ok=(F1==F2 and G1==G2); allok=allok and ok
            print(f"  n={n:3d} t={trial}: 一致={ok} 轮={r1}/{r2} 末位={maxmag(F1,G1).bit_length()}")
    print(f"  全部一致 = {allok}")

    print()
    print("=== 性能（200bit 输入）===")
    print(f"{'n':>5} {'朴素ms':>10} {'RNS ms':>10} {'加速':>7} {'一致':>6}")
    for n in (64,128,256,512):
        pool=gen_primes(n,600)
        f=[1]+[0]*(n-1)
        g=[random.randint(-4,4) for _ in range(n)]
        if all(x==0 for x in g): g[0]=1
        hb=200
        h=[random.randint(-(2**(hb-1)),2**(hb-1)) for _ in range(n)]
        F=h[:]; G=[a+b for a,b in zip([q]+[0]*(n-1), nemul(h,g,n))]
        t0=time.perf_counter(); F1,G1,r1=reduce_bc(f,g,F,G,n,False); t1=time.perf_counter()
        t2=time.perf_counter(); F2,G2,r2=reduce_bc(f,g,F,G,n,True,pool); t3=time.perf_counter()
        print(f"{n:5d} {(t1-t0)*1e3:10.1f} {(t3-t2)*1e3:10.1f} {(t1-t0)/(t3-t2):6.2f}x {str(F1==F2 and G1==G2):>6}")
