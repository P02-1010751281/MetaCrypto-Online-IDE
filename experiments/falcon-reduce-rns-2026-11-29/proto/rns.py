"""RNS + NTT 负循环乘法原型（Falcon Reduce 的 k·f / k·g 精确整数乘）。
   规格依据：Falcon v1.2 §4.2.2 NTT、§4.4「RNS and NTT」（p_j < 2^31, p_j ≡ 1 mod 2n）。"""
import math, random, time

def is_prime(n):
    if n < 2: return False
    for p in (2,3,5,7,11,13,17,19,23,29,31,37):
        if n % p == 0: return n == p
    d, s = n-1, 0
    while d % 2 == 0: d //= 2; s += 1
    for a in (2,3,5,7,11,13,17,19,23,29,31,37):
        x = pow(a, d, n)
        if x in (1, n-1): continue
        for _ in range(s-1):
            x = x*x % n
            if x == n-1: break
        else:
            return False
    return True

def gen_primes(n, count, lo=1<<20, hi=1<<31):
    """生成 count 个 p，满足 p ≡ 1 mod 2n 且 p < 2^31。"""
    out = []
    k = max(1, lo // (2*n))
    while len(out) < count:
        p = k*(2*n) + 1
        if p > hi: raise ValueError("素数不够用")
        if is_prime(p): out.append(p)
        k += 1
    return out

def find_psi(p, n):
    """找本原 2n 次单位根 ψ（ψ^n = -1 mod p）。"""
    assert (p-1) % (2*n) == 0
    while True:
        g = random.randrange(2, p-1)
        psi = pow(g, (p-1)//(2*n), p)
        if pow(psi, n, p) == p-1: return psi

def ntt(a, p, psi, invert=False):
    """负循环 NTT：A_k = sum_j a_j * psi^{j(2k+1)} mod p。"""
    n = len(a)
    out = [0]*n
    if not invert:
        for k in range(n):
            acc = 0
            for j in range(n):
                acc = (acc + a[j] * pow(psi, j*(2*k+1), p)) % p
            out[k] = acc
    else:
        psi_inv = pow(psi, p-2, p)
        n_inv = pow(n, p-2, p)
        for j in range(n):
            acc = 0
            for k in range(n):
                acc = (acc + a[k] * pow(psi_inv, j*(2*k+1), p)) % p
            out[j] = acc * n_inv % p
    return out

def negacyclic_mul_mod(a, b, p, psi):
    """Z_p[x]/(x^n+1) 乘法：NTT 点乘再逆 NTT。"""
    A = ntt(a, p, psi); B = ntt(b, p, psi)
    C = [x*y % p for x, y in zip(A, B)]
    return ntt(C, p, psi, invert=True)

def crt(residues, primes):
    """各余数系统还原成整数（允许负值：取绝对最小表示）。"""
    M = 1
    for p in primes: M *= p
    x = 0
    for r, p in zip(residues, primes):
        Mi = M // p
        x = (x + r * Mi * pow(Mi, p-2, p)) % M
    if x > M // 2: x -= M
    return x

def rns_negacyclic_mul(a, b, n, primes):
    """用多素数 RNS + NTT 做负循环乘，返回精确整数（前提 |结果| < M/2）。"""
    psis = [find_psi(p, n) for p in primes]
    per = []
    for p, psi in zip(primes, psis):
        ar = [x % p for x in a]; br = [x % p for x in b]
        per.append(negacyclic_mul_mod(ar, br, p, psi))
    out = []
    for i in range(n):
        out.append(crt([per[j][i] for j in range(len(primes))], primes))
    return out

def nemul_ref(a, b, n):
    out = [0]*n
    for i, ai in enumerate(a):
        if ai == 0: continue
        for j, bj in enumerate(b):
            if bj == 0: continue
            k = i+j
            if k < n: out[k] += ai*bj
            else: out[k-n] -= ai*bj
    return out

if __name__ == "__main__":
    random.seed(7)
    print("=== 素数选择（p ≡ 1 mod 2n, p < 2^31）===")
    for n in (64, 256, 512, 1024):
        ps = gen_primes(n, 3)
        print(f"  n={n:5d}: {ps}  位宽={[p.bit_length() for p in ps]}")

    print()
    print("=== 正确性：RNS/NTT vs 朴素负循环乘 ===")
    for n in (8, 16, 32, 64):
        primes = gen_primes(n, 4)
        for trial in range(3):
            a = [random.randint(-1000, 1000) for _ in range(n)]
            b = [random.randint(-1000, 1000) for _ in range(n)]
            ref = nemul_ref(a, b, n)
            got = rns_negacyclic_mul(a, b, n, primes)
            ok = ref == got
            print(f"  n={n:3d} trial={trial}: 一致={ok}")
            if not ok:
                print(f"    ref={ref[:4]} got={got[:4]}")
                break

    print()
    print("=== 大系数：k 与 f 的实际位宽 ===")
    for n, kb in ((512, 303), (256, 303), (64, 300)):
        primes = gen_primes(n, 12)
        Mbits = sum(p.bit_length() for p in primes)
        k = [random.randint(-(2**(kb-1)), 2**(kb-1)) for _ in range(n)]
        f = [random.randint(-4, 4) for _ in range(n)]
        maxkf = max(abs(x) for x in nemul_ref(k, f, n))
        need = maxkf.bit_length()
        print(f"  n={n:4d} k位={kb} f位=3 → |k*f| 最大 {need} bit；12 个素数容量 {Mbits} bit  够={Mbits > need + 1}")
