/**
 * SM2 公钥加密原子块 Python 代码生成器
 * GB/T 32918.4-2016（附录 A 示例 2，Fp-256 测试曲线）
 *
 * 内嵌全套（一次 provideFunction_ 注册去重）：
 *   sm3_hash  —— 复用 hash/sm3.ts 的 registerSm3Hash()（GB/T 32905）
 *   sm2_params/sm2_to_big/sm2_big_to_bytes/sm2_mod_inverse/
 *   sm2_point_double/sm2_point_add/sm2_point_mul —— Fp-256 点运算
 *   sm2_kdf   —— GB/T 32918.3 SM3-KDF（ct 4 字节大端计数，从 1 起）
 *   sm2_encrypt —— C1 = 04‖x1‖y1，C2 = M⊕KDF(x2‖y2,klen)，C3 = SM3(x2‖M‖y2)，
 *                  输出 C1‖C3‖C2 hex 字符串
 *   sm2_decrypt —— [d]C1 还原 x2,y2，M' = C2⊕t，校验 C3 后输出明文字节
 * 原生 int + pow(a,-1,m) 模逆。官方向量（附录 A 示例 2）C1C3C2 精确匹配。
 */
import { pythonGenerator, Order } from 'blockly/python';
import { registerSm3Hash } from '../hash/sm3';
import type { Block } from 'blockly/core';

