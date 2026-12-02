// JS 侧实现标准 RNS+NTT，与 BigInt 朴素路径对比。
// 31-bit 素数：模乘用 Number 不可靠（31+31=62 > 53），故 NTT 内部用 BigInt。
const MOD = 2048, LIMIT = 2 ** 31;
const B = BigInt;

function isPrime(n) {
  if (n < 2) return false;
  for (const p of [2,3,5,7,11,13,17,19,23,29,31,37]) if (n % p === 0) return n === p;
  let d = n - 1, s = 0;
  while (d % 2 === 0) { d /= 2; s++; }
  const bp = B(n);
  for (const a of [2,3,5,7,11,13,17,19,23,29,31,37]) {
    let x = mpow(B(a), B(d), bp);
    if (x === 1n || x === bp - 1n) continue;
    let ok = false;
    for (let i = 0; i < s - 1; i++) { x = x * x % bp; if (x === bp - 1n) { ok = true; break; } }
    if (!ok) return false;
  }
  return true;
}
function mpow(a, e, m) { let r = 1n; a %= m; while (e > 0n) { if (e & 1n) r = r * a % m; a = a * a % m; e >>= 1n; } return r; }

function stdTable(count = 40) {
  const out = []; let k = Math.floor((LIMIT - 1) / MOD);
  while (out.length < count && k > 0) { const p = k * MOD + 1; if (p < LIMIT && isPrime(p)) out.push(p); k--; }
  return out;
}
const TABLE = stdTable(40);

function findPsi(p, n) {
  const bp = B(p), e = B((p - 1) / (2 * n));
  for (let g = 2; g < 100; g++) {
    const psi = mpow(B(g), e, bp);
    if (mpow(psi, B(n), bp) === bp - 1n) return Number(psi);
  }
  throw new Error('no psi');
}

function twist(a, psi, p, n, inv) {
  const out = new Array(n); const bp = B(p);
  let w = 1n; const base = B(inv ? mpow(B(psi), bp - 2n, bp) : psi);
  for (let j = 0; j < n; j++) { out[j] = B(a[j]) * w % bp; w = w * base % bp; }
  return out.map(Number);
}

// NTT 用 BigInt 保证 31-bit 模乘精确
function nttCT(a, p, root, n, invert) {
  const bp = B(p);
  let arr = a.map(x => B(x));
  if (invert) { let r = 1n; const base = mpow(B(root), bp - 2n, bp); arr = arr; root = Number(base); }
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const wlen = mpow(B(root), B(n / len), bp);
    for (let i = 0; i < n; i += len) {
      let w = 1n;
      const half = len >> 1;
      for (let j = 0; j < half; j++) {
        const u = arr[i + j], v = arr[i + j + half] * w % bp;
        arr[i + j] = (u + v) % bp;
        arr[i + j + half] = (u - v + bp) % bp;
        w = w * wlen % bp;
      }
    }
  }
  if (invert) {
    const ninv = mpow(B(n), bp - 2n, bp);
    arr = arr.map(x => x * ninv % bp);
  }
  return arr.map(Number);
}

function negacyclic(a, b, p, psi, n) {
  const at = twist(a, psi, p, n, false), bt = twist(b, psi, p, n, false);
  const root = Number(B(psi) * B(psi) % B(p));
  const A = nttCT(at, p, root, n, false), Bv = nttCT(bt, p, root, n, false);
  const C = A.map((x, i) => Number(B(x) * B(Bv[i]) % B(p)));
  const ct = nttCT(C, p, root, n, true);
  return twist(ct, psi, p, n, true);
}

function nemulBig(a, b, n) {
  const out = new Array(n).fill(0n);
  for (let i = 0; i < n; i++) {
    const ai = a[i]; if (ai === 0n) continue;
    for (let j = 0; j < n; j++) {
      const bj = b[j]; if (bj === 0n) continue;
      const k = i + j;
      if (k < n) out[k] += ai * bj; else out[k - n] -= ai * bj;
    }
  }
  return out;
}

console.log('=== JS: BigInt 朴素 vs RNS+NTT（k 200bit × f 3bit）===');
console.log(`${'n'.padStart(5)} ${'朴素ms'.padStart(10)} ${'RNS ms'.padStart(10)} ${'加速'.padStart(7)} ${'一致'.padStart(6)}`);
for (const n of [64, 128, 256, 512]) {
  const k = Array.from({length: n}, () => (1n << 199n) + B(Math.floor(Math.random() * 1e9)));
  const f = Array.from({length: n}, () => B(Math.floor(Math.random() * 9) - 4));
  const t0 = process.hrtime.bigint(); const ref = nemulBig(k, f, n); const t1 = process.hrtime.bigint();

  // RNS
  const t2 = process.hrtime.bigint();
  const need = 200 + 32; // 保守
  let M = 1n; let cnt = 0;
  for (const p of TABLE) { M *= B(p); cnt++; if (M > (1n << B(need + 2))) break; }
  const pr = TABLE.slice(0, cnt);
  const psis = pr.map(p => findPsi(p, n));
  const per = pr.map((p, i) => negacyclic(k.map(x => Number(x % B(p))), f.map(x => Number(x % B(p))), p, psis[i], n));
  const half = M >> 1n;
  const got = [];
  for (let i = 0; i < n; i++) {
    let x = 0n;
    for (let j = 0; j < pr.length; j++) {
      const p = pr[j], Mi = M / B(p);
      x += B(per[j][i]) * Mi * mpow(Mi, B(p - 2), B(p));
    }
    x %= M;
    if (x > half) x -= M;
    got.push(x);
  }
  const t3 = process.hrtime.bigint();
  const same = ref.length === got.length && ref.every((v, i) => v === got[i]);
  console.log(`${String(n).padStart(5)} ${(Number(t1-t0)/1e6).toFixed(2).padStart(10)} ${(Number(t3-t2)/1e6).toFixed(2).padStart(10)} ${((Number(t1-t0))/(Number(t3-t2))).toFixed(2).padStart(7)} ${String(same).padStart(6)}`);
}
