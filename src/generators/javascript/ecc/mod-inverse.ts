/**
 * BigInt 模逆（扩展欧几里得）共享定义 —— JavaScript 生成器
 *
 * ECDH、ECDSA、X25519 三处原本各带一份逐字相同的 `modInverse`，抽到这里共用。
 * 保留的契约与三处旧实现完全一致：入参先规约到 [0, m)，逆元不存在时返回 1n
 * （三处调用点的入参都在素数模下、且调用前已排除无逆元情形，该分支只作历史兜底）。
 *
 * 不要把它与以下两份实现合并：
 * - ecc/curve.ts 的 eccModInverse：同一算法但逆元不存在时抛 RangeError，
 *   是通用曲线块对用户输入 fail-closed 的契约；
 * - numtheory 的 modInverseBig / rsa 的 rsaModInverse：入参类型与报错契约不同。
 * 合并任一处都会改动那条通路的可观察行为。
 */
import { javascriptGenerator } from 'blockly/javascript';

/** 注册共享 modInverse（重复调用由 provideFunction_ 去重） */
export function registerModInverse(): string {
  return javascriptGenerator.provideFunction_('modInverse', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(a, m) {',
    '  a = ((a % m) + m) % m;',
    '  var old_r = a, r = m, old_s = 1n, s = 0n;',
    '  while (r !== 0n) {',
    '    var q = old_r / r;',
    '    var tmp = r; r = old_r - q * r; old_r = tmp;',
    '    tmp = s; s = old_s - q * s; old_s = tmp;',
    '  }',
    '  if (old_r !== 1n) return 1n;',
    '  return ((old_s % m) + m) % m;',
    '}',
  ]);
}
