"""标准：「moduli pi which are slightly below 2^31」+ 「pi = 1 mod 2048」。
   因此单素数约 31 bit，覆盖容量大得多。"""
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

def primes_below_2_31(count):
    """从 2^31 往下，取 p ≡ 1 mod 2048 的素数。"""
    out=[]; k=(LIMIT-1)//MOD
    while len(out)<count and k>0:
        p=k*MOD+1
        if p < LIMIT and is_prime(p): out.append(p)
        k-=1
    return out

ps = primes_below_2_31(40)
print("=== 标准素数（slightly below 2^31, p ≡ 1 mod 2048）===")
for i in range(0,20,4):
    print("  " + ", ".join(str(p) for p in ps[i:i+4]))
print(f"位宽：{min(p.bit_length() for p in ps)} ~ {max(p.bit_length() for p in ps)}")

print()
print("=== 容量：需要多少素数 ===")
print(f"{'需求 bit':>9} {'素数个数':>8} {'M 位宽':>8}")
for need in (64,128,256,320,512,1024,2048,4096,8192,16384):
    M=1; c=0
    for p in ps:
        M*=p; c+=1
        if M > 2**(need+1): break
    print(f"{need:9d} {c:8d} {M.bit_length():8d}")

print()
print("=== 对照：我原来用 p≡1 mod 2n 在 n=64 时的素数 ===")
def is_prime_local(n):
    if n<2: return False
    for p in (2,3,5,7,11,13,17,19,23,29,31,37):
        if n%p==0: return n==p
    d,s=n-1,0
    while d%2==0: d//=2; s+=1
    for a in (2,3,5,7,11,13,17,19,23,29,31,37):
        x=pow(a,d,n)
        if x in (1,n-1): continue
        for _ in range(s-1):
            x=x*x%n
            if x==n-1: break
        else: return False
    return True
n=64
out=[]; k=1
while len(out)<4:
    p=k*(2*n)+1
    if is_prime_local(p): out.append(p)
    k+=1
print(f"  p≡1 mod {2*n}: {out}  位宽={[p.bit_length() for p in out]}")
print("  → 这些素数只有 21 bit，而标准素数 31 bit；且标准素数对所有 n 通用")
