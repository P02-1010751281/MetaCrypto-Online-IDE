/**
 * `miller_rabin` 的 JavaScript 代码生成器。
 *
 * 生成一个自包含函数：limb 数组 → BigInt → 确定性固定基底 Miller–Rabin。
 * 基底是固定素基底（2,3,5,7,11,13,17,19,23,29,31,37 的前 rounds 个），
 * 不用随机基底——随机基底跨语言无法复现，也写不出回归钉。
 * 这不是概率版 Miller–Rabin，也不是 FIPS 186-5 的完整素性判定流程。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

/** 确定性固定基底；第 i 轮用 BASES[i]，与 Python 侧逐位一致。 */
const MILLER_RABIN_BASES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37];

function registerMillerRabinIsPrime(): string {
  return javascriptGenerator.provideFunction_('millerRabinIsPrime', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(limbs, rounds) {',
    '  if (!Array.isArray(limbs)) throw new TypeError("Miller-Rabin input N must be a list of unsigned 32-bit limbs");',
    '  var bases = [' + MILLER_RABIN_BASES.map((b) => `${b}n`).join(',') + '];',
    '  if (typeof rounds !== "number" || !Number.isInteger(rounds) || rounds < 1 || rounds > 12) {',
    '    throw new RangeError("Miller-Rabin rounds must be an integer in 1..12");',
    '  }',
    '  var n = 0n;',
    '  for (var i = limbs.length - 1; i >= 0; i--) {',
    '    var limb = limbs[i];',
    '    if (typeof limb !== "number" || !Number.isInteger(limb) || limb < 0 || limb > 0xFFFFFFFF) {',
    '      throw new RangeError("limbs must be unsigned 32-bit integers");',
    '    }',
    '    n = (n << 32n) | BigInt(limb);',
    '  }',
    '  if (n < 2n) return false;',
    '  for (var s = 0; s < rounds; s++) {',
    '    if (n === bases[s]) return true;',
    '    if (n % bases[s] === 0n) return false;',
    '  }',
    '  var d = n - 1n, r = 0;',
    '  while ((d & 1n) === 0n) { d >>= 1n; r += 1; }',
    '  for (var t = 0; t < rounds; t++) {',
    '    var x = 1n, base = bases[t] % n, exp = d;',
    '    while (exp > 0n) {',
    '      if ((exp & 1n) === 1n) x = (x * base) % n;',
    '      base = (base * base) % n;',
    '      exp >>= 1n;',
    '    }',
    '    if (x === 1n || x === n - 1n) continue;',
    '    var composite = true;',
    '    for (var j = 1; j < r; j++) {',
    '      x = (x * x) % n;',
    '      if (x === n - 1n) { composite = false; break; }',
    '    }',
    '    if (composite) return false;',
    '  }',
    '  return true;',
    '}',
  ]);
}

javascriptGenerator.forBlock['miller_rabin'] = function (block: Block): [string, number] {
  const n = javascriptGenerator.valueToCode(block, 'N', Order.ATOMIC) || '[0]';
  const rounds =
    javascriptGenerator.valueToCode(block, 'ROUNDS', Order.ATOMIC) ||
    String(MILLER_RABIN_BASES.length);
  return [`${registerMillerRabinIsPrime()}(${n}, ${rounds})`, Order.FUNCTION_CALL];
};
