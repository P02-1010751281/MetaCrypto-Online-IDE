// @vitest-environment jsdom
/**
 * Ascon-p 320 位置换块的逐块契约（NIST SP 800-232 §3–§4）。
 *
 * NIST 随标准发布的 KAT（`docs/standards/sp800-232-ascon/vectors/ACVP-*`）覆盖的是
 * AEAD/Hash/XOF 端点，没有独立置换向量，因此这里的期望值是**项目固定回归**：
 * 由 §3 的伪代码（[`02-Permutation.md`](../../docs/standards/sp800-232-ascon/02-Permutation.md)）
 * 另行独立实现后复算得到，同时要求 JS/Python 两侧一致。
 */
import { describe, expect, it } from 'vitest';

import '@/blocks/ascon';
import '@/blocks/data/number';
import '@/generators/javascript/ascon';
import '@/generators/python/ascon';
import {
  bytesInBothLanguages,
  expectRejectedInBothLanguages,
  hexLiteral,
} from './helpers/block-codegen';

/** 全零 40 字节状态经 p^12 的结果 */
const ZERO_P12 = '08b1ebcfe57aea78f760b51385fb9b9b501ad1033ef837698c17c1f2363fe53fc912ef4d8e645d04';
/** 全零 40 字节状态经 p^8 的结果 */
const ZERO_P8 = '30a81a72aff818148813b38c1f5f42a552168ebf61f71ea0b4828a8cbfda1ff0066af7ad0b266801';
/** 同一状态连续两次 p^12 的结果（置换的复合，不是幂等） */
const ZERO_P12_TWICE = '2e02404b7dfa870ef59a4925254ff1941c70661862d1a13062994caef39c414b715b1787a0e01cb1';
/** 状态字节 00..27（lane 0 = 0..7，lane 1 = 8..15，…）经 p^12 的结果 */
const SEQUENCE_P12 = '797b2ecb0434b0947f236705e8a5225a3ed84b502f5afbc8864315d58ac016dc761b7a8367ad8288';

const ZERO_STATE = `[${new Array(40).fill(0).join(', ')}]`;
const SEQUENCE_STATE = `[${Array.from({ length: 40 }, (_, i) => i).join(', ')}]`;

describe('Ascon-p permutation block contract (SP 800-232 §3–§4)', () => {
  it('applies 12 and 8 rounds to the all-zero state as the documented rounds select', () => {
    const [js12, py12] = bytesInBothLanguages('ascon_permute', { STATE: ZERO_STATE, ROUNDS: '12' });
    expect(js12).toBe(ZERO_P12);
    expect(py12).toBe(ZERO_P12);

    const [js8, py8] = bytesInBothLanguages('ascon_permute', { STATE: ZERO_STATE, ROUNDS: '8' });
    expect(js8).toBe(ZERO_P8);
    expect(py8).toBe(ZERO_P8);
  });

  it('composes as a permutation: p12 applied twice differs from p12 once', () => {
    const [javascript, python] = bytesInBothLanguages('ascon_permute', {
      STATE: hexLiteral(ZERO_P12),
      ROUNDS: '12',
    });
    expect(javascript).toBe(ZERO_P12_TWICE);
    expect(python).toBe(ZERO_P12_TWICE);
  });

  it('parses the state as little-endian 64-bit lanes', () => {
    const [javascript, python] = bytesInBothLanguages('ascon_permute', {
      STATE: SEQUENCE_STATE,
      ROUNDS: '12',
    });
    expect(javascript).toBe(SEQUENCE_P12);
    expect(python).toBe(SEQUENCE_P12);
  });

  it('rejects rounds outside 1..12 and states that are not 40 bytes', () => {
    expectRejectedInBothLanguages('ascon_permute', { STATE: ZERO_STATE, ROUNDS: '0' });
    expectRejectedInBothLanguages('ascon_permute', { STATE: ZERO_STATE, ROUNDS: '13' });
    expectRejectedInBothLanguages('ascon_permute', {
      STATE: hexLiteral('00112233445566778899aabbccddeeff'),
      ROUNDS: '12',
    });
  });
});