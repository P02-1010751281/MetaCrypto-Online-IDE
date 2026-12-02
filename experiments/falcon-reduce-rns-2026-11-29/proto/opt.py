"""优化：CRT 预计算 Mi 与 Mi^{-1}；素数池与 psi 预计算。
   目标：证明 RNS 在合理实现下能超过朴素 O(n^2)。"""
import time, sys, random, math
sys.path.insert(0,'proto')
from rns import gen_primes, find_psi
from rns_fast import negacyclic_mul_fast

def nemul(a,b,n):
    o=[0]*n
    for i,ai in enumerate(a):
        if ai==0: continue
        for j,bj in enumerate(b):
            if bj==0: continue
            kk=i+j
            if kk<n: o[kk]+=ai*bj
            else: o[kk-n]-=ai*bj
    return o

class RnsCtx:
    """预计算素数表、psi、CRT 常数。"""
    def __init__(self, n, count):
        self.n=n
        self.primes=gen_primes(n,count)
        self.psis=[find_psi(p,n) for p in self.primes]
        self.cache={}
    def ctx_for(self, primes):
        key=tuple(primes)
        if key in self.cache: return self.cache[key]
        M=1
        for p in primes: M*=p
        consts=[]
        for p in primes:
            Mi=M//p
            consts.append((p,Mi,pow(Mi,p-2,p)))
        v=(M,consts); self.cache[key]=v
        return v
    def mul(self, a, b, primes):
        M,consts=self.ctx_for(primes)
        per=[]
        psis=[self.psis[self.primes.index(p)] for p in primes]
        for p,psi in zip(primes,psis):
            per.append(negacyclic_mul_fast([x%p for x in a],[x%p for x in b],p,psi,self.n))
        out=[0]*self.n
        half=M>>1
        for i in range(self.n):
            x=0
            for j,(p,Mi,Mii) in enumerate(consts):
                x+=per[j][i]*Mi*Mii
            x%=M
            if x>half: x-=M
            out[i]=x
        return out

random.seed(3)
print(f"{'n':>5} {'朴素ms':>10} {'RNS(优化)ms':>12} {'加速':>7} {'一致':>6}")
for n in (64,128,256,512):
    ctx=RnsCtx(n,600)
    k=[random.randint(-(2**199),2**199) for _ in range(n)]
    f=[random.randint(-4,4) for _ in range(n)]
    need=max(max((abs(x) for x in k),default=0)*sum(abs(x) for x in f),
             max((abs(x) for x in f),default=0)*sum(abs(x) for x in k))
    # 选素数
    target=2*need; M=1; pr=[]
    for p in ctx.primes:
        pr.append(p); M*=p
        if M>target: break
    ctx.ctx_for(pr)  # 预热
    t0=time.perf_counter(); ref=nemul(k,f,n); t1=time.perf_counter()
    t2=time.perf_counter(); got=ctx.mul(k,f,pr); t3=time.perf_counter()
    naive=(t1-t0)*1e3; rns=(t3-t2)*1e3
    print(f"{n:5d} {naive:10.2f} {rns:12.2f} {naive/rns:6.2f}x {str(ref==got):>6}")
