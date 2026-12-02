"""拆解精确路径单轮的耗时构成：哪一步是瓶颈。"""
import math, random, time
from fractions import Fraction
exec(open('.tmp-build/probe-cost.py').read().split('random.seed(3)')[0].split('"""')[2].split('\n',1)[1])

q=12289
random.seed(5)
print(f"{'n':>4} {'adj':>8} {'negM':>8} {'求逆':>10} {'negRat':>10} {'取整':>8} {'总':>10}  占比")
for n in (16, 32, 64):
    sigma=1.17*math.sqrt(q/(2*n))
    f=[max(-4,min(4,round(random.gauss(0,sigma)))) for _ in range(n)]
    g=[max(-4,min(4,round(random.gauss(0,sigma)))) for _ in range(n)]
    if f[0]==0: f[0]=1
    F=[random.randint(-200,200) for _ in range(n)]
    G=[random.randint(-200,200) for _ in range(n)]
    t0=time.perf_counter(); af,ag=adj(f,n),adj(g,n); t_adj=time.perf_counter()-t0
    t0=time.perf_counter()
    num=[x+y for x,y in zip(nemul(F,af,n), nemul(G,ag,n))]
    den=[x+y for x,y in zip(nemul(f,af,n), nemul(g,ag,n))]
    t_neg=time.perf_counter()-t0
    t0=time.perf_counter()
    inv=inv_mod_phi([Fraction(x) for x in den], n)
    t_inv=time.perf_counter()-t0
    t0=time.perf_counter()
    inv=(inv+[Fraction(0)]*n)[:n]
    kq=[sum(Fraction(num[j])*inv[(i-j)%n]*(1 if i>=j else -1) for j in range(n)) for i in range(n)]
    t_nr=time.perf_counter()-t0
    t0=time.perf_counter()
    k=[rhalf(x) for x in kq]
    t_round=time.perf_counter()-t0
    tot=t_adj+t_neg+t_inv+t_nr+t_round
    pct=lambda x: f"{100*x/tot:.0f}%"
    print(f"{n:4d} {t_adj*1e3:8.1f} {t_neg*1e3:8.1f} {t_inv*1e3:10.1f} {t_nr*1e3:10.1f} {t_round*1e3:8.1f} {tot*1e3:10.1f}  求逆={pct(t_inv)} negRat={pct(t_nr)}")
