"""阴性对照：证明本轮修的三个判据真的会红，不是恒绿。
   ① 用旧的 Σbit_length 容量判据 → 必须出现还原错误
   ② 用旧的 maxmag 上界 → 必须出现还原错误
   ③ 正确判据下 → 必须全部通过"""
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

def rns_with(primes, psis, M, a, b, n, bound_val):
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

def pick_old(bound_val, pool):
    """旧判据：Σbit_length >= bound.bit_length()+1"""
    need=bound_val.bit_length()+1; cap=0; out=[]; M=1
    for p in pool:
        out.append(p); cap+=p.bit_length(); M*=p
        if cap>=need: return out,M
    return out,M

def pick_new(bound_val, pool):
    """正确判据：M > 2*bound"""
    target=2*bound_val; M=1; out=[]
    for p in pool:
        out.append(p); M*=p
        if M>target: return out,M
    return out,M

def bound_old(a,b,n):
    ma=max((abs(x) for x in a),default=1) or 1
    mb=max((abs(x) for x in b),default=1) or 1
    return ma.bit_length()+mb.bit_length()+n.bit_length()+1

def bound_new(a,b):
    ma=max((abs(x) for x in a),default=0); mb=max((abs(x) for x in b),default=0)
    return max(ma*sum(abs(x) for x in b), mb*sum(abs(x) for x in a))

random.seed(77)
print("=== 阴性对照：三个错误判据必须产生错误结果 ===\n")

# ① 旧容量判据
print("① 旧容量判据（Σbit_length）→ 还原错误？")
bad=0; total=0
for n in (8,16,32,64):
    pool=gen_primes(n,600)
    for _ in range(5):
        k=[random.randint(-(2**199),2**199) for _ in range(n)]
        f=[random.randint(-4,4) for _ in range(n)]
        ref=nemul(k,f,n)
        bd=bound_new(k,f)
        pr,M=pick_old(bd,pool)
        psis=[find_psi(p,n) for p in pr]
        got=rns_with(pr,psis,M,k,f,n,bd)
        total+=1
        if ref!=got: bad+=1
print(f"   {bad}/{total} 组产生错误（>0 即证明判据有效）")

# ② 旧上界判据
print("\n② 旧上界（maxmag+maxmag+log2n）→ 容量不足导致错误？")
bad2=0; total2=0
for n in (8,16,32,64):
    pool=gen_primes(n,600)
    for _ in range(5):
        k=[random.randint(-(2**199),2**199) for _ in range(n)]
        f=[random.randint(-4,4) for _ in range(n)]
        ref=nemul(k,f,n)
        bd_old=bound_old(k,f,n)   # 这是位数，不是数值
        # 旧判据下按 2^bd_old 取容量
        target=2**(bd_old)
        M=1; pr=[]
        for p in pool:
            pr.append(p); M*=p
            if M>2*target: break
        psis=[find_psi(p,n) for p in pr]
        got=rns_with(pr,psis,M,k,f,n,bd_old)
        total2+=1
        if ref!=got: bad2+=1
print(f"   {bad2}/{total2} 组产生错误")

# ③ 正确判据
print("\n③ 正确判据（bound_new + M > 2*bound）→ 应全部通过")
ok3=0; total3=0
for n in (8,16,32,64):
    pool=gen_primes(n,600)
    for _ in range(5):
        k=[random.randint(-(2**199),2**199) for _ in range(n)]
        f=[random.randint(-4,4) for _ in range(n)]
        ref=nemul(k,f,n)
        bd=bound_new(k,f)
        pr,M=pick_new(bd,pool)
        psis=[find_psi(p,n) for p in pr]
        got=rns_with(pr,psis,M,k,f,n,bd)
        total3+=1
        if ref==got: ok3+=1
print(f"   {ok3}/{total3} 组正确（应等于总数）")

print("\n=== 判定 ===")
print(f"  旧容量判据出错 {bad}/{total}、旧上界出错 {bad2}/{total2}、正确判据 {ok3}/{total3}")
print(f"  判据有效 = {bad>0 and ok3==total3}")