/** SM2 加密全套内嵌函数（sm2_encrypt/sm2_decrypt 均在模块作用域，driver 可直接调用） */
function registerSm2Enc(): string {
  const sm3 = registerSm3Hash();
  return pythonGenerator.provideFunction_('sm2_encrypt', [
    'def sm2_params():',
    '    return {',
    '        "p": 0x8542D69E4C044F18E8B92435BF6FF7DE457283915C45517D722EDB8B08F1DFC3,',
    '        "a": 0x787968B4FA32C3FD2417842E73BBFEFF2F3C848B6831D7E0EC65228B3937E498,',
    '        "b": 0x63E4C6D3B23B0C849CF84241484BFE48F61D59A5B16BA06E6E12D1DA27C5249A,',
    '        "n": 0x8542D69E4C044F18E8B92435BF6FF7DD297720630485628D5AE74EE7C32E79B7,',
    '        "gx": 0x421DEBD61B62EAB6746434EBC3CC315E32220B3BADD50BDC4C4E6C147FEDD43D,',
    '        "gy": 0x0680512BCBB42C07D47349D2153B70C4E5D7FDFCBFA36EA1A85841B9E46E09A2,',
    '    }',
    '',
    'def sm2_to_big(v):',
    '    if isinstance(v, int):',
    '        return v',
    '    if isinstance(v, str):',
    '        return int(v, 16)',
    '    return int.from_bytes(bytes(v), "big")',
    '',
    'def sm2_big_to_bytes(x, length):',
    '    return [(x >> (8 * (length - 1 - i))) & 0xFF for i in range(length)]',
    '',
    'def sm2_mod_inverse(a, m):',
    '    return pow(a % m, -1, m)',
    '',
    'def sm2_point_double(P):',
    '    C = sm2_params()',
    '    if P is None or P[1] == 0:',
    '        return None',
    '    lam = ((3 * P[0] * P[0] + C["a"]) * sm2_mod_inverse(2 * P[1], C["p"])) % C["p"]',
    '    x3 = (lam * lam - 2 * P[0]) % C["p"]',
    '    y3 = (lam * (P[0] - x3) - P[1]) % C["p"]',
    '    return (x3, y3)',
    '',
    'def sm2_point_add(P, Q):',
    '    C = sm2_params()',
    '    if P is None:',
    '        return Q',
    '    if Q is None:',
    '        return P',
    '    if P[0] == Q[0]:',
    '        if (P[1] + Q[1]) % C["p"] == 0:',
    '            return None',
    '        return sm2_point_double(P)',
    '    lam = ((Q[1] - P[1]) * sm2_mod_inverse((Q[0] - P[0]) % C["p"], C["p"])) % C["p"]',
    '    x3 = (lam * lam - P[0] - Q[0]) % C["p"]',
    '    y3 = (lam * (P[0] - x3) - P[1]) % C["p"]',
    '    return (x3, y3)',
    '',
    'def sm2_point_mul(k, P):',
    '    R = None',
    '    Q = P',
    '    while k > 0:',
    '        if k & 1:',
    '            R = sm2_point_add(R, Q)',
    '        Q = sm2_point_double(Q)',
    '        k >>= 1',
    '    return R',
    '',
    'def sm2_kdf(z, klen):',
    '    out = []',
    '    ct = 1',
    '    while len(out) * 8 < klen:',
    '        out += ' + sm3 + '(list(z) + [(ct >> 24) & 0xFF, (ct >> 16) & 0xFF, (ct >> 8) & 0xFF, ct & 0xFF])',
    '        ct += 1',
    '    nbytes = (klen + 7) // 8',
    '    out = out[:nbytes]',
    '    if klen % 8:',
    '        out[-1] &= (0xFF << (8 - klen % 8)) & 0xFF',
    '    return out',
    '',
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(msg, px, py, k):',
    '    C = sm2_params()',
    '    kk = sm2_to_big(k)',
    '    if kk <= 0 or kk >= C["n"]:',
    '        raise ValueError("SM2: k out of range [1, n-1]")',
    '    if isinstance(msg, str):',
    '        msg = msg.encode("utf-8")',
    '    M = list(msg)',
    '    klen = len(M) * 8',
    '    x1, y1 = sm2_point_mul(kk, (C["gx"], C["gy"]))',
    '    c1 = [0x04] + sm2_big_to_bytes(x1, 32) + sm2_big_to_bytes(y1, 32)',
    '    x2, y2 = sm2_point_mul(kk, (sm2_to_big(px), sm2_to_big(py)))',
    '    x2b = sm2_big_to_bytes(x2, 32)',
    '    y2b = sm2_big_to_bytes(y2, 32)',
    '    t = sm2_kdf(x2b + y2b, klen)',
    '    if all(tt == 0 for tt in t):',
    '        raise ValueError("SM2: KDF output all-zero, retry with new k")',
    '    c2 = [m ^ tt for m, tt in zip(M, t)]',
    '    c3 = ' + sm3 + '(x2b + M + y2b)',
    '    ct = c1 + c3 + c2',
    '    return "".join("%02x" % b for b in ct)',
    '',
    'def sm2_decrypt(ct, d):',
    '    C = sm2_params()',
    '    dd = sm2_to_big(d)',
    '    if dd <= 0 or dd >= C["n"]:',
    '        raise ValueError("SM2: invalid private key")',
    '    if isinstance(ct, str):',
    '        ct = bytes.fromhex(ct)',
    '    ct = list(ct)',
    '    if len(ct) < 98:',
    '        raise ValueError("SM2: ciphertext too short")',
    '    c1 = ct[:65]',
    '    c3 = ct[65:97]',
    '    c2 = ct[97:]',
    '    if c1[0] != 0x04:',
    '        raise ValueError("SM2: unsupported C1 encoding")',
    '    x1 = sm2_to_big(c1[1:33])',
    '    y1 = sm2_to_big(c1[33:65])',
    '    x2, y2 = sm2_point_mul(dd, (x1, y1))',
    '    x2b = sm2_big_to_bytes(x2, 32)',
    '    y2b = sm2_big_to_bytes(y2, 32)',
    '    t = sm2_kdf(x2b + y2b, len(c2) * 8)',
    '    m2 = [c ^ tt for c, tt in zip(c2, t)]',
    '    u = ' + sm3 + '(x2b + m2 + y2b)',
    '    if u != c3:',
    '        raise ValueError("SM2: C3 mismatch (ciphertext tampered)")',
    '    return m2',
    '',
    'def sm2_key_exchange(dB, rB, pax, pay, RA, RBP, ZA, ZB, klen):',
    '    # GB/T 32918.3-2016 §6.1 响应方 B（B1-B7）',
    '    C = sm2_params()',
    '    if not isinstance(dB, str) or len(dB) != 64 or any(c not in "0123456789abcdefABCDEF" for c in dB):',
    '        raise ValueError("SM2-KEX: invalid responder static private key")',
    '    if not isinstance(rB, str) or len(rB) != 64 or any(c not in "0123456789abcdefABCDEF" for c in rB):',
    '        raise ValueError("SM2-KEX: invalid responder ephemeral scalar")',
    '    db = sm2_to_big(dB)',
    '    rb = sm2_to_big(rB)',
    '    if db <= 0 or db >= C["n"]:',
    '        raise ValueError("SM2-KEX: invalid responder static private key")',
    '    if not isinstance(RA, str) or len(RA) != 130 or RA[:2].lower() != "04" or any(c not in "0123456789abcdefABCDEF" for c in RA):',
    '        raise ValueError("SM2-KEX: invalid initiator ephemeral point")',
    '    if not isinstance(RBP, str) or len(RBP) != 130 or RBP[:2].lower() != "04" or any(c not in "0123456789abcdefABCDEF" for c in RBP):',
    '        raise ValueError("SM2-KEX: invalid responder public point")',
    '    if not isinstance(pax, str) or len(pax) != 64 or any(c not in "0123456789abcdefABCDEF" for c in pax) or not isinstance(pay, str) or len(pay) != 64 or any(c not in "0123456789abcdefABCDEF" for c in pay):',
    '        raise ValueError("SM2-KEX: invalid initiator static point")',
    '    if not isinstance(ZA, str) or len(ZA) != 64 or any(c not in "0123456789abcdefABCDEF" for c in ZA) or not isinstance(ZB, str) or len(ZB) != 64 or any(c not in "0123456789abcdefABCDEF" for c in ZB):',
    '        raise ValueError("SM2-KEX: invalid identity hash")',
    '    if isinstance(klen, bool) or not isinstance(klen, int) or klen <= 0 or klen >= ((1 << 32) - 1) * 256:',
    '        raise ValueError("SM2-KEX: invalid key length")',
    '    RA_bytes = bytes.fromhex(RA)',
    '    RBP_bytes = bytes.fromhex(RBP)',
    '    RAp = (sm2_to_big(RA_bytes[1:33]), sm2_to_big(RA_bytes[33:65]))',
    '    Rbp = (sm2_to_big(RBP_bytes[1:33]), sm2_to_big(RBP_bytes[33:65]))',
    '    PA = (sm2_to_big(pax), sm2_to_big(pay))',
    '    def is_on_curve(point):',
    '        x, y = point',
    '        return 0 <= x < C["p"] and 0 <= y < C["p"] and (y * y - (x * x * x + C["a"] * x + C["b"])) % C["p"] == 0',
    '    if not is_on_curve(RAp):',
    '        raise ValueError("SM2-KEX: invalid initiator ephemeral point")',
    '    if not is_on_curve(PA):',
    '        raise ValueError("SM2-KEX: invalid initiator static point")',
    '    if rb <= 0 or rb >= C["n"]:',
    '        raise ValueError("SM2-KEX: invalid responder ephemeral scalar")',
    '    expected_RB = sm2_point_mul(rb, (C["gx"], C["gy"]))',
    '    if expected_RB != Rbp:',
    '        raise ValueError("SM2-KEX: responder public point does not match scalar")',
    '    # w = ceil(ceil(log2 n)/2) - 1；x̄ = 2^w + (x & (2^w - 1))',
    '    w = ((C["n"].bit_length() - 1) + 1) // 2 - 1',
    '    xb1 = (1 << w) + (RAp[0] & ((1 << w) - 1))',
    '    xb2 = (1 << w) + (Rbp[0] & ((1 << w) - 1))',
    '    tb = (db + xb2 * rb) % C["n"]',
    '    S = sm2_point_add(PA, sm2_point_mul(xb1, RAp))',
    '    V = sm2_point_mul(tb, S)',
    '    if V is None:',
    '        raise ValueError("SM2-KEX: V at infinity")',
    '    xVb = sm2_big_to_bytes(V[0], 32)',
    '    yVb = sm2_big_to_bytes(V[1], 32)',
    '    ZAb = list(bytes.fromhex(ZA))',
    '    ZBb = list(bytes.fromhex(ZB))',
    '    K = sm2_kdf(xVb + yVb + ZAb + ZBb, klen)',
    '    return "".join("%02x" % b for b in K)',
    '',
  ]);
}

