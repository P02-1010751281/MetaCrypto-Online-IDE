"""核对 bits_for 是否是真实 |k*f| 的可靠上界（RNS 必须满足 |结果| < M/2）。"""
import math, random, sys
sys.path.insert(0, 'proto')
from full import nemul, maxmag, bits_for

random.seed(5)
print("|a*b| 实际位宽 vs bits_for 上界（负循环乘，n 倍放大）")
print(f"{'n':>5} {'a位':>5} {'b位':>5} {'实际位':>7} {'上界':>6} {'够':>4}")
bad=0
for n in (8,16,32,64,128):
    for ab, bb in ((200,3),(200,200),(300,50),(50,50)):
        a=[random.randint(-(2**(ab-1)),2**(ab-1)) for _ in range(n)]
        b=[random.randint(-(2**(bb-1)),2**(bb-1)) for _ in range(n)]
        prod=nemul(a,b,n)
        actual=maxmag(prod).bit_length()
        bound=bits_for(a,b,n)
        ok = bound > actual + 1
        if not ok: bad+=1
        print(f"{n:5d} {ab:5d} {bb:5d} {actual:7d} {bound:6d} {str(ok):>4}")
print(f"\n不满足上界的组合数 = {bad}")

# 最坏情形：所有系数同号且最大 → |prod| = n * maxa * maxb
print()
print("最坏情形（全同号最大值）：")
for n in (16,64,256,512):
    ab=200; bb=3
    a=[2**(ab-1)]*n
    b=[2**(bb-1)]*n
    prod=nemul(a,b,n)
    actual=maxmag(prod).bit_length()
    bound=bits_for(a,b,n)
    print(f"  n={n:4d}: 实际 {actual} bit, 上界 {bound} bit, 安全={bound>actual+1}")
