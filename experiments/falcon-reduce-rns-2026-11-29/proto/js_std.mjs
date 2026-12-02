// JS 侧：标准素数表 + NTT（用 Number + 模乘，31-bit 素数在 double 精度内）
// 对比 BigInt 朴素负循环乘。
const MOD = 2048, LIMIT = 2 ** 31;

function isPrime(n) {
  if (n < 2) return false;
  for (const p of [2,3,5,7,11,13,17,19,23,29,31,37]) if (n % p === 0) return n === p;
  let d = n - 1, s = 0;
  while (d % 2 === 0) { d /= 2; s++; }
  for (const a of [2,3,5,7,11,13,17,19,23,29,31,37]) {
    let x = modpow(a, d, n);
    if (x === 1 || x === n - 1) continue;
    let ok = false;
    for (let i = 0; i < s - 1; i++) { x = mulmod(x, x, n); if (x === n - 1) { ok = true; break; } }
    if (!ok) return false;
  }
  return true;
}
// 31-bit 素数的模乘用 BigInt 保证精确（Number 的 2^53 不够 31+31 bit 乘积）
function mulmod(a, b, m) { return Number((BigInt(a) * BigInt(b)) % BigInt(m)); }
function modpow(a, e, m) {
  let r = 1n, base = BigInt(a), ee = BigInt(e), mm = BigInt(m);
  while (ee > 0n) { if (ee & 1n) r = r * base % mm; base = base * base % mm; ee >>= 1n; }
  return Number(r);
}
function stdTable(count = 40) {
  const out = [];
  let k = Math.floor((LIMIT - 1) / MOD);
  while (out.length < count && k > 0) {
    const p = k * MOD + 1;
    if (p < LIMIT && isPrime(p)) out.push(p);
    k--;
  }
  return out;
}

const TABLE = stdTable(40);
console.log(`素数表 ${TABLE.length} 个，位宽 ${TABLE[0].toString(2).length}`);

// 朴素 BigInt 负循环乘
function nemulBig(a, b, n) {
  const out = new Array(n).fill(0n);
  for (let i = 0; i < n; i++) {
    const ai = a[i];
    if (ai === 0n) continue;
    for (let j = 0; j < n; j++) {
      const bj = b[j];
      if (bj === 0n) continue;
      const k = i + j;
      if (k < n) out[k] += ai * bj; else out[k - n] -= ai * bj;
    }
  }
  return out;
}

console.log();
console.log('=== 朴素 BigInt 负循环乘（k 200bit × f 3bit）===');
console.log(`${'n'.padStart(5)} ${'ms'.padStart(9)}`);
for (const n of [64, 128, 256, 512, 1024]) {
  const k = Array.from({length: n}, () => (1n << 199n) + BigInt(Math.floor(Math.random() * 1e9)));
  const f = Array.from({length: n}, () => BigInt(Math.floor(Math.random() * 9) - 4));
  const t0 = process.hrtime.bigint();
  nemulBig(k, f, n);
  const t1 = process.hrtime.bigint();
  console.log(`${String(n).padStart(5)} ${(Number(t1-t0)/1e6).toFixed(2).padStart(9)}`);
}