pythonGenerator.forBlock['sm2_encrypt'] = function (block: Block): [string, number] {
  const msg = pythonGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || '[]';
  const px = pythonGenerator.valueToCode(block, 'PX', Order.ATOMIC) || '""';
  const py = pythonGenerator.valueToCode(block, 'PY', Order.ATOMIC) || '""';
  const k = pythonGenerator.valueToCode(block, 'K', Order.ATOMIC) || '""';
  registerSm2Enc();
  return ['sm2_encrypt(' + msg + ', ' + px + ', ' + py + ', ' + k + ')', Order.ATOMIC];
};

pythonGenerator.forBlock['sm2_decrypt'] = function (block: Block): [string, number] {
  const ct = pythonGenerator.valueToCode(block, 'CT', Order.ATOMIC) || '""';
  const da = pythonGenerator.valueToCode(block, 'DA', Order.ATOMIC) || '""';
  registerSm2Enc();
  return ['bytes(sm2_decrypt(' + ct + ', ' + da + '))', Order.ATOMIC];
};

pythonGenerator.forBlock['sm2_key_exchange'] = function (block: Block): [string, number] {
  const db = pythonGenerator.valueToCode(block, 'DB', Order.ATOMIC) || '""';
  const rb = pythonGenerator.valueToCode(block, 'RBVAL', Order.ATOMIC) || '""';
  const pax = pythonGenerator.valueToCode(block, 'PAX', Order.ATOMIC) || '""';
  const pay = pythonGenerator.valueToCode(block, 'PAY', Order.ATOMIC) || '""';
  const ra = pythonGenerator.valueToCode(block, 'RA', Order.ATOMIC) || '""';
  const rbp = pythonGenerator.valueToCode(block, 'RBP', Order.ATOMIC) || '""';
  const za = pythonGenerator.valueToCode(block, 'ZA', Order.ATOMIC) || '""';
  const zb = pythonGenerator.valueToCode(block, 'ZB', Order.ATOMIC) || '""';
  const wlen = pythonGenerator.valueToCode(block, 'WLEN', Order.ATOMIC) || '128';
  registerSm2Enc();
  return [
    'sm2_key_exchange(' + db + ', ' + rb + ', ' + pax + ', ' + pay + ', ' + ra + ', ' + rbp + ', ' + za + ', ' + zb + ', ' + wlen + ')',
    Order.ATOMIC,
  ];
};

