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

def rns_mul(pr,psis,M,a,b,n):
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

def boundA(a,b,n):
    ma=max((abs(x) for x in a),default=1) or 1
    mb=max((abs(x) for x in b),default=1) or 1
    return ma.bit_length()+mb.bit_length()+n.bit_length()+1

def boundB(a,b):
    ma=max((abs(x) for x in a),default=0); mb=max((abs(x) for x in b),default=0)
    return max(ma*sum(abs(x) for x in b), mb*sum(abs(x) for x in a))

def pick_sum_bits(bits_needed, pool):
    cap=0; out=[]; M=1
    for p in pool:
        out.append(p); cap+=p.bit_length(); M*=p
        if cap>=bits_needed: return out,M
    return out,M

def pick_exact_M(value_bound, pool):
    target=2*value_bound; M=1; out=[]
    for p in pool:
        out.append(p); M*=p
        if M>target: return out,M
    return out,M

random.seed(101)
print("=== 2x2 组合实验 ===")
print(f"{'上界':>8} {'容量判据':>14} {'出错/总数':>10}")
for bname in ("A(位宽)","B(严格)"):
    for cname in ("sum_bitlen","M>2*bound"):
        bad=0; tot=0
        for n in (8,16,32,64):
            pool=gen_primes(n,600)
            for _ in range(5):
                k=[random.randint(-(2**199),2**199) for _ in range(n)]
                f=[random.randint(-4,4) for _ in range(n)]
                ref=nemul(k,f,n)
                if bname.startswith("A"):
                    bits=boundA(k,f,n)
                    if cname=="sum_bitlen": pr,M=pick_sum_bits(bits,pool)
                    else: pr,M=pick_exact_M((1<<bits)-1,pool)
                else:
                    val=boundB(k,f)
                    if cname=="sum_bitlen": pr,M=pick_sum_bits(val.bit_length()+1,pool)
                    else: pr,M=pick_exact_M(val,pool)
                psis=[find_psi(p,n) for p in pr]
                got=rns_mul(pr,psis,M,k,f,n)
                tot+=1
                if ref!=got: bad+=1
        print(f"{bname:>8} {cname:>14} {bad:>5}/{tot:<5}")
