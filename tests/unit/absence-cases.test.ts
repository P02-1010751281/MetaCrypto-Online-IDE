/**
 * 缺席判定（`searchWithAbsence`）的固定样本集。
 *
 * 数据在 `experiments/ai-helper-2026-11-14/out/absence-cases.json`（schemaVersion 2）。
 * 这份文件此前**没有任何消费者**（RESULTS §211.8），改判据时靠人记得重跑；本测试把它接回门禁。
 *
 * 判据分派（按数据里的 `why`）：
 *   positives（`carrier: []`）        → 必须报缺席，且 `missingFunctions` 覆盖声明的 `missing` 词；
 *   negatives `why: 'satisfied'`      → 不报缺席，且 `carrier` 真把查询的功能维度接住：每条 carrier
 *                                       落在点名算法的担保范围里（按查询写法收窄），被点名的功能词逐个都有 carrier 接住
 *                                       （2026-12-02 起，此前只查「块在索引里」）；
 *   negatives `why: 'no-function-term'` / `'no-named-algorithm'` → 不报缺席，但不宣称是判据判对的
 *                                       —— 它们记录的是「判据根本不会进入」，断言只钉这一层。
 *
 * 纪律：**期望值不跟着实现改**。哪条样本与现判据不符，先改判据或先在 RESULTS 写清为什么改期望。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { ALGO_MARKERS, FUNCTION_TERMS } from '@/services/ai-helper/absence-terms';
import { absenceCorpus, searchWithAbsence, type BlockIndex } from '@/services/ai-helper/block-search';

const ROOT = resolve(__dirname, '../..');
const casesPath = resolve(ROOT, 'experiments/ai-helper-2026-11-14/out/absence-cases.json');
const index = JSON.parse(
  readFileSync(resolve(ROOT, 'src/services/ai-helper/block-index.json'), 'utf8'),
) as BlockIndex;

interface PositiveCase {
  text: string;
  missing: string[];
  carrier: string[];
}
interface NegativeCase {
  text: string;
  why: 'satisfied' | 'no-function-term' | 'no-named-algorithm';
  carrier: string[];
  note?: string;
}
interface CaseFile {
  schemaVersion: number;
  description: string;
  positives: PositiveCase[];
  negatives: NegativeCase[];
}

const cases = JSON.parse(readFileSync(casesPath, 'utf8')) as CaseFile;

/** 查询里是否出现某个算法名写法（判定缺席的第一道门：先点名算法）。 */
const namesAlgorithm = (text: string): boolean => {
  const lower = text.toLowerCase();
  return ALGO_MARKERS.some(([, markers]) => markers.some((marker) => lower.includes(marker)));
};

/** 查询里是否出现某个功能维度词（第二道门：算法名下的功能没被接住）。 */
const namesFunctionTerm = (text: string): boolean => {
  const lower = text.toLowerCase();
  return FUNCTION_TERMS.some(
    (term) => lower.includes(term.zh.toLowerCase()) || term.syn.some((syn) => lower.includes(syn.toLowerCase())),
  );
};

/**
 * 语料与词表的唯一来源：判据自己用的 `absenceCorpus`、`ALGO_MARKERS`、`FUNCTION_TERMS`。
 *
 * 测试不另造一份文本归一（自造一份相近实现，判据改归一它不会红，「接住了」就成了断言自己）。
 * 但归属判定仍要在测试侧按判据的收窄规则重算一遍——**它测不出判据本身的错**，
 * 能测出的是数据里的说法是否成立；判据行为另由 positives（必须报缺席）与 negatives 的
 * 「不报缺席」两支钉住。这条边界写在这里，避免把本文件当判据的证明。
 */
const corpusOf = new Map(index.blocks.map((block) => [block.blockType, absenceCorpus(block)] as const));

/** 查询点名的功能维度词（与判据同一取法：小写文本按 `syn` 匹配）。 */
const wantedTerms = (text: string) => {
  const lower = text.toLowerCase();
  return FUNCTION_TERMS.filter(({ syn }) => syn.some((term) => lower.includes(term)));
};

/** 查询点名的算法（判据第一道门）。 */
const namedAlgorithms = (text: string) => {
  const lower = text.toLowerCase();
  return ALGO_MARKERS.filter(([, markers]) => markers.some((marker) => lower.includes(marker)));
};

/**
 * 某个块是否在该算法的「担保范围」里——**同一族内还要按查询写法收窄**。
 *
 * 判据只让认「查询里出现的那个写法」的块来担保：`SHA-256 填充` 不能被 `hash_sha512_pad`
 * 担保（分组宽度不同）。查询写法自己在索引里零块时才退回整族（`Kyber 的 NTT` 是这种，
 * `pq_ntt` 只写 ML-KEM）。不收窄这一层，把 `hash_sha512_pad` 写成 `SHA-256 填充` 的
 * carrier 也能绿——这正是 2026-12-02 审查提的假绿途径。
 */
const ownsCarrier = (blockType: string, markers: readonly string[], text: string): boolean => {
  const lower = text.toLowerCase();
  const queryMarkers = markers.filter((marker) => lower.includes(marker));
  const family = [...corpusOf]
    .filter(([, corpus]) => markers.some((marker) => corpus.includes(marker)))
    .map(([type]) => type);
  const precise = family.filter((type) => queryMarkers.some((marker) => (corpusOf.get(type) ?? '').includes(marker)));
  return (precise.length ? precise : family).includes(blockType);
};

/** 某个块是否接住某功能维度词。 */
const catchesTerm = (blockType: string, syn: readonly string[]): boolean =>
  syn.some((term) => (corpusOf.get(blockType) ?? '').includes(term));

