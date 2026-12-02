const MOD=2048, LIMIT=2**31;
function mulmod(a,b,m){const ah=Math.floor(a/32768),al=a%32768;const t2=((ah*b)%m*32768)%m;const t3=(al*b)%m;return (t2+t3)%m;}
function mpowNum(a,e,m){let r=1;a%=m;while(e>0){if(e&1)r=mulmod(r,a,m);a=mulmod(a,a,m);e=Math.floor(e/2);}return r;}
function isPrime(n){if(n<2)return false;for(const p of [2,3,5,7,11,13,17,19,23,29,31,37])if(n%p===0)return n===p;let d=n-1,s=0;while(d%2===0){d/=2;s++;}for(const a of [2,3,5,7,11,13,17,19,23,29,31,37]){let x=mpowNum(a,d,n);if(x===1||x===n-1)continue;let ok=false;for(let i=0;i<s-1;i++){x=mulmod(x,x,n);if(x===n-1){ok=true;break;}}if(!ok)return false;}return true;}
function stdTable(c=40){const o=[];let k=Math.floor((LIMIT-1)/MOD);while(o.length<c&&k>0){const p=k*MOD+1;if(p<LIMIT&&isPrime(p))o.push(p);k--;}return o;}
function findPsi(p,n){const e=(p-1)/(2*n);for(let g=2;g<100;g++){const psi=mpowNum(g,e,p);if(mpowNum(psi,n,p)===p-1)return psi;}throw new Error('no psi');}
function twist(a,psi,p,n,inv){const out=new Array(n);const base=inv?mpowNum(psi,p-2,p):psi;let w=1;for(let j=0;j<n;j++){out[j]=mulmod(a[j],w,p);w=mulmod(w,base,p);}return out;}
function nttCT(a,p,root,n,invert){const arr=a.slice();for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){const t=arr[i];arr[i]=arr[j];arr[j]=t;}}const base=invert?mpowNum(root,p-2,p):root;for(let len=2;len<=n;len<<=1){const wlen=mpowNum(base,n/len,p);for(let i=0;i<n;i+=len){let w=1;const half=len>>1;for(let j=0;j<half;j++){const u=arr[i+j],v=mulmod(arr[i+j+half],w,p);arr[i+j]=(u+v)%p;arr[i+j+half]=(u-v+p)%p;w=mulmod(w,wlen,p);}}}if(invert){const ni=mpowNum(n,p-2,p);for(let i=0;i<n;i++)arr[i]=mulmod(arr[i],ni,p);}return arr;}
function negacyclic(a,b,p,psi,n){const at=twist(a,psi,p,n,false),bt=twist(b,psi,p,n,false);const root=mulmod(psi,psi,p);const A=nttCT(at,p,root,n,false),Bv=nttCT(bt,p,root,n,false);const C=A.map((x,i)=>mulmod(x,Bv[i],p));const ct=nttCT(C,p,root,n,true);return twist(ct,psi,p,n,true);}

const TABLE=stdTable(40);
const n=64, p=TABLE[0], psi=findPsi(p,n);
const k=Array.from({length:n},()=>(2n**199n)+BigInt(Math.floor(Math.random()*1e9)));
const f=Array.from({length:n},()=>BigInt(Math.floor(Math.random()*9)-4));
const kMod=k.map(x=>Number(x%BigInt(p)));
const fMod=f.map(x=>Number(((x%BigInt(p))+BigInt(p))%BigInt(p)));

const got=negacyclic(kMod,fMod,p,psi,n);
console.log('got 最小值 =', Math.min(...got), ' 最大值 =', Math.max(...got));
console.log('PHI 负循环朴素参考：');
function nemulMod(a,b,p,n){const o=new Array(n).fill(0);for(let i=0;i<n;i++){if(a[i]===0)continue;for(let j=0;j<n;j++){if(b[j]===0)continue;const kk=i+j;if(kk<n)o[kk]=(o[kk]+a[i]*b[j])%p;else o[kk-n]=((o[kk-n]-a[i]*b[j])%p+p)%p;}}return o;}
const ref=nemulMod(kMod,fMod,p,n);
console.log('ref 最小值 =', Math.min(...ref), ' 最大值 =', Math.max(...ref));
let diffs=0;
for(let i=0;i<n;i++) if(got[i]!==ref[i]) { if(diffs<3) console.log(`  [${i}] got=${got[i]} ref=${ref[i]}`); diffs++; }
console.log(`不同处 = ${diffs}/${n}`);

// 关键检查：a[i]*b[j] 是否超出安全整数
let maxProd=0;
for(let i=0;i<n;i++) for(let j=0;j<n;j++) { const pr=kMod[i]*fMod[j]; if(pr>maxProd) maxProd=pr; }
console.log(`参考实现里最大乘积 = ${maxProd.toExponential(3)}  2^53=${(2**53).toExponential(3)}  安全=${maxProd<2**53}`);
