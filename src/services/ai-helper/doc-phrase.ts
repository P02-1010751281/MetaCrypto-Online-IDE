/**
 * 4 字 CJK 短语同现加成：查询里的连续中文片段（如「拒绝采样」）常是一个复合术语，但
 * 切词只保留二元组、其中跨界二元组还可能被判为噪音而丢弃。这里按「该 4 字片段的所有
 * 相邻二元组都在同一段出现」判定整词命中，对命中的段落**每段加一次**固定分。
 *
 * 与 `doc-search.ts` 同属文档检索领域；抽成独立文件是为守住单文件 500 行上限（R-FILE-01）。
 */
export function applyPhraseCooccurrenceBonus(
  text: string,
  post: Record<string, number[]>,
  scores: Float64Array,
  weight: number,
): void {
  const runs = text.match(/[\u4e00-\u9fff]{2,}/g) ?? [];
  const seen = new Set<string>();
  const bonus = new Set<number>();
  for (const run of runs) {
    for (let k = 0; k + 4 <= run.length; k += 1) {
      const phrase = run.slice(k, k + 4);
      if (seen.has(phrase)) continue;
      seen.add(phrase);
      const grams = [phrase.slice(0, 2), phrase.slice(1, 3), phrase.slice(2, 4)];
      let common: Set<number> | null = null;
      for (const g of grams) {
        const postings = post[g];
        if (!postings) {
          common = null;
          break;
        }
        const hit = new Set<number>();
        for (let c = 0; c < postings.length; c += 2) hit.add(postings[c]);
        if (common === null) {
          common = hit;
        } else {
          const next = new Set<number>();
          for (const x of common) if (hit.has(x)) next.add(x);
          common = next;
        }
        if (common.size === 0) break;
      }
      if (common) for (const section of common) bonus.add(section);
    }
  }
  for (const section of bonus) if (scores[section] > 0) scores[section] += weight;
}