describe('缺席样本集：形状与新鲜度', () => {
  it('schemaVersion 2，positives 与 negatives 都非空', () => {
    expect(cases.schemaVersion).toBe(2);
    expect(cases.positives.length).toBeGreaterThan(0);
    expect(cases.negatives.length).toBeGreaterThan(0);
  });

  it('每条样本的声明词与 carrier 都能落到当前索引', () => {
    const indexed = new Set(index.blocks.map((block) => block.blockType));
    for (const item of [...cases.positives, ...cases.negatives]) {
      for (const carrier of item.carrier) {
        expect(indexed.has(carrier), `${item.text} 的 carrier ${carrier}`).toBe(true);
      }
    }
  });
});

describe('positives：库里的确没有承载块', () => {
  for (const item of cases.positives) {
    it(`「${item.text}」报缺席，missingFunctions 覆盖 ${item.missing.join('/')}`, () => {
      const { absence } = searchWithAbsence(index, {
        inTypes: [],
        outTypes: [],
        text: item.text,
        limit: 5,
      });
      expect(absence, '应当报缺席').toBeDefined();
      // 两条正例都是「点名了算法、但功能维度没有承载块」，属于 `function-missing`；
      // `no-hit` 是另一种形态（点名了算法却一条都没命中），不该混进来。
      expect(absence?.reason).toBe('function-missing');
      // 判据的 witness 记索引块数：块数变了，这条结论就要重核。
      expect(absence?.witness.indexBlockTypes).toBe(index.stats.blockTypes);
      for (const word of item.missing) {
        expect(absence?.missingFunctions.join(' '), `缺 ${word}`).toContain(word);
      }
    });
  }
});

describe('negatives：判据不该报缺席', () => {
  const satisfied = cases.negatives.filter((item) => item.why === 'satisfied');
  const notEngaged = cases.negatives.filter((item) => item.why !== 'satisfied');

  for (const item of satisfied) {
    it(`「${item.text}」点名了算法，不报缺席，且声明了 carrier ${item.carrier.join(' / ')}`, () => {
      // `satisfied` 的前提是「点名了算法」——不点名的查询判据根本不会进入，
      // 若样本写错这一条，说明它放错了分支。
      expect(namesAlgorithm(item.text), '应点名算法').toBe(true);
      const result = searchWithAbsence(index, {
        inTypes: [],
        outTypes: [],
        text: item.text,
        limit: 5,
      });
      expect(result.absence, '不应报缺席').toBeUndefined();
      // `carrier` 记录的是「判据被谁接住」，不是检索排名断言——实测 `Falcon 采样` 的
      // `gauss_pmf` 排在前五之外，但它确实是 Falcon 名下接住「采样」的那个块。
      // 排名归 eval 集管；这里钉的是**这条说法本身成立**：
      //   1. 每条 carrier 都落在点名算法的担保范围里（按查询写法收窄，不是随便一个有名字的块）；
      //   2. 被点名的功能词逐个都有 carrier 接住（判据逐词判，漏一个就会被报缺席）。
      // 现样本每条只点名一个功能词，所以「2」等价于「至少一条 carrier 接住它」；
      // 将来出现多词样本时，这一支才有独立意义（那时 `carrier` 要按词分工）。
      // 2026-12-02 之前只查「块在索引里」，于是把「答案块」写成 carrier 也能绿：
      // 「AES-CTR 计数器模式加密」声明的 `proc_mode_ctr` 在语料里既不含 `aes` 也不含
      // `加密`——真正接住这一维的是 AES 族里带 encrypt 的块，该条已按实测改正。
      expect(item.carrier.length, 'satisfied 必须声明 carrier').toBeGreaterThan(0);
      const wanted = wantedTerms(item.text);
      const algos = namedAlgorithms(item.text);
      expect(wanted.length, 'satisfied 样本应点名功能维度词，否则判据根本不会进入这一支').toBeGreaterThan(0);
      expect(algos.length, 'satisfied 样本应点名算法，否则判据根本不会进入这一支').toBeGreaterThan(0);
      for (const carrier of item.carrier) {
        expect(
          algos.some(([, markers]) => ownsCarrier(carrier, markers, item.text)),
          `${carrier} 不在点名算法的担保范围里（按查询写法收窄后）`,
        ).toBe(true);
      }
      for (const term of wanted) {
        expect(
          item.carrier.some((carrier) => catchesTerm(carrier, term.syn)),
          `没有 carrier 接住「${term.zh}」`,
        ).toBe(true);
      }
    });
  }

  for (const item of notEngaged) {
    it(`「${item.text}」不报缺席（why=${item.why}：判据不会进入）`, () => {
      if (item.why === 'no-named-algorithm') {
        // 第一道门就没过：题面没有可识别的算法名。
        expect(namesAlgorithm(item.text), '不应点名算法').toBe(false);
      } else {
        // 第二道门没过：算法名在，但功能词刻意没登记（登记后会被误报成缺席）。
        expect(namesAlgorithm(item.text), '应当点名算法').toBe(true);
        expect(namesFunctionTerm(item.text), '功能词不应登记').toBe(false);
      }
      const result = searchWithAbsence(index, {
        inTypes: [],
        outTypes: [],
        text: item.text,
        limit: 5,
      });
      expect(result.absence, '不应报缺席').toBeUndefined();
      // 这两支记录的是「判据根本不会进入」，不该声称「有人接住」。
      expect(item.carrier, `${item.why} 不应声明 carrier`).toEqual([]);
    });
  }
});