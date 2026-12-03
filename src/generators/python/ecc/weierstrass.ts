/**
 * P-256 (secp256r1) Weierstrass 点运算共享定义 —— Python 生成器
 *
 * ECDH（RFC 5903）与 ECDSA（FIPS 186-5 / RFC 6979）此前各自内嵌一份同体实现
 * （ecdh_point_add/ecdh_point_mul 与 ecdsa_point_add/ecdsa_point_mul），
 * 抽到本模块后由两条通路共用，provideFunction_ 按名去重。
 *
 * 防误用曲线：曲线参数 p、a 默认取 secp256r1/P-256 常量（2026-12-03 起，为兼容旧工作区里
 * 以 2 个实参调用同名实现的情形），且两个点运算入口都先调用
 * ecc_require_p256(p, a) 校验它们等于 secp256r1/P-256 常量：显式传入其它曲线参数
 * （例如 secp256k1 的 p/a）会在第一次点运算处抛 ValueError，而不是静默按错误曲线算出结果。
 */
import { pythonGenerator } from 'blockly/python';

/** 注册 P-256 点运算共享函数（重复调用由 provideFunction_ 去重） */
export function registerEccP256PointOps(): void {
  pythonGenerator.provideFunction_('ecc_require_p256', [
    'def ecc_require_p256(p, a):',
    '    P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff',
    '    A = 0xffffffff00000001000000000000000000000000fffffffffffffffffffffffc',
    '    if p != P or a != A:',
    '        raise ValueError("ECC: curve parameters do not match secp256r1/P-256")',
  ]);

  pythonGenerator.provideFunction_('ecc_point_add', [
    'def ecc_point_add(P1, P2, p=0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff, a=0xffffffff00000001000000000000000000000000fffffffffffffffffffffffc):',
    '    ecc_require_p256(p, a)',
    '    if P1 is None:',
    '        return P2',
    '    if P2 is None:',
    '        return P1',
    '    x1, y1 = P1',
    '    x2, y2 = P2',
    '    if x1 == x2 and (y1 + y2) % p == 0:',
    '        return None',
    '    if x1 == x2 and y1 == y2:',
    '        lam = (3 * x1 * x1 + a) * pow(2 * y1, -1, p) % p',
    '    else:',
    '        lam = (y2 - y1) * pow(x2 - x1, -1, p) % p',
    '    x3 = (lam * lam - x1 - x2) % p',
    '    y3 = (lam * (x1 - x3) - y1) % p',
    '    return (x3, y3)',
  ]);

  pythonGenerator.provideFunction_('ecc_point_mul', [
    'def ecc_point_mul(k, G, p=0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff, a=0xffffffff00000001000000000000000000000000fffffffffffffffffffffffc):',
    '    ecc_require_p256(p, a)',
    '    R = None',
    '    Q = G',
    '    while k > 0:',
    '        if k & 1:',
    '            R = ecc_point_add(R, Q, p, a)',
    '        Q = ecc_point_add(Q, Q, p, a)',
    '        k >>= 1',
    '    return R',
  ]);
}
