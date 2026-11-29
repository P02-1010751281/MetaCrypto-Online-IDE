// @vitest-environment node
/**
 * 跨域联动（`src/services/ai-helper/linkage.ts`）的回归：文档结果 ↔ 积木结果互相派生查询词。
 *
 * 钉住四件事：
 *   1. 派生规则本身的形状（标识符交集 / 标签去标点 / 标题回退），用固定夹具；
 *   2. 两条基线数字——`docsearch-eval` 30 题里 29 题派生出的查询词能查到积木，
 *      其中 28 题是词表派生且 top1 落在同名算法块上；
 *   3. 产品判据「有联动的文档不空点」：词表派生的 383 篇文档**每一篇**都能查到 ≥1 个块，
 *      这是界面只在 `linked` 时才显示「查积木」按钮的依据；
 *   4. 块 → 文档的覆盖率（224 个块里 202 个能查到文档，其余是 BM / 高斯消元这类共享数学原语，
 *      仓库里本来就没有对应文档页）。
 *
 * 数字是 2026-11-16 在真实索引上实测的基线（`experiments/ai-helper-2026-11-14/RESULTS.md` §23）。
 * 语料或索引更新后数字会变，改这里必须同步改 RESULTS，不能反过来为了让测试变绿而放宽断言。
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { parseDocIndex, searchDocs } from '@/services/ai-helper/doc-search';
import { search } from '@/services/ai-helper/block-search';
import type { BlockIndex, SearchHit } from '@/services/ai-helper/block-search';
import {
  blockToDocQuery,
  blockVocabulary,
  createDocLinkResolver,
  docToBlockLink,
  docToBlockQuery,
} from '@/services/ai-helper/linkage';

const ROOT = process.cwd();
const blockIndex = JSON.parse(
  readFileSync(resolve(ROOT, 'src/services/ai-helper/block-index.json'), 'utf8'),
) as BlockIndex;
const docIndex = parseDocIndex(readFileSync(resolve(ROOT, 'src/services/ai-helper/doc-index.json'), 'utf8'));
const vocabulary = blockVocabulary(blockIndex);

const evalCases = JSON.parse(
  readFileSync(resolve(ROOT, 'experiments/ai-helper-2026-11-14/docsearch-eval.json'), 'utf8'),
) as Array<{ q: string; expect: string[] }>;

function blockHitOf(query: string): SearchHit[] {
  return search(blockIndex, { inTypes: [], outTypes: [], text: query, limit: 3 });
}

/** top1 是否就是这条查询词点名的算法块（blockType 或标签里出现该标识符）。 */
function topHitMatchesToken(hits: SearchHit[], tokens: string[]): boolean {
  if (!hits.length) return false;
  const first = hits[0];
  const haystack = [first.blockType, ...first.labels.en, ...first.labels.zh].join(' ').toLowerCase();
  return tokens.some((token) => haystack.includes(token));
}

