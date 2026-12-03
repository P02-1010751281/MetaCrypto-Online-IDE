/**
 * SM2 曲线核心（GB/T 32918.3-2016 / GB/T 32918.4-2016，Fp-256 测试曲线）
 * Python 生成器共享定义：
 *   sm2_params / sm2_to_big / sm2_big_to_bytes / sm2_mod_inverse /
 *   sm2_point_double / sm2_point_add / sm2_point_mul
 *
 * 由 sm2enc（加密、KDF、密钥交换族）与 sm2sig（签名、验签族）共同注册。
 * Blockly 的 provideFunction_ 按名去重，同一工作区同时出现两块时只发射一份定义。
 *
 * 为什么保留 SM2 自己的模逆、不复用 numtheory 的 nt_mod_inverse：
 * - nt_mod_inverse 生成的是扩展欧几里得版 mod_inverse(a, m)，以赋值语句内联，
 *   带 ±(2^53-1) 安全整数范围校验，逆元不存在时抛 Exception；
 * - 这里用 Python 原生 pow(a, -1, m)，输入是任意精度 int、不设安全整数上限，
 *   语义依赖“p 为素数，非零输入必有逆元”；
 * - 两者名字相近但函数体与错误契约都不同，合并会改动 nt_mod_inverse 的生成文本
 *   与报错行为，所以各自保留一份实现。
 */
import { pythonGenerator } from 'blockly/python';

/** 注册 SM2 共享曲线函数（重复调用由 provideFunction_ 去重） */
export function registerSm2Core(): void {
  pythonGenerator.provideFunction_('sm2_params', [
    'def sm2_params():',
    '    return {',
    '        "p": 0x8542D69E4C044F18E8B92435BF6FF7DE457283915C45517D722EDB8B08F1DFC3,',
    '        "a": 0x787968B4FA32C3FD2417842E73BBFEFF2F3C848B6831D7E0EC65228B3937E498,',
    '        "b": 0x63E4C6D3B23B0C849CF84241484BFE48F61D59A5B16BA06E6E12D1DA27C5249A,',
    '        "n": 0x8542D69E4C044F18E8B92435BF6FF7DD297720630485628D5AE74EE7C32E79B7,',
    '        "gx": 0x421DEBD61B62EAB6746434EBC3CC315E32220B3BADD50BDC4C4E6C147FEDD43D,',
    '        "gy": 0x0680512BCBB42C07D47349D2153B70C4E5D7FDFCBFA36EA1A85841B9E46E09A2,',
    '    }',
  ]);

  // bool 是 int 的子类但不能当标量：两条通路统一拒绝（sm2sig 原本就拒绝，
  // sm2enc 旧版会把 True 当 1 用；这是本次合并唯一可观察的收紧）。
  pythonGenerator.provideFunction_('sm2_to_big', [
    'def sm2_to_big(v):',
    '    if isinstance(v, int) and not isinstance(v, bool):',
    '        return v',
    '    if isinstance(v, str):',
    '        return int(v, 16)',
    '    return int.from_bytes(bytes(v), "big")',
  ]);

  pythonGenerator.provideFunction_('sm2_big_to_bytes', [
    'def sm2_big_to_bytes(x, length):',
    '    return [(x >> (8 * (length - 1 - i))) & 0xFF for i in range(length)]',
  ]);

  pythonGenerator.provideFunction_('sm2_mod_inverse', [
    'def sm2_mod_inverse(a, m):',
    '    return pow(a % m, -1, m)',
  ]);

  pythonGenerator.provideFunction_('sm2_point_double', [
    'def sm2_point_double(P):',
    '    C = sm2_params()',
    '    if P is None or P[1] == 0:',
    '        return None',
    '    lam = ((3 * P[0] * P[0] + C["a"]) * sm2_mod_inverse(2 * P[1], C["p"])) % C["p"]',
    '    x3 = (lam * lam - 2 * P[0]) % C["p"]',
    '    y3 = (lam * (P[0] - x3) - P[1]) % C["p"]',
    '    return (x3, y3)',
  ]);

  pythonGenerator.provideFunction_('sm2_point_add', [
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
  ]);

  pythonGenerator.provideFunction_('sm2_point_mul', [
    'def sm2_point_mul(k, P):',
    '    R = None',
    '    Q = P',
    '    while k > 0:',
    '        if k & 1:',
    '            R = sm2_point_add(R, Q)',
    '        Q = sm2_point_double(Q)',
    '        k >>= 1',
    '    return R',
  ]);
}
