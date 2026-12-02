// @vitest-environment jsdom
/**
 * BLAKE2b 整块入口的逐块契约（RFC 7693）。
 *
 * 向量来源：RFC 7693 附录 A 的 `"abc"`；官方 `blake2b-kat.txt` 的 keyed 首条
 * （key = 00…3f、空消息）；`"abc"` 的 32 字节截断输出与空消息输出另用 CPython
 * `hashlib.blake2b` 独立复算过（`digest_size` 与 `key` 均为标准库参数）。
 */
import { describe, expect, it } from 'vitest';

import '@/blocks/data/number';
import '@/blocks/hash/blake2b';
import '@/generators/javascript/hash/blake2b';
import '@/generators/python/hash/blake2b';
import {
  bytesInBothLanguages,
  expectRejectedInBothLanguages,
  hexLiteral,
} from './helpers/block-codegen';

/** RFC 7693 附录 A：BLAKE2b-512("abc") */
const ABC_512 =
  'ba80a53f981c4d0d6a2797b69f12f6e94c212f14685ac4b74b12bb6fdbffa2d17' +
  'd87c5392aab792dc252d5de4533cc9518d38aa8dbf1925ab92386edd4009923';
/** 空消息的 512 位摘要（官方 KAT 首条 unkeyed 组，已用 hashlib 复算） */
const EMPTY_512 =
  '786a02f742015903c6c6fd852552d272912f4740e15847618a86e217f71f5419' +
  'd25e1031afee585313896444934eb04b903a685b1448b755d56f701afe9be2ce';
/** "abc" 的 32 字节输出（BLAKE2b 按摘要长度参数化，不是 512 位摘要的前缀） */
const ABC_256 = 'bddd813c634239723171ef3fee98579b94964e3bb1cb3e427262c8c068d52319';
/** 官方 blake2b-kat.txt 首条 keyed 向量：key = 00..3f、空消息 */
const KAT_EMPTY_KEYED =
  '10ebb67700b1868efb4417987acf4690ae9d972fb7a590c2f02871799aaa4786' +
  'b5e996e8f0f4eb981fc214b005f42d2ff4233499391653df7aefcbc13fc51568';

const KAT_KEY =
  '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f' +
  '202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f';

describe('BLAKE2b whole-block entry (RFC 7693)', () => {
  it('matches the RFC 7693 Appendix A vector for "abc"', () => {
    const [javascript, python] = bytesInBothLanguages('blake2b', {
      MSG: hexLiteral('616263'),
      OUTLEN: '64',
      KEY: '[]',
    });
    expect(javascript).toBe(ABC_512);
    expect(python).toBe(ABC_512);
  });

  it('matches the official KAT and the variable-length outputs', () => {
    const [jsEmpty, pyEmpty] = bytesInBothLanguages('blake2b', {
      MSG: '[]',
      OUTLEN: '64',
      KEY: '[]',
    });
    expect(jsEmpty).toBe(EMPTY_512);
    expect(pyEmpty).toBe(EMPTY_512);

    const [jsTruncated, pyTruncated] = bytesInBothLanguages('blake2b', {
      MSG: hexLiteral('616263'),
      OUTLEN: '32',
      KEY: '[]',
    });
    expect(jsTruncated).toBe(ABC_256);
    expect(pyTruncated).toBe(ABC_256);

    const [jsKeyed, pyKeyed] = bytesInBothLanguages('blake2b', {
      MSG: '[]',
      OUTLEN: '64',
      KEY: hexLiteral(KAT_KEY),
    });
    expect(jsKeyed).toBe(KAT_EMPTY_KEYED);
    expect(pyKeyed).toBe(KAT_EMPTY_KEYED);
  });

  it('rejects output lengths outside 1..64 and keys longer than 64 bytes', () => {
    expectRejectedInBothLanguages('blake2b', { MSG: hexLiteral('616263'), OUTLEN: '0', KEY: '[]' });
    expectRejectedInBothLanguages('blake2b', { MSG: hexLiteral('616263'), OUTLEN: '65', KEY: '[]' });
    expectRejectedInBothLanguages('blake2b', {
      MSG: '[]',
      OUTLEN: '64',
      KEY: hexLiteral(`${KAT_KEY}00`),
    });
  });
});