describe('派生规则', () => {
  it('文档 → 积木：取路径/标题里与块词表相交的标识符，长词优先', () => {
    // 455 → 454：ctrl_iterate 的次数从数字字段改成值输入后，块面文字只剩
    // 「Var / i / Loop / Do」，原来的 times 标签随字段一起消失（词表少一个 token）。
    // 454 → 457：新增 arr_append / ctrl_range 两块带入 append / range / ctrl 三个新 token。
    // 457 → 463（2026-11-20，C3.20）：64 位整数块族带入 U64 / I64 / u32 / i32 等六个新 token。
    // 463 → 466（2026-11-20，C3.22）：u64_load / u64_store 带入 bytes / offset / load 三个新 token
    // （U64 与 BE/LE 已在词表里）。
    // 466 → 467（2026-11-21，C3.33）：16 位那一对带入 u16 一个 token（bytes / offset / load /
    // BE / LE 都已在词表里）。
    // 468 → 473（2026-11-23，§161）：摘要装配与 SHA-1 五块带入 `state`/`truncate`/`sha1` 等 token。
    // 473 → 477（2026-11-23，§165）：cmac_last_mask 带入 last / mask / k1 / k2 四个新 token。
    // 477 → 484（2026-11-28）：索引补上此前未纳入的 `falcon_samplerz`（samplerz / mu / sigma）
    // 与 `data_int_list_to_words32`（words 一个 token），再加 `falcon_compress`（compress /
    // slen）与 `falcon_decompress`（decompress / str），合计 +7。词表是「索引里所有块的显示词」
    // 这一派生物，块进索引或显示词改变就必然改这一行，不是放宽断言。
    // 484 → 485（2026-11-28）：`falcon_hash_to_point` 的标签「HashToPoint(str =」带入 point
    // （hash / to / str 已在词表里）。块进索引就必然改这一行，是派生量不是判据。
    // 485 → 494（2026-11-28）：`falcon_hash_to_point`（point）、`falcon_base_sampler`
    // （base / sampler）、`falcon_approx_exp`（exp / ccs）、`falcon_ber_exp`（berexp / ccs）
    // 四块进索引带入的新 token。派生量，不是放宽断言。
    // 494 → 504（2026-11-28）：FFT 四块带入 splitfft / mergefft / ldl / ffldl /
    // negacyclic / conjugate 等新 token。派生量，不是放宽断言。
    // 504 → 517（2026-11-29）：Falcon 八块（reduce / fft / invfft / 三块随机流 /
    // 两块 BigPoly 转换）的显示词带入 reduce、fft、invfft、stream、position、bigpoly、
    // intlist 等新 token。同样是索引派生物，不是放宽断言。
    // 517 → 518（2026-11-29）：`falcon_ntrusolve` 的显示词带入 ntru。派生量，不是放宽断言。
    // 518 → 522（2026-11-29）：`falcon_ntrugen`（Algorithm 5）与 `falcon_ffsampling`（Algorithm 11）
    // 的块名与标识符进词表，派生量 +4。
    expect(blockVocabulary(blockIndex).size).toBe(523);
    expect(vocabulary.has('sm4')).toBe(true);
    expect(vocabulary.has('addroundkey')).toBe(true);

    expect(
      docToBlockLink({ path: 'docs/standards/gbt32907-SM4/README.md', title: 'SM4 分组密码算法' }, vocabulary),
    ).toEqual({ query: 'sm4', linked: true });

    // 两个相交词：都留下（长词在前），因为块的语义在标题里同时给了原语名。
    expect(
      docToBlockLink(
        { path: 'docs/standards/fips197-AES/03-MixColumns-AddRoundKey.md', title: 'AES — MixColumns 与 AddRoundKey 原语' },
        vocabulary,
      ),
    ).toEqual({ query: 'addroundkey mixcolumns', linked: true });
  });

  it('文档 → 积木：无交集时退回标题原文，并标记 linked=false', () => {
    const link = docToBlockLink({ path: 'docs/guides/SETUP.md', title: '环境搭建与验收指南' }, vocabulary);
    expect(link).toEqual({ query: '环境搭建与验收指南', linked: false });
    expect(docToBlockQuery({ path: 'docs/guides/SETUP.md', title: '环境搭建与验收指南' }, vocabulary)).toBe(
      '环境搭建与验收指南',
    );
  });

  it('积木 → 文档：中文标签优先、去掉占位标点；没有标签时退回 blockType', () => {
    expect(
      blockToDocQuery({ blockType: 'aes_add_round_key', labels: { en: ['AES AddRoundKey(', ', rk:'], zh: ['AES AddRoundKey(', ', rk:'] } }),
    ).toBe('AES AddRoundKey rk');
    expect(blockToDocQuery({ blockType: 'sbox_sub', labels: { en: ['S-box'], zh: ['S-box 替换'] } })).toBe('S-box 替换');
    expect(blockToDocQuery({ blockType: 'foo_bar_baz', labels: { en: [], zh: [] } })).toBe('foo bar baz');
    // 标签只有标点时不能派生出一个空串以外的残渣。
    expect(blockToDocQuery({ blockType: 'x_y', labels: { en: ['(', ')'], zh: [] } })).toBe('x y');
  });
});

