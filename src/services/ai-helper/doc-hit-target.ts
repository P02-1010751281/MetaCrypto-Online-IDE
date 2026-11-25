/**
 * 检索结果 → 目标界面的**决策层**（纯函数，不碰 window/router，便于单测）。
 *
 * 两类命中走两条路：
 * - Markdown：`#/docs?doc=…&line=…` 深链，DocsView 会渲染并按行定位。
 * - 未随应用分发的原文（PDF / RFC `.txt`）：文档页只收 `.md`，跳过去只有空白页，
 *   所以只交回「路径 + 位置」让宿主提示/复制。PDF 用页码（`#page=N`），
 *   `.txt` 用行号（`:N`）——RFC 是纯文本，行号就是它自己的定位单位。
 */
import type { DocHit } from './doc-search';

export type DocHitPlan =
  | { kind: 'navigate'; href: string }
  | { kind: 'reference'; reference: string };

/**
 * Markdown 深链：`#/docs?doc=…&line=…`（DocsView 会打开文档并按行定位）。
 *
 * 检索命中与 A 线条款锚点都从同一个地方拼 query：两处各写一遍迟早漂移，
 * 而「点回原文」正是这条链唯一可核的部分。
 */
export function planDocLine(path: string, line: number, basePath: string): DocHitPlan {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return {
    kind: 'navigate',
    href: `${basePath}#/docs?doc=${encodeURIComponent(normalized)}&line=${line}`,
  };
}

/**
 * @param hit 检索命中
 * @param basePath 当前页面路径（深链要拼在 pathname 后面，避免带进旧 hash）
 */
export function planDocHit(hit: DocHit, basePath: string): DocHitPlan {
  const path = hit.path.startsWith('/') ? hit.path : `/${hit.path}`;
  if (hit.kind === 'pdf') {
    // 页码措辞与提示文案由宿主按当前界面语言拼，决策层只管「位置在哪」。
    // `#page=N` 是 PDF 阅读器通用的页码锚点；用 `:N` 会和 Markdown 的行号混淆。
    return { kind: 'reference', reference: `${path}#page=${hit.line}` };
  }
  if (hit.kind === 'txt') {
    // RFC 纯文本没有分页锚点，行号就是它自己的定位单位，与 Markdown 用同一套 `:N` 写法。
    return { kind: 'reference', reference: `${path}:${hit.line}` };
  }
  return planDocLine(path, hit.line, basePath);
}
