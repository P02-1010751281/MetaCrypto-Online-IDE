/**
 * D 线答案层的数据契约（`doc-answer.ts` 的公开类型）。
 *
 * 抽出来的理由：R-FILE-01（单文件 ≤500 行）——`doc-answer.ts` 加上拒答原因后已越线；
 * 这些类型被界面（AnswerCard / DocSearchPanel）、composable 与评测脚本共用，抽到独立
 * 文件后仍然从 `doc-answer` 原样再导出，调用方不用改 import。
 */

export interface AnswerSentence {
  /** 原文句子（已去 Markdown 标记；不改写、不改写序）。 */
  text: string;
  /** 1 基行号：该句在源文件里的起始行。 */
  line: number;
}

export interface AnswerEvidence {
  path: string;
  title: string;
  heading: string;
  kind: 'md' | 'pdf' | 'txt';
  /** 段落起始行（PDF 为页码）。 */
  sectionLine: number;
}

export interface AnswerDraft {
  sentences: AnswerSentence[];
  evidence: AnswerEvidence;
  /** 问题词在选中句子里出现的比例（0–1）。 */
  coverage: number;
  /** 没被任何选中句子覆盖到的问题词（解释「为什么答得浅」）。 */
  missing: string[];
  /** PDF 命中没有正文可切句，只能给页摘录——界面必须标明这是摘录。 */
  excerptOnly: boolean;
}

/**
 * 拒答原因：把「没答上来」拆成可操作的四类。
 *
 * 为什么需要它：界面原先只有一句「没有找到能直接回答这句的依据」，四种完全不同的情况
 * 长得一样——语料里根本没有这个话题、点名的实体不在任何候选段、句式不符合问法、候选
 * 段落太浅。三者的成因在 `answerHits` 里本来就算出来了（`anchorPhrases` /
 * `HARD_PATTERNS` / 覆盖度闸门），只是没往上传，导致用户无法判断「换个问法」有没有用。
 */
export type AnswerRefusal =
  /** 检索候选为空或全部读不出正文：语料里没有相关段落，换问法也没用。 */
  | 'no-candidates'
  /** 问句点名了实体（稀有拉丁标识符 / 希腊字母），但没有任何候选段落在讲它。 */
  | 'named-missed'
  /** 问的是序列/步骤类句式，选中的候选里没有对应句式（有词无句）。 */
  | 'pattern-missed'
  /** 有候选但覆盖度都没过闸门：问题词在被选句子里出现得太少。 */
  | 'low-coverage';

export interface AnswerResult {
  /** 最佳答案；`null` 表示证据不足（此时看 `refusal`、`others` 与 `missing`）。 */
  best: AnswerDraft | null;
  /** 其它候选段落（按覆盖度降序），供「更多依据」。 */
  others: AnswerDraft[];
  /** 参与评分的问题词。 */
  terms: string[];
  /** 证据不足时缺的词（取最佳候选的缺失集合）。 */
  missing: string[];
  /** 拒答原因；`best` 非空时恒为 `null`。 */
  refusal: AnswerRefusal | null;
}

/** 词统计：答案层要用 IDF 加权与「点名标识符」判定，不能按字面覆盖度平权。 */
export interface TermStats {
  /** 逆文档频率（越大越具体）。 */
  idf: (term: string) => number;
  /** 文档频率（出现该词的段落数）。 */
  df: (term: string) => number;
}
