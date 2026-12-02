// @vitest-environment jsdom
/**
 * SM4 整块基元的逐块契约（GB/T 32907-2016 §6.2 加密、§6.3 密钥扩展）。
 *
 * 与 `sm4_sbox` / `sm4_round_func` / `sm4_linear_transform` 的分工：那三个是单步
 * 原子块，这里的两个入口走整块（内部完成 32 轮），向量各自独立。
 */
import { describe, expect, it } from 'vitest';

import '@/blocks/data/number';
import '@/blocks/symmetric/sm4/whole';
import '@/generators/javascript/symmetric/sm4/whole';
import '@/generators/python/symmetric/sm4/whole';
import {
  bytesInBothLanguages,
  expectRejectedInBothLanguages,
  hexLiteral,
} from './helpers/block-codegen';

/** GB/T 32907-2016 附录 A.1：明文与密钥同为 0123456789abcdeffedcba9876543210 */
const A1_KEY = '0123456789abcdeffedcba9876543210';

/** A.1 公布的 rk[0..31]（128 字节，按 rk[0]…rk[31] 顺序） */
const A1_ROUND_KEYS =
  'f12186f941662b615a6ab19a7ba92077367360f4776a0c61b6bb89b324763151' +
  'a520307cb7584dbdc30753ed7ee55b576988608c30d895b744ba14af104495a1' +
  'd120b42873b55fa3cc87496692244439e89e641f98ca015ac715906099e1fd2e' +
  'b79bd80c1d2115b00e228aebf1780c81428d36546229349601cf72e59124a012';

/** A.1 公布的密文：同一明文分组加密一次的结果 */
const A1_CIPHERTEXT = '681edf34d206965e86b3e94f536e4246';

describe('SM4 whole-block primitives (GB/T 32907-2016)', () => {
  it('expands the A.1 key into the published rk[0..31]', () => {
    const [javascript, python] = bytesInBothLanguages('sm4_key_expand', {
      KEY: hexLiteral(A1_KEY),
    });
    expect(javascript).toBe(A1_ROUND_KEYS);
    expect(python).toBe(A1_ROUND_KEYS);
  });

  it('encrypts the A.1 plaintext block to the published ciphertext', () => {
    const [javascript, python] = bytesInBothLanguages('sm4_encrypt_block', {
      STATE: hexLiteral(A1_KEY),
      KEY: hexLiteral(A1_KEY),
    });
    expect(javascript).toBe(A1_CIPHERTEXT);
    expect(python).toBe(A1_CIPHERTEXT);
  });

  it('rejects keys and states that are not exactly 16 bytes', () => {
    expectRejectedInBothLanguages('sm4_key_expand', {
      KEY: hexLiteral('0123456789abcdeffedcba98765432'),
    });
    expectRejectedInBothLanguages('sm4_encrypt_block', {
      STATE: hexLiteral('012345678'),
      KEY: hexLiteral('0123456789abcdeffedcba9876543210'),
    });
  });
});