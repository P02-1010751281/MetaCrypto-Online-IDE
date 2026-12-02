/**
 * 检索打分的 df 台阶（稀有度分档）。
 *
 * 抽成独立文件有两个理由：`doc-search.ts` 已贴着 R-FILE-01 的 500 行上限；台阶的
 * 归一化口径要能单测（451 篇等于原值、翻倍时同比放大），不必拉起整条检索链。
 *
 * 语义：df 是「多少段落提到这个词」，但台阶只关心**相对稀有度**，所以按语料**篇数**
 * 归一——篇数与段数同向增长，用哪个做分母比例等价。
 */

/** 稀有词（提问的主语）的 df 上限：命中段必须包含它，否则不算这一段在讲这件事。 */
export const ANCHOR_DF = 20;
/** 锚点加成的第二档 df 上限：20 与 60 两档（RESULTS §25 实测），过了这一档不再给锚点加成。 */
export const ANCHOR_STRONG_DF = 60;
/** 认定「用户已点名具体对象」的拉丁词 df 上限。 */
export const NAMED_DF = 150;
/** 扩展词允许的最大 df：再常见就没有区分度。 */
export const EXPANSION_DF_MAX = 400;
/**
 * 主题归属只认「只写进少数文档路径」的拉丁标识符：`sm3` 在正文里出现上千次，
 * 但它只落在十来个文档的路径上——路径命中才是「这篇讲的就是它」，正文词频不是。
 */
export const TOPIC_DOC_SPAN = 40;

/**
 * df 台阶按语料规模归一化（2026-12-01，RESULTS §209）。
 *
 * 上面五个值原本都是**绝对篇数**，钉在 2026-11 的 451 篇语料上。绝对篇数会随语料增长
 * 失去含义：语料翻倍后「20 篇提到」仍被当作稀有，台阶其实是悄悄变严了；语料缩一半又
 * 变松。这里把它们写成「占语料篇数的比例」，每次检索按当前篇数取整。
 *
 * 关键约束：451 篇时逐项复算等于原值（20 / 60 / 150 / 400 / 40），所以七套集的读数
 * 不变（`out/docsearch-ranks.json` 逐题名次一致可证）；语料长大时台阶跟着长。
 */
export const DF_REFERENCE_FILES = 451;

export function dfTiers(docs: number): {
  anchor: number;
  strong: number;
  named: number;
  expansion: number;
  topicSpan: number;
} {
  const at = (value: number): number =>
    Math.max(1, Math.round((value / DF_REFERENCE_FILES) * Math.max(docs, 1)));
  return {
    anchor: at(ANCHOR_DF),
    strong: at(ANCHOR_STRONG_DF),
    named: at(NAMED_DF),
    expansion: at(EXPANSION_DF_MAX),
    topicSpan: at(TOPIC_DOC_SPAN),
  };
}