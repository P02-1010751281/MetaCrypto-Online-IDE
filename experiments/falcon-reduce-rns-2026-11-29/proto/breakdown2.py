"""RNS 路径耗时拆解：素数生成、find_psi、每素数 NTT、CRT 各占多少。"""
import time, sys, random
sys.path.insert(0,'proto')
from rns import gen_primes, find_psi
from rns_fast import negacyclic_mul_fast, twist_mul, twist_inv, ntt_ct, intt_ct

random.seed(3)
n=256
k=[random.randint(-(2**199),2**199) for _ in range(n)]
f=[random.randint(-4,4) for _ in range(n)]

t0=time.perf_counter(); pool=gen_primes(n,600); t_pool=(time.perf_counter()-t0)*1e3
print(f"gen_primes(600 个) = {t_pool:.1f} ms   ← 一次性，可预计算")

t0=time.perf_counter(); pr,_=None,None
pr=pool[:12]
psis=[find_psi(p,n) for p in pr]; t_psi=(time.perf_counter()-t0)*1e3
print(f"find_psi × {len(pr)} = {t_psi:.1f} ms   ← 每个都用模幂试错，很贵")

# 单素数 NTT 拆解
p=pr[0]; psi=psis[0]
a=[x%p for x in k]; b=[x%p for x in f]
t0=time.perf_counter()
at=twist_mul(a,psi,p,n); bt=twist_mul(b,psi,p,n); t_tw=(time.perf_counter()-t0)*1e3
root=psi*psi%p
t0=time.perf_counter(); A=ntt_ct(at,p,root,n); t1=time.perf_counter(); B=ntt_ct(bt,p,root,n); t2=time.perf_counter()
C=[x*y%p for x,y in zip(A,B)]
t3=time.perf_counter(); ct=intt_ct(C,p,root,n); t4=time.perf_counter()
back=twist_inv(ct,psi,p,n); t5=time.perf_counter()
print(f"  单素数：twist {t_tw:.2f} ms, NTT×2 {(t2-t1)*1e3:.2f} ms, intt {(t4-t3)*1e3:.2f} ms, twist_inv {(t5-t4)*1e3:.2f} ms")

# CRT
M=1
for p_ in pr: M*=p_
t0=time.perf_counter()
per=[[random.randrange(p_) for _ in range(n)] for p_ in pr]
out=[]
for i in range(n):
    x=0
    for j,p_ in enumerate(pr):
        Mi=M//p_
        x=(x+per[j][i]*Mi*pow(Mi,p_-2,p_))%M
    if x>M//2: x-=M
    out.append(x)
t_crt=(time.perf_counter()-t0)*1e3
print(f"CRT（{len(pr)} 素数 × {n} 系数）= {t_crt:.1f} ms   ← pow 每次重算，应预计算 Mi 与逆")

# 朴素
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
t0=time.perf_counter(); nemul(k,f,n); t_naive=(time.perf_counter()-t0)*1e3
print(f"朴素 O(n^2) = {t_naive:.1f} ms")
print()
print(f"结论：find_psi {t_psi:.0f} ms + CRT {t_crt:.0f} ms 是主要开销，均可用预计算消除")
