// 复现 js_fast 的不一致，逐步定位
const MOD=2048, LIMIT=2**31, B=BigInt;
function mulmod(a,b,m){const ah=Math.floor(a/32768),al=a%32768;const t2=((ah*b)%m*32768)%m;const t3=(al*b)%m;return (t2+t3)%m;}
function mpowNum(a,e,m){let r=1;a%=m;while(e>0){if(e&1)r=mulmod(r,a,m);a=mulmod(a,a,m);e=Math.floor(e/2);}return r;}
function isPrime(n){if(n<2)return false;for(const p of [2,3,5,7,11,13,17,19,23,29,31,37])if(n%p===0)return n===p;let d=n-1,s=0;while(d%2===0){d/=2;s++;}for(const a of [2,3,5,7,11,13,17,19,23,29,31,37]){let x=mpowNum(a,d,n);if(x===1||x===n-1)continue;let ok=false;for(let i=0;i<s-1;i++){x=mulmod(x,x,n);if(x===n-1){ok=true;break;}}if(!ok)return false;}return true;}
function stdTable(c=40){const o=[];let k=Math.floor((LIMIT-1)/MOD);while(o.length<c&&k>0){const p=k*MOD+1;if(p<LIMIT&&isPrime(p))o.push(p);k--;}return o;}
function findPsi(p,n){const e=(p-1)/(2*n);for(let g=2;g<100;g++){const psi=mpowNum(g,e,p);if(mpowNum(psi,n,p)===p-1)return psi;}throw new Error('no psi');}
function nttCT(a,p,root,n,invert){const arr=a.slice();for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){const t=arr[i];arr[i]=arr[j];arr[j]=t;}}const base=invert?mpowNum(root,p-2,p):root;for(let len=2;len<=n;len<<=1){const wlen=mpowNum(base,n/len,p);for(let i=0;i<n;i+=len){let w=1;const half=len>>1;for(let j=0;j<half;j++){const u=arr[i+j],v=mulmod(arr[i+j+half],w,p);arr[i+j]=(u+v)%p;arr[i+j+half]=(u-v+p)%p;w=mulmod(w,wlen,p);}}}if(invert){const ni=mpowNum(n,p-2,p);for(let i=0;i<n;i++)arr[i]=mulmod(arr[i],ni,p);}return arr;}
function twist(a,psi,p,n,inv){const out=new Array(n);const base=inv?mpowNum(psi,p-2,p):psi;let w=1;for(let j=0;j<n;j++){out[j]=mulmod(a[j],w,p);w=mulmod(w,base,p);}return out;}
function negacyclic(a,b,p,psi,n){const at=twist(a,psi,p,n,false),bt=twist(b,psi,p,n,false);const root=mulmod(psi,psi,p);const A=nttCT(at,p,root,n,false),Bv=nttCT(bt,p,root,n,false);const C=A.map((x,i)=>mulmod(x,Bv[i],p));const ct=nttCT(C,p,root,n,true);return twist(ct,psi,p,n,true);}
function nemulBig(a,b,n){const o=new Array(n).fill(0n);for(let i=0;i<n;i++){if(a[i]===0n)continue;for(let j=0;j<n;j++){if(b[j]===0n)continue;const k=i+j;if(k<n)o[k]+=a[i]*b[j];else o[k-n]-=a[i]*b[j];}}return o;}

const TABLE=stdTable(40);
const n=64;
const k=Array.from({length:n},()=>(1n<<199n)+B(Math.floor(Math.random()*1e9)));
const f=Array.from({length:n},()=>B(Math.floor(Math.random()*9)-4));
const ref=nemulBig(k,f,n);

// 逐素数验证余数
console.log('=== 单素数余数验证 ===');
const p=TABLE[0];
const psi=findPsi(p,n);
const kMod=k.map(x=>Number(x%B(p)));
const fMod=f.map(x=>Number(x%B(p)));
const gotP=negacyclic(kMod,fMod,p,psi,n);
let okP=true;
for(let i=0;i<n;i++){
  if(BigInt(gotP[i])!==((ref[i]%B(p))+B(p))%B(p)){ okP=false; console.log(`  [${i}] got=${gotP[i]} ref%p=${((ref[i]%B(p))+B(p))%B(p)}`); break; }
}
console.log(`p=${p} 余数一致=${okP}`);

// CRT 检验
let M=1n, cnt=0;
for(const pp of TABLE){ M*=B(pp); cnt++; if(M>(1n<<202n)) break; }
console.log(`用 ${cnt} 个素数，M 位宽=${M.toString(2).length}`);
const pr=TABLE.slice(0,cnt);
const psis=pr.map(pp=>findPsi(pp,n));
const per=pr.map((pp,i)=>negacyclic(k.map(x=>Number(x%B(pp))),f.map(x=>Number(x%B(pp))),pp,psis[i],n));
// 检查每个余数
let allResOk=true;
for(let j=0;j<pr.length;j++){
  for(let i=0;i<n;i++){
    const expect=((ref[i]%B(pr[j]))+B(pr[j]))%B(pr[j]);
    if(BigInt(per[j][i])!==expect){ allResOk=false; console.log(`  素数${j} [$%{i}] 余数错 got=${per[j][i]} expect=${expect}`); break; }
  }
  if(!allResOk) break;
}
console.log(`全部余数一致=${allResOk}`);
