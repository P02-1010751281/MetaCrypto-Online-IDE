/**
 * P-256 (secp256r1) Weierstrass 点运算共享定义 —— JavaScript 生成器
 *
 * ECDH（RFC 5903）与 ECDSA（FIPS 186-5 / RFC 6979）此前各自内嵌一份同体实现
 * （ecdhPointAdd/ecdhPointMul 与 ecdsaPointAdd/ecdsaPointMul），
 * 抽到本模块后由两条通路共用，provideFunction_ 按名去重。
 *
 * 防误用曲线：曲线参数 p、a 默认取 secp256r1/P-256 常量（2026-12-03 起，为兼容旧工作区里
 * 以 2 个实参调用同名实现的情形），两个点运算入口都先调用 eccRequireP256(p, a)：显式传入
 * 其它曲线参数（例如 secp256k1 的 p/a）会抛 Error，而不是静默按错误曲线算出结果。
 */
import { javascriptGenerator } from 'blockly/javascript';

/** 注册 P-256 点运算共享函数（重复调用由 provideFunction_ 去重） */
export function registerEccP256PointOps(): void {
  javascriptGenerator.provideFunction_('eccRequireP256', [
    'function eccRequireP256(p, a) {',
    '  var P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn;',
    '  var A = 0xffffffff00000001000000000000000000000000fffffffffffffffffffffffcn;',
    '  if (p !== P || a !== A) throw new Error("ECC: curve parameters do not match secp256r1/P-256");',
    '}',
  ]);

  javascriptGenerator.provideFunction_('eccPointAdd', [
    'function eccPointAdd(P1, P2, p = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn, a = 0xffffffff00000001000000000000000000000000fffffffffffffffffffffffcn) {',
    '  eccRequireP256(p, a);',
    '  if (P1 === null) return P2;',
    '  if (P2 === null) return P1;',
    '  var x1 = P1.x, y1 = P1.y, x2 = P2.x, y2 = P2.y;',
    '  if (x1 === x2 && (y1 + y2) % p === 0n) return null;',
    '  var lam;',
    '  if (x1 === x2 && y1 === y2) {',
    '    lam = (3n * x1 * x1 + a) * modInverse(2n * y1, p) % p;',
    '  } else {',
    '    lam = (y2 - y1) * modInverse(x2 - x1, p) % p;',
    '  }',
    '  var x3 = (lam * lam - x1 - x2) % p;',
    '  var y3 = (lam * (x1 - x3) - y1) % p;',
    '  if (x3 < 0n) x3 += p;',
    '  if (y3 < 0n) y3 += p;',
    '  return {x: x3, y: y3};',
    '}',
  ]);

  javascriptGenerator.provideFunction_('eccPointMul', [
    'function eccPointMul(k, G, p = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn, a = 0xffffffff00000001000000000000000000000000fffffffffffffffffffffffcn) {',
    '  eccRequireP256(p, a);',
    '  var R = null, Q = G;',
    '  while (k > 0n) {',
    '    if (k & 1n) R = eccPointAdd(R, Q, p, a);',
    '    Q = eccPointAdd(Q, Q, p, a);',
    '    k >>= 1n;',
    '  }',
    '  return R;',
    '}',
  ]);
}
