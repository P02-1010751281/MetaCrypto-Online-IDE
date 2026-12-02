"""需要多少素数？按原文 §4.4 与 Table 的真实位宽算。
   |k*f| 位宽 ≈ k位 + f位 + log2(n)。"""
import math
import sys
sys.path.insert(0, 'proto')
from rns import gen_primes

print("原文 Table 各深度位宽，及 k*f 需要的素数个数")
print(f"{'深度':>4} {'n':>5} {'f,g位':>6} {'F,G位':>7} {'k位':>6} {'|k*f|位':>8} {'21位素数个数':>12} {'内存KB':>8}")
for depth, bf, bF in [(0,4,20),(2,24,78),(4,102,303),(6,401,1189),(8,1577,4703),(10,6308,6320)]:
    n = 1024 >> depth
    if n < 1: continue
    kb = bF - bf
    prod_bits = kb + bf + math.ceil(math.log2(max(n,1)))
    # 每个素数约 21 bit
    cnt = math.ceil((prod_bits + 2) / 21)
    print(f"{depth:4d} {n:5d} {bf:6d} {bF:7d} {kb:6d} {prod_bits:8d} {cnt:12d} {n*cnt*8/1024:8.1f}")

print()
print("=== 实际需要的素数（n=512, 真实 k 位宽）===")
n = 512
primes = gen_primes(n, 32)
print(f"  前 32 个满足条件的素数共 {sum(p.bit_length() for p in primes)} bit")
for need in (64, 128, 256, 320, 512, 1024, 2048, 4096, 8192, 16384):
    cap = 0; c = 0
    for p in primes:
        cap += p.bit_length(); c += 1
        if cap > need + 2: break
    print(f"  需要 {need:5d} bit → {c:2d} 个素数")
