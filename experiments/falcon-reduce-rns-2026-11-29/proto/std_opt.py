"""标准素数表 + 全预计算（psi、CRT 常数）。"""
import time, random, sys
sys.path.insert(0,'proto')
from rns_fast import ntt_ct, intt_ct, twist_mul, twist_inv

MOD=2048; LIMIT=1<<31
def is_prime(n):
    if n<2: return False
    for p in (2,3,5,7,11,13,17,19,23,29,31,37):
        if n%p==0: return n==p
    d,s=n-1,0
    while d%2==0: d//=2; s+=1
    for a in (2,3,5,7,11,13,17,19,23,29,31,37):
        x=pow(a,d,n)
        if x in (1,n-1): continue
        for _ in range(s-1):
            x=x*x%n
            if x==n-1: break
        else: return False
    return True
def std_table(count=40):
    out=[]; k=(LIMIT-1)//MOD
    while len(out)<count and k>0:
        p=k*MOD+1
        if p<LIMIT and is_prime(p): out.append(p)
        k-=1
    return out
def find_psi(p,n):
    e=(p-1)//(2*n)
    for g in range(2,100):
        psi=pow(g,e,p)
        if pow(psi,n,p)==p-1: return psi
    raise ValueError

def negacyclic_fast(a,b,p,psi,n):
    at=twist_mul(a,psi,p,n); bt=twist_mul(b,psi,p,n)
    root=psi*psi%p
    A=ntt_ct(at,p,root,n); B=ntt_ct(bt,p,root,n)
    C=[x*y%p for x,y in zip(A,B)]
    ct=intt_ct(C,p,root,n)
    return twist_inv(ct,psi,p,n)

class Ctx:
    def __init__(self,n,table):
        self.n=n; self.table=table
        self.psis=[find_psi(p,n) for p in table]
        self._crt={}
    def crt_consts(self,count):
        if count in self._crt: return self._crt[count]
        pr=self.table[:count]
        M=1
        for p in pr: M*=p
        cs=[]
        for i,p in enumerate(pr):
            Mi=M//p
            cs.append((p,Mi,pow(Mi,p-2,p),self.psis[i]))
        self._crt[count]=(M,cs)
        return self._crt[count]
    def mul(self,a,b,count):
        M,cs=self.crt_consts(count)
        n=self.n
        per=[]
        for p,Mi,Mii,psi in cs:
            per.append(negacyclic_fast([x%p for x in a],[x%p for x in b],p,psi,n))
        out=[0]*n; half=M>>1
        for i in range(n):
            x=0
            for j,(p,Mi,Mii,psi) in enumerate(cs):
                x+=per[j][i]*Mi*Mii
            x%=M
            out[i]=x-M if x>half else x
        return out

def nemul(a,b,n):
    o=[0]*n
    for i,ai in enumerate(a):
        if ai==0: continue
        for j,bj in enumerate(b):
            if bj==0: continue
            k=i+j
            if k<n: o[k]+=ai*bj
            else: o[k-n]-=ai*bj
    return o
def bound_strict(a,b):
    ma=max((abs(x) for x in a),default=0); mb=max((abs(x) for x in b),default=0)
    return max(ma*sum(abs(x) for x in b), mb*sum(abs(x) for x in a))
def pick_count(bv,table):
    t=2*bv; M=1
    for i,p in enumerate(table):
        M*=p
        if M>t: return i+1,M
    raise ValueError

random.seed(5)
table=std_table(40)
print(f"{'n':>5} {'朴素ms':>9} {'RNS ms':>9} {'加速':>7} {'素数':>4} {'一致':>5}")
for n in (64,128,256,512,1024):
    ctx=Ctx(n,table)
    k=[random.randint(-(2**199),2**199) for _ in range(n)]
    f=[random.randint(-4,4) for _ in range(n)]
    cnt,M=pick_count(bound_strict(k,f),table)
    ctx.crt_consts(cnt)  # 预热
    t0=time.perf_counter(); ref=nemul(k,f,n); t1=time.perf_counter()
    t2=time.perf_counter(); got=ctx.mul(k,f,cnt); t3=time.perf_counter()
    print(f"{n:5d} {(t1-t0)*1e3:9.2f} {(t3-t2)*1e3:9.2f} {(t1-t0)/(t3-t2):6.2f}x {cnt:4d} {str(ref==got):>5}")
