const MOD=2048, LIMIT=2**31;
function mulmod(a,b,m){
  const ah=Math.floor(a/32768), al=a%32768;
  const t2=((ah*b)%m*32768)%m;
  const t3=(al*b)%m;
  return (t2+t3)%m;
}
function mpowNum(a,e,m){let r=1;a%=m;while(e>0){if(e&1)r=mulmod(r,a,m);a=mulmod(a,a,m);e=Math.floor(e/2);}return r;}
function isPrime(n){
  if(n<2)return false;
  for(const p of [2,3,5,7,11,13,17,19,23,29,31,37])if(n%p===0)return n===p;
  let d=n-1,s=0;while(d%2===0){d/=2;s++;}
  for(const a of [2,3,5,7,11,13,17,19,23,29,31,37]){
    let x=mpowNum(a,d,n);if(x===1||x===n-1)continue;
    let ok=false;for(let i=0;i<s-1;i++){x=mulmod(x,x,n);if(x===n-1){ok=true;break;}}
    if(!ok)return false;
  }
  return true;
}
function stdTable(count=40){const out=[];let k=Math.floor((LIMIT-1)/MOD);while(out.length<count&&k>0){const p=k*MOD+1;if(p<LIMIT&&isPrime(p))out.push(p);k--;}return out;}
function findPsi(p,n){const e=(p-1)/(2*n);for(let g=2;g<100;g++){const psi=mpowNum(g,e,p);if(mpowNum(psi,n,p)===p-1)return psi;}throw new Error('no psi');}

const TABLE=stdTable(40);
const n=8;
const p=TABLE[0];
const psi=findPsi(p,n);
console.log(`n=${n} p=${p} psi=${psi}`);
console.log(`psi^n mod p = ${mpowNum(psi,n,p)}  应=${p-1}`);
console.log(`psi^(2n) mod p = ${mpowNum(psi,2*n,p)}  应=1`);

function nttCT(a,p,root,n,invert){
  const arr=a.slice();
  for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){const t=arr[i];arr[i]=arr[j];arr[j]=t;}}
  const base=invert?mpowNum(root,p-2,p):root;
  for(let len=2;len<=n;len<<=1){
    const wlen=mpowNum(base,n/len,p);
    for(let i=0;i<n;i+=len){
      let w=1;const half=len>>1;
      for(let j=0;j<half;j++){
        const u=arr[i+j],v=mulmod(arr[i+j+half],w,p);
        arr[i+j]=(u+v)%p;
        arr[i+j+half]=(u-v+p)%p;
        w=mulmod(w,wlen,p);
      }
    }
  }
  if(invert){const ni=mpowNum(n,p-2,p);for(let i=0;i<n;i++)arr[i]=mulmod(arr[i],ni,p);}
  return arr;
}
function twist(a,psi,p,n,inv){
  const out=new Array(n);const base=inv?mpowNum(psi,p-2,p):psi;let w=1;
  for(let j=0;j<n;j++){out[j]=mulmod(a[j],w,p);w=mulmod(w,base,p);}
  return out;
}
// 往返测试
const a=Array.from({length:n},(_,i)=>i+1);
const at=twist(a,psi,p,n,false);
const root=mulmod(psi,psi,p);
const A=nttCT(at,p,root,n,false);
const back=nttCT(A,p,root,n,true);
const back2=twist(back,psi,p,n,true);
console.log();
console.log(`原始: ${a}`);
console.log(`往返: ${back2}`);
console.log(`往返正确 = ${a.every((v,i)=>v===back2[i])}`);
console.log();
console.log('root = psi^2 mod p =', root);
console.log('n 次本原根检查: root^n mod p =', mpowNum(root,n,p), '应=1');
console.log('root^(n/2) mod p =', mpowNum(root,n/2,p), '应=-1 =', p-1);
