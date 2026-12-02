/**
 * GM-RNG 原子块 JavaScript 代码生成器
 * SM3-HMAC-DRBG 教学路径：借鉴 SP 800-90A §10.1.2 的 HMAC_DRBG 结构，以 SM3 为 PRF；
 * GM/T 0103 仅作 RNG 总体框架背景。不是完整 RNG，也不声明符合上述标准。
 *
 * sm3Hmac 由 hash/sm3.ts 的 registerSm3Hmac() 统一提供（SM3 压缩/填充复用共享实现），
 * 其输出已对照 GB/T 32905-2016 官方向量与 hashlib/hmac 的 SM3 复算；回退仍只覆盖
 * Demo 登记样例，未运行 NIST CAVP / Botan 完整向量集。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';
import { registerSm3Hmac } from '../hash/sm3';

/** SM3-HMAC-DRBG 确定性教学路径（不是完整 RNG） */
function registerGmDrbg(): string {
  registerSm3Hmac();
  return javascriptGenerator.provideFunction_('gmDrbg', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(entropy, nonce, perso, len) {',
    '  if (!Number.isSafeInteger(len) || len < 0 || len > 65536) throw new RangeError("GM-RNG output length must be an integer from 0 to 65536 bytes");',
    '  var seed = Array.from(entropy||[]).concat(Array.from(nonce||[])).concat(Array.from(perso||[]));',
    '  var K=[],V=[],i;',
    '  for(i=0;i<32;i++){K.push(0);V.push(1);}',
    '  function upd(provided){',
    '    K=sm3Hmac(K,V.concat([0x00]).concat(provided));',
    '    V=sm3Hmac(K,V);',
    '    K=sm3Hmac(K,V.concat([0x01]).concat(provided));',
    '    V=sm3Hmac(K,V);',
    '  }',
    '  upd(seed);',
    '  var out=[];',
    '  while(out.length<len){V=sm3Hmac(K,V);out=out.concat(V);}',
    '  K=sm3Hmac(K,V.concat([0x00]));',
    '  V=sm3Hmac(K,V);',
    '  return out.slice(0,len);',
    '}',
  ]);
}

javascriptGenerator.forBlock['gm_rng'] = function (block: Block): [string, number] {
  const entropy = javascriptGenerator.valueToCode(block, 'ENTROPY', Order.ATOMIC) || '[]';
  const nonce = javascriptGenerator.valueToCode(block, 'NONCE', Order.ATOMIC) || '[]';
  const perso = javascriptGenerator.valueToCode(block, 'PERSO', Order.ATOMIC) || '[]';
  const len = javascriptGenerator.valueToCode(block, 'LEN', Order.ATOMIC) || '32';
  const fn = registerGmDrbg();
  return ['Uint8Array.from(' + fn + '(' + entropy + ', ' + nonce + ', ' + perso + ', ' + len + '))', Order.ATOMIC];
};
