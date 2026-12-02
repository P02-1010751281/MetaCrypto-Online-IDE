/**
 * 缺席判定（`searchWithAbsence`）的固定样本集。
 *
 * 数据在 `experiments/ai-helper-2026-11-14/out/absence-cases.json`（schemaVersion 2）。
 * 这份文件此前**没有任何消费者**（RESULTS §211.8），改判据时靠人记得重跑；本测试把它接回门禁。
 *
 * 判据分派（按数据里的 `why`）：
 *   positives（`carrier: []`）        → 必须报缺席，且 `missingFunctions` 覆盖声明的 `missing` 词；
 *   negatives `why: 'satisfied'`      → 不报缺席，且 `carrier` 非空、每条 carrier 在索引里（「是谁接住的」）；
 *   negatives `why: 'no-function-term'` / `'no-named-algorithm'` → 不报缺席，但不宣称是判据判对的
 *                                       —— 它们记录的是「判据根本不会进入」，断言只钉这一层。
 *
 * 纪律：**期望值不跟着实现改**。哪条样本与现判据不符，先改判据或先在 RESULTS 写清为什么改期望。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { ALGO_MARKERS, FUNCTION_TERMS } from '@/services/ai-helper/absence-terms';
import { searchWithAbsence, type BlockIndex } from '@/services/ai-helper/block-search';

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
      // 这里只钉「satisfied 分支必须指名承运块、且指名的块真实存在」，排名归 eval 集管。
      expect(item.carrier.length, 'satisfied 必须声明 carrier').toBeGreaterThan(0);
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