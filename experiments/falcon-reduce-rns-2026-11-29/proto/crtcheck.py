import random, sys
sys.path.insert(0,'proto')
from rns import gen_primes, find_psi
from rns_fast import negacyclic_mul_fast

def crt_signed(rho,primes):
    M=1
    for p in primes: M*=p
    x=0
    for r,p in zip(rho,primes):
        Mi=M//p
        x=(x+r*Mi*pow(Mi,p-2,p))%M
    if x>M//2: x-=M
    return x,M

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

random.seed(41)
n=8
primes=gen_primes(n,10)
M=1
for p in primes: M*=p
print(f"素数={len(primes)} M位宽={M.bit_length()}")
print("还原测试（|x| < M/2）")
for bits in (10,50,100,150,199,200,201,202):
    ok=True
    for trial in range(10):
        for sign in (1,-1):
            x=sign*random.randint(2**(bits-1),2**bits-1)
            got,_=crt_signed([x%p for p in primes],primes)
            if got!=x: ok=False; break
        if not ok: break
    print(f"  {bits:4d} bit: {ok}")

print()
print("=== 单素数 NTT 输出 vs 朴素 mod p（大系数 k，g 全非零）===")
k=[random.randint(-(2**199),2**199) for _ in range(n)]
g=[random.randint(-4,4) for _ in range(n)]
ref=nemul(k,g,n)
print(f"ref 最大位宽={max(abs(v) for v in ref).bit_length()}  容量={M.bit_length()}")
for p in primes[:4]:
    psi=find_psi(p,n)
    got=negacyclic_mul_fast([v%p for v in k],[v%p for v in g],p,psi,n)
    ok=all((r-v)%p==0 for r,v in zip(ref,got))
    print(f"  p={p}: 单素数一致={ok}")

# 全素数 + CRT
per=[]
psis=[find_psi(p,n) for p in primes]
for p,psi in zip(primes,psis):
    per.append(negacyclic_mul_fast([v%p for v in k],[v%p for v in g],p,psi,n))
got=[crt_signed([per[j][i] for j in range(len(primes))],primes) for i in range(n)]
print(f"CRT 整体一致={ref==got}")
if ref!=got:
    for i in range(n):
        if ref[i]!=got[i]:
            print(f"  [{i}] ref={ref[i]}")
            print(f"       got={got[i]}")
            print(f"       diff={ref[i]-got[i]}  |ref|位={abs(ref[i]).bit_length()}")
            break
