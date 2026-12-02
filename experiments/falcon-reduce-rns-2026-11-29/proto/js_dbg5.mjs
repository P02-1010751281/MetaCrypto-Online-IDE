// 焦点：NTT 里的 (u+v)%p 与 (u-v+p)%p 在 u,v < p < 2^31 时是否安全？
// u+v 最大 2*(2^31-1) = 2^32，远超 2^31，但 < 2^53 所以 Number 精确；
// 模 p 后正确。但 v = mulmod(...) 已 < p。
// 真正嫌疑：mulmod 的 t2 计算 ((ah*b)%m*32768)%m
//   ah = floor(a/32768) < 2^16, b < 2^31 → ah*b < 2^47 安全
//   (ah*b)%m < 2^31, 再 *32768 = 2^46 安全
// 都是安全的。那问题在哪？
const MOD=2048, LIMIT=2**31;
function mulmod(a,b,m){const ah=Math.floor(a/32768),al=a%32768;const t2=((ah*b)%m*32768)%m;const t3=(al*b)%m;return (t2+t3)%m;}
function exact(a,b,m){return Number((BigInt(a)*BigInt(b))%BigInt(m));}

// 用真实满位宽数据测
const p=2147473409;
let bad=0;
for(let i=0;i<100000;i++){
  const a=Math.floor(Math.random()*p);
  const b=Math.floor(Math.random()*p);
  if(mulmod(a,b,p)!==exact(a,b,p)){ bad++; if(bad<4) console.log(`  失败 a=${a} b=${b} mulmod=${mulmod(a,b,p)} exact=${exact(a,b,p)}`); }
}
console.log(`满位宽随机 10 万组：失败 ${bad}`);

// 检查 (t2+t3)%m：t2,t3 都 < m < 2^31，和 < 2^32 安全
console.log();
console.log('=== NTT 内部 (u+v)%p 安全性 ===');
const u=p-1, v=p-1;
console.log(`u+v = ${u+v} = ${(u+v).toExponential(3)}  2^53=${2**53}  安全=${u+v<2**53}`);
console.log(`(u+v)%p = ${(u+v)%p}`);

// 关键：modpow 的 e 用 Math.floor(e/2) 处理大指数
// e 最大到 p-2 ≈ 2^31，Number 精确表示没问题
console.log();
console.log('=== mpowNum 大指数测试（对比 BigInt 版）===');
function mpowNum(a,e,m){let r=1;a%=m;while(e>0){if(e&1)r=mulmod(r,a,m);a=mulmod(a,a,m);e=Math.floor(e/2);}return r;}
function mpowBig(a,e,m){let r=1n,aa=BigInt(a),ee=BigInt(e),mm=BigInt(m);while(ee>0n){if(ee&1n)r=r*aa%mm;aa=aa*aa%mm;ee>>=1n;}return Number(r);}
let badP=0;
for(let i=0;i<200;i++){
  const a=Math.floor(Math.random()*p);
  const e=Math.floor(Math.random()*(p-1));
  if(mpowNum(a,e,p)!==mpowBig(a,e,p)){ badP++; if(badP<3) console.log(`  失败 a=${a} e=${e}`); }
}
console.log(`mpowNum 200 组：失败 ${badP}`);
