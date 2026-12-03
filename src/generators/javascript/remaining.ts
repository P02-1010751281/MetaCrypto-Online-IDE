/**
 * 数学原语 + HMAC + 编码工具 — JavaScript 生成器
 */

import { javascriptGenerator, Order } from 'blockly/javascript';
import { registerHmacSha256 } from './hash/hmac-sha256';
import { registerHmacInputBytes, registerSm3Hmac } from './hash/sm3';
import { getTypeCoercion, TYPE_INT_LIST, TYPE_BYTES } from '@cc/constants/block-types';
import type { Block } from 'blockly/core';

// ═══════════════════════════════════════════════════════════
// M3 数学原语
// ═══════════════════════════════════════════════════════════

javascriptGenerator.forBlock['nt_mod'] = function(b: Block): [string, number] {
  const a = javascriptGenerator.valueToCode(b,'A',Order.ATOMIC)||'0';
  const n = javascriptGenerator.valueToCode(b,'B',Order.ATOMIC)||'1';
  return ['(function(a,n){if(!Number.isSafeInteger(a)||!Number.isSafeInteger(n))throw new RangeError("modular arithmetic requires safe integers");if(n<=0)throw new RangeError("modulus must be positive");return ((a%n)+n)%n;})('+a+','+n+')', Order.ATOMIC];
};

javascriptGenerator.forBlock['nt_mod_pow'] = function(b: Block): [string, number] {
  const a = javascriptGenerator.valueToCode(b,'A',Order.ATOMIC)||'0';
  const e = javascriptGenerator.valueToCode(b,'B',Order.ATOMIC)||'0';
  const m = b.getFieldValue('MODULUS')||'1';
  // 名字必须与 postquantum/helpers 的 32 位 powMod 区分：provideFunction_ 按名去重，
  // 同名时先生成谁谁生效，nt_mod_pow 的校验会随工作区生成顺序静默消失（2026-12-03 审查）。
  const fn = javascriptGenerator.provideFunction_('ntPowMod', [
    'function '+javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_+'(base,exponent,modulus){',
    '  if(!Number.isSafeInteger(base)||!Number.isSafeInteger(exponent)||!Number.isSafeInteger(modulus)||exponent<0||modulus<=0)throw new RangeError("expected safe integers, a non-negative exponent, and a positive modulus");',
    '  var b=BigInt(base),e=BigInt(exponent),m=BigInt(modulus),r=1n;b=((b%m)+m)%m;',
    '  while(e>0n){if(e%2n===1n)r=(r*b)%m;e/=2n;b=(b*b)%m;}return Number(r);',
    '}',
  ]);
  return [fn+'('+a+','+e+','+m+')', Order.ATOMIC];
};

javascriptGenerator.forBlock['nt_div_rem'] = function(b: Block): [string, number] {
  const a = javascriptGenerator.valueToCode(b,'A',Order.ATOMIC)||'0';
  const d = javascriptGenerator.valueToCode(b,'B',Order.ATOMIC)||'1';
  const divmod = javascriptGenerator.provideFunction_('safeDivmod', [
    'function '+javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_+'(a,d){',
    '  if(!Number.isSafeInteger(a)||!Number.isSafeInteger(d))throw new RangeError("dividend and divisor must be safe integers");',
    '  var A=BigInt(a),D=BigInt(d);if(D===0n)throw new RangeError("division by zero");',
    '  var q=A/D,r=A%D;if(r!==0n&&((r<0n)!==(D<0n))){q-=1n;r+=D;}return[Number(q),Number(r)];',
    '}',
  ]);
  return [divmod+'('+a+','+d+')', Order.ATOMIC];
};

