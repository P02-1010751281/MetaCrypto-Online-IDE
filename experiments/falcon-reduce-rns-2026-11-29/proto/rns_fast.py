"""O(n log n) 负循环 NTT（Cooley-Tukey）。Falcon 的 x^n+1 用 twist + 普通 NTT 实现。"""
import sys
sys.path.insert(0, 'proto')
from rns import gen_primes, find_psi
import random, time

def twist_mul(a, psi, p, n):
    out = [0]*n; w = 1
    for j in range(n):
        out[j] = a[j] * w % p
        w = w * psi % p
    return out

def twist_inv(a, psi, p, n):
    out = [0]*n; w = 1
    psi_inv = pow(psi, p-2, p)
    for j in range(n):
        out[j] = a[j] * w % p
        w = w * psi_inv % p
    return out

def ntt_ct(a, p, root, n):
    a = a[:]
    j = 0
    for i in range(1, n):
        bit = n >> 1
        while j & bit:
            j ^= bit; bit >>= 1
        j ^= bit
        if i < j: a[i], a[j] = a[j], a[i]
    length = 2
    while length <= n:
        wlen = pow(root, n // length, p)
        for i in range(0, n, length):
            w = 1
            half = length >> 1
            for jj in range(i, i + half):
                u = a[jj]; v = a[jj+half] * w % p
                a[jj] = (u + v) % p
                a[jj+half] = (u - v) % p
                w = w * wlen % p
        length <<= 1
    return a

def intt_ct(a, p, root, n):
    n_inv = pow(n, p-2, p)
    root_inv = pow(root, p-2, p)
    b = ntt_ct(a, p, root_inv, n)
    return [x * n_inv % p for x in b]

def negacyclic_mul_fast(a, b, p, psi, n):
    at = twist_mul(a, psi, p, n); bt = twist_mul(b, psi, p, n)
    root = psi * psi % p
    A = ntt_ct(at, p, root, n); B = ntt_ct(bt, p, root, n)
    C = [x*y % p for x, y in zip(A, B)]
    ct = intt_ct(C, p, root, n)
    return twist_inv(ct, psi, p, n)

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
    random.seed(3)
    print("=== O(n log n) NTT 正确性 ===")
    for n in (8, 16, 32, 64, 128, 256):
        p = gen_primes(n, 1)[0]
        psi = find_psi(p, n)
        for trial in range(2):
            a = [random.randint(-500, 500) for _ in range(n)]
            b = [random.randint(-500, 500) for _ in range(n)]
            ref = nemul_ref(a, b, n)
            got = negacyclic_mul_fast([x % p for x in a], [x % p for x in b], p, psi, n)
            match = all((r - g) % p == 0 for r, g in zip(ref, got))
            print(f"  n={n:4d} trial={trial}: 模 p 一致={match}")
            if not match:
                for i in range(min(4, n)):
                    print(f"    [{i}] ref%p={ref[i]%p} got={got[i]}")
                break
    print()
    print("=== 性能：O(n^2) vs O(n log n) ===")
    print(f"{'n':>5} {'朴素ms':>10} {'NTT ms':>10} {'加速':>8}")
    for n in (64, 128, 256, 512):
        p = gen_primes(n, 1)[0]
        psi = find_psi(p, n)
        a = [random.randrange(p) for _ in range(n)]
        b = [random.randrange(p) for _ in range(n)]
        t0 = time.perf_counter(); nemul_ref(a, b, n); t1 = time.perf_counter()
        t2 = time.perf_counter(); negacyclic_mul_fast(a, b, p, psi, n); t3 = time.perf_counter()
        naive = (t1-t0)*1e3; fast = (t3-t2)*1e3
        print(f"{n:5d} {naive:10.2f} {fast:10.2f} {naive/fast:8.1f}x")
