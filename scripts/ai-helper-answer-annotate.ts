/**
 * D 线「句子级标注」的取证与导出：把每题的答案卡连同**源文档上下文**导出成一份可人工裁定的
 * 材料（`experiments/ai-helper-2026-11-14/answer-annotation.md`）。
 *
 * 为什么要有这条命令：`RESULTS` §172.9 的重新开工判据 R1 要求「句子级人工标注集就绪
 * （≥50 题，标出首句是否回答了提问）」。此前所有「选句质量」判断都是人工抽读，没有留下
 * 可复算的题目清单——抽读过的题、看过的上下文、当时的裁定全在会话里，换会话就没了。
 *
 * 裁定为什么必须带上下文：只看「首句原文」判不了「它有没有回答提问」。例如
 * 「本加密算法由 32 次迭代运算和 1 次反序变换 R 组成」对「SM4 的密钥扩展怎么算」是错的，
 * 但错在哪只有看到该页另有「密钥扩展使用不同的线性变换」一句才说得清；而
 * 「不提供独立的消息认证」对「XTS 尾块怎么处理」到底是免责声明还是领域事实，
 * 也只有看同段后续句（ciphertext stealing）才能定。
 *
 * 用法：
 *   npx tsx scripts/ai-helper-answer-annotate.ts                 # 导出全部正例题（七套集）
 *   npx tsx scripts/ai-helper-answer-annotate.ts --limit 60      # 只导前 60 题
 *   npx tsx scripts/ai-helper-answer-annotate.ts --context 12    # 每题带上文/下文各 12 行
 *
 * 输出只是**待裁定材料**：本脚本不写任何 `verdict` 字段，裁定由人在 md 里填
 * （`answered` / `partial` / `off-topic` / `meta`），再由 `--score` 汇总。
 *
 *   npx tsx scripts/ai-helper-answer-annotate.ts --score
 *     # 读回同一份 md，统计各裁定档的条数与「首句可用率」。
 *     # 注意：md 是**待裁定材料**，导出的原样不含裁定，所以直接 --score 会得「未裁定 108」。
 *     # 已裁定结果在 `answer-annotation-verdicts.json`（RESULTS §173）；要复核读数请读该 JSON。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { answerHits, indexTermStats } from '../src/services/ai-helper/doc-answer';
import { parseDocIndex, searchDocs } from '../src/services/ai-helper/doc-search';

interface Case {
  q: string;
  expect: string[];
}

interface VerdictCount {
  answered: number;
  partial: number;
  'off-topic': number;
  meta: number;
  unmarked: number;
}

const ROOT = process.cwd();
const EXPERIMENT = resolve(ROOT, 'experiments/ai-helper-2026-11-14');
const OUT = resolve(EXPERIMENT, 'answer-annotation.md');
const SETS = [
  'docsearch-eval.json',
  'docsearch-holdout.json',
  'docsearch-holdout2.json',
  'docsearch-holdout3.json',
  'docsearch-holdout4.json',
  'docsearch-holdout5.json',
  'docsearch-holdout6.json',
];

const index = parseDocIndex(readFileSync(resolve(ROOT, 'src/services/ai-helper/doc-index.json'), 'utf8'));
const stats = indexTermStats(index);

const loadText = async (path: string): Promise<string | null> => {
  try {
    return readFileSync(resolve(ROOT, path.replace(/^\/+/, '')), 'utf8');
  } catch {
    return null;
  }
};

function argOf(name: string): string | undefined {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : undefined;
}

/** 该行往上最近的分级标题：判断「这句属于原文哪一节」比纯行号窗口更省事。 */
function nearestHeading(lines: string[], line: number): string {
  for (let i = Math.min(line - 1, lines.length - 1); i >= 0; i -= 1) {
    const text = (lines[i] ?? '').trim();
    if (/^#{1,6}\s/.test(text)) return `L${i + 1} ${text}`;
  }
  return '(该行以上没有标题)';
}

/** 取答案句所在行附近的原文，供人判「这句在整段里是什么角色」。 */
function context(lines: string[], line: number, span: number): string[] {
  const from = Math.max(0, line - 1 - span);
  const to = Math.min(lines.length, line - 1 + span + 1);
  const out: string[] = [];
  for (let i = from; i < to; i += 1) {
    out.push(`${String(i + 1).padStart(5, ' ')} | ${lines[i] ?? ''}`);
  }
  return out;
}

async function exportMarkdown(): Promise<void> {
  const limitRaw = argOf('--limit');
  const limit = limitRaw ? Number.parseInt(limitRaw, 10) : Number.POSITIVE_INFINITY;
  const spanRaw = argOf('--context');
  const span = spanRaw ? Number.parseInt(spanRaw, 10) : 6;
  const shardArg = argOf('--shard');
  const outPath = argOf('--out') ? resolve(ROOT, argOf('--out')!) : OUT;

  const sections: string[] = [];
  const rows: Array<{ set: string; q: string; path: string; cover: number; sents: number }> = [];
  let ordinal = 0;
  let positives = 0;
  let rejected = 0;

  for (const file of SETS) {
    const cases = JSON.parse(readFileSync(resolve(EXPERIMENT, file), 'utf8')) as Case[];
    const set = file.replace('docsearch-', '').replace('.json', '');
    for (const testCase of cases) {
      if (!testCase.expect.length) continue; // 负例不在本标注范围（它们判「拒答」，另有测试）
      positives += 1;
      if (rows.length >= limit) break;
      const hits = searchDocs(index, testCase.q, { limit: 60 });
      const answer = await answerHits(testCase.q, hits.slice(0, 6), loadText, { stats });
      ordinal += 1;
      if (!inShard(ordinal, shardArg)) continue;
      const head = `## [${String(ordinal).padStart(3, '0')}] ${testCase.q}`;
      const meta = `- 集：\`${set}\` | 期望：\`${testCase.expect.join('` / `')}\``;
      if (!answer.best) {
        rejected += 1;
        sections.push([head, meta, '', '**答案层拒答**（`missing` = ' + JSON.stringify(answer.missing) + '）'].join('\n'));
        continue;
      }
      const card = answer.best;
      const inExpected = testCase.expect.some((prefix) => card.evidence.path.startsWith(prefix));
      rows.push({ set, q: testCase.q, path: card.evidence.path, cover: card.coverage, sents: card.sentences.length });
      const text = (await loadText(card.evidence.path)) ?? '';
      const lines = text.split('\n');
      const body: string[] = [];
      body.push(head);
      body.push(meta);
      body.push(`- 落到：\`${card.evidence.path}\` | 覆盖度 ${card.coverage.toFixed(3)} | ${inExpected ? '✅ 在期望集内' : '❌ 不在期望集内'}`);
      body.push('');
      card.sentences.forEach((sentence, i) => {
        body.push(`${i === 0 ? '**首句**' : `句 ${i + 1}`}（L${sentence.line}）：`);
        body.push('');
        body.push('> ' + sentence.text);
        body.push('');
      });
      body.push(`**该页 L${card.sentences[0]?.line ?? 1} 所在小节**：${nearestHeading(lines, card.sentences[0]?.line ?? 1)}`);
      body.push('');
      body.push(`**该页 L${card.sentences[0]?.line ?? 1} 附近原文**（判断首句角色用）：`);
      body.push('');
      body.push('```text');
      body.push(...context(lines, card.sentences[0]?.line ?? 1, span));
      body.push('```');
      body.push('');
      body.push('裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：');
      body.push('');
      body.push('```text');
      body.push('首句: ');
      body.push('```');
      sections.push(body.join('\n'));
    }
  }

  const header = [
    '# D 线句子级标注集（待人工裁定）',
    '',
    '本文件由 `npx tsx scripts/ai-helper-answer-annotate.ts` 生成，**不含任何裁定**：',
    '裁定栏留空，由人逐题填入后，用 `--score` 汇总。',
    '',
    '## 裁定档定义（判的是**首句**，不是整张卡）',
    '',
    '| 档 | 含义 | 判定要点 |',
    '|---|---|---|',
    '| `answered` | 首句直接回答了提问 | 问「怎么算」→ 首句给算法/步骤/取值规则 |',
    '| `partial` | 首句相关但只覆盖提问的一部分 | 问「填充和换行规则」→ 只答了填充 |',
    '| `off-topic` | 首句与该问题无关 | 用了正确的页，但首句讲的是别的事（如该页的编辑说明） |',
    '| `meta` | 首句是来源行/免责声明/模板元信息 | 「来源: …」「不提供…保证」「仅移除了 PDF 分页标记」 |',
    '',
    '**注意 `off-topic` 与 `meta` 的分界**：`meta` 是「这句本来就不是答案类型」，`off-topic` 是',
    '「这句是实质内容但答的不是这个问题」。二者都要靠下面的原文上下文判——',
    '例如「不提供独立的消息认证」对「XTS 尾块怎么处理」：若同段后文给了 ciphertext stealing，',
    '该句属 `meta`（能力边界声明的例行插入）；若全文没有尾块处理，则整页都答不了，属 `off-topic`。',
    '',
    `正例题 ${positives}（七套集）：作答 ${rows.length}，拒答 ${rejected}。**本文件只对作答的 ${rows.length} 题裁定**，`,
    '拒答题已在文中标出，它们的判据是「该不该拒」，不是「首句好不好」。',

    '',
    '---',
    '',
  ].join('\n');

  writeFileSync(outPath, header + sections.join('\n\n----\n\n') + '\n');
  if (shardArg) {
    console.log(`分片 ${shardArg}（按题号取模，各片不重不漏）：作答 ${rows.length}，拒答 ${rejected}`);
    console.log(`全量正例 ${positives} 题；本片是其中 ${rows.length + rejected} 题`);
  } else {
    console.log(`正例 ${positives}：作答 ${rows.length}，拒答 ${rejected}`);
  }
  console.log(`写出 ${rows.length} 题 → ${outPath}`);
  console.log(`覆盖度分布：${describe(rows.map((r) => r.cover))}`);
  console.log(`句数分布：${describe(rows.map((r) => r.sents))}`);
  for (const set of SETS.map((f) => f.replace('docsearch-', '').replace('.json', ''))) {
    console.log(`  ${set}: ${rows.filter((r) => r.set === set).length} 题`);
  }
}

function describe(values: number[]): string {
  if (!values.length) return '(空)';
  const sorted = [...values].sort((a, b) => a - b);
  const at = (p: number): number => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0;
  return `min ${sorted[0]} / p50 ${at(0.5)} / p90 ${at(0.9)} / max ${sorted[sorted.length - 1]}`;
}

/** 读回人工填好的 md，统计各档条数。 */
function score(): void {
  const text = readFileSync(OUT, 'utf8');
  const blocks = text.split(/^## \[/m).slice(1);
  const count: VerdictCount = { answered: 0, partial: 0, 'off-topic': 0, meta: 0, unmarked: 0 };
  const unmarked: string[] = [];
  for (const block of blocks) {
    const title = block.split('\n', 1)[0]?.trim() ?? '(无题面)';
    const match = /首句:\s*(answered|partial|off-topic|meta)\b/.exec(block);
    if (match) count[match[1] as keyof VerdictCount] += 1;
    else {
      count.unmarked += 1;
      unmarked.push(title);
    }
  }
  const total = blocks.length;
  console.log(`总题数 ${total}`);
  console.log(`  answered  ${count.answered}`);
  console.log(`  partial   ${count.partial}`);
  console.log(`  off-topic ${count['off-topic']}`);
  console.log(`  meta      ${count.meta}`);
  console.log(`  未裁定    ${count.unmarked}`);
  if (total) {
    const usable = count.answered / total;
    console.log(`首句可用率（answered / 总）：${(usable * 100).toFixed(1)}%`);
    const bad = (count['off-topic'] + count.meta) / total;
    console.log(`首句不可用率（off-topic + meta / 总）：${(bad * 100).toFixed(1)}%`);
  }
  if (count.unmarked) {
    console.log('\n未裁定的题（前 20）：');
    for (const q of unmarked.slice(0, 20)) console.log(`  ${q}`);
  }
}

/**
 * 按 `--shard i/n` 把作答题目均分成 n 份、只导第 i 份，给独立标注席各发一份。
 *
 * 为什么需要分片：R1 要的是**独立**标注。95 题若由一个人判完，得出的「首句可用率」只是
 * 同一个判断标准重复 95 次，无法与「首句烂到什么程度」这个结论分开。分片给多席、再算
 * 席间一致率，才能区分「首句确实不可用」与「这个判据本身含糊」。
 */
function inShard(ordinal: number, shardArg: string | undefined): boolean {
  if (!shardArg) return true;
  const [indexRaw, totalRaw] = shardArg.split('/');
  const index = Number.parseInt(indexRaw ?? '', 10);
  const total = Number.parseInt(totalRaw ?? '', 10);
  if (!Number.isInteger(index) || !Number.isInteger(total) || total < 1 || index < 1 || index > total) return false;
  return ordinal % total === index - 1;
}

const VERDICT_PATTERN = /首句:\s*(answered|partial|off-topic|meta)\b/g;

/** 从一份已裁定的 md 里取「题号 → 裁定」。题号是跨分片唯一的，因此可直接对齐。 */
function readVerdicts(path: string): Map<string, string> {
  const text = readFileSync(resolve(ROOT, path), 'utf8');
  const out = new Map<string, string>();
  /**
   * 兼容两种已裁定格式：
   *   1. 一行一题（答题卡）`[001] answered | 理由`
   *   2. 完整 md 块（在 answer-annotation.md 里逐块填 `首句: answered`）
   * 两种都以「题号紧邻档位」为准，不按文件扩展名分派——席交上来的可能是 .txt 也可能是 .md。
   */
  for (const line of text.split('\n')) {
    const inline = /^\s*\[(\d{3})\]\s*(answered|partial|off-topic|meta)\b/.exec(line);
    if (inline) out.set(inline[1]!, inline[2]!);
  }
  if (out.size) return out;
  const parts = text.split(/^## \[(\d{3})\]/m);
  for (let i = 1; i < parts.length; i += 2) {
    const id = parts[i] ?? '';
    const body = parts[i + 1] ?? '';
    const match = new RegExp(VERDICT_PATTERN.source).exec(body);
    if (match) out.set(id, match[1] ?? '');
  }
  return out;
}

/** Cohen's κ（两席）：判断「这套分档是不是人一眼就能一致判」。 */
function kappa(a: Map<string, string>, b: Map<string, string>): { n: number; kappa: number; observed: number } {
  const ids = [...a.keys()].filter((id) => b.has(id));
  if (!ids.length) return { n: 0, kappa: Number.NaN, observed: Number.NaN };
  const labels = ['answered', 'partial', 'off-topic', 'meta'];
  const confusion = new Map<string, number>();
  let observed = 0;
  for (const id of ids) {
    const left = a.get(id)!;
    const right = b.get(id)!;
    confusion.set(`${left}|${right}`, (confusion.get(`${left}|${right}`) ?? 0) + 1);
    if (left === right) observed += 1;
  }
  observed /= ids.length;
  const marginal = (side: 'a' | 'b', label: string): number => {
    let count = 0;
    for (const id of ids) if ((side === 'a' ? a.get(id) : b.get(id)) === label) count += 1;
    return count / ids.length;
  };
  let expected = 0;
  for (const label of labels) expected += marginal('a', label) * marginal('b', label);
  return { n: ids.length, kappa: expected === 1 ? Number.NaN : (observed - expected) / (1 - expected), observed };
}

/** `--merge a.md b.md ...`：多席合并，逐题列出分歧，并给出两两 κ。 */
function merge(paths: string[]): void {
  const seats = paths.map((path) => ({ path, verdicts: readVerdicts(path) }));
  const allIds = [...new Set(seats.flatMap((seat) => [...seat.verdicts.keys()]))].sort();
  console.log(`合并 ${seats.length} 席，覆盖 ${allIds.length} 题\n`);
  const counts = new Map<string, number>();
  const disagreements: string[] = [];
  for (const id of allIds) {
    const verdicts = seats.map((seat) => seat.verdicts.get(id) ?? '(未裁)');
    const unique = [...new Set(verdicts)];
    for (const verdict of unique) counts.set(verdict, (counts.get(verdict) ?? 0) + 1);
    if (unique.length > 1) disagreements.push(`  [${id}] ${verdicts.join(' / ')}`);
  }
  let consistent = 0;
  for (const id of allIds) {
    const verdicts = seats.map((seat) => seat.verdicts.get(id) ?? '(未裁)');
    if (new Set(verdicts).size === 1) consistent += 1;
  }
  console.log(`全体意见一致的题：${consistent}/${allIds.length} = ${((consistent / allIds.length) * 100).toFixed(1)}%`);
  console.log(`分歧题数：${disagreements.length}`);
  for (const line of disagreements) console.log(line);

  // 两两 κ：只有两席都裁定过的题才计入。
  for (let i = 0; i < seats.length; i += 1) {
    for (let j = i + 1; j < seats.length; j += 1) {
      const result = kappa(seats[i]!.verdicts, seats[j]!.verdicts);
      console.log(
        `\nκ(${seats[i]!.path} , ${seats[j]!.path}) = ${result.kappa.toFixed(3)}  n=${result.n}  观察到的一致率=${(result.observed * 100).toFixed(1)}%`,
      );
    }
  }
}

/**
 * `--sheet`：从已导出的 md 生成紧凑答题卡（每题一行：题号 / 题面 / 首句 / 上下文行号）。
 *
 * 为什么不让标注席直接改那份 140 KB 的 md：改 108 个块容易漏改、错行，且 diff 无法核对。
 * 答题卡一题一行，标注席只需在行尾填档位；合并时按题号对齐，错行也不会串题。
 */
function sheet(mdPath: string, outPath: string): void {
  const text = readFileSync(resolve(ROOT, mdPath), 'utf8');
  const parts = text.split(/^## \[(\d{3})\] /m);
  const lines: string[] = [
    '# 答题卡（每题一行，行尾填档位）',
    '',
    '档位：`answered` / `partial` / `off-topic` / `meta`（定义见同目录 answer-annotation.md 开头）。',
    '填法：把行尾的 `____` 替换成档位，可续写理由。题面细节与原文上下文查 answer-annotation.md 的同号块。',
    '',
    '```text',
  ];
  for (let i = 1; i < parts.length; i += 2) {
    const id = parts[i] ?? '';
    const body = parts[i + 1] ?? '';
    const question = (body.split('\n', 1)[0] ?? '').trim();
    const firstMatch = /\*\*首句\*\*（L(\d+)）：\n\n> (.*)/.exec(body);
    const sectionMatch = /\*\*该页 L\d+ 所在小节\*\*：(.*)/.exec(body);
    const first = firstMatch ? firstMatch[2]!.trim().replace(/\s+/g, ' ') : '(拒答)';
    const at = firstMatch ? `L${firstMatch[1]}` : '-';
    const section = sectionMatch ? sectionMatch[1]!.trim() : '-';
    lines.push(`[${id}] ${at} ${section} | ${question}`);
    lines.push(`        首句: ${first.slice(0, 150)}`);
    lines.push('        档位: ____');
  }
  lines.push('```');
  writeFileSync(resolve(ROOT, outPath), lines.join('\n') + '\n');
  console.log(`答题卡 → ${outPath}（${(parts.length - 1) / 2} 题）`);
}

const mode = process.argv.includes('--sheet')
  ? 'sheet'
  : process.argv.includes('--score')
  ? 'score'
  : process.argv.indexOf('--merge') >= 0
    ? 'merge'
    : 'export';
if (mode === 'sheet') {
  const at = process.argv.indexOf('--sheet');
  const next = process.argv[at + 1];
  // 只有下一个 token 不是别的选项时才是位置参数（否则 `--sheet --out x` 会把 `--out` 当路径）。
  const mdPath = next && !next.startsWith('--') ? next : 'experiments/ai-helper-2026-11-14/answer-annotation.md';
  const outPath = argOf('--out') ?? '.tmp-build/annotate/sheet.txt';
  sheet(mdPath, outPath);
} else if (mode === 'score') score();
else if (mode === 'merge') {
  const at = process.argv.indexOf('--merge');
  // 席的裁定文件可以是 .txt 或 .md；只排除后续的其它选项 token。
  merge(process.argv.slice(at + 1).filter((token) => !token.startsWith('--')));
} else void exportMarkdown();
