// 关键：CipherCat 生成的 JS 用 BigInt。测 BigInt 位宽对乘法的影响，
// 判断 RNS 拆分（小整数）是否真的比大 BigInt 快。
function bench(label, fn, iters) {
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < iters; i++) fn(i);
  const t1 = process.hrtime.bigint();
  return Number(t1 - t0) / 1e6 / iters;
}

const n = 256;
console.log('=== BigInt 乘法 vs 小整数乘法（单次） ===');
for (const bits of [8, 30, 64, 128, 256, 512, 1024, 2048, 4096]) {
  const a = (1n << BigInt(bits)) - 12345n;
  const b = (1n << BigInt(bits)) - 6789n;
  const t = bench(`bigint${bits}`, () => { let s = 0n; for (let i = 0; i < 100; i++) s += a * b; return s; }, 20);
  console.log(`  ${String(bits).padStart(5)} bit BigInt × 100: ${t.toFixed(4)} ms`);
}

console.log();
console.log('=== 负循环乘：BigInt 朴素 vs 拆分（模拟 RNS 思路）===');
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

console.log(`n=${n} 朴素 BigInt 负循环乘`);
for (const bits of [64, 200, 512, 1024]) {
  const a = Array.from({length: n}, () => (1n << BigInt(bits)) - 1n);
  const b = Array.from({length: n}, (_, i) => BigInt((i % 5) - 2));
  const t0 = process.hrtime.bigint();
  nemulBig(a, b, n);
  const t1 = process.hrtime.bigint();
  console.log(`  ${String(bits).padStart(5)} bit 系数: ${(Number(t1-t0)/1e6).toFixed(2)} ms`);
}
