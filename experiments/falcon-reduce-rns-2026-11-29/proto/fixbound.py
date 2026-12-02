"""修正 RNS 容量上界：负循环乘的第 i 个系数 = sum_j a_j*b_{i-j} ± a_j*b_{i-j+n}
   因此上界 = max_i sum_j |a_j| * |b_{...}|  ≤ min( sum|a| * max|b| , max|a| * sum|b| )
   用更紧的逐项卷积上界最安全：sum_j |a_j| * |b_{i-j} mod n 带符号|。
   简化且安全：bound = max|a| * sum|b|  （或对称式取小者）。"""
import math, random, sys
sys.path.insert(0, 'proto')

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

def bound_old(a,b,n):
    """旧：maxmag(a) + maxmag(b) + log2(n)"""
    ma=max(abs(x) for x in a) or 1
    mb=max(abs(x) for x in b) or 1
    return ma.bit_length()+mb.bit_length()+n.bit_length()+1

def bound_sum(a,b,n):
    """新：max|a| * sum|b|（以及对称式取小），严格上界。"""
    ma=max(abs(x) for x in a) or 0
    mb=max(abs(x) for x in b) or 0
    sa=sum(abs(x) for x in a)
    sb=sum(abs(x) for x in b)
    v1=ma*sb; v2=mb*sa
    v=min(v1,v2) if (v1 and v2) else max(v1,v2)
    return (v.bit_length()+1) if v else 1

random.seed(11)
print(f"{'n':>5} {'实际位':>7} {'旧上界':>7} {'新上界':>7} {'旧够':>5} {'新够':>5}")
old_bad=new_bad=0
for n in (8,16,32,64,128,256):
    for ab,bb in ((200,3),(200,200),(300,50),(50,50),(1000,10)):
        a=[random.randint(-(2**(ab-1)),2**(ab-1)) for _ in range(n)]
        b=[random.randint(-(2**(bb-1)),2**(bb-1)) for _ in range(n)]
        act=max(abs(x) for x in nemul(a,b,n)).bit_length()
        o=bound_old(a,b,n); s=bound_sum(a,b,n)
        ok_o = o>act+1; ok_s = s>act+1
        if not ok_o: old_bad+=1
        if not ok_s: new_bad+=1
        print(f"{n:5d} {act:7d} {o:7d} {s:7d} {str(ok_o):>5} {str(ok_s):>5}")
print(f"\n旧上界不足次数={old_bad}   新上界不足次数={new_bad}")

print()
print("=== 最坏情形：全同号最大 ===")
for n in (16,64,256,512):
    a=[2**199]*n; b=[2**2]*n
    act=max(abs(x) for x in nemul(a,b,n)).bit_length()
    o=bound_old(a,b,n); s=bound_sum(a,b,n)
    print(f"  n={n:4d}: 实际{act} 旧{o}(够={o>act+1}) 新{s}(够={s>act+1})")
