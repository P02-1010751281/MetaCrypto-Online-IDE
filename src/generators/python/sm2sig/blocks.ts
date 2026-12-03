/**
 * SM2 数字签名原子块 Python 代码生成器
 * GB/T 32918.2-2016（附录 A 示例 1，Fp-256 测试曲线）
 *
 * 内嵌：
 *   sm3_hash  —— 复用 hash/sm3.ts 的 registerSm3Hash()（GB/T 32905）
 *   sm2_params/sm2_to_big/sm2_big_to_bytes/sm2_mod_inverse/
 *   sm2_point_double/sm2_point_add/sm2_point_mul
 *             —— 抽到 ../sm2/core.ts 共享，与加密族按名去重（同一工作区只发射一份）
 *   sm2_public_key_is_valid —— 检曲线方程 + n·P 是否为无穷远点
 *   sm2_za    —— ZA = SM3(ENTLA ‖ IDA ‖ a ‖ b ‖ Gx ‖ Gy ‖ PAx ‖ PAy)
 *   sm2_sign  —— e = SM3(ZA ‖ M)；r/s 公式；输出 r‖s 各 32 字节大端
 *   sm2_verify —— 校验 PA；t = (r+s) mod n，[s]G + [t]PA，R = (e + x0') mod n == r
 * 原生 int + pow(a,-1,m) 模逆。官方向量 ZA/e/r/s 全 PASS。
 */
import { pythonGenerator, Order } from 'blockly/python';
import { registerSm3Hash } from '../hash/sm3';
import { registerSm2Core } from '../sm2/core';
import type { Block } from 'blockly/core';

/** SM2 签名全套内嵌函数（sm2_za/sm2_sign/sm2_verify 及共享 sm3_hash 均在模块作用域，driver 可直接调用） */
function registerSm2(): string {
  const sm3 = registerSm3Hash();
  registerSm2Core();
  return pythonGenerator.provideFunction_('sm2_sign', [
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
