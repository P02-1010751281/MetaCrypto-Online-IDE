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
    // 477 → 478（2026-11-25，§177）：`data_value` 显示文本由字面量 `'0'` 改为
    // 「数字/表达式 输入」/「Number/expression input」，带入 expression 一个 token。
    // 478 → 479（2026-11-25，§178）：同一块再补口语说法，改为
    // 「值输入(数字/文本/字符串/表达式/常数)」，带入 constant 一个 token
    // （number / text / string / expression 都已在词表里）。
    // 479 → 584（2026-11-26）：索引收进契约外的 26 个 proc_* 模板与 75 个 Blockly 原生块。
    // 模板标签带出执行/返回/消息/key/seed/ek 等 token，原生块带出 list/text/math 系列
    // （of/item/index/letter/spaces/repeat/while/boolean/compare 等），合计 +105。
    // 这是「词表 = 索引里所有块的显示词」这一派生物的必然结果，不是放宽断言。
    // 584 → 587（2026-11-26）：`falcon_samplerz` 带入 samplerz / mu / sigma 三个新 token
    // （randombytes / bytes 已在词表里）。块的显示词改变就必然改这一行，这是派生量不是判据。
    // 587 → 589（2026-11-27）：`data_int_list_to_words32` 的显示词「Int List → State Words(」
    // 带入 state / words 两个新 token（list / int / 整数列表 已在词表里）。
    // 589 → 591（2026-11-28）：`falcon_compress` 的标签「, slen =」带入 slen，
    // `falcon_decompress` 的标签「Decompress(str =」带入 str；blocks / compress /
    // decompress / falcon / polynomial 等已在词表里。同样是派生量，不是放宽断言。
    // 589 → 591（2026-11-28）：`falcon_compress` 的标签「, slen =」带入 slen，
    // `falcon_decompress` 的标签「Decompress(str =」带入 str。
    // 591 → 592（2026-11-28）：`falcon_hash_to_point` 的标签「HashToPoint(str =」带入 point
    // （hash / to / str 已在词表里）。同样是派生量，不是放宽断言。
    // 592 → 601（2026-11-28）：`falcon_base_sampler` / `falcon_approx_exp` / `falcon_ber_exp`
    // 三块进索引，带入 base / sampler / exp / ccs / berexp 等 token。派生量，不是放宽断言。
    // 601 → 611（2026-11-28）：FFT 四块（splitfft / mergefft / ldl / ffldl）带入
    // splitfft / mergefft / ldl / ffldl / negacyclic / conjugate 等新 token。派生量。
    // 620 → 624（2026-11-29）：`falcon_reduce` 的 `MODE` 选项文本
    // 「exact (slow, cross-language bit-exact)」「fast (spec §4.4 float k, RNS/NTT)」
    // 与字段名进入词表，多出 exact / slow / bit / fast / spec / float 等 token。
    // 624 → 625（2026-11-29）：`falcon_ntrusolve` 的显示词带入 ntru 一个 token。
    // 派生量，不是放宽断言。
    // 625 → 644（2026-12-02）：索引口径回到「契约键 ∪ 已注册块」（400 块），补回的 26 个
    // `proc_*` 模板与 86 个 Blockly 原生块带入 19 个新 token（模板的执行/返回/消息措辞、
    // 原生块的 list/text/math 系列等）。此前工作区里的 625 是 358 块旧口径的读数。
    expect(blockVocabulary(blockIndex).size).toBe(644);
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
  it('词表派生的文档不留空点：405 篇每一篇都查到 ≥1 个块', () => {
    const linked = docIndex.docs.filter(([path, title]) => docToBlockLink({ path, title }, vocabulary).linked);
    // 383 → 385（2026-11-18）：语料新增《AI 助手》中英两页，两页都能派生出块词。
    // 385 → 386（2026-11-20，C3.20）：新增 64 位整数块参考页，中文页可派生出块词。
    // 386 → 388（2026-11-21，C3.30）：新增 32 位整数块参考页（中英两页）。
    // 388 → 390（2026-11-21，C3.33）：新增 16 位整数块参考页（中英两页）。
    // 390 → 392（2026-11-22）：新增两仓工作区审查报告（中英两页）。
    // 392 → 394（2026-11-26）：词表扩充到 584 后，又有 2 篇文档派生出块词（此前它们的
    // 文内术语一个都撞不上块词表）。文档总数未变，变的是可链接页数。
    // 394 → 414（2026-11-26）：词表 584 → 587 后又有 20 篇文档派生出块词。本轮新增的
    // `docs/standards/falcon-v1.2/` 20 页正是这批——它们写的是 SamplerZ 的 µ/σ′/randombytes，
    // 与「词表里出现 samplerz 等三个词」同一原因，不是判据放宽。
    // 414 → 405（2026-12-02）：两项派生量同时变了，判据（`docToBlockLink` 的交集规则）未动。
    // 一是语料：docs 归位后当前索引 451 篇，11-26 的 414 是当时语料上的读数；
    // 二是词表：块层下沉退役了 11 个降格身份、又新增了原子块，词表 587 → 644。
    // 可链接页数因此不能按「词表变大就该变多」推算，只能按当前语料与索引重测。
    expect(linked.length).toBe(405);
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
  it('358 个块里 331 个能查到 ≥1 篇文档；没命中的 27 个是共享数学原语、原生块或缺页面的块', () => {
    // 21 → 20（2026-11-25，§177）：`data_value` 的派生查询词由 `"0"` 变为
    // `"数字/表达式 输入 0"`，经 expression 命中 docs/demos/hash.md 等 3 篇，故移出漏配集合。
    // 20 → 27（2026-11-26）：索引收进契约外的块（26 个 proc_* 模板 + 75 个 Blockly 原生块）。
    // 新增的 7 条漏配全部是原生块（controls_if_if / lists_isEmpty / logic_negate / logic_null /
    // math_number / math_trig / text_isEmpty）——它们在 docs/ 里本就没有对应页面，属预期。
    // 26 个 proc_* 模板零漏配：它们的标签带着算法名，都能落到自己的标准页。
    const missing: string[] = [];
    for (const block of blockIndex.blocks) {
      const query = blockToDocQuery(block);
      if (!searchDocs(docIndex, query, { limit: 3 }).length) missing.push(block.blockType);
    }
    expect(missing.length).toBe(27);
    // 模板块必须全部查得到文档：它们是从官方向量 Demo 提取的，落不到文档才是问题。
    expect(missing.filter((type) => type.startsWith('proc_'))).toEqual([]);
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
