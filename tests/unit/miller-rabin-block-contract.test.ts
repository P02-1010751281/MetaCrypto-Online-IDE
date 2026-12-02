// @vitest-environment jsdom
/**
 * Miller–Rabin 素性测试块的逐块契约。
 *
 * 该块的语义是「确定性固定基底」的素性测试（bases = 2,3,5,7,11,…,37 的前 rounds 个），
 * 不是概率版，也不是 FIPS 186-5 的完整素性判定流程。因此证据分两类：
 *   - 数学事实：梅森素数 2^61−1、2^127−1 为素数；2047=23·89、561=3·11·17、
 *     1105=5·13·17、3215031751=151·751·28351、2^93−1=(2^31−1)(2^62+2^31+1) 为合数；
 *   - 基底敏感：3215031751 是通过基底 2/3/5/7 的强伪素数，rounds=4 返回 true、
 *     rounds=5（加入 11）后返回 false。
 */
import { describe, expect, it } from 'vitest';

import '@/blocks/data/number';
import '@/blocks/rsa/primality';
import '@/generators/javascript/rsa/primality';
import '@/generators/python/rsa/primality';
import { booleansInBothLanguages, expectRejectedInBothLanguages } from './helpers/block-codegen';

/** n 为低位在前的无符号 32 位 limb 数组（与 bn_* 一致，空列表表示 0） */
const LIMBS = {
  zero: '[]',
  one: '[1]',
  two: '[2]',
  mersenne61: '[4294967295, 536870911]',
  mersenne127: '[4294967295, 4294967295, 4294967295, 2147483647]',
  composite2047: '[2047]',
  carmichael561: '[561]',
  carmichael1105: '[1105]',
  prime7919: '[7919]',
  strongPseudo3215031751: '[3215031751]',
  mersenne93Composite: '[4294967295, 4294967295, 536870911]',
};

function isPrime(n: string, rounds = 12): [string, string] {
  return booleansInBothLanguages('miller_rabin', { N: n, ROUNDS: String(rounds) });
}

describe('Miller-Rabin block contract (deterministic fixed bases)', () => {
  it('reports the published Mersenne primes as prime', () => {
    for (const prime of [LIMBS.mersenne61, LIMBS.mersenne127, LIMBS.prime7919]) {
      const [javascript, python] = isPrime(prime);
      expect(javascript, `${prime} 应为素数`).toBe('true');
      expect(python, `${prime} 应为素数`).toBe('true');
    }
  });

  it('reports composites, Carmichael numbers and 2^93−1 as composite', () => {
    for (const composite of [
      LIMBS.composite2047,
      LIMBS.carmichael561,
      LIMBS.carmichael1105,
      LIMBS.mersenne93Composite,
    ]) {
      const [javascript, python] = isPrime(composite);
      expect(javascript, `${composite} 应为合数`).toBe('false');
      expect(python, `${composite} 应为合数`).toBe('false');
    }
  });

  it('treats n < 2 as not prime', () => {
    for (const small of [LIMBS.zero, LIMBS.one]) {
      const [javascript, python] = isPrime(small);
      expect(javascript).toBe('false');
      expect(python).toBe('false');
    }
  });

  it('changes verdict on the 3215031751 strong pseudoprime when base 11 joins', () => {
    const [jsRounds4, pyRounds4] = isPrime(LIMBS.strongPseudo3215031751, 4);
    expect(jsRounds4).toBe('true');
    expect(pyRounds4).toBe('true');

    const [jsRounds5, pyRounds5] = isPrime(LIMBS.strongPseudo3215031751, 5);
    expect(jsRounds5).toBe('false');
    expect(pyRounds5).toBe('false');
  });

  it('rejects rounds outside 1..12 and limbs outside the 32-bit range', () => {
    expectRejectedInBothLanguages('miller_rabin', { N: LIMBS.prime7919, ROUNDS: '0' }, 'boolean');
    expectRejectedInBothLanguages('miller_rabin', { N: LIMBS.prime7919, ROUNDS: '13' }, 'boolean');
    expectRejectedInBothLanguages(
      'miller_rabin',
      { N: '[4294967296]', ROUNDS: '12' },
      'boolean',
    );
  });

  it('整值浮点与 JS 同口径：rounds=4.0 与 limbs=7919.0 归一，分数与越界两侧都拒绝', () => {
    // 生成器把值输入原样透传，字面量 `4.0` 会出现在代码里；两侧必须都归一成整数，
    // 否则同一工作区 JS 出结果、Python 报错（2026-12-01 审查发现的口径分裂）。
    const [jsFloat, pyFloat] = booleansInBothLanguages('miller_rabin', { N: LIMBS.prime7919, ROUNDS: '4.0' });
    const [jsInt, pyInt] = booleansInBothLanguages('miller_rabin', { N: LIMBS.prime7919, ROUNDS: '4' });
    expect(jsFloat).toBe(jsInt);
    expect(pyFloat).toBe(pyInt);
    const [jsLimb, pyLimb] = booleansInBothLanguages('miller_rabin', { N: '[7919.0]', ROUNDS: '12' });
    const [jsLimbInt, pyLimbInt] = booleansInBothLanguages('miller_rabin', { N: LIMBS.prime7919, ROUNDS: '12' });
    expect(jsLimb).toBe(jsLimbInt);
    expect(pyLimb).toBe(pyLimbInt);
    expectRejectedInBothLanguages('miller_rabin', { N: LIMBS.prime7919, ROUNDS: '4.5' }, 'boolean');
    expectRejectedInBothLanguages('miller_rabin', { N: '[7919.5]', ROUNDS: '12' }, 'boolean');
  });
});