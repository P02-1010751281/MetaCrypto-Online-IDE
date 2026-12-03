// @vitest-environment node
/**
 * D 线「答案 + 出处」层（`src/services/ai-helper/doc-answer.ts`）的回归。
 *
 * D 的定义见 `experiments/ai-helper-2026-11-14/PLAN.md` §0：用户问题 → 答案 + 出处，
 * “生成式回答属可选增强”。所以这一层必须能在**没有模型**的前提下给出答案，判据只有三条：
 *
 *   1. 逐字可回链：每条答案句必须能在 cited 行上原样找到（不是改写、不是拼接）；
 *   2. 不换话题：问题点名的拉丁实体必须出现在出处的文档标识里（问 ML-KEM 不能答到能力总览）；
 *   3. 答不出就明说：覆盖度不够、缺点名实体、或整篇凑不出对应句式时返回 null + missing。
 *
 * 基线数字在真实索引与文档树上实测（RESULTS §25 / §27 / §169）：
 *   - 调参集 30 题：24 条敢回答，23 条出处落在评测期望的文档上；6 条拒答；
 *     唯一仍错的是「积木之间的类型检查与转换规则」——检索把 `USER-GUIDE.md` 排在第一、
 *     `TYPE-SYSTEM.md` 排第二，答案层按名次选中前者。这是**检索排序**问题，答案层无法
 *     纠正（它不允许跨文档比覆盖度，见 `answerFromDocument` 上方的说明）。
 *     历史：2026-11-16 是 16 答 / 15 对；语料两轮增长（443→445→447）后掉到 16 答 / 14 对；
 *     2026-11-24 第一轮修答案层三处判据错误（疑问字、接缝按 df 判、标题算覆盖）回到 16/15
 *     （RESULTS §169）；第二轮把硬闸门从六条问句类型收窄到只留序列类，24 答 / 23 对
 *     （RESULTS §170）。
 *   - 留出集（未参与调参）合计 78 题：作答 71 条、答对 50 条、错答 21 条（2026-12-01
 *     实测，逐套数值钉在「六套留出集的错答率」一条里）；第一轮后是 54 / 39。
 *     其中留出集 2（12 题）：top1 8/12，作答 8 条、答对 5 条、错答 3 条。
 *   - 拒答分四类原因（`AnswerRefusal`）：语料里没有、点名实体缺席、句式不符、覆盖度不够。
 *     界面据此说清「换个问法有没有用」，不再一律「没找到依据」。
 * 留出集的数字仍然低于调参集，这是真实泛化差距，不许为了让调参集变绿去调它的阈值。
 * 语料或索引更新后数字会变，改这里必须同步改 RESULTS。
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  answerFromDocument,
  answerHits,
  indexTermStats,
  splitSentences,
  type AnswerRefusal,
} from '@/services/ai-helper/doc-answer';
import { parseDocIndex, searchDocs } from '@/services/ai-helper/doc-search';
import { queryTerms, stripMarkdown } from '@/services/ai-helper/doc-tokenize';

const ROOT = process.cwd();
const index = parseDocIndex(readFileSync(resolve(ROOT, 'src/services/ai-helper/doc-index.json'), 'utf8'));
const stats = indexTermStats(index);
const evalCases = JSON.parse(
  readFileSync(resolve(ROOT, 'experiments/ai-helper-2026-11-14/docsearch-eval.json'), 'utf8'),
) as Array<{ q: string; expect: string[] }>;

const loadText = async (path: string): Promise<string | null> => {
  try {
    return readFileSync(resolve(ROOT, path.replace(/^\/+/, '')), 'utf8');
  } catch {
    return null;
  }
};

/**
 * 引文必须落在它自报的那一行上（±0）。
 *
 * 答案句是去 Markdown 标记后的纯文本（界面要能直接读），所以比对时同一行也要走
 * 同一个 `stripMarkdown`：否则 `**加粗**`、行内代码、链接这些标记会让逐字比对假红。
 * 这不是放宽判据——换行位置、行号、句子内容仍然逐字对齐。
 */
