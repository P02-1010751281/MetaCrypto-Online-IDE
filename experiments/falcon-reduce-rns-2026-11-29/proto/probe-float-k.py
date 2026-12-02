"""对照实验：k 用浮点 FFT 算 + 精确整数减法，迭代到 k=0。
   对比我原来那版「精确有理数扩展欧几里得」。"""
import math, random, time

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

def adj(a,n):
    out=[0]*n; out[0]=a[0]
    for i in range(1,n): out[i]=-a[n-i]
    return out

def fft(a):
    n=len(a)
    return [sum(a[j]*complex(math.cos(2*math.pi*j*k/n), -math.sin(2*math.pi*j*k/n)) for j in range(n)) for k in range(n)]

def fft_roots(a):
    """按 Falcon 的根 ζ_k = exp(i(2k+1)π/n) 求值：f(ζ_k)。"""
    n=len(a)
    out=[]
    for k in range(n):
        ang=(2*k+1)*math.pi/n
        z=complex(math.cos(ang), math.sin(ang))
        acc=0j; p=1+0j
        for c in a:
            acc+=c*p; p*=z
        out.append(acc)
    return out

def ifft_roots(v):
    n=len(v)
    out=[]
    for j in range(n):
        acc=0j
        for k in range(n):
            ang=(2*k+1)*math.pi/n
            z=complex(math.cos(ang), math.sin(ang))
            acc+=v[k]*(z**(-j))
        out.append(acc/n)
    return out

def round_half_away(x):
    return int(math.floor(x+0.5)) if x>=0 else -int(math.floor(-x+0.5))

def reduce_float(f,g,F,G,n,maxiter=20):
    """k 用浮点 FFT 域算；F,G 的减法用精确整数。"""
    fh, gh = fft_roots(f), fft_roots(g)
    fch=[z.conjugate() for z in fh]; gch=[z.conjugate() for z in gh]
    den=[fh[i]*fch[i]+gh[i]*gch[i] for i in range(n)]
    for it in range(maxiter):
        Fh, Gh = fft_roots(F), fft_roots(G)
        num=[Fh[i]*fch[i]+Gh[i]*gch[i] for i in range(n)]
        kh=[num[i]/den[i] for i in range(n)]
        kc=ifft_roots(kh)
        k=[round_half_away(z.real) for z in kc]
        if all(x==0 for x in k): return F,G,it
        F=[a-b for a,b in zip(F,nemul(k,f,n))]
        G=[a-b for a,b in zip(G,nemul(k,g,n))]
    return F,G,maxiter

q=12289
random.seed(7)
print(f"{'n':>5} {'iters':>5} {'不变量':>6} {'范数下降':>8} {'耗时ms':>9}")
for n in (16,64,128,256,512):
    sigma=1.17*math.sqrt(q/(2*n))
    f=[max(-4,min(4,round(random.gauss(0,sigma)))) for _ in range(n)]
    g=[max(-4,min(4,round(random.gauss(0,sigma)))) for _ in range(n)]
    if f[0]==0: f[0]=1
    F=[random.randint(-200,200) for _ in range(n)]
    G=[random.randint(-200,200) for _ in range(n)]
    before=[a-b for a,b in zip(nemul(f,G,n),nemul(g,F,n))]
    t0=time.time(); Fr,Gr,it=reduce_float(f,g,F,G,n); dt=(time.time()-t0)*1000
    after=[a-b for a,b in zip(nemul(f,Gr,n),nemul(g,Fr,n))]
    nb=sum(x*x for x in F)+sum(x*x for x in G); na=sum(x*x for x in Fr)+sum(x*x for x in Gr)
    print(f"{n:5d} {it:5d} {str(before==after):>6} {str(na<=nb):>8} {dt:9.1f}")
