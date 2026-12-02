"""按标准实现：固定 31-bit 素数表（p ≡ 1 mod 2048），RNS + NTT 负循环乘。
   关键改进：素数表固定 → psi、CRT 常数全部可预计算。"""
import time, random, sys
sys.path.insert(0,'proto')
from rns_fast import ntt_ct, intt_ct, twist_mul, twist_inv, negacyclic_mul_fast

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

def std_prime_table(count=40):
    out=[]; k=(LIMIT-1)//MOD
    while len(out)<count and k>0:
        p=k*MOD+1
        if p<LIMIT and is_prime(p): out.append(p)
        k-=1
    return out

def find_psi(p,n):
    """找 2n 次本原单位根。p ≡ 1 mod 2048 保证对 n ≤ 1024 存在。"""
    assert (p-1)%(2*n)==0, f"p={p} 不满足 p≡1 mod 2n={2*n}"
    e=(p-1)//(2*n)
    for g in range(2,100):
        psi=pow(g,e,p)
        if pow(psi,n,p)==p-1: return psi
    raise ValueError("找不到 psi")

class StdRns:
    def __init__(self, n, table):
        self.n=n; self.table=table
        self.psis=[find_psi(p,n) for p in table]
    def mul(self, a, b, count, M):
        pr=self.table[:count]
        per=[]
        for i,p in enumerate(pr):
            per.append(negacyclic_mul_fast([x%p for x in a],[x%p for x in b],p,self.psis[i],self.n))
        out=[0]*self.n; half=M>>1
        for i in range(self.n):
            x=0
            for j,p in enumerate(pr):
                Mi=M//p
                x+=per[j][i]*Mi*pow(Mi,p-2,p)
            x%=M
            if x>half: x-=M
            out[i]=x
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

def pick_count(bound_val, table):
    target=2*bound_val; M=1
    for i,p in enumerate(table):
        M*=p
        if M>target: return i+1, M
    raise ValueError("表不够")

random.seed(5)
table=std_prime_table(40)
print(f"标准素数表：{len(table)} 个，每个 {table[0].bit_length()} bit，总容量 {40*31} bit")

print()
print("=== 正确性 ===")
for n in (8,16,32,64,128):
    ctx=StdRns(n,table)
    for t in range(2):
        k=[random.randint(-(2**199),2**199) for _ in range(n)]
        f=[random.randint(-4,4) for _ in range(n)]
        ref=nemul(k,f,n)
        bd=bound_strict(k,f)
        cnt,M=pick_count(bd,table)
        got=ctx.mul(k,f,cnt,M)
        print(f"  n={n:4d} t={t}: 一致={ref==got}  素数={cnt}个")

print()
print("=== 性能 vs 朴素 ===")
print(f"{'n':>5} {'朴素ms':>9} {'RNS ms':>9} {'加速':>7} {'素数':>5}")
for n in (64,128,256,512,1024):
    ctx=StdRns(n,table)
    k=[random.randint(-(2**199),2**199) for _ in range(n)]
    f=[random.randint(-4,4) for _ in range(n)]
    bd=bound_strict(k,f); cnt,M=pick_count(bd,table)
    t0=time.perf_counter(); ref=nemul(k,f,n); t1=time.perf_counter()
    t2=time.perf_counter(); got=ctx.mul(k,f,cnt,M); t3=time.perf_counter()
    naive=(t1-t0)*1e3; rns=(t3-t2)*1e3
    print(f"{n:5d} {naive:9.2f} {rns:9.2f} {naive/rns:6.2f}x {cnt:5d}  一致={ref==got}")
