const MOD=2048, LIMIT=2**31;
function mulmod(a,b,m){
  const ah=Math.floor(a/32768), al=a%32768;
  const t2=((ah*b)%m*32768)%m;
  const t3=(al*b)%m;
  return (t2+t3)%m;
}
function check(a,b,m){
  // 直接验证 mulmod 是否等于精确值
  const exact = Number((BigInt(a)*BigInt(b))%BigInt(m));
  return mulmod(a,b,m)===exact;
}
console.log('=== mulmod 边界测试（m 接近 2^31 时 ah*b 可能超 2^47，需确认仍安全）===');
let bad=0, worst=null;
const m=2147473409;
for(let i=0;i<200000;i++){
  const a=Math.floor(Math.random()*m);
  const b=Math.floor(Math.random()*m);
  if(!check(a,b,m)){ bad++; if(!worst) worst=[a,b]; }
}
console.log(`随机 20 万组（大素数）：失败 ${bad}`);

// 极端：a 和 b 都接近 m
console.log('=== 极端值 ===');
for(const [a,b] of [[m-1,m-1],[m-1,1],[Math.floor(m/2),m-1],[32767,m-1],[32768,m-1]]){
  const ok = check(a,b,m);
  console.log(`  a=${a} b=${b}: ${ok}`);
  if(!ok){
    const ah=Math.floor(a/32768), al=a%32768;
    console.log(`    ah=${ah} al=${al}`);
    console.log(`    ah*b = ${ah*b}  (2^53=${2**53})  安全=${ah*b < 2**53}`);
    console.log(`    (ah*b)%m = ${(ah*b)%m}, 再 *32768 = ${((ah*b)%m)*32768}  安全=${((ah*b)%m)*32768 < 2**53}`);
  }
}
