// 关键问题：31-bit 素数在 JS 里能否用纯 Number 做模乘？
// 31+31 = 62 bit > 53 bit 精度 → 直接乘会丢精度。
// 但可以用 15-bit 拆分（mulmod）或选更小的素数。
// 标准允许 p < 2^31，没要求必须 31 bit。测 15-16 bit 素数可否用 Number。
console.log('=== 精度边界 ===');
console.log(`Number.MAX_SAFE_INTEGER = ${Number.MAX_SAFE_INTEGER}  (2^53-1 = ${2**53-1})`);
console.log(`2^26 = ${2**26}，两个 26-bit 数相乘最大 ${(2**26-1)**2}，安全=${(2**26-1)**2 < 2**53}`);
console.log(`2^27 = ${2**27}，两个 27-bit 数相乘最大 ${(2**27-1)**2}，安全=${(2**27-1)**2 < 2**53}`);
console.log(`2^31 = ${2**31}，两个 31-bit 数相乘最大 ${(2**31-1)**2}，安全=${(2**31-1)**2 < 2**53}`);

console.log();
console.log('=== 结论：31-bit 素数无法用 Number 直接模乘，必须 BigInt 或拆分 ===');
console.log('拆分方案：把 a 拆成 a_hi*2^16 + a_lo，分别乘 b 再取模。');

// 实现 15-bit 拆分的 mulmod（纯 Number）
function mulmod15(a, b, m) {
  // a,b < 2^31, m < 2^31。a*b 可能 62 bit。
  // 拆 a = ah*2^15 + al
  const ah = Math.floor(a / 32768), al = a % 32768;
  // (ah*b 只到 2^16 * 2^31 = 2^47，安全）再乘 2^15 后取模
  const t1 = (ah * b) % m;             // < m, 安全
  const t2 = (t1 * 32768) % m;         // t1 < 2^31, *2^15 = 2^46, 安全
  const t3 = (al * b) % m;             // al < 2^15, b < 2^31 → 2^46, 安全
  return (t2 + t3) % m;
}

// 验证正确性
let ok = true;
for (let i = 0; i < 10000; i++) {
  const m = 2147483647;  // 2^31-1
  const a = Math.floor(Math.random() * 1e9);
  const b = Math.floor(Math.random() * 1e9);
  const expect = Number((BigInt(a) * BigInt(b)) % BigInt(m));
  const got = mulmod15(a, b, m);
  if (expect !== got) { ok = false; console.log(`  失败 a=${a} b=${b} expect=${expect} got=${got}`); break; }
}
console.log(`mulmod15 正确性（10000 组随机）= ${ok}`);

// 性能对比
const N = 1000000;
let t0 = process.hrtime.bigint();
for (let i = 0; i < N; i++) mulmod15(1234567 + i, 7654321, 2147483647);
let t1 = process.hrtime.bigint();
const tNum = Number(t1 - t0) / 1e6;

t0 = process.hrtime.bigint();
for (let i = 0; i < N; i++) { const r = (BigInt(1234567 + i) * 7654321n) % 2147483647n; }
t1 = process.hrtime.bigint();
const tBig = Number(t1 - t0) / 1e6;

console.log();
console.log(`100 万次模乘：Number 拆分 ${tNum.toFixed(1)} ms，BigInt ${tBig.toFixed(1)} ms，快 ${(tBig/tNum).toFixed(1)}×`);
