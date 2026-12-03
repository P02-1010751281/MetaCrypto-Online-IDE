/**
 * P-256 (secp256r1) ECDH 共享密钥原子块 Python 代码生成器
 * RFC 5903 / NIST SP 800-56A（secp256r1）
 *
 * 内嵌（原生 int + pow(x, -1, m) 模逆，provideFunction_ 按名去重）：
 *   ecc_point_add / ecc_point_mul —— 抽到 ../ecc/weierstrass.ts 共享（与 ECDSA 共用一份，
 *                                   且入口校验曲线参数必须为 P-256）
 *   ecdh_shared_secret —— S = [d]Q 的 x 坐标 32 字节大端 hex（64 字符）
 * 向量来源：RFC 5903 §8.1 两方向；由 tests/unit/demo-vector-crosscheck.test.ts 用 python3 cryptography
 * 的 ECDH 独立复算，与 Demo 期望值逐字节一致。
 */
import { pythonGenerator, Order } from 'blockly/python';
import { registerEccP256PointOps } from '../ecc/weierstrass';
import type { Block } from 'blockly/core';

/** ECDH 共享密钥：S = [d]Q 的 x 坐标 32 字节大端 hex（64 字符） */
function registerEcdhSharedSecret(): string {
  return pythonGenerator.provideFunction_('ecdh_shared_secret', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(d_hex, qx_hex, qy_hex):',
    '    P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff',
    '    A = 0xffffffff00000001000000000000000000000000fffffffffffffffffffffffc',
    '    B = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b',
    '    N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551',
    '    d = int(d_hex, 16) % N',
    '    if d == 0:',
    "        raise ValueError('ECDH: private key out of [1, n-1]')",
    '    qx = int(qx_hex, 16)',
    '    qy = int(qy_hex, 16)',
    '    if not (0 <= qx < P and 0 <= qy < P):',
    "        raise ValueError('ECDH: public key out of range')",
    '    if (qy * qy - (qx * qx * qx + A * qx + B)) % P != 0:',
    "        raise ValueError('ECDH: public key not on curve')",
    '    S = ecc_point_mul(d, (qx, qy), P, A)',
    '    if S is None:',
    "        raise ValueError('ECDH: shared point is identity')",
    "    return f'{S[0]:064x}'",
  ]);
}

pythonGenerator.forBlock['ecdh_shared_secret'] = function (block: Block): [string, number] {
  const d = pythonGenerator.valueToCode(block, 'D', Order.ATOMIC) || '""';
  const qx = pythonGenerator.valueToCode(block, 'QX', Order.ATOMIC) || '""';
  const qy = pythonGenerator.valueToCode(block, 'QY', Order.ATOMIC) || '""';
  registerEccP256PointOps();
  const fn = registerEcdhSharedSecret();
  return [fn + '(' + d + ', ' + qx + ', ' + qy + ')', Order.ATOMIC];
};
