// 纯 Number NTT（15-bit 拆分 mulmod），标准素数 31 bit。
const MOD = 2048, LIMIT = 2 ** 31;
const B = BigInt;

function mulmod(a, b, m) {
  const ah = Math.floor(a / 32768), al = a % 32768;
  const t2 = ((ah * b) % m * 32768) % m;
  const t3 = (al * b) % m;
  return (t2 + t3) % m;
}
function mpowNum(a, e, m) {
  let r = 1;
  a %= m;
  while (e > 0) { if (e & 1) r = mulmod(r, a, m); a = mulmod(a, a, m); e = Math.floor(e / 2); }
  return r;
}
function isPrime(n) {
  if (n < 2) return false;
  for (const p of [2,3,5,7,11,13,17,19,23,29,31,37]) if (n % p === 0) return n === p;
  let d = n - 1, s = 0;
  while (d % 2 === 0) { d /= 2; s++; }
  for (const a of [2,3,5,7,11,13,17,19,23,29,31,37]) {
    let x = mpowNum(a, d, n);
    if (x === 1 || x === n - 1) continue;
    let ok = false;
    for (let i = 0; i < s - 1; i++) { x = mulmod(x, x, n); if (x === n - 1) { ok = true; break; } }
    if (!ok) return false;
  }
  return true;
}
function stdTable(count = 40) {
  const out = []; let k = Math.floor((LIMIT - 1) / MOD);
  while (out.length < count && k > 0) { const p = k * MOD + 1; if (p < LIMIT && isPrime(p)) out.push(p); k--; }
  return out;
}
function findPsi(p, n) {
  const e = (p - 1) / (2 * n);
  for (let g = 2; g < 100; g++) {
    const psi = mpowNum(g, e, p);
    if (mpowNum(psi, n, p) === p - 1) return psi;
  }
  throw new Error('no psi');
}

function nttCT(a, p, root, n, invert) {
  const arr = a.slice();
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
  }
  const base = invert ? mpowNum(root, p - 2, p) : root;
  for (let len = 2; len <= n; len <<= 1) {
    const wlen = mpowNum(base, n / len, p);
    for (let i = 0; i < n; i += len) {
      let w = 1;
      const half = len >> 1;
      for (let j = 0; j < half; j++) {
        const u = arr[i + j], v = mulmod(arr[i + j + half], w, p);
        arr[i + j] = (u + v) % p;
        arr[i + j + half] = (u - v + p) % p;
        w = mulmod(w, wlen, p);
      }
    }
  }
  if (invert) {
    const ninv = mpowNum(n, p - 2, p);
    for (let i = 0; i < n; i++) arr[i] = mulmod(arr[i], ninv, p);
  }
  return arr;
}

function twist(a, psi, p, n, inv) {
  const out = new Array(n);
  const base = inv ? mpowNum(psi, p - 2, p) : psi;
  let w = 1;
  for (let j = 0; j < n; j++) { out[j] = mulmod(a[j], w, p); w = mulmod(w, base, p); }
  return out;
}
function negacyclic(a, b, p, psi, n) {
  const at = twist(a, psi, p, n, false), bt = twist(b, psi, p, n, false);
  const root = mulmod(psi, psi, p);
  const A = nttCT(at, p, root, n, false), Bv = nttCT(bt, p, root, n, false);
  const C = A.map((x, i) => mulmod(x, Bv[i], p));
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

const TABLE = stdTable(40);
console.log(`素数表 ${TABLE.length} 个 × ${TABLE[0].toString(2).length} bit`);

console.log();
console.log('=== Number-NTT vs BigInt 朴素（k 200bit × f 3bit）===');
console.log(`${'n'.padStart(5)} ${'朴素ms'.padStart(10)} ${'RNS ms'.padStart(10)} ${'加速'.padStart(7)} ${'一致'.padStart(6)}`);
for (const n of [64, 128, 256, 512, 1024]) {
  const k = Array.from({length: n}, () => (1n << 199n) + B(Math.floor(Math.random() * 1e9)));
  const f = Array.from({length: n}, () => B(Math.floor(Math.random() * 9) - 4));
  const t0 = process.hrtime.bigint(); const ref = nemulBig(k, f, n); const t1 = process.hrtime.bigint();

  const t2 = process.hrtime.bigint();
  const need = 200 + 32;
  let M = 1n, cnt = 0;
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
      x += B(per[j][i]) * Mi * B(mpowNum(Number(Mi % B(p)), p - 2, p));
    }
    x %= M;
    if (x > half) x -= M;
    got.push(x);
  }
  const t3 = process.hrtime.bigint();
  const same = ref.every((v, i) => v === got[i]);
  console.log(`${String(n).padStart(5)} ${(Number(t1-t0)/1e6).toFixed(2).padStart(10)} ${(Number(t3-t2)/1e6).toFixed(2).padStart(10)} ${((Number(t1-t0))/(Number(t3-t2))).toFixed(2).padStart(7)} ${String(same).padStart(6)}`);
}
