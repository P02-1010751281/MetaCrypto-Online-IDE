"""标准 §4.4「RNS and NTT」的素数约束：
   p_j < 2^31 且 p_j ≡ 1 mod 2048。
   注意：p ≡ 1 mod 2048 比 p ≡ 1 mod 2n 更强（2048 = 2×1024 是 Falcon 最大度数）。
   这意味着同一组素数对所有 n ∈ {2..1024} 都能用 —— 这正是参考实现能固定素数表的原因。"""
MOD = 2048
LIMIT = 1 << 31

def is_prime(n):
    if n < 2: return False
    for p in (2,3,5,7,11,13,17,19,23,29,31,37):
        if n % p == 0: return n == p
    d,s = n-1,0
    while d%2==0: d//=2; s+=1
    for a in (2,3,5,7,11,13,17,19,23,29,31,37):
        x = pow(a,d,n)
        if x in (1,n-1): continue
        for _ in range(s-1):
            x = x*x%n
            if x == n-1: break
        else: return False
    return True

def std_primes(count, hi=LIMIT, lo=0):
    """生成 count 个满足 p ≡ 1 mod 2048 且 p < 2^31 的素数。"""
    out=[]; k=1
    while len(out)<count:
        p = k*MOD + 1
        if p >= hi: raise ValueError(f"不够：只找到 {len(out)} 个")
        if p > lo and is_prime(p): out.append(p)
        k+=1
    return out

print("=== 标准约束下的素数（p ≡ 1 mod 2048, p < 2^31）===")
ps = std_primes(30)
print(f"前 30 个：")
for i in range(0, 30, 5):
    print("  " + ", ".join(f"{p}" for p in ps[i:i+5]))
print(f"位宽范围：{min(p.bit_length() for p in ps)} ~ {max(p.bit_length() for p in ps)}")

print()
print("=== 这些素数对哪些 n 可用？ ===")
print("p ≡ 1 mod 2048 意味着 p-1 是 2048 的倍数，因此对任意 n | 1024 都有 p ≡ 1 mod 2n：")
for n in (2,4,8,16,32,64,128,256,512,1024):
    ok = all((p-1) % (2*n) == 0 for p in ps[:5])
    print(f"  n={n:5d}: 前 5 个素数均满足 p ≡ 1 mod {2*n} = {ok}")

print()
print("=== 容量：需要多少素数 ===")
print(f"{'需求 bit':>10} {'素数个数':>8} {'M 位宽':>8}")
for need in (64,128,256,320,512,1024,2048,4096,8192,16384,32768):
    M=1; c=0
    for p in std_primes(600):
        M*=p; c+=1
        if M > 2**(need+1): break
    print(f"{need:10d} {c:8d} {M.bit_length():8d}")
