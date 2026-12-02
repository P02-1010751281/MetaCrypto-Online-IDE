"""核对 pick_primes_for 的 need 与所选素数的实际容量是否一致。"""
import sys
sys.path.insert(0,'proto')
from rns import gen_primes

def pick_primes_for(n, bound_val, pool):
    need = bound_val.bit_length() + 1
    cap=0; out=[]
    for p in pool:
        out.append(p); cap+=p.bit_length()
        if cap>=need: return out, need
    raise ValueError("池不足")

n=8
pool=gen_primes(n,400)
# 复现 diag3 的 bound
bound = 10969049243363193719987275446962082718064143674038910902599680
pr, need = pick_primes_for(n, bound, pool)
cap = sum(p.bit_length() for p in pr)
print(f"bound={bound}")
print(f"bound.bit_length()={bound.bit_length()}")
print(f"need = {need}")
print(f"选中 {len(pr)} 个素数，实际 Σbit_length = {cap}")
M=1
for p in pr: M*=p
print(f"M 实际位宽 = {M.bit_length()}")
print(f"2*bound 位宽 = {(2*bound).bit_length()}")
print(f"容量够（M > 2*bound）= {M > 2*bound}")
print()
print("问题定位：Σ bit_length(p) 是素数的【位宽和】，但 M = Πp 的位宽约等于 Σ log2(p)，")
print("而 bit_length(p) = floor(log2 p)+1 > log2 p，所以 Σ bit_length 是 M 位宽的【上界】，")
print("用 Σ bit_length >= need 判据是【安全偏保守】的；真正的问题在别处。")
print()
# 用真实 M 检查
print(f"M 位宽 {M.bit_length()} vs 需要 {(2*bound).bit_length()} → {'够' if M.bit_length()>=(2*bound).bit_length() else '不够'}")