// 大数 BigInt-based
function _bnReg() {
  javascriptGenerator.provideFunction_('bnToBigInt', [
    'function '+javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_+'(limbs){',
    '  if(!Array.isArray(limbs))throw new TypeError("big-number limbs must be an array");',
    '  var r=0n;for(var i=limbs.length-1;i>=0;i--){var limb=limbs[i];if(typeof limb!=="number"||!Number.isInteger(limb)||limb<0||limb>0xFFFFFFFF)throw new RangeError("limbs must be unsigned 32-bit integers");r=(r<<32n)|BigInt(limb);}',
    '  return r;',
    '}',
  ]);
  javascriptGenerator.provideFunction_('bnFromBigInt', [
    'function '+javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_+'(n){var r=[];while(n>0n){r.push(Number(n&0xFFFFFFFFn));n>>=32n;}return r.length?r:[0];}',
  ]);
}
javascriptGenerator.forBlock['bn_add']=function(b:Block):[string,number]{_bnReg();const a=javascriptGenerator.valueToCode(b,'A',Order.ATOMIC)||'[0]',v=javascriptGenerator.valueToCode(b,'B',Order.ATOMIC)||'[0]';return['bnFromBigInt(bnToBigInt('+a+')+bnToBigInt('+v+'))',Order.ATOMIC];};
javascriptGenerator.forBlock['bn_sub']=function(b:Block):[string,number]{_bnReg();const a=javascriptGenerator.valueToCode(b,'A',Order.ATOMIC)||'[0]',v=javascriptGenerator.valueToCode(b,'B',Order.ATOMIC)||'[0]';return['(function(a,b){a=bnToBigInt(a);b=bnToBigInt(b);if(a<b)throw new RangeError("unsigned big-number underflow");return bnFromBigInt(a-b);})('+a+','+v+')',Order.ATOMIC];};
javascriptGenerator.forBlock['bn_mul']=function(b:Block):[string,number]{_bnReg();const a=javascriptGenerator.valueToCode(b,'A',Order.ATOMIC)||'[0]',v=javascriptGenerator.valueToCode(b,'B',Order.ATOMIC)||'[0]';return['bnFromBigInt(bnToBigInt('+a+')*bnToBigInt('+v+'))',Order.ATOMIC];};
javascriptGenerator.forBlock['bn_div']=function(b:Block):[string,number]{_bnReg();const a=javascriptGenerator.valueToCode(b,'A',Order.ATOMIC)||'[0]',v=javascriptGenerator.valueToCode(b,'B',Order.ATOMIC)||'[0]';return['bnFromBigInt(bnToBigInt('+a+')/bnToBigInt('+v+'))',Order.ATOMIC];};

javascriptGenerator.forBlock['hash_hmac'] = function(b:Block):[string,number]{
  const k=javascriptGenerator.valueToCode(b,'KEY',Order.ATOMIC)||'[]',m=javascriptGenerator.valueToCode(b,'MSG',Order.ATOMIC)||'[]';
  const hash=b.getFieldValue('HASH')||'SHA-256';
  const inputBytes = registerHmacInputBytes();
  if (hash==='SM3') {
    const fn=registerSm3Hmac();
    return ['Uint8Array.from('+fn+'('+k+','+m+'))',Order.ATOMIC];
  }
  const fn=registerHmacSha256();
  return ['Uint8Array.from('+fn+'('+inputBytes+'('+k+'),'+inputBytes+'('+m+')))',Order.ATOMIC];
};


// ═══ 编码工具 ═════════════════════════════════════════

javascriptGenerator.forBlock['base64_encode'] = function(b: Block): [string, number] {
  const input = javascriptGenerator.valueToCode(b, 'INPUT', Order.ATOMIC) || 'new Uint8Array(0)';
  // 确保输入为 Bytes 类型
  const coerced = getTypeCoercion(TYPE_INT_LIST, TYPE_BYTES, input, 'javascript');
  return ['(function(bytes){const chunks=[];for(let i=0;i<bytes.length;i+=0x8000)chunks.push(String.fromCharCode(...bytes.subarray(i,i+0x8000)));return btoa(chunks.join(""));})(' + (coerced || input) + ')', Order.ATOMIC];
};
javascriptGenerator.forBlock['base64_decode'] = function(b:Block):[string,number]{const input=javascriptGenerator.valueToCode(b,'INPUT',Order.ATOMIC)||'""';return['(function(value){if(!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value))throw new TypeError("invalid Base64");return Uint8Array.from(atob(value),c=>c.charCodeAt(0));})('+input+')',Order.ATOMIC];};
javascriptGenerator.forBlock['hex_to_bytes'] = function(b:Block):[string,number]{
  const input = javascriptGenerator.valueToCode(b, 'INPUT', Order.ATOMIC) || '""';
  return ['(function(value){if(typeof value!=="string"||value.length%2!==0||!/^[0-9a-fA-F]*$/.test(value))throw new TypeError("expected an even-length hexadecimal string");return Uint8Array.from(value.match(/.{2}/g)||[],h=>parseInt(h,16));})(' + input + ')', Order.ATOMIC];
};
javascriptGenerator.forBlock['bytes_to_hex'] = function(b:Block):[string,number]{return['Array.from('+(javascriptGenerator.valueToCode(b,'INPUT',Order.ATOMIC)||'new Uint8Array(0)')+',b=>b.toString(16).padStart(2,"0")).join("")',Order.ATOMIC];};
javascriptGenerator.forBlock['endian_swap'] = function(b:Block):[string,number]{return[(javascriptGenerator.valueToCode(b,'INPUT',Order.ATOMIC)||'[]')+'.slice().reverse()',Order.ATOMIC];};
