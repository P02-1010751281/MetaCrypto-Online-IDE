/**
 * P-256 (secp256r1) ECDH 共享密钥原子块 JavaScript 代码生成器
 * RFC 5903 / NIST SP 800-56A（secp256r1）
 *
 * 内嵌（BigInt，provideFunction_ 按名去重）：
 *   modInverse —— 抽到 ../ecc/mod-inverse.ts 共享（与 x25519/ecdsa 共用一份）
 *   ecdhToBig  —— hex 字符串 / bigint / 字节数组 → BigInt
 *   eccPointAdd / eccPointMul —— 抽到 ../ecc/weierstrass.ts 共享（与 ECDSA 共用一份，
 *                               且入口校验曲线参数必须为 P-256）
 *   ecdhSharedSecret —— S = [d]Q 的 x 坐标 32 字节大端 hex（64 字符）
 * 向量来源：RFC 5903 §8.1 两方向；由 tests/unit/demo-vector-crosscheck.test.ts 用 python3 cryptography
 * 的 ECDH 独立复算，与 Demo 期望值逐字节一致。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import { registerModInverse } from '../ecc/mod-inverse';
import { registerEccP256PointOps } from '../ecc/weierstrass';
import type { Block } from 'blockly/core';

/** hex 字符串（可带 0x）/ bigint / 字节数组 → BigInt */
function registerEcdhToBig(): string {
  return javascriptGenerator.provideFunction_('ecdhToBig', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(v) {',
    '  if (typeof v === "bigint") return v;',
    '  if (typeof v === "string") return BigInt("0x" + v.replace(/^0x/, ""));',
    '  var r = 0n;',
    '  for (var i = 0; i < v.length; i++) r = (r << 8n) | BigInt(v[i]);',
    '  return r;',
    '}',
  ]);
}

/** ECDH 共享密钥：S = [d]Q 的 x 坐标 32 字节大端 hex（64 字符） */
function registerEcdhSharedSecret(): string {
  return javascriptGenerator.provideFunction_('ecdhSharedSecret', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(dHex, qxHex, qyHex) {',
    '  var P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn;',
    '  var A = 0xffffffff00000001000000000000000000000000fffffffffffffffffffffffcn;',
    '  var B = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604bn;',
    '  var N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;',
    '  var d = ecdhToBig(dHex) % N;',
    '  if (d === 0n) throw new Error("ECDH: private key out of [1, n-1]");',
    '  var qx = ecdhToBig(qxHex), qy = ecdhToBig(qyHex);',
    '  if (qx < 0n || qx >= P || qy < 0n || qy >= P) throw new Error("ECDH: public key out of range");',
    '  if ((qy * qy - (qx * qx * qx + A * qx + B)) % P !== 0n) throw new Error("ECDH: public key not on curve");',
    '  var S = eccPointMul(d, {x: qx, y: qy}, P, A);',
    '  if (S === null) throw new Error("ECDH: shared point is identity");',
    '  return S.x.toString(16).padStart(64, "0");',
    '}',
  ]);
}

javascriptGenerator.forBlock['ecdh_shared_secret'] = function (block: Block): [string, number] {
  const d = javascriptGenerator.valueToCode(block, 'D', Order.ATOMIC) || '""';
  const qx = javascriptGenerator.valueToCode(block, 'QX', Order.ATOMIC) || '""';
  const qy = javascriptGenerator.valueToCode(block, 'QY', Order.ATOMIC) || '""';
  registerModInverse();
  registerEcdhToBig();
  registerEccP256PointOps();
  const fn = registerEcdhSharedSecret();
  return [fn + '(' + d + ', ' + qx + ', ' + qy + ')', Order.ATOMIC];
};
