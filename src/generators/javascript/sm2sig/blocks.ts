/**
 * SM2 数字签名原子块 JavaScript 代码生成器
 * GB/T 32918.2-2016（附录 A 示例 1，Fp-256 测试曲线）
 *
 * 内嵌：
 *   sm3Hash —— 复用 hash/sm3.ts 的 registerSm3Hash()（GB/T 32905）
 *   sm2Params/sm2ToBig/sm2BigToBytes/sm2Mod/sm2ModInverse/
 *   sm2PointDouble/sm2PointAdd/sm2PointMul
 *           —— 抽到 ../sm2/core.ts 共享，与加密族按名去重（同一工作区只发射一份）
 *   sm2PublicKeyIsValid —— 检曲线方程 + n·P 是否为无穷远点
 *   sm2Za   —— ZA = SM3(ENTLA ‖ IDA ‖ a ‖ b ‖ Gx ‖ Gy ‖ PAx ‖ PAy)
 *   sm2Sign —— e = SM3(ZA ‖ M)；r/s 公式；输出 r‖s 各 32 字节大端
 *   sm2Verify —— 校验 PA；t = (r+s) mod n，[s]G + [t]PA，R = (e + x0') mod n == r
 * 全部 BigInt。GB/T 32918.2-2016 附录 A 示例 1 的 ZA/e/r/s 与 Demo 期望值一致
 * （demos/tests.json 的 procedures/SM2-Sign.json）。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import { registerSm3Hash } from '../hash/sm3';
import { registerSm2Core } from '../sm2/core';
import type { Block } from 'blockly/core';

/** SM2 全套内嵌函数（sm2Za/sm2Sign/sm2Verify 及共享 sm3Hash 均在模块作用域，driver 可直接调用） */
function registerSm2(): string {
  const sm3 = registerSm3Hash();
  registerSm2Core();
  return javascriptGenerator.provideFunction_('sm2Sign', [
    'function sm2PublicKeyIsValid(P) {',
    '  var C=sm2Params();',
    '  if (P.x<0n||P.x>=C.p||P.y<0n||P.y>=C.p) return false;',
    '  if (sm2Mod(P.y*P.y-P.x*P.x*P.x-C.a*P.x-C.b,C.p)!==0n) return false;',
    '  return sm2PointMul(C.n,P)===null;',
    '}',
    '',
    '// ZA = SM3(ENTLA ‖ IDA ‖ a ‖ b ‖ Gx ‖ Gy ‖ PAx ‖ PAy)，ENTLA = IDA 比特长度 2 字节大端',
    'function sm2Za(ida,pax,pay) {',
    '  var C=sm2Params();',
    '  var idaBytes=(typeof ida==="string")?new TextEncoder().encode(ida):Array.from(ida);',
    '  var entla=idaBytes.length*8;',
    '  var z=[Math.floor(entla/256)&0xFF,entla&0xFF];',
    '  z=z.concat(Array.from(idaBytes));',
    '  z=z.concat(sm2BigToBytes(C.a,32),sm2BigToBytes(C.b,32),sm2BigToBytes(C.gx,32),sm2BigToBytes(C.gy,32));',
    '  z=z.concat(sm2BigToBytes(sm2ToBig(pax),32),sm2BigToBytes(sm2ToBig(pay),32));',
    '  return ' + sm3 + '(z);',
    '}',
    '',
    // ── 主入口（provideFunction_ 注册名 = sm2Sign）──
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(da,ida,msg,k) {',
    '  var C=sm2Params();',
    '  var d=sm2ToBig(da);',
    '  if (d<=0n||d>=C.n-1n) throw new Error("SM2: invalid private key");',
    '  var PA=sm2PointMul(d,{x:C.gx,y:C.gy});',
    '  var za=sm2Za(ida,PA.x,PA.y);',
    '  var e=sm2ToBig(' + sm3 + '(za.concat(Array.from(msg))));',
    '  var randomK=k===undefined||k===null||(typeof k==="string"&&k.length===0);',
    '  var kk,rnd=randomK?new Uint8Array(32):null;',
    '  if (!randomK) {',
    '    kk=sm2ToBig(k);',
    '    if (kk<=0n||kk>=C.n) throw new Error("SM2: invalid nonce");',
    '  }',
    '  for (;;) {',
    '    if (randomK) {',
    '      do { crypto.getRandomValues(rnd); kk=sm2ToBig(Array.from(rnd)); } while (kk===0n||kk>=C.n);',
    '    }',
    '    var x1=sm2PointMul(kk,{x:C.gx,y:C.gy});',
    '    var r=sm2Mod(e+x1.x,C.n);',
    '    var s=sm2Mod(sm2ModInverse(sm2Mod(1n+d,C.n),C.n)*sm2Mod(kk-r*d,C.n),C.n);',
    '    if (r===0n||r+kk===C.n||s===0n) {',
    '      if (randomK) continue;',
    '      throw new Error("SM2: invalid nonce for signature");',
    '    }',
    '    return sm2BigToBytes(r,32).concat(sm2BigToBytes(s,32));',
    '  }',
    '}',
    '',
    'function sm2Verify(pax,pay,ida,msg,r,s) {',
    '  var C=sm2Params();',
    '  var rr=sm2ToBig(r),ss=sm2ToBig(s);',
    '  if (rr<=0n||rr>=C.n||ss<=0n||ss>=C.n) return false;',
    '  var t=sm2Mod(rr+ss,C.n);',
    '  if (t===0n) return false;',
    '  var PA={x:sm2ToBig(pax),y:sm2ToBig(pay)};',
    '  if (!sm2PublicKeyIsValid(PA)) return false;',
    '  var za=sm2Za(ida,pax,pay);',
    '  var e=sm2ToBig(' + sm3 + '(za.concat(Array.from(msg))));',
    '  var G={x:C.gx,y:C.gy};',
    '  var pt=sm2PointAdd(sm2PointMul(ss,G),sm2PointMul(t,PA));',
    '  if (pt===null) return false;',
    '  return sm2Mod(e+pt.x,C.n)===rr;',
    '}',
  ]);
}

javascriptGenerator.forBlock['sm2_sign'] = function (block: Block): [string, number] {
  const da = javascriptGenerator.valueToCode(block, 'DA', Order.ATOMIC) || '""';
  const ida = javascriptGenerator.valueToCode(block, 'IDA', Order.ATOMIC) || '""';
  const msg = javascriptGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || '[]';
  const k = javascriptGenerator.valueToCode(block, 'K', Order.ATOMIC) || '""';
  registerSm2();
  return ['Uint8Array.from(sm2Sign(' + da + ', ' + ida + ', ' + msg + ', ' + k + '))', Order.ATOMIC];
};

javascriptGenerator.forBlock['sm2_verify'] = function (block: Block): [string, number] {
  const pax = javascriptGenerator.valueToCode(block, 'PAX', Order.ATOMIC) || '""';
  const pay = javascriptGenerator.valueToCode(block, 'PAY', Order.ATOMIC) || '""';
  const ida = javascriptGenerator.valueToCode(block, 'IDA', Order.ATOMIC) || '""';
  const msg = javascriptGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || '[]';
  const r = javascriptGenerator.valueToCode(block, 'R', Order.ATOMIC) || '""';
  const s = javascriptGenerator.valueToCode(block, 'S', Order.ATOMIC) || '""';
  registerSm2();
  return ['sm2Verify(' + pax + ', ' + pay + ', ' + ida + ', ' + msg + ', ' + r + ', ' + s + ')', Order.ATOMIC];
};