/** GB/T 32918.4 §5.4.3 SM3-KDF（供 sm2_kdf 块使用） */
function registerSm2KdfBlock(): string {
  const sm3 = registerSm3Hash();
  return pythonGenerator.provideFunction_('sm2_kdf_derive', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(z, klen):',
    '    if isinstance(klen, bool) or not isinstance(klen, (int, float)) or (isinstance(klen, float) and not klen.is_integer()) or not 0 < klen <= 1048576:',
    '        raise ValueError("SM2-KDF: klen must be a positive integer of at most 1048576 bits")',
    '    klen = int(klen)',
    '    z = bytes(z)',
    '    out = []',
    '    ct = 1',
    '    while len(out) * 8 < klen:',
    '        out += ' + sm3 + '(z + ct.to_bytes(4, "big"))',
    '        ct += 1',
    '    nbytes = (klen + 7) // 8',
    '    out = out[:nbytes]',
    '    if klen % 8:',
    '        out[nbytes - 1] &= (0xFF << (8 - (klen % 8))) & 0xFF',
    '    if not any(out):',
    '        raise ValueError("SM2-KDF produced an all-zero key: reselect the shared secret")',
    '    return out',
  ]);
}

pythonGenerator.forBlock['sm2_kdf'] = function (block: Block): [string, number] {
  const z = pythonGenerator.valueToCode(block, 'Z', Order.ATOMIC) || "b''";
  const klen = pythonGenerator.valueToCode(block, 'KLEN', Order.ATOMIC) || '128';
  const fn = registerSm2KdfBlock();
  return ['bytes(' + fn + '(' + z + ', ' + klen + '))', Order.ATOMIC];
};
