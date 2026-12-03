/**
 * ECDSA 原子块 Python 代码生成器
 * FIPS 186-5 / RFC 6979（P-256 + SHA-256）
 *
 * 内嵌（与 JS 生成器同构，官方向量 RFC 6979 A.2.5 sample/test 全 PASS）：
 * - P-256 参数 + Weierstrass 点加/点乘（pow(x, -1, m) 模逆）
 *   点运算抽到 ../ecc/weierstrass.ts 共享（与 ECDH 共用一份，入口校验曲线必须为 P-256）
 * - RFC 6979 §3.2 确定性 k；z = bits2int(SHA-256(msg))；bits2octets = (z mod n)
 * - hmac_sha256 与 remaining.ts 同体注册（provideFunction_ 按名去重）
 */
import { pythonGenerator, Order } from 'blockly/python';
import { registerEccP256PointOps } from '../ecc/weierstrass';
import type { Block } from 'blockly/core';

/** HMAC-SHA256（与 remaining.ts hash_hmac SHA-256 分支同体，按名去重） */
function registerHmacSha256(): string {
  return pythonGenerator.provideFunction_('hmac_sha256', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(key, msg):',
    '    import hmac, hashlib',
    "    return hmac.new(key, msg, 'sha256').digest()",
  ]);
}

/** ECDSA 确定性签名：返回 r‖s 64 字节列表 */
function registerEcdsaSign(): string {
  return pythonGenerator.provideFunction_('ecdsa_sign', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(priv, msg):',
    '    import hashlib',
    '    P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff',
    '    A = 0xffffffff00000001000000000000000000000000fffffffffffffffffffffffc',
    '    N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551',
    '    GX = 0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296',
    '    GY = 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5',
    '    if len(priv) != 32:',
    "        raise ValueError('ECDSA private key must be 32 bytes')",
    '    if isinstance(msg, str):',
    "        msg = msg.encode('utf-8')",
    '    h1 = hashlib.sha256(bytes(msg)).digest()',
    "    z = int.from_bytes(h1, 'big')        # bits2int(h1)：blen == qlen == 256 全量",
    "    x = int.from_bytes(bytes(priv), 'big')",
    "    if not 1 <= x < N: raise ValueError('ECDSA private key scalar must be in [1, n-1]')",
    "    b2i = (z % N).to_bytes(32, 'big')    # bits2octets(h1) = bits2int(h1) mod n",
    '    xb = bytes(priv)',
    '    # RFC 6979 §3.2 确定性 k',
    '    V = bytes([1]) * 32',
    '    K = bytes([0]) * 32',
    "    K = hmac_sha256(K, V + b'\\x00' + xb + b2i)",
    '    V = hmac_sha256(K, V)',
    "    K = hmac_sha256(K, V + b'\\x01' + xb + b2i)",
    '    V = hmac_sha256(K, V)',
    '    while True:',
    "        T = b''",
    '        while len(T) < 32:',
    '            V = hmac_sha256(K, V)',
    '            T += V',
    "        k = int.from_bytes(T[:32], 'big')",
    '        if 1 <= k < N:',
    '            break',
    "        K = hmac_sha256(K, V + b'\\x00')",
    '        V = hmac_sha256(K, V)',
    '    R = ecc_point_mul(k, (GX, GY), P, A)',
    '    r = R[0] % N',
    '    s = pow(k, -1, N) * (z + r * x) % N',
    "    if r == 0 or s == 0: raise ValueError('ECDSA deterministic signature generation failed')",
    "    return list(r.to_bytes(32, 'big') + s.to_bytes(32, 'big'))",
  ]);
}

