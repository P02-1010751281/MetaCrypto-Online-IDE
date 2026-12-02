/**
 * 签核指纹（纯函数，零运行时 import）。
 *
 * 单独成文件的两个理由：
 *   1. `scripts/p4-signoff-review.mjs` 要用 Node 直接 import `.ts` 做「签核包里的指纹 ==
 *      面板真函数算出的指纹」对照；`signoff.ts` 带着 `@/constants` 别名，Node 解析不了，
 *      此前那条对照只能挂 skipped。这里没有任何 import（类型在运行时被剥离），可以直接加载。
 *   2. 指纹算法是 A 线证据链的锚点，独立成文件后可以逐行与签核包里的同算法副本对照。
 */
import type { PilotProjectSummary } from './pilotProjects';
import type { ClauseVerdict, VerdictsIndex } from './verdicts';

/**
 * 条款指纹：把「这条判据看起来是什么、绑的是哪份原文与哪个能跑的工程」压成可比较的串。
 *
 * 只比条数不够——把一句缺口改写、把一步的块换掉，条数不变但判据已经不同了。所以正文
 * 全部参与：步骤（id/可见性/文本/块）、缺口文本、口径边界、锚点行区间。
 *
 * 锚点行区间还不够（2026-12-01 补）：**同一行区间里的原文被改写时行号不变**，只绑行区间
 * 会让签核在原文换掉之后仍显示有效。所以锚点的 `slice_sha256`（切片正文的摘要，构建期
 * 由 `build-verdicts-index.mjs` 算）一并进指纹。
 *
 * 试点工程同理：判据说「能用这些块搭」，工程说「搭出来跑通了官方向量」，`verdicts.ts`
 * 已明确两者不能互相顶替。因此 `pilot` 的制品 sha256、源工程 sha256、向量读数 sha256
 * 与 `pass` 全部进指纹；没有登记试点/读数时写 `no-pilot` / `no-vectors`——「没测」与
 * 「测过且通过」必须算出不同的指纹，不能静默等同。
 *
 * 用 FNV-1a 而不是加密散列：用途是发现漂移、便于排查，不是防篡改。
 */
export function clauseFingerprint(clause: ClauseVerdict, pilot: PilotProjectSummary | null = null): string {
  const canonical = [
    clause.clauseId,
    clause.tier,
    clause.tierReason ?? '',
    clause.steps.map((step) => `${step.id}:${step.visibility}:${step.text}:${step.blocks.join(',')}`).join(';'),
    (clause.gaps ?? []).join(';'),
    (clause.claimBoundaries ?? []).join(';'),
    clause.anchors
      .map(
        (anchor) =>
          `${anchor.section}@${anchor.click.line_start}-${anchor.click.line_end ?? anchor.click.line_start}#${anchor.slice_sha256 ?? ''}`,
      )
      .join(';'),
    pilot
      ? `${pilot.sha256}|${pilot.source.sha256}|${
          pilot.vectors
            ? `${pilot.vectors.sha256}:${pilot.vectors.pass}:${pilot.vectors.name}`
            : 'no-vectors'
        }`
      : 'no-pilot',
  ].join('|');
  return [
    clause.clauseId,
    clause.tier,
    String(clause.steps.length),
    String(clause.gaps?.length ?? 0),
    String(clause.anchors.length),
    fnv1a(canonical),
  ].join('|');
}

/** FNV-1a 32 位：同步、确定、跨环境一致；不用于安全用途。 */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** 索引指纹：各源文件 sha256 的有序集合。重生成后源文件变了，这里就变。 */
export function indexFingerprint(index: VerdictsIndex): string {
  return index.generatedFrom
    .map((source) => `${source.path}:${source.sha256}`)
    .sort()
    .join(',');
}

