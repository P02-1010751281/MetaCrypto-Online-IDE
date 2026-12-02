// @vitest-environment jsdom
/**
 * AES 整块基元的逐块契约（FIPS 197 §5.1 Algorithm 1、§5.2 Algorithm 2、§5.3 Algorithm 3）。
 *
 * 与原子轮块测试的分工：轮级测试证明单个变换，这里的向量走整块入口
 * （`aes_key_expand` / `aes_encrypt_block` / `aes_decrypt_block`），两者不能互相替代。
 */
import { describe, expect, it } from 'vitest';

import '@/blocks/data/number';
import '@/blocks/symmetric/aes/whole';
import '@/generators/javascript/symmetric/aes/whole';
import '@/generators/python/symmetric/aes/whole';
import {
  bytesInBothLanguages,
  expectRejectedInBothLanguages,
  hexLiteral,
} from './helpers/block-codegen';

/** FIPS 197 附录 A.1 的密钥；同一附录公布它的 176 字节轮密钥 w[0..43] */
const A1_KEY = '2b7e151628aed2a6abf7158809cf4f3c';

/** A.1 公布的 w[0..43]（176 字节） */
const A1_SCHEDULE =
  '2b7e151628aed2a6abf7158809cf4f3c' +
  'a0fafe1788542cb123a339392a6c7605' +
  'f2c295f27a96b9435935807a7359f67f' +
  '3d80477d4716fe3e1e237e446d7a883b' +
  'ef44a541a8525b7fb671253bdb0bad00' +
  'd4d1c6f87c839d87caf2b8bc11f915bc' +
  '6d88a37a110b3efddbf98641ca0093fd' +
  '4e54f70e5f5fc9f384a64fb24ea6dc4f' +
  'ead27321b58dbad2312bf5607f8d292f' +
  'ac7766f319fadc2128d12941575c006e' +
  'd014f9a8c9ee2589e13f0cc8b6630ca6';

/** FIPS 197 附录 B：与 A.1 同一密钥，明文 3243f6a8… 的密文 */
const B_PLAINTEXT = '3243f6a8885a308d313198a2e0370734';
const B_CIPHERTEXT = '3925841d02dc09fbdc118597196a0b32';

/** FIPS 197 附录 C.1：明文 00112233…、密钥 000102…0f、密文 69c4e0d8… */
const C1_KEY = '000102030405060708090a0b0c0d0e0f';
const C1_PLAINTEXT = '00112233445566778899aabbccddeeff';
const C1_CIPHERTEXT = '69c4e0d86a7b0430d8cdb78070b4c55a';

describe('AES whole-block primitives (FIPS 197)', () => {

  it('accepts integral-float byte elements on both sides, rejects fractions (JS/Python 同口径)', () => {
    // 生成器把列表字面量原样透传，`43.0` 会出现在代码里。两侧都必须归一成 43；
    // `43.5` 两侧都必须拒绝（2026-12-01 审查发现 JS 接受、Python 报错的口径分裂）。
    const floatKey = hexLiteral(A1_KEY).replace('[43, ', '[43.0, ');
    const [js, py] = bytesInBothLanguages('aes_key_expand', { KEY: floatKey });
    expect(js).toBe(A1_SCHEDULE);
    expect(py).toBe(A1_SCHEDULE);
    expectRejectedInBothLanguages('aes_key_expand', {
      KEY: hexLiteral(A1_KEY).replace('[43, ', '[43.5, '),
    });
  });
  it('expands the Appendix A.1 key into the published 176-byte w[0..43]', () => {
    const [javascript, python] = bytesInBothLanguages('aes_key_expand', {
      KEY: hexLiteral(A1_KEY),
    });
    expect(javascript).toBe(A1_SCHEDULE);
    expect(python).toBe(A1_SCHEDULE);
  });

  it('encrypts the Appendix B and C.1 single-block vectors', () => {
    const [jsB, pyB] = bytesInBothLanguages('aes_encrypt_block', {
      STATE: hexLiteral(B_PLAINTEXT),
      KEY: hexLiteral(A1_KEY),
    });
    expect(jsB).toBe(B_CIPHERTEXT);
    expect(pyB).toBe(B_CIPHERTEXT);

    const [jsC, pyC] = bytesInBothLanguages('aes_encrypt_block', {
      STATE: hexLiteral(C1_PLAINTEXT),
      KEY: hexLiteral(C1_KEY),
    });
    expect(jsC).toBe(C1_CIPHERTEXT);
    expect(pyC).toBe(C1_CIPHERTEXT);
  });

  it('decrypts both published ciphertexts back to plaintext', () => {
    const [jsB, pyB] = bytesInBothLanguages('aes_decrypt_block', {
      STATE: hexLiteral(B_CIPHERTEXT),
      KEY: hexLiteral(A1_KEY),
    });
    expect(jsB).toBe(B_PLAINTEXT);
    expect(pyB).toBe(B_PLAINTEXT);

    const [jsC, pyC] = bytesInBothLanguages('aes_decrypt_block', {
      STATE: hexLiteral(C1_CIPHERTEXT),
      KEY: hexLiteral(C1_KEY),
    });
    expect(jsC).toBe(C1_PLAINTEXT);
    expect(pyC).toBe(C1_PLAINTEXT);
  });

  it('rejects keys and states that are not exactly 16 bytes', () => {
    expectRejectedInBothLanguages('aes_key_expand', { KEY: hexLiteral('2b7e151628aed2a6abf7158809cf4f') });
    expectRejectedInBothLanguages('aes_encrypt_block', {
      STATE: hexLiteral(C1_PLAINTEXT),
      KEY: hexLiteral('000102030405060708090a0b0c0d0e0f10'),
    });
    expectRejectedInBothLanguages('aes_decrypt_block', {
      STATE: hexLiteral('69c4e0d86a7b0430'),
      KEY: hexLiteral(C1_KEY),
    });
  });
});