function citationHolds(path: string, line: number, text: string): boolean {
  const markdown = readFileSync(resolve(ROOT, path.replace(/^\/+/, '')), 'utf8');
  const lines = markdown.split('\n');
  // 答案按「段落」拼行后切句，所以比对时也要从该行起把这一段拼回来（到空行/标题为止）。
  const buffer: string[] = [];
  for (let index = line - 1; index < lines.length; index += 1) {
    const current = lines[index] ?? '';
    if (index > line - 1 && (/^\s*$/.test(current) || /^#{1,6}\s/.test(current))) break;
    buffer.push(current);
  }
  const source = stripMarkdown(buffer.join(' ')).replace(/\s+/g, ' ');
  const quote = text.replace(/\s+/g, ' ');
  return source.includes(quote);
}

describe('句子切分', () => {
  it('中文按全角句末切，英文小数点不断句', () => {
    expect(splitSentences('SM4 的轮密钥由密钥扩展生成。轮函数 F 使用 4 个 32 位字。')).toEqual([
      'SM4 的轮密钥由密钥扩展生成。',
      '轮函数 F 使用 4 个 32 位字。',
    ]);
    // FIPS 197 里的 §5.1.4 不是句末；短于 6 字的碎片（「下一句。」这类）按设计丢弃，
    // 它们是列表标签/表头，不是能当答案的句子。
    expect(splitSentences('见 FIPS 197 §5.1.4 的定义。下一句。')).toEqual(['见 FIPS 197 §5.1.4 的定义。']);
    // 英文句号必须跟空白 + 大写才算断句
    expect(splitSentences('SubBytes is a table lookup. MixColumns multiplies in GF(2^8).')).toHaveLength(2);
  });

  it('过滤标题行、空行与元数据表格（它们不是答案句）', () => {
    const markdown = ['# 标题', '| 字段 | 内容 |', '', '这一句是正文，含 SM4 与轮密钥。'].join('\n');
    const hit = {
      path: 'x.md',
      title: 'x',
      heading: 'h',
      line: 1,
      score: 1,
      excerpt: '',
      kind: 'md' as const,
      terms: [],
    };
    const draft = answerFromDocument(markdown, hit, 'SM4 轮密钥', queryTerms('SM4 轮密钥'), { stats });
    expect(draft?.sentences.map((sentence) => sentence.text)).toEqual(['这一句是正文，含 SM4 与轮密钥。']);
    expect(draft?.sentences[0].line).toBe(4);
  });
});

describe('答案层（真实索引与文档树）', () => {
  it('调参集 30 题：16 条敢回答，其中 14 条出处落在期望文档', async () => {
    let answered = 0;
    let inExpected = 0;
    const wrong: string[] = [];
    for (const testCase of evalCases) {
      const hits = searchDocs(index, testCase.q, { limit: 6 });
      const result = await answerHits(testCase.q, hits, loadText, { stats });
      if (!result.best) continue;
      answered += 1;
      const ok = testCase.expect.some((prefix) => result.best!.evidence.path.startsWith(prefix));
      if (ok) inExpected += 1;
      else wrong.push(`${testCase.q} → ${result.best.evidence.path}`);
    }
    expect({ answered, inExpected }).toEqual({ answered: 24, inExpected: 23 });
    // 「答了但出处不在期望集」的题必须逐条登记，不能悄悄多出来。
    // 2026-11-24 第二轮：把硬闸门从「六条问句类型」收窄到「只留序列类问题」后，拒答
    // 从 14 条降到 6 条，答对从 15 涨到 23（RESULTS §170）。剩下这一条是检索排序——
    // 正确页 `TYPE-SYSTEM.md` 排第 2，第 1 名 `USER-GUIDE.md` 覆盖度 0.958 也不算低。
    expect(wrong).toEqual([
      '积木之间的类型检查与转换规则 → docs/guides/USER-GUIDE.md',
    ]);
  });

  it('每条答案句都能在它自报的行上逐字找到', async () => {
    let checked = 0;
    for (const testCase of evalCases) {
      const hits = searchDocs(index, testCase.q, { limit: 6 });
      const result = await answerHits(testCase.q, hits, loadText, { stats });
      if (!result.best) continue;
      for (const sentence of result.best.sentences) {
        expect(
          citationHolds(result.best.evidence.path, sentence.line, sentence.text),
          `${testCase.q} @${result.best.evidence.path}:${sentence.line}`,
        ).toBe(true);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(15); // 每条答案至少 1 句，15 条答案 ≥ 15 句
  });

  it('负例（语料里没有依据）必须拒答，并给出缺的词', async () => {
    const negatives = [
      '量子退火怎么破解 SM4',
      '如何用 CSS 实现毛玻璃效果',
      // 阴性对照的实体必须是「语料里不是主题」的名字。产品已于 2026-11-17 改名为
      // MetaCrypto Online IDE，旧名已不在任何文档标题与路径里，正好继续当这个对照；
      // 换成本名会被判为主题而答上来。
      'CipherCat 支持哪些区块链共识算法',
      // 后两条是本轮新增：问题里的实体在语料里根本不是主题，靠共用词能凑到 0.5 覆盖度，
      // 曾分别答到研究综述页与教程页（RESULTS §25 阴性对照）。
      '如何用 TensorFlow 训练卷积神经网络',
      'CipherCat 的 Kubernetes 部署清单在哪',
      // 本轮新增：`Go` 只有 2 个字符，旧的锚点正则（≥3）漏掉它，于是靠「服务/执行」凑到
      // 0.65 覆盖度答到 GM/T 0005 的后端测评页（RESULTS §27.5）。
      '如何用 Go 写 gRPC 服务',
      '明天会下雨吗',
    ];
    for (const question of negatives) {
      const hits = searchDocs(index, question, { limit: 6 });
      const result = await answerHits(question, hits, loadText, { stats });
      expect(result.best, question).toBeNull();
      expect(result.missing.length, question).toBeGreaterThan(0);
    }
  });

  it('不换话题：点名 ML-KEM 时不会答到能力总览页', async () => {
    const question = 'ML-KEM 密钥封装的三步';
    const hits = searchDocs(index, question, { limit: 6 });
    const result = await answerHits(question, hits, loadText, { stats });
    // 检索已把标准页排到第一，但那一页整篇没有「三步」的句式（都是实现范围说明）：
    // 覆盖度 0.63 ≥ 0.6 也照样拒答——问句类型闸门不认「有词无句」的答案。
    expect(result.best).toBeNull();
    expect(hits[0].path.startsWith('docs/standards/fips203-ML-KEM/')).toBe(true);
  });

  it('留出集2（未参与调参）：top1 8/12，作答 9 条里 6 条出处正确', async () => {
    const holdout = JSON.parse(
      readFileSync(resolve(ROOT, 'experiments/ai-helper-2026-11-14/docsearch-holdout2.json'), 'utf8'),
    ) as Array<{ q: string; expect: string[] }>;
    let top1 = 0;
    let answered = 0;
    let correct = 0;
    for (const testCase of holdout) {
      const hits = searchDocs(index, testCase.q, { limit: 60 });
      const docs = [...new Set(hits.map((hit) => hit.path))];
      if (!testCase.expect.length) {
        const result = await answerHits(testCase.q, hits.slice(0, 6), loadText, { stats });
        expect(result.best, testCase.q).toBeNull();
        continue;
      }
      if (testCase.expect.some((prefix) => docs[0]?.startsWith(prefix))) top1 += 1;
      const result = await answerHits(testCase.q, hits.slice(0, 6), loadText, { stats });
      if (!result.best) continue;
      answered += 1;
      if (testCase.expect.some((prefix) => result.best!.evidence.path.startsWith(prefix))) correct += 1;
    }
    // 2026-11-16 §27：希腊字母 + 标题命中后 top1 7→8（ECDH 落到 rfc5903），
    // 作答条数与正确条数不变（其余仍被覆盖度/句式闸门拒答）。
    // 2026-11-18：语料新增《AI 助手》中英两页（437→439 篇），IDF 整体位移让
    // 「RSA 的 PSS 签名填充怎么算」的覆盖度刚好压到 0.60 阈值、多答一条（出处
    // docs/build/rsa.md 仍不在期望集），作答 6→7、正确 5 不变；top1 不变。
    // 2026-11-24 第二轮：闸门收窄后作答 6→8、正确 5 不变（多答的两条出处不在期望集）。
    // 2026-12-03：GB/T 15852.1 页补入附录 B 的算法 5（CMAC）示例值与取数边界后，该页从
    // 「只有官方记录链接」变成有实现细节可答：「GB/T 15852 的 MAC 怎么计算」由拒答转为
    // 作答且**出处正确**（docs/standards/gbt15852-mac/README.md），作答 8→9、正确 5→6。
    // 逐题对照已做：其余 11 题的作答/拒答与出处逐条不变，top1 不变。这是检索改善，不是放松闸门。
    expect({ top1, answered, correct }).toEqual({ top1: 8, answered: 9, correct: 6 });
  });

  it('六套留出集的错答率：答对数不低于、错答数不高于钉定值', async () => {
    // 为什么单列这一条：此前只有调参集与留出集 2 报过「作答/答对」，其余四套留出集的
    // **错答**没人看。错答（答了，但出处不在期望里）才是产品风险——用户看到的是一句
    // 带出处的答案，而那句不该被当成答案（RESULTS §209 记了 22 条错答的清单）。
    // 判据所以是双向的：答对数不得下降；错答数不得上升。只钉答对数会放过「多答多错」。
    const BOUNDS = [
      { file: 'docsearch-holdout.json', correct: 14, wrong: 6 },
      { file: 'docsearch-holdout2.json', correct: 5, wrong: 3 },
      { file: 'docsearch-holdout3.json', correct: 7, wrong: 5 },
      { file: 'docsearch-holdout4.json', correct: 8, wrong: 3 },
      { file: 'docsearch-holdout5.json', correct: 9, wrong: 2 },
      { file: 'docsearch-holdout6.json', correct: 7, wrong: 2 },
    ] as const;
    for (const bound of BOUNDS) {
      const cases = JSON.parse(
        readFileSync(resolve(ROOT, `experiments/ai-helper-2026-11-14/${bound.file}`), 'utf8'),
      ) as Array<{ q: string; expect: string[] }>;
      let answered = 0;
      let correct = 0;
      for (const testCase of cases) {
        const hits = searchDocs(index, testCase.q, { limit: 6 });
        const result = await answerHits(testCase.q, hits, loadText, { stats });
        if (!result.best) continue;
        answered += 1;
        // 负例（没有期望出处）只要作答就算错答：那类问题本该拒答。
        if (!testCase.expect.length) continue;
        if (testCase.expect.some((prefix) => result.best!.evidence.path.startsWith(prefix))) correct += 1;
      }
      const wrong = answered - correct;
      expect.soft(correct, `${bound.file} 答对 ${correct} 条，低于下限 ${bound.correct}`).toBeGreaterThanOrEqual(
        bound.correct,
      );
      expect.soft(wrong, `${bound.file} 错答 ${wrong} 条，高于上限 ${bound.wrong}`).toBeLessThanOrEqual(
        bound.wrong,
      );
    }
  });

  it('拒答原因可分辨：四种成因各落在一个真实问题上', async () => {
    // 拒答原因不是文案，是判据：它决定界面能不能告诉用户「换个问法有用吗」。
    // 四类分别取真实题（不是合成夹具），因此这条同时是「枚举真的接在产出点上」的证明。
    const cases: Array<{ q: string; reason: AnswerRefusal; why: string }> = [
      { q: 'React 的 useEffect 怎么用', reason: 'no-candidates', why: '语料里没有相关段落，检索候选为空' },
      { q: 'RSA 的 OAEP 编码怎么做', reason: 'named-missed', why: '点名 rsa/oaep，但没有候选段落在讲它' },
      { q: 'ML-KEM 密钥封装的三步', reason: 'pattern-missed', why: '序列类问句，选中句里凑不出「三步/流程」句式' },
      { q: 'HMAC 与 CMAC 的区别', reason: 'low-coverage', why: '有候选，但问题词覆盖度没过闸门' },
    ];
    for (const item of cases) {
      const hits = searchDocs(index, item.q, { limit: 6 });
      const result = await answerHits(item.q, hits, loadText, { stats });
      expect(result.best, `${item.q} 应当拒答（${item.why}）`).toBeNull();
      expect(result.refusal, `${item.q} 的拒答原因（${item.why}）`).toBe(item.reason);
    }
    // 反向对照：答上的题不带原因，否则界面会把成功答案也标成「答不上来」。
    const answered = await answerHits(
      'SM4 的密钥扩展怎么算',
      searchDocs(index, 'SM4 的密钥扩展怎么算', { limit: 6 }),
      loadText,
      { stats },
    );
    expect(answered.best).not.toBeNull();
    expect(answered.refusal).toBeNull();
  });

  it('覆盖度阈值挡住「只有实体、没有问题」的答案', async () => {
    const question = 'ZUC 的 LFSR 初始化模式';
    const hits = searchDocs(index, question, { limit: 6 });
    const result = await answerHits(question, hits, loadText, { stats });
    // 拒答或答在 ZUC 页上，两者都可以；但不允许答在无关文档上。
    if (result.best) {
      expect(result.best.evidence.path.toLowerCase()).toContain('zuc');
    }
  });
});

/**
 * 2026-11-24（RESULTS §169）：答案层的三处判据修正，逐条配阴性对照。
 *
 * 起因是「语料一增长就要重跑基线」：调参集从 16 答 / 15 对掉到 16 答 / 14 对。三处都不是
 * 阈值问题，而是判据本身错：
 *   1. 疑问字（怎 / 么）与含疑问字的接缝（么算 / 步怎）被算成答案要求，覆盖度的分母
 *      永远到不了 1；
 *   2. 连续 CJK 串中间的内容二元组被按**位置**丢掉（类型 / 检查 / 转换），查询词表退化成
 *      单字加一个词，任何沾边的页面都能凑到 0.95 覆盖度；
 *   3. 主题词只出现在标题里时（`SETUP.md` 正文一次没写「环境搭建」），正文覆盖度永远不够，
 *      正确答案被阈值挡住、答案顺延到名次第二的兄弟文档。
 */
describe('答案层判据修正（2026-11-24）', () => {
  it('疑问字与含疑问字的接缝不进答案词表，但中间位置的真内容词保留', async () => {
    const question = '环境搭建与验收怎么做';
    const hits = searchDocs(index, question, { limit: 1 });
    const result = await answerHits(question, hits, loadText, { stats });
    expect(result.terms).not.toContain('怎');
    expect(result.terms).not.toContain('么');
    expect(result.terms).not.toContain('么算');
    // 「搭建」落在连续 CJK 串中间（环境[搭建]与验收怎），按位置会被丢；按 df 判则保留。
    expect(result.terms).toContain('搭建');
  });

  it('内容二元组按 df 判接缝：类型 / 检查 / 转换 保留，型检 这类真接缝剔除', async () => {
    const question = '积木之间的类型检查与转换规则';
    const hits = searchDocs(index, question, { limit: 1 });
    const result = await answerHits(question, hits, loadText, { stats });
    expect(result.terms).toEqual(expect.arrayContaining(['类型', '检查', '转换']));
    expect(result.terms).not.toContain('型检');
  });

  it('标题里的主题词算覆盖：正文没重复主题词也能答（SETUP）', async () => {
    const question = '环境搭建与验收怎么做';
    const hits = searchDocs(index, question, { limit: 6 });
    const result = await answerHits(question, hits, loadText, { stats });
    expect(result.best?.evidence.path).toBe('docs/guides/SETUP.md');
    expect(result.best?.missing).toEqual([]);
    expect(result.best?.coverage).toBeGreaterThanOrEqual(0.9);
    for (const sentence of result.best?.sentences ?? []) {
      expect(citationHolds(result.best!.evidence.path, sentence.line, sentence.text)).toBe(true);
    }
  });

  it('阴性对照：同一份正文，标题不含主题词时覆盖度上不去', () => {
    const markdown = ['# 某页', '', '验收分两步：先构建，再检查。'].join('\n');
    const base = { path: 'x.md', heading: 'h', line: 1, score: 1, excerpt: '', kind: 'md' as const, terms: [] };
    const terms = ['环境', '搭建', '验收'];
    const withTitle = answerFromDocument(
      markdown,
      { ...base, title: '环境搭建与验收指南' },
      '环境搭建与验收怎么做',
      terms,
      { stats },
    );
    const withoutTitle = answerFromDocument(
      markdown,
      { ...base, title: '某页' },
      '环境搭建与验收怎么做',
      terms,
      { stats },
    );
    expect(withTitle?.coverage).toBe(1);
    // 覆盖度按 IDF 加权，「验收」一条的权重只有 0.35，所以只能是「掉到半档以下」。
    expect(withoutTitle?.coverage).toBeLessThan(0.5);
  });
});

/**
 * 2026-11-24 第二轮（RESULTS §170）：硬闸门只留「序列类」问句。
 *
 * 原来六条问句类型全进硬闸门，实测代价是 31 条「检索第 1 名就是正确文档」的拒答里
 * 有 24 条被句式挡掉，其中 18 条的正确页标题里已经点明实体（`heading=Patterson 代数译码…`、
 * `heading=AES — SubBytes 原语`）。判据在那一层退化成「句式像不像」而不是「有没有依据」。
 *
 * 保留序列类是因为它抓真错答：问「ML-KEM 密钥封装的三步」时第 1 名 `Compress.md` 标题
 * 含 ML-KEM、正文只有参数表，能凑出 0.63 覆盖度却一句步骤都没有。
 */
describe('硬闸门只覆盖序列类问句（2026-11-24 第二轮）', () => {
  it('序列类问句仍拒答「有词无句」的文档', async () => {
    const question = 'ML-KEM 密钥封装的三步';
    const hits = searchDocs(index, question, { limit: 6 });
    const result = await answerHits(question, hits, loadText, { stats });
    expect(result.best).toBeNull();
    expect(hits[0].path.startsWith('docs/standards/fips203-ML-KEM/')).toBe(true);
  });

  it('非序列问句不再被句式挡：SubBytes 那题指名所在页，答得出来', async () => {
    const question = 'AES 的 SubBytes 怎么做';
    const hits = searchDocs(index, question, { limit: 6 });
    const result = await answerHits(question, hits, loadText, { stats });
    expect(result.best?.evidence.path).toBe('docs/standards/fips197-AES/01-SubBytes.md');
    expect(result.best!.sentences.length).toBeGreaterThan(0);
  });

  it('放宽的是「答不答」，不是「答对没答对」：负例仍全部拒答', async () => {
    for (const question of ['CSS 毛玻璃怎么做', '如何用 TensorFlow 训练卷积神经网络', '明天会下雨吗']) {
      const hits = searchDocs(index, question, { limit: 6 });
      const result = await answerHits(question, hits, loadText, { stats });
      expect(result.best, question).toBeNull();
    }
  });
});

/**
 * 2026-11-24 第三轮（RESULTS §172）：两处结构缺陷修复。
 *
 * 两条都不是「调参提分」，改动理由不依赖评测读数（§171.2 已记明 108 题上 ±2 无分辨率）：
 *
 *   1. 路径并入覆盖度：`aboutAnchor` 用 `path + title` 判实体归属，覆盖度却只用
 *      `title + heading`，同一份代码两套口径。只并目录段，不并文件名。
 *   2. 代码围栏成为段落边界：否则开栏标记剥掉反引号后与下一行拼成
 *      `text Algorithm 1: θ(A)`——`text` 是语言标注，不是句子内容。
 */
describe('结构缺陷修复：目录段并入覆盖度 / 代码围栏不入候选（2026-11-24 第三轮）', () => {
  it('目录段算实体归属：正文不写 ML-DSA，靠所属目录也能落到 40-UseHint.md', async () => {
    const question = 'ML-DSA 的 UseHint 怎么用';
    const hits = searchDocs(index, question, { limit: 6 });
    const result = await answerHits(question, hits, loadText, { stats });
    expect(result.best?.evidence.path).toBe('docs/standards/fips204-ML-DSA/40-UseHint.md');
    for (const sentence of result.best?.sentences ?? []) {
      expect(citationHolds(result.best!.evidence.path, sentence.line, sentence.text)).toBe(true);
    }
  });

  it('阴性对照：同目录的 BitPack 页凑不出句子，仍拒答——目录段不是普遍抬分', async () => {
    const question = 'ML-DSA 的 BitPack 怎么打包';
    const hits = searchDocs(index, question, { limit: 6 });
    expect(hits[0].path.startsWith('docs/standards/fips204-ML-DSA/')).toBe(true);
    const result = await answerHits(question, hits, loadText, { stats });
    expect(result.best).toBeNull();
  });

  it('代码围栏不成候选句：围栏语言标注不会与正文拼成畸形首句', () => {
    const markdown = ['### Algorithm 1', '', '```text', 'Algorithm 1: θ(A)', '```', '', '按位异或后循环移位。'].join('\n');
    const hit = { path: 'x.md', title: '步函数', heading: 'Algorithm 1', line: 1, score: 1, excerpt: '', kind: 'md' as const, terms: [] };
    const result = answerFromDocument(markdown, hit, 'θ 步怎么做', ['θ', '步', '算法'], { stats });
    for (const sentence of result?.sentences ?? []) {
      expect(sentence.text.startsWith('text '), sentence.text).toBe(false);
    }
  });
});
