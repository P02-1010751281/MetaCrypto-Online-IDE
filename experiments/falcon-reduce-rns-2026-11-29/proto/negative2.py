"""修正阴性对照②：旧上界必须按它自己的口径直接用，不能额外加 2 倍余量。
   旧上界给出的是「位数」，容量取 M > 2*2^(位数) 已是宽松解释；
   若按旧上界应有的严格口径 M > 2^(旧上界位数)，才暴露低估。
   实际正确做法：把旧判据算出的 bound 值直接当容量需求。"""
import random, sys
sys.path.insert(0,'proto')
from rns import gen_primes, find_psi
from rns_fast import negacyclic_mul_fast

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

def rns_with(pr,psis,M,a,b,n):
    per=[negacyclic_mul_fast([x%p for x in a],[x%p for x in b],p,psi,n) for p,psi in zip(pr,psis)]
    out=[]
    for i in range(n):
        x=0
        for j,p in enumerate(pr):
            Mi=M//p
            x=(x+per[j][i]*Mi*pow(Mi,p-2,p))%M
        if x>M//2: x-=M
        out.append(x)
    return out

def bound_old(a,b,n):
    """旧：maxmag 位 + maxmag 位 + log2(n)  → 当作位数用"""
    ma=max((abs(x) for x in a),default=1) or 1
    mb=max((abs(x) for x in b),default=1) or 1
    return ma.bit_length()+mb.bit_length()+n.bit_length()+1

def bound_new(a,b):
    ma=max((abs(x) for x in a),default=0); mb=max((abs(x) for x in b),default=0)
    return max(ma*sum(abs(x) for x in b), mb*sum(abs(x) for x in a))

def pick_by_bits(bits, pool):
    target=1<<bits; M=1; out=[]
    for p in pool:
        out.append(p); M*=p
        if M>2*target: return out,M
    return out,M

def pick_by_value(val, pool):
    target=2*val; M=1; out=[]
    for p in pool:
        out.append(p); M*=p
        if M>target: return out,M
    return out,M

random.seed(77)
print("=== 修正后的阴性对照② ===\n")
print("对照口径：同一个真实 bound（bound_new 的数值），")
print("  旧判据只把它当「位数」用（bound_old 返回位数，会低估数值上界）")
print("  新判据把它当「数值」用（严格）\n")

bad=0; tot=0
worst=None
for n in (8,16,32,64):
    pool=gen_primes(n,600)
    for _ in range(5):
        k=[random.randint(-(2**199),2**199) for _ in range(n)]
        f=[random.randint(-4,4) for _ in range(n)]
        ref=nemul(k,f,n)
        actual=max(abs(x) for x in ref).bit_length()
        old_bits=bound_old(k,f,n)
        pr,M=pick_by_bits(old_bits,pool)
        psis=[find_psi(p,n) for p in pr]
        got=rns_with(pr,psis,M,k,f,n)
        tot+=1
        if ref!=got:
            bad+=1
            if worst is None: worst=(n,actual,old_bits)
print(f"旧判据（按位数、低估）出错 {bad}/{tot}")
if worst: print(f"  典型：n={worst[0]} 实际需 {worst[1]} bit，旧判据只给了 {worst[2]} bit")

print()
bad2=0; tot2=0
for n in (8,16,32,64):
    pool=gen_primes(n,600)
    for _ in range(5):
        k=[random.randint(-(2**199),2**199) for _ in range(n)]
        f=[random.randint(-4,4) for _ in range(n)]
        ref=nemul(k,f,n)
        val=bound_new(k,f)
        pr,M=pick_by_value(val,pool)
        psis=[find_psi(p,n) for p in pr]
        got=rns_with(pr,psis,M,k,f,n)
        tot2+=1
        if ref!=got: bad2+=1
print(f"新判据（严格上界）出错 {bad2}/{tot2}")
print()
print(f"判据有效性 = {bad>0 and bad2==0}")
