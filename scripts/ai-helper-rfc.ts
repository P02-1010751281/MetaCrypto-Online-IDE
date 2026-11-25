/**
 * RFC 纯文本的切段规则（构建期索引器与单测共用的单一实现）。
 *
 * 为什么单独成文件：`ai-helper-docindex.ts` 末尾有顶层命令分派，测试直接 import
 * 那个文件会用测试进程的 argv 跑一遍 dispatch。把纯函数抽出来，索引器与单测
 * 引用同一份规则，不会出现「测的是一份拷贝、跑的是另一份」。
 *
 * 口径只覆盖 RFC 这类纯文本：编号章节（`1.` / `2.3.` / `Appendix A.`）切段，
 * 目录行与每页页眉页脚剔除。Markdown 走 `splitSections`，两者不混用。
 */

/** RFC 目录行：`   1. Introduction .....3` / `   5.  The X25519 ... . . .  7`。 */
const RFC_TOC_LINE = /\.\s*(\.\s*)+\d*\s*$/;
/** RFC 章节标题：行首编号 + 1 到 4 个空格 + 大写开头（正文里左对齐，目录里是缩进+点线）。 */
const RFC_HEADING = /^(\d+(?:\.\d+)*)\.?\s{1,4}([A-Z][^\n]*)$/;
/** 附录标题：`Appendix A.  Test Vectors`。 */
const RFC_APPENDIX = /^Appendix\s+([A-Z])\.\s{1,4}([^\n]*)$/;
/**
 * RFC 每页的页眉与页脚：`RFC 4648    Base-N Encodings    October 2006` 与
 * `Josefsson    Standards Track    [Page 3]`。它们每页重复十几遍，留着会把
 * 「RFC」「Page」这类词的 df 顶到很高、稀释真正正文句。
 */
const RFC_PAGE_HEADER = /^RFC\s+\d+\s{2,}.+\s{2,}.+\d{4}\s*$/;
const RFC_PAGE_FOOTER =
  /^.+?\s{2,}(Standards Track|Informational|Experimental|Best Current Practice)\s{2,}\[Page\s+\d+\]\s*$/;

/** RFC 头部固有字段：用它认「这是 RFC 原文」，不靠文件名猜。 */
export const RFC_MARKER = /^Request for Comments:/m;

export interface RfcSection {
  /** 段起始行（1 基）。 */
  line: number;
  /** 层级：`2.3.` 为 2，附录为 1。 */
  level: number;
  /** 章节标题；首个编号章节之前的抬头区为空串。 */
  heading: string;
  body: string;
}

/** 判断一份纯文本是不是 RFC 原文（头部含 `Request for Comments:`）。 */
export function isRfcText(text: string): boolean {
  return RFC_MARKER.test(text.slice(0, 4000));
}

/**
 * 按 RFC 的编号章节切段。
 *
 * 不复用 Markdown 的 `splitSections`：RFC 没有 `#` 标题，整篇会被切成一段几万字的
 * 巨块，检索精度与答案抽取都会废掉。
 */
export function splitRfcSections(text: string): RfcSection[] {
  const lines = text
    .split(/\r?\n/)
    // 页眉页脚与外层目录点线行一并剔除：前者每页重复、后者是 `1. Introduction ....3`
    // 这种纯导航文本。留着它们不只是多几个段，而是把 `RFC`/`Page`/`Introduction`
    // 这些词的 df 抬高，稀释真正正文句的打分。
    .filter(
      (line) =>
        !RFC_PAGE_HEADER.test(line) && !RFC_PAGE_FOOTER.test(line) && !RFC_TOC_LINE.test(line),
    );

  const headings: Array<{ index: number; level: number; heading: string }> = [];
  lines.forEach((line, index) => {
    if (RFC_TOC_LINE.test(line)) return;
    const numbered = RFC_HEADING.exec(line);
    if (numbered) {
      const label = numbered[1] ?? '';
      headings.push({
        index,
        level: label.split('.').length,
        heading: `${label}. ${(numbered[2] ?? '').trim()}`,
      });
      return;
    }
    const appendix = RFC_APPENDIX.exec(line);
    if (appendix) {
      headings.push({
        index,
        level: 1,
        heading: `Appendix ${appendix[1] ?? ''}. ${(appendix[2] ?? '').trim()}`,
      });
    }
  });

  const sections: RfcSection[] = [];
  const first = headings[0]?.index ?? lines.length;
  sections.push({ line: 1, level: 0, heading: '', body: lines.slice(0, first).join('\n') });
  headings.forEach((heading, position) => {
    const end = headings[position + 1]?.index ?? lines.length;
    sections.push({
      line: heading.index + 1,
      level: heading.level,
      heading: heading.heading,
      body: lines.slice(heading.index + 1, end).join('\n'),
    });
  });
  return sections;
}

/**
 * RFC 文档标题：抬头区里最靠前的一行「居中标题」。
 * RFC 没有 Markdown 那种 `# 标题`，取不到就返回 null，由调用方退回文件名。
 */
export function rfcTitle(text: string): string | null {
  const head = text.split(/\r?\n/).slice(0, 40);
  for (const line of head) {
    const match = /^\s{5,}([A-Z][^\n]{8,})$/.exec(line);
    if (match) return (match[1] ?? '').trim();
  }
  return null;
}
