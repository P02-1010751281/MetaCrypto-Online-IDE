/**
 * SM2 曲线核心（GB/T 32918.3-2016 / GB/T 32918.4-2016，Fp-256 测试曲线）
 * JavaScript 生成器共享定义（全部 BigInt）：
 *   sm2Params / sm2ToBig / sm2BigToBytes / sm2Mod / sm2ModInverse /
 *   sm2PointDouble / sm2PointAdd / sm2PointMul
 *
 * 由 sm2enc（加密、KDF、密钥交换族）与 sm2sig（签名、验签族）共同注册。
 * Blockly 的 provideFunction_ 按名去重，同一工作区同时出现两块时只发射一份定义。
 *
 * 为什么保留 SM2 自己的模逆、不复用 numtheory 的 nt_mod_inverse：
 * - nt_mod_inverse 生成的是扩展欧几里得版 mod_inverse(a, m)，以赋值语句内联，
 *   带 ±(2^53-1) 安全整数范围校验，逆元不存在时抛 Exception；
 * - 这里的 sm2ModInverse 是 BigInt 扩欧实现，返回值直接规约到 [0, m)，供
 *   SM2 仿射点运算在素数模下使用；
 * - 两者函数体、入参类型（Number 安全整数 vs BigInt）与报错契约都不同，
 *   并不存在“同一实现的第三份副本”，不能合并成同一个。
 */
import { javascriptGenerator } from 'blockly/javascript';

/** 注册 SM2 共享曲线函数（重复调用由 provideFunction_ 去重） */
export function registerSm2Core(): void {
  javascriptGenerator.provideFunction_('sm2Params', [
    '// ── SM2 Fp-256 测试曲线（GB/T 32918.3/4-2016 附录 A）──',
    'function sm2Params() {',
    '  return {',
    '    p: BigInt("0x8542d69e4c044f18e8b92435bf6ff7de457283915c45517d722edb8b08f1dfc3"),',
    '    a: BigInt("0x787968b4fa32c3fd2417842e73bbfeff2f3c848b6831d7e0ec65228b3937e498"),',
    '    b: BigInt("0x63e4c6d3b23b0c849cf84241484bfe48f61d59a5b16ba06e6e12d1da27c5249a"),',
    '    n: BigInt("0x8542d69e4c044f18e8b92435bf6ff7dd297720630485628d5ae74ee7c32e79b7"),',
    '    gx: BigInt("0x421debd61b62eab6746434ebc3cc315e32220b3badd50bdc4c4e6c147fedd43d"),',
    '    gy: BigInt("0x0680512bcbb42c07d47349d2153b70c4e5d7fdfcbfa36ea1a85841b9e46e09a2")',
    '  };',
    '}',
  ]);

  javascriptGenerator.provideFunction_('sm2ToBig', [
    'function sm2ToBig(v) {',
    '  if (typeof v==="bigint") return v;',
    '  if (typeof v==="string") return BigInt("0x"+v.replace(/^0x/,""));',
    '  var r=0n;',
    '  for (var i=0;i<v.length;i++) r=(r<<8n)|BigInt(v[i]);',
    '  return r;',
    '}',
  ]);

  javascriptGenerator.provideFunction_('sm2BigToBytes', [
    'function sm2BigToBytes(x,len) {',
    '  var out=new Array(len);',
    '  for (var i=0;i<len;i++) out[len-1-i]=Number((x>>BigInt(8*i))&0xFFn);',
    '  return out;',
    '}',
  ]);

  javascriptGenerator.provideFunction_('sm2Mod', [
    'function sm2Mod(a,m) { return ((a%m)+m)%m; }',
  ]);

  javascriptGenerator.provideFunction_('sm2ModInverse', [
    '// BigInt 扩展欧几里得模逆',
    'function sm2ModInverse(a,m) {',
    '  a=sm2Mod(a,m);',
    '  var old_r=a,r=m,old_s=1n,s=0n,q,tmp;',
    '  while (r!==0n) {',
    '    q=old_r/r;',
    '    tmp=r; r=old_r-q*r; old_r=tmp;',
    '    tmp=s; s=old_s-q*s; old_s=tmp;',
    '  }',
    '  return sm2Mod(old_s,m);',
    '}',
  ]);

  javascriptGenerator.provideFunction_('sm2PointDouble', [
    'function sm2PointDouble(P) {',
    '  var C=sm2Params();',
    '  if (P===null||P.y===0n) return null;',
    '  var lam=sm2Mod((3n*P.x*P.x+C.a)*sm2ModInverse(2n*P.y,C.p),C.p);',
    '  var x3=sm2Mod(lam*lam-2n*P.x,C.p);',
    '  var y3=sm2Mod(lam*(P.x-x3)-P.y,C.p);',
    '  return {x:x3,y:y3};',
    '}',
  ]);

  javascriptGenerator.provideFunction_('sm2PointAdd', [
    'function sm2PointAdd(P,Q) {',
    '  var C=sm2Params();',
    '  if (P===null) return Q;',
    '  if (Q===null) return P;',
    '  if (P.x===Q.x) {',
    '    if (sm2Mod(P.y+Q.y,C.p)===0n) return null;',
    '    return sm2PointDouble(P);',
    '  }',
    '  var lam=sm2Mod((Q.y-P.y)*sm2ModInverse(sm2Mod(Q.x-P.x,C.p),C.p),C.p);',
    '  var x3=sm2Mod(lam*lam-P.x-Q.x,C.p);',
    '  var y3=sm2Mod(lam*(P.x-x3)-P.y,C.p);',
    '  return {x:x3,y:y3};',
    '}',
  ]);

  javascriptGenerator.provideFunction_('sm2PointMul', [
    'function sm2PointMul(k,P) {',
    '  var R=null,Q=P;',
    '  while (k>0n) {',
    '    if (k&1n) R=sm2PointAdd(R,Q);',
    '    Q=sm2PointDouble(Q);',
    '    k>>=1n;',
    '  }',
    '  return R;',
    '}',
  ]);
}
