/**
 * 文档检索索引的加载与合并（三份构建期产物，按需动态加载）。
 *
 * 为什么抽出来：三份索引（Markdown 3.9 MB / PDF 3.4 MB / RFC 0.3 MB）的加载、
 * 缓存与降级语义是一件事，与面板的渲染、键盘、答案展示无关。留在组件里会让
 * 组件越过 R-FILE-01 的 500 行，也会逼着以后每个调用方复制一遍缓存逻辑。
 *
 * 降级口径（三份各不相同，都是有意为之）：
 * - Markdown：主索引，缺失即报错并返回 null（调用方中止本次检索）；
 * - PDF：可选，缺失时把原因写进状态栏，降级为只查 Markdown；
 * - RFC：可选，缺失只意味着少一类原文，不占用状态栏（它不是故障）。
 */

import { ref } from 'vue';

import { mergeIndexes, parseDocIndex } from '@/services/ai-helper/doc-search';
import type { DocIndex } from '@/services/ai-helper/doc-search';
import { ui } from '@/composables/locale';

export function useDocIndexes() {
  let markdownIndex: DocIndex | null = null;
  let pdfIndex: DocIndex | null = null;
  let txtIndex: DocIndex | null = null;
  /** 合并后的索引缓存：mergeIndexes 要遍历 7 MB postings，不能每次按键都重算。 */
  let mergedIndex: DocIndex | null = null;

  /** 供面板显示的状态文案（PDF 索引缺失等）。 */
  const status = ref('');
  /** PDF 索引缺失是可选降级：用标志位而不是比对提示文案前缀（文案已本地化）。 */
  const pdfUnavailable = ref(false);

  async function loadMarkdown(): Promise<DocIndex | null> {
    if (markdownIndex) return markdownIndex;
    try {
      const module = (await import('@/services/ai-helper/doc-index.json?raw')) as { default: string };
      markdownIndex = parseDocIndex(module.default);
      return markdownIndex;
    } catch (error) {
      status.value = `${ui('docSearchIndexError')}${(error as Error).message}`;
      return null;
    }
  }

  async function loadPdf(): Promise<DocIndex | null> {
    if (pdfIndex) return pdfIndex;
    try {
      const module = (await import('@/services/ai-helper/doc-index-pdf.json?raw')) as { default: string };
      pdfIndex = parseDocIndex(module.default);
      return pdfIndex;
    } catch {
      // PDF 索引是可选的：缺失时降级为只查 Markdown，并把原因写进状态栏，不静默。
      pdfUnavailable.value = true;
      status.value = ui('docSearchPdfIndexMissing');
      return null;
    }
  }

  async function loadTxt(): Promise<DocIndex | null> {
    if (txtIndex) return txtIndex;
    try {
      const module = (await import('@/services/ai-helper/doc-index-txt.json?raw')) as { default: string };
      txtIndex = parseDocIndex(module.default);
      return txtIndex;
    } catch {
      // RFC 索引也缺失时只是少一类原文，其余检索照旧，不把状态栏占用成错误。
      return null;
    }
  }

  /**
   * 取检索用的索引：`withOriginals` 为真时把 PDF 与 RFC 原文一并合并。
   * 合并结果缓存到下一次调用——原文索引是静态产物，重建索引才会变。
   */
  async function resolve(withOriginals: boolean): Promise<DocIndex | null> {
    const markdown = await loadMarkdown();
    if (!markdown) return null;
    if (!withOriginals) return markdown;
    if (!mergedIndex) {
      const [pdf, txt] = await Promise.all([loadPdf(), loadTxt()]);
      mergedIndex = mergeIndexes(markdown, ...[pdf, txt].filter((item): item is DocIndex => item !== null));
    }
    return mergedIndex;
  }

  return { status, pdfUnavailable, resolve };
}
