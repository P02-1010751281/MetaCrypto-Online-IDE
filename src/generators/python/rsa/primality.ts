/**
 * `miller_rabin` 的 Python 代码生成器。
 *
 * 生成一个自包含函数：limb 数组 → 原生 int → 确定性固定基底 Miller–Rabin，
 * 模幂用内建 `pow(a, d, n)`。基底是固定素基底（2,3,5,7,11,13,17,19,23,29,31,37 的
 * 前 rounds 个），不用随机基底——随机基底跨语言无法复现，也写不出回归钉。
 * 这不是概率版 Miller–Rabin，也不是 FIPS 186-5 的完整素性判定流程。
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';

/** 确定性固定基底；第 i 轮用 BASES[i]，与 JavaScript 侧逐位一致。 */
const MILLER_RABIN_BASES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37];

function registerMillerRabinIsPrime(): string {
  return pythonGenerator.provideFunction_('miller_rabin_is_prime', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(limbs, rounds):',
    '    if not isinstance(limbs, list):',
    '        raise TypeError("Miller-Rabin input N must be a list of unsigned 32-bit limbs")',
    '    bases = [' + MILLER_RABIN_BASES.join(', ') + ']',
    '    # 与 JS 侧同口径：整值浮点归一为整数，拒绝布尔、分数与越界。',
    '    if isinstance(rounds, bool) or not isinstance(rounds, (int, float)) or int(rounds) != rounds:',
    '        raise ValueError("Miller-Rabin rounds must be an integer in 1..12")',
    '    rounds = int(rounds)',
    '    if not 1 <= rounds <= 12:',
    '        raise ValueError("Miller-Rabin rounds must be an integer in 1..12")',
    '    n = 0',
    '    for limb in reversed(limbs):',
    '        if isinstance(limb, bool) or not isinstance(limb, (int, float)) or int(limb) != limb or not 0 <= limb <= 0xFFFFFFFF:',
    '            raise ValueError("limbs must be unsigned 32-bit integers")',
    '        n = (n << 32) | int(limb)',
    '    if n < 2:',
    '        return False',
    '    for b in bases[:rounds]:',
    '        if n == b:',
    '            return True',
    '        if n % b == 0:',
    '            return False',
    '    d, r = n - 1, 0',
    '    while d % 2 == 0:',
    '        d //= 2',
    '        r += 1',
    '    for b in bases[:rounds]:',
    '        x = pow(b % n, d, n)',
    '        if x == 1 or x == n - 1:',
    '            continue',
    '        composite = True',
    '        for _ in range(1, r):',
    '            x = x * x % n',
    '            if x == n - 1:',
    '                composite = False',
    '                break',
    '        if composite:',
    '            return False',
    '    return True',
  ]);
}

pythonGenerator.forBlock['miller_rabin'] = function (block: Block): [string, number] {
  const n = pythonGenerator.valueToCode(block, 'N', Order.ATOMIC) || '[0]';
  const rounds =
    pythonGenerator.valueToCode(block, 'ROUNDS', Order.ATOMIC) ||
    String(MILLER_RABIN_BASES.length);
  return [`${registerMillerRabinIsPrime()}(${n}, ${rounds})`, Order.FUNCTION_CALL];
};
