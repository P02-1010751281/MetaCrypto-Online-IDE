/**
 * SM2 数字签名原子块 Python 代码生成器
 * GB/T 32918.2-2016（附录 A 示例 1，Fp-256 测试曲线）
 *
 * 内嵌全套（一次 provideFunction_ 注册去重）：
 *   sm3_hash  —— 复用 hash/sm3.ts 的 registerSm3Hash()（GB/T 32905）
 *   sm2_za    —— ZA = SM3(ENTLA ‖ IDA ‖ a ‖ b ‖ Gx ‖ Gy ‖ PAx ‖ PAy)
 *   sm2_sign  —— e = SM3(ZA ‖ M)；r/s 公式；输出 r‖s 各 32 字节大端
 *   sm2_verify —— 校验 PA；t = (r+s) mod n，[s]G + [t]PA，R = (e + x0') mod n == r
 * 原生 int + pow(a,-1,m) 模逆。官方向量 ZA/e/r/s 全 PASS。
 */
import { pythonGenerator, Order } from 'blockly/python';
import { registerSm3Hash } from '../hash/sm3';
import type { Block } from 'blockly/core';

/** SM2 全套内嵌函数（sm2_za/sm2_sign/sm2_verify 及共享 sm3_hash 均在模块作用域，driver 可直接调用） */
function registerSm2(): string {
  const sm3 = registerSm3Hash();
  return pythonGenerator.provideFunction_('sm2_sign', [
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
    '    if isinstance(v, int) and not isinstance(v, bool):',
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
    'def sm2_public_key_is_valid(P):',
    '    C = sm2_params()',
    '    x, y = P',
    '    if not 0 <= x < C["p"] or not 0 <= y < C["p"]:',
    '        return False',
    '    if (y * y - x * x * x - C["a"] * x - C["b"]) % C["p"] != 0:',
    '        return False',
    '    return sm2_point_mul(C["n"], P) is None',
    '',
    'def sm2_za(ida, pax, pay):',
    '    C = sm2_params()',
    '    if isinstance(ida, str):',
    '        ida_bytes = ida.encode("utf-8")',
    '    else:',
    '        ida_bytes = bytes(ida)',
    '    entla = len(ida_bytes) * 8',
    '    z = [(entla >> 8) & 0xFF, entla & 0xFF]',
    '    z += list(ida_bytes)',
    '    z += sm2_big_to_bytes(C["a"], 32) + sm2_big_to_bytes(C["b"], 32)',
    '    z += sm2_big_to_bytes(C["gx"], 32) + sm2_big_to_bytes(C["gy"], 32)',
    '    z += sm2_big_to_bytes(sm2_to_big(pax), 32) + sm2_big_to_bytes(sm2_to_big(pay), 32)',
    '    return ' + sm3 + '(z)',
    '',
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(da, ida, msg, k):',
    '    C = sm2_params()',
    '    d = sm2_to_big(da)',
    '    if d <= 0 or d >= C["n"] - 1:',
    '        raise ValueError("SM2: invalid private key")',
    '    PA = sm2_point_mul(d, (C["gx"], C["gy"]))',
    '    za = sm2_za(ida, PA[0], PA[1])',
    '    e = sm2_to_big(' + sm3 + '(za + list(msg)))',
    '    random_k = k is None or (type(k) is str and k == "")',
    '    if random_k:',
    '        import secrets',
    '    else:',
    '        kk = sm2_to_big(k)',
    '        if not 0 < kk < C["n"]:',
    '            raise ValueError("SM2: invalid nonce")',
    '    while True:',
    '        if random_k:',
    '            kk = secrets.randbelow(C["n"] - 1) + 1',
    '        x1 = sm2_point_mul(kk, (C["gx"], C["gy"]))',
    '        r = (e + x1[0]) % C["n"]',
    '        s = (sm2_mod_inverse(1 + d, C["n"]) * ((kk - r * d) % C["n"])) % C["n"]',
    '        if r == 0 or r + kk == C["n"] or s == 0:',
    '            if random_k:',
    '                continue',
    '            raise ValueError("SM2: invalid nonce for signature")',
    '        return sm2_big_to_bytes(r, 32) + sm2_big_to_bytes(s, 32)',
    '',
    'def sm2_verify(pax, pay, ida, msg, r, s):',
    '    C = sm2_params()',
    '    rr = sm2_to_big(r)',
    '    ss = sm2_to_big(s)',
    '    if not 0 < rr < C["n"] or not 0 < ss < C["n"]:',
    '        return False',
    '    t = (rr + ss) % C["n"]',
    '    if t == 0:',
    '        return False',
    '    PA = (sm2_to_big(pax), sm2_to_big(pay))',
    '    if not sm2_public_key_is_valid(PA):',
    '        return False',
    '    za = sm2_za(ida, pax, pay)',
    '    e = sm2_to_big(' + sm3 + '(za + list(msg)))',
    '    G = (C["gx"], C["gy"])',
    '    pt = sm2_point_add(sm2_point_mul(ss, G), sm2_point_mul(t, PA))',
    '    if pt is None:',
    '        return False',
    '    return (e + pt[0]) % C["n"] == rr',
    '',
  ]);
}

pythonGenerator.forBlock['sm2_sign'] = function (block: Block): [string, number] {
  const da = pythonGenerator.valueToCode(block, 'DA', Order.ATOMIC) || '""';
  const ida = pythonGenerator.valueToCode(block, 'IDA', Order.ATOMIC) || '""';
  const msg = pythonGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || '[]';
  const k = pythonGenerator.valueToCode(block, 'K', Order.ATOMIC) || '""';
  registerSm2();
  return ['bytes(sm2_sign(' + da + ', ' + ida + ', ' + msg + ', ' + k + '))', Order.ATOMIC];
};

pythonGenerator.forBlock['sm2_verify'] = function (block: Block): [string, number] {
  const pax = pythonGenerator.valueToCode(block, 'PAX', Order.ATOMIC) || '""';
  const pay = pythonGenerator.valueToCode(block, 'PAY', Order.ATOMIC) || '""';
  const ida = pythonGenerator.valueToCode(block, 'IDA', Order.ATOMIC) || '""';
  const msg = pythonGenerator.valueToCode(block, 'MSG', Order.ATOMIC) || '[]';
  const r = pythonGenerator.valueToCode(block, 'R', Order.ATOMIC) || '""';
  const s = pythonGenerator.valueToCode(block, 'S', Order.ATOMIC) || '""';
  registerSm2();
  return ['sm2_verify(' + pax + ', ' + pay + ', ' + ida + ', ' + msg + ', ' + r + ', ' + s + ')', Order.ATOMIC];
};