describe('文档 → 积木（真实索引）', () => {
  it('词表派生的文档不留空点：386 篇每一篇都查到 ≥1 个块', () => {
    const linked = docIndex.docs.filter(([path, title]) => docToBlockLink({ path, title }, vocabulary).linked);
    // 383 → 385（2026-11-18）：语料新增《AI 助手》中英两页，两页都能派生出块词。
    // 385 → 386（2026-11-20，C3.20）：新增 64 位整数块参考页，中文页可派生出块词。
    // 386 → 388（2026-11-21，C3.30）：新增 32 位整数块参考页（中英两页）。
    // 388 → 390（2026-11-21，C3.33）：新增 16 位整数块参考页（中英两页）。
    // 390 → 392（2026-11-22）：新增两仓工作区审查报告（中英两页）。
    // 392 → 412（2026-11-28）：词表 477 → 484 后，`docs/standards/falcon-v1.2/` 的 20 页
    // 才第一次能派生出块词（compress / decompress / slen / str 等新 token 才与它们相交）。
    // 文档总数未变，变的是可链接页数；这与「词表 = 索引里所有块的显示词」是同一派生关系。
    expect(linked.length).toBe(412);
    const empty = linked.filter(([path, title]) => blockHitOf(docToBlockQuery({ path, title }, vocabulary)).length === 0);
    expect(empty.map(([path]) => path)).toEqual([]);
  });

  it('docsearch-eval 30 题：29 题能查到积木，词表派生的 28 题 top1 落在同名算法块上', () => {
    let withHits = 0;
    let vocabularyDerived = 0;
    const wrong: string[] = [];
    for (const testCase of evalCases) {
      const doc = docIndex.docs.find(([path]) => path.startsWith(testCase.expect[0] ?? ''));
      if (!doc) continue;
      const [path, title] = doc;
      const link = docToBlockLink({ path, title }, vocabulary);
      const hits = blockHitOf(link.query);
      if (hits.length) withHits += 1;
      if (!link.linked) continue;
      vocabularyDerived += 1;
      if (!topHitMatchesToken(hits, link.query.toLowerCase().split(' '))) {
        wrong.push(`${testCase.expect[0]} q="${link.query}" top1=${hits[0]?.blockType ?? '(无)'}`);
      }
    }
    expect({ withHits, vocabularyDerived, wrong }).toEqual({
      withHits: 29,
      vocabularyDerived: 28,
      wrong: [],
    });
  });
});

describe('积木 → 文档（真实索引）', () => {
  it('257 个块里 236 个能查到 ≥1 篇文档；没命中的 21 个是共享数学原语或缺页面的块', () => {
    const missing: string[] = [];
    for (const block of blockIndex.blocks) {
      const query = blockToDocQuery(block);
      if (!searchDocs(docIndex, query, { limit: 3 }).length) missing.push(block.blockType);
    }
    expect(missing.length).toBe(21);
    // 共享数学原语在 docs/ 里本来就没有单独页面（它们在标准页的公式段里出现）。
    expect(missing).toContain('berlekamp_massey');
    expect(missing).toContain('gauss_elim');
    expect(missing).not.toContain('aes_add_round_key');
    expect(missing).not.toContain('sm4_key_schedule');
  });

  it('算法块的首条文档落在它自己的标准页上（可解释，可点击）', () => {
    const expectTop = (blockType: string, pathPrefix: string): void => {
      const block = blockIndex.blocks.find((entry) => entry.blockType === blockType);
      expect(block, blockType).toBeTruthy();
      const hits = searchDocs(docIndex, blockToDocQuery(block!), { limit: 3 });
      expect(hits[0]?.path.startsWith(pathPrefix), `${blockType} → ${hits[0]?.path}`).toBe(true);
    };
    expectTop('aes_add_round_key', 'docs/standards/fips197-AES/');
    expectTop('aes_sub_bytes', 'docs/standards/fips197-AES/');
    expectTop('ascon_hash256', 'docs/standards/sp800-232-ascon/');
  });
});

/**
 * 界面用的带缓存判定：DocSearchPanel 的 `v-if` / `title` / `click` 三处读同一个词。
 *
 * 钉住两条：词表没到时不造按钮；词表换了必须丢旧缓存（否则按钮指向不存在的块）。
 */
describe('createDocLinkResolver', () => {
  const doc = { path: 'docs/standards/fips197-AES/01-AES.md', title: 'AES 算法' };

  it('词表未就绪时不派生（不造点了必然落空的按钮）', () => {
    const resolve = createDocLinkResolver(() => null);
    expect(resolve(doc)).toBeUndefined();
  });

  it('有交集时给出稳定派生词，且同一命中重复读拿到同一个词', () => {
    const resolve = createDocLinkResolver(() => new Set(['aes', 'fips197']));
    const first = resolve(doc);
    expect(first).toBe('fips197 aes');
    expect(resolve(doc)).toBe(first);
  });

  it('无交集的文档返回 undefined（标题回退只用于展示，不出联动按钮）', () => {
    const resolve = createDocLinkResolver(() => new Set(['cipher']));
    expect(resolve(doc)).toBeUndefined();
    expect(docToBlockLink(doc, new Set(['cipher'])).linked).toBe(false);
  });

  it('换词表后旧缓存失效（残词不能指向当前词表里没有的块）', () => {
    let vocabulary: ReadonlySet<string> | null = new Set(['aes']);
    const resolve = createDocLinkResolver(() => vocabulary);
    expect(resolve(doc)).toBe('aes');
    vocabulary = new Set(['cipher']);
    expect(resolve(doc)).toBeUndefined();
    vocabulary = new Set(['fips197']);
    expect(resolve(doc)).toBe('fips197');
  });
});
