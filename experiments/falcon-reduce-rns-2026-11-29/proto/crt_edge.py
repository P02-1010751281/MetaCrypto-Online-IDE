"""CRT 有符号还原的边界：只有当 |x| < M/2 时，对称表示才唯一。
   测 |x| 接近 M/2 时的正确性。"""
import math, random
from rns import gen_primes

def crt_signed(rho, primes):
    M = 1
    for p in primes: M *= p
    x = 0
    for r, p in zip(rho, primes):
        Mi = M // p
        x = (x + r * Mi * pow(Mi, p-2, p)) % M
    if x > M // 2: x -= M
    return x, M

def to_res(x, primes):
    return [x % p for p in primes]

random.seed(9)
n=16
primes = gen_primes(n, 10)
M=1
for p in primes: M*=p
print(f"素数 {len(primes)} 个，M = 2^{M.bit_length()} （M/2 = 2^{ (M//2).bit_length() }）")
print()
print(f"{'|x| 位宽':>9} {'可还原':>7}")
for bits in (50, 100, 150, M.bit_length()//2-3, M.bit_length()//2-2, M.bit_length()//2-1, M.bit_length()//2, M.bit_length()//2+2):
    if bits < 1: continue
    ok = True
    for trial in range(20):
        for sign in (1,-1):
            x = sign * random.randint(2**(bits-1), 2**bits-1)
            got, _ = crt_signed(to_res(x, primes), primes)
            if got != x: ok = False; break
        if not ok: break
    print(f"{bits:9d} {str(ok):>7}")

print()
print("结论：RNS 容量 M 必须满足 |k*f| < M/2，即需要 sum(bit_length(p)) > |k*f|_bit + 1")
print("我的 pick_primes 用 cap >= need+2，其中 need 来自 bits_for —— 但 bits_for 是用 maxmag(k) 算的，")
print("而实际 |k*f| 可能因负循环的相减放大，需要再验证。")