/** ECDSA 验签：返回布尔 */
function registerEcdsaVerify(): string {
  return pythonGenerator.provideFunction_('ecdsa_verify', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(msg, pub, sig):',
    '    import hashlib',
    '    P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff',
    '    A = 0xffffffff00000001000000000000000000000000fffffffffffffffffffffffc',
    '    N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551',
    '    GX = 0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296',
    '    GY = 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5',
    '    if len(pub) != 64 or len(sig) != 64:',
    '        return False',
    "    Q = (int.from_bytes(bytes(pub[:32]), 'big'), int.from_bytes(bytes(pub[32:]), 'big'))",
    '    B = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b',
    '    if Q[0] < 0 or Q[1] < 0 or Q[0] >= P or Q[1] >= P or Q[1] * Q[1] % P != (Q[0] * Q[0] % P * Q[0] + A * Q[0] + B) % P:',
    '        return False',
    "    r = int.from_bytes(bytes(sig[:32]), 'big')",
    "    s = int.from_bytes(bytes(sig[32:]), 'big')",
    '    if not (1 <= r < N and 1 <= s < N):',
    '        return False',
    '    if isinstance(msg, str):',
    "        msg = msg.encode('utf-8')",
    '    h1 = hashlib.sha256(bytes(msg)).digest()',
    "    z = int.from_bytes(h1, 'big')",
    '    w = pow(s, -1, N)',
    '    u1 = z * w % N',
    '    u2 = r * w % N',
    '    P1 = ecc_point_mul(u1, (GX, GY), P, A)',
    '    P2 = ecc_point_mul(u2, Q, P, A)',
    '    Pt = ecc_point_add(P1, P2, P, A)',
    '    if Pt is None:',
    '        return False',
    '    return Pt[0] % N == r',
  ]);
}

pythonGenerator.forBlock['ecdsa_sign'] = function (block: Block): [string, number] {
  const priv = pythonGenerator.valueToCode(block, 'PRIV', Order.ATOMIC) || '[]';
  const msg = pythonGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || '""';
  registerHmacSha256();
  registerEccP256PointOps();
  const fn = registerEcdsaSign();
  return ['bytes(' + fn + '(' + priv + ', ' + msg + '))', Order.ATOMIC];
};

pythonGenerator.forBlock['ecdsa_verify'] = function (block: Block): [string, number] {
  const msg = pythonGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || '""';
  const pub = pythonGenerator.valueToCode(block, 'PUB', Order.ATOMIC) || '[]';
  const sig = pythonGenerator.valueToCode(block, 'SIG', Order.ATOMIC) || '[]';
  registerHmacSha256();
  registerEccP256PointOps();
  const fn = registerEcdsaVerify();
  return [fn + '(' + msg + ', ' + pub + ', ' + sig + ')', Order.ATOMIC];
};

/** RFC 6979 §3.2 确定性 k（P-256 + SHA-256；输入为 32 字节消息哈希） */
function registerEcdsaKRfc6979(): string {
  return pythonGenerator.provideFunction_('ecdsa_k_rfc6979', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(priv, h1):',
    '    import hmac, hashlib',
    '    N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551',
    '    priv = bytes(priv)',
    '    h1 = bytes(h1)',
    '    if len(priv) != 32:',
    '        raise ValueError("ECDSA private key must be 32 bytes")',
    '    if len(h1) != 32:',
    '        raise ValueError("ECDSA message hash must be 32 bytes (SHA-256)")',
    '    x = int.from_bytes(priv, "big")',
    '    if not 1 <= x < N:',
    '        raise ValueError("ECDSA private key scalar must be in [1, n-1]")',
    '    z = int.from_bytes(h1, "big")',
    '    b2i = (z % N).to_bytes(32, "big")',
    '    v = b"\\x01" * 32',
    '    k_state = b"\\x00" * 32',
    '    k_state = hmac.new(k_state, v + b"\\x00" + priv + b2i, hashlib.sha256).digest()',
    '    v = hmac.new(k_state, v, hashlib.sha256).digest()',
    '    k_state = hmac.new(k_state, v + b"\\x01" + priv + b2i, hashlib.sha256).digest()',
    '    v = hmac.new(k_state, v, hashlib.sha256).digest()',
    '    while True:',
    '        t = b""',
    '        while len(t) < 32:',
    '            v = hmac.new(k_state, v, hashlib.sha256).digest()',
    '            t += v',
    '        t = t[:32]',
    '        k = int.from_bytes(t, "big")',
    '        if 1 <= k < N:',
    '            return list(t)',
    '        k_state = hmac.new(k_state, v + b"\\x00", hashlib.sha256).digest()',
    '        v = hmac.new(k_state, v, hashlib.sha256).digest()',
  ]);
}

pythonGenerator.forBlock['ecdsa_k_rfc6979'] = function (block: Block): [string, number] {
  const priv = pythonGenerator.valueToCode(block, 'PRIV', Order.ATOMIC) || '[]';
  const hash = pythonGenerator.valueToCode(block, 'HASH', Order.ATOMIC) || '[]';
  const fn = registerEcdsaKRfc6979();
  return ['bytes(' + fn + '(' + priv + ', ' + hash + '))', Order.ATOMIC];
};
