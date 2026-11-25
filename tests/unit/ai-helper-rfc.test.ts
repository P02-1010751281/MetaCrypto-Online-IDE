// @vitest-environment node
/**
 * RFC 纯文本切段的回归（`scripts/ai-helper-rfc.ts`）。
 *
 * 钉住三件事，都是「不测就会静默退化」的：
 *   1. 编号章节真的切开了（否则整篇 4 万字挤成一段，检索精度废掉）；
 *   2. 目录行不被当成章节（目录里 `3.1. Line Feeds ...3` 与正文标题字面几乎一样）；
 *   3. 每页重复的页眉页脚被剔除（否则 `RFC`/`Page` 的 df 被顶高、稀释正文句）。
 */

import { describe, expect, it } from 'vitest';

import { isRfcText, rfcTitle, splitRfcSections } from '../../scripts/ai-helper-rfc';

/** 一段最小可辨的 RFC 骨架：抬头 + 目录 + 两页正文（含页眉页脚）+ 附录。 */
const SAMPLE = [
  '',
  'Network Working Group                                       S. Josefsson',
  'Request for Comments: 4648                                           SJD',
  'Category: Standards Track                                    October 2006',
  '',
  '             The Base16, Base32, and Base64 Data Encodings',
  '',
  'Table of Contents',
  '',
  '   1. Introduction ....................................................3',
  '   3.1. Line Feeds in Encoded Data .....................................4',
  '',
  'RFC 4648                    Base-N Encodings                October 2006',
  '',
  '1.  Introduction',
  '',
  '   Base encoding of data is used in many situations.',
  '',
  'Josefsson                   Standards Track                     [Page 2]',
  '',
  'RFC 4648                    Base-N Encodings                October 2006',
  '',
  '3.1.  Line Feeds in Encoded Data',
  '',
  '   MIME enforces a limit on line length of base 64-encoded data to 76',
  '   characters.',
  '',
  'Josefsson                   Standards Track                     [Page 3]',
  '',
  'Appendix A.  Test Vectors',
  '',
  '   The following test vectors are given.',
  '',
].join('\n');

describe('RFC 纯文本切段', () => {
  it('认出 RFC 头部字段（不靠文件名）', () => {
    expect(isRfcText(SAMPLE)).toBe(true);
    expect(isRfcText('ICS35.\n中华人民共和国国家标准\nGB/T 32918.1—2016')).toBe(false);
  });

  it('取得到抬头里的文档标题', () => {
    expect(rfcTitle(SAMPLE)).toBe('The Base16, Base32, and Base64 Data Encodings');
  });

  it('按编号章节切开，而不是整篇一段', () => {
    const sections = splitRfcSections(SAMPLE);
    const headings = sections.map((section) => section.heading).filter(Boolean);
    expect(headings).toContain('1. Introduction');
    expect(headings).toContain('3.1. Line Feeds in Encoded Data');
    expect(headings).toContain('Appendix A. Test Vectors');
    expect(sections.length).toBeGreaterThan(3);
  });

  it('目录行不被当成章节标题', () => {
    const headings = splitRfcSections(SAMPLE).map((section) => section.heading);
    // 目录里的形如 `1. Introduction ........3`，只应出现一次（正文那处），不能重复计入。
    expect(headings.filter((heading) => heading === '1. Introduction')).toHaveLength(1);
    expect(headings.filter((heading) => heading === '3.1. Line Feeds in Encoded Data')).toHaveLength(1);
  });

  it('页眉页脚与目录点线行不进正文（否则 df 被稀释）', () => {
    const body = splitRfcSections(SAMPLE)
      .map((section) => section.body)
      .join('\n');
    expect(body).not.toMatch(/\[Page \d+\]/);
    expect(body).not.toContain('Base-N Encodings                October 2006');
    // 目录点线行（`1. Introduction ....3`）是纯导航，不该留成前言正文。
    expect(body).not.toMatch(/\.\s*\.\s*\.\s*\.\s*3/);
    // 真内容必须还在，不能连正文一起滤掉。
    expect(body).toContain('limit on line length');
    expect(body).toContain('The following test vectors are given.');
  });

  it('76 字符规则落在 3.1 段内（这是 §172.7 缺口的最小复现）', () => {
    const target = splitRfcSections(SAMPLE).find((section) => /76/.test(section.body));
    expect(target?.heading).toBe('3.1. Line Feeds in Encoded Data');
  });

  it('层级按编号点数推导，附录为一级', () => {
    const byHeading = new Map(splitRfcSections(SAMPLE).map((section) => [section.heading, section.level]));
    expect(byHeading.get('1. Introduction')).toBe(1);
    expect(byHeading.get('3.1. Line Feeds in Encoded Data')).toBe(2);
    expect(byHeading.get('Appendix A. Test Vectors')).toBe(1);
  });
});
