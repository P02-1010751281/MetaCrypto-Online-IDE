"""修正素数选择：直接用真实 M 与 2*bound 比较，不用 Σbit_length 近似。"""
import sys
sys.path.insert(0,'proto')
from rns import gen_primes

def pick_primes_exact(n, bound_val, pool):
    """选素数直到 M > 2*bound（保证 |x| < M/2 的对称表示唯一）。"""
    target = 2*bound_val
    M = 1; out = []
    for p in pool:
        out.append(p); M *= p
        if M > target: return out, M, target
    raise ValueError("素数池不足")

n=8
pool=gen_primes(n,400)
bound = 10969049243363193719987275446962082718064143674038910902599680
pr, M, target = pick_primes_exact(n, bound, pool)
print(f"bound 位宽={bound.bit_length()}, 2*bound 位宽={target.bit_length()}")
print(f"选中 {len(pr)} 个素数，M 位宽={M.bit_length()}, M > 2*bound = {M > target}")
print(f"余量 = {(M // target).bit_length() if target else 0} bit")

print()
print("=== 验证修正后 CRT 能还原 ===")
import random
random.seed(41)
def crt_signed(rho,primes,M):
    x=0
    for r,p in zip(rho,primes):
        Mi=M//p
        x=(x+r*Mi*pow(Mi,p-2,p))%M
    if x>M//2: x-=M
    return x
print(f"{'|x|位宽':>9} {'可还原':>7}")
for bits in (150,199,203,204,205,M.bit_length()//2-1,M.bit_length()//2):
    ok=True
    for _ in range(10):
        for s in (1,-1):
            x=s*random.randint(2**(bits-1),2**bits-1)
            if crt_signed([x%p for p in pr],pr,M)!=x: ok=False; break
        if not ok: break
    print(f"{bits:9d} {str(ok):>7}")
