"""验证 rns_fast 的负循环 NTT 在任意系数下是否正确（含大系数取模后）。"""
import random, sys
sys.path.insert(0,'proto')
from rns import gen_primes, find_psi
from rns_fast import negacyclic_mul_fast, ntt_ct, intt_ct, twist_mul, twist_inv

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

random.seed(31)
n=8
p=gen_primes(n,1)[0]
psi=find_psi(p,n)
print(f"n={n} p={p} psi={psi}")
print()

# 1) NTT 往返
for trial in range(3):
    a=[random.randrange(p) for _ in range(n)]
    at=twist_mul(a,psi,p,n)
    root=psi*psi%p
    A=ntt_ct(at,p,root,n)
    back=intt_ct(A,p,root,n)
    back2=twist_inv(back,psi,p,n)
    print(f"往返 trial={trial}: 原始={a==back2}")
    if a!=back2:
        print(f"   a={a}")
        print(f"   back2={back2}")
        break

# 2) 负循环乘：小系数 vs 大系数
print()
for label, gen in (("小系数", lambda: [random.randint(-3,3) for _ in range(n)]),
                   ("大系数", lambda: [random.randint(-(2**60),2**60) for _ in range(n)])):
    for trial in range(2):
        a=gen(); b=gen()
        ref=nemul(a,b,n)
        got=negacyclic_mul_fast([x%p for x in a],[x%p for x in b],p,psi,n)
        ok=all((r-g)%p==0 for r,g in zip(ref,got))
        print(f"{label} trial={trial}: 模p一致={ok}")
        if not ok:
            for i in range(n):
                if (ref[i]-got[i])%p!=0:
                    print(f"   [{i}] ref%p={ref[i]%p} got={got[i]}")
                    break
            break
