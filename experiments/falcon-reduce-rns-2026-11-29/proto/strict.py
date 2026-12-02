"""严格上界推导。
负循环乘：c_k = sum_{j} s(j,k) * a_j * b_{(k-j) mod n}
其中 s = +1 当 j <= k，-1 当 j > k（因为 x^n = -1）。
因此 |c_k| <= sum_j |a_j| * |b_{(k-j) mod n}| <= max_j|b_j| * sum_j |a_j|。
统一写成：bound = max(max|a|*sum|b|, max|b|*sum|a|) —— 取两者较大才严格。
验证。"""
import random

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

def bound_strict(a,b,n):
    ma=max((abs(x) for x in a), default=0)
    mb=max((abs(x) for x in b), default=0)
    sa=sum(abs(x) for x in a)
    sb=sum(abs(x) for x in b)
    return max(ma*sb, mb*sa)

random.seed(13)
print(f"{'n':>5} {'实际|max|':>10} {'严格上界':>12} {'严格成立':>8}")
bad=0
cases=0
for n in (4,8,16,32,64,128,256):
    for ab,bb in ((200,3),(200,200),(300,50),(3,300),(1000,10),(10,1000)):
        for trial in range(3):
            a=[random.randint(-(2**(ab-1)),2**(ab-1)) for _ in range(n)]
            b=[random.randint(-(2**(bb-1)),2**(bb-1)) for _ in range(n)]
            act=max(abs(x) for x in nemul(a,b,n))
            bd=bound_strict(a,b,n)
            cases+=1
            if bd < act:
                bad+=1
                print(f"  违反! n={n} ab={ab} bb={bb} act={act} bound={bd}")
print(f"随机 {cases} 组，违反 {bad} 次")

print()
print("=== 最坏情形（全同号最大，符号对齐使相减最大）===")
for n in (4,8,16,64,256,512):
    for ab,bb in ((200,3),(300,50),(1000,10)):
        a=[2**(ab-1)]*n; b=[2**(bb-1)]*n
        act=max(abs(x) for x in nemul(a,b,n))
        bd=bound_strict(a,b,n)
        print(f"  n={n:4d} {ab}+{bb}bit: 实际位={act.bit_length()} 上界位={bd.bit_length()} 成立={bd>=act}")

print()
print("=== 容量需求：RNS 的 M 需 > 2*bound ===")
for n in (16,64,256,512):
    a=[2**199]*n; b=[2**2]*n
    bd=bound_strict(a,b,n)
    print(f"  n={n:4d}: bound 位宽={bd.bit_length()}  需要 M 位宽 >= {bd.bit_length()+1}  素数(21bit)约 {(bd.bit_length()+2)//21} 个")
