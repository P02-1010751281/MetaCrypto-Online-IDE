// @vitest-environment node
/**
 * 查询分词层的语种边界（`src/services/ai-helper/search-terms.ts`）。
 *
 * 背景：chunk 按 `[^\p{L}\p{N}^+\-.]+` 切，而 `\p{L}` 同时匹配拉丁与 CJK，于是
 * 「ECB用哪个块」整串成为一个 chunk，`ecb` 从不成为词项——检索层实测零命中，
 * 加一个空格才命中；「GCM认证加密用哪个块」里 `gcm` 同样丢失，`gcm_encrypt`
 * 被 ascon/ccm 挤到第 3。
 *
 * 本文件钉住两件事：
 *   1. 语种切换即词边界（连写问法必须产出拉丁词项）；
 *   2. 只做加法这个前提——`s盒` 这类混合词项仍要能触发同义词组，
 *      否则为了修连写问法把混合 chunk 整体丢掉，会让「S 盒」静默失效。
 */

import { describe, expect, it } from 'vitest';

import { buildTerms } from '@/services/ai-helper/search-terms';

const terms = (raw: string): string[] => buildTerms(raw).map((entry) => entry.term);

describe('查询分词的语种边界', () => {
  it('拉丁词紧跟中文时仍成为独立词项', () => {
    expect(terms('ECB用哪个块')).toContain('ecb');
  });

  it('连写问法与带空格问法在核心词项上一致', () => {
    const bare = terms('ECB用哪个块');
    const spaced = terms('ECB 用哪个块');
    expect(spaced).toContain('ecb');
    expect(bare).toContain('ecb');
    // 连写版本可以多出跨语种整体 chunk，但不得缺少决定性词项与中文串
    expect(bare).toContain('用哪个块');
  });

  it('连写问法保留算法名（GCM认证加密）', () => {
    const found = terms('GCM认证加密用哪个块');
    expect(found).toContain('gcm');
    expect(found).toContain('加密');
  });

  it('带连字符的算法名整串与分段都保留（SHA-256）', () => {
    const found = terms('SHA-256用哪个块');
    expect(found).toContain('sha-256');
    expect(found).toContain('sha');
  });

  it('只做加法：s盒 这类混合词项仍触发同义词组', () => {
    expect(terms('S 盒')).toContain('sbox');
    expect(terms('S盒')).toContain('sbox');
  });

  it('纯中文查询的整串与二元组不因语种切分改变', () => {
    const found = terms('把数据补到块长度的整数倍');
    expect(found).toContain('把数据补到块长度的整数倍');
    expect(found).toContain('数据');
    expect(found).toContain('长度');
  });
});
