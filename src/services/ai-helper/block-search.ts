/**
 * 块检索内核（纯函数：无 `fs`、无 Blockly、无 DOM）。
 *
 * 为什么放在 `src/`：D 线（查块）的产品形态是浏览器里的检索，而它的判据（recall@5）
 * 一直是 `scripts/ai-helper-blocksearch.ts` 在用 Node 跑的。把打分与过滤抽到这里以后，
 * 脚本只负责「建索引 + 打表」，界面只负责「输入 + 展示」，两边不会各写一套打分。
 *
 * 索引结构见 `block-index.json`：构建期由脚本从 `BLOCK-IO-CONTRACT.json`、代码签名
 * （`code-signatures.json`）以及真实 Blockly 块的显示文本/下拉选项/tooltip 生成。
 *
 * 打分口径的取舍（都是实测结论，改动前先看 `experiments/ai-helper-2026-11-14/RESULTS.md` §12–§13）：
 *   - tooltip 只留在索引里供解释，**不参与打分**：长文本字段的偶然命中会把标签命中压下去；
 *   - 下拉选项参与打分且权重较高（4）：`bit_operation` 一类块的算子只出现在选项里；
 *   - 纯数字词元在 `search-terms.buildTerms` 里已降权（`32`/`64` 这类只是限定词）。
 */

import { ALGO_MARKERS, FUNCTION_TERMS } from './absence-terms';
import { buildTerms } from './search-terms';

export interface IndexInput {
  name: string;
  type: number;
  check: string[] | null;
}

/**
 * 非插槽块的「函数签名」：模板类块是定义块（BODY/RETURN 都 `setCheck(null)`），
 * 没有类型化插槽，但它的参数与返回有语义类型。结构化筛选对这种块按签名判定，
 * 且签名**不参与打分**（`TERM_FIELDS` 只读 `inputs`）。
 */
export interface IndexSignature {
  inputs: Array<{ name: string; check: string[] }>;
  outputCheck: string[];
}

/**
 * 块在对象模型里的层级：
 *   - `contract`：契约登记的原子块（288 个，块层唯一合法身份）；
 *   - `template`：procedure 模板（能由基元搭出的组合，本不该是块，见 `deprecated.ts` 文件头原则）；
 *   - `compat`：已降格/兼容身份的块（仍注册、仍能加载旧工作区，但不在契约里，如 `gcm_encrypt`、
 *     `cmac_mac`、`ctrl_assign`）。把退役身份与 Blockly 原生块分开，否则「不在契约里」这一条
 *     会同时命中两种完全不同的原因；
 *   - `native`：Blockly 原生块（`text`、`controls_if` 等，不是密码原语）。
 * 期望值校验按这个字段判「答案单位是否与意图层级一致」。
 */
export type IndexObjectType = 'contract' | 'template' | 'compat' | 'native';

export interface IndexEntry {
  blockType: string;
  objectType?: IndexObjectType;
  inputs: IndexInput[];
  outputCheck: string[] | null;
  /** 仅当块没有真实插槽端口时出现；见 `IndexSignature`。 */
  signature?: IndexSignature;
  previousStatement: string[] | null;
  nextStatement: string[] | null;
  pythonTemplate: string;
  pythonDefinitions: string[];
  labels: { en: string[]; zh: string[] };
  /** 块内下拉字段的全部选项文本（含非默认项）；很多块的算子/模式只在这里出现。 */
  options: string[];
  /** 块的工具提示：常写出块名里没有的语义（如 ccm_b0「CCM 首块 B0…CBC-MAC 的起始块」）。 */
  tooltips: { en: string; zh: string };
}

export interface BlockIndex {
  schemaVersion: number;
  sources: Record<string, { path: string; contentFnv1a64: string }>;
  stats: {
    blockTypes: number;
    labelCoverage: { en: { labeled: number; total: number }; zh: { labeled: number; total: number } };
    localizedZh: number;
    unlabeled: { en: string[]; zh: string[] };
    creationErrors: Array<{ blockType: string; locale: string; error: string }>;
  };
  blocks: IndexEntry[];
}

export interface MatchedReason {
  source: string;
  term: string;
  evidence: string;
}

export interface SearchHit {
  blockType: string;
  score: number;
  matched: MatchedReason[];
  labels: IndexEntry['labels'];
  inputs: IndexInput[];
  outputCheck: string[] | null;
  signature?: IndexSignature;
}

export interface SearchOptions {
  inTypes: string[];
  outTypes: string[];
  text: string | null;
  limit: number;
  allowTextless?: boolean;
}

export function compareCodePoint(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export const TERM_FIELDS: Array<{ source: string; weight: number; text: (entry: IndexEntry) => string }> = [
  { source: 'label.zh', weight: 6, text: (block) => block.labels.zh.join(' ') },
  { source: 'label.en', weight: 5.5, text: (block) => block.labels.en.join(' ') },
  { source: 'option', weight: 4, text: (block) => block.options.join(' ') },
  // tooltip 只留在索引里供解释，不参与打分：实测长文本字段的偶然命中会把标签命中压下去
  // （第二轮留出集 g02 由命中变未命中）。要再启用必须带字段长度归一化。
  { source: 'blockType', weight: 3.5, text: (block) => block.blockType.replace(/_/g, ' ') },
  {
    source: 'input',
    weight: 2.2,
    text: (block) => block.inputs.map((input) => `${input.name} ${(input.check ?? []).join(' ')}`).join(' '),
  },
  { source: 'definition', weight: 1.6, text: (block) => block.pythonDefinitions.join(' ') },
  { source: 'python', weight: 1.2, text: (block) => block.pythonTemplate },
];

export function scoreBlock(
  block: IndexEntry,
  terms: ReturnType<typeof buildTerms>,
): { score: number; matched: MatchedReason[] } {
  const cache = new Map<string, string>();
  const haystackOf = (source: string, resolver: (entry: IndexEntry) => string): string => {
    const cached = cache.get(source);
    if (cached != null) return cached;
    const value = resolver(block).toLowerCase();
    cache.set(source, value);
    return value;
  };
  let score = 0;
  const matched: MatchedReason[] = [];
  for (const field of TERM_FIELDS) {
    const haystack = haystackOf(field.source, field.text);
    if (!haystack) continue;
    for (const { term, weight, via } of terms) {
      if (!haystack.includes(term)) continue;
      let gained = field.weight * weight;
      if (field.source === 'blockType' && ` ${haystack} `.includes(` ${term} `)) gained += 1.5 * weight;
      if ((field.source === 'label.en' || field.source === 'label.zh') && haystack === term) gained += 2 * weight;
      score += gained;
      if (matched.length < 8) {
        const base =
          field.source === 'input'
            ? `输入 ${block.inputs.map((input) => input.name).filter(Boolean).join('/')} 含 ${term}`
            : `${field.source} 含 "${term}"`;
        matched.push({ source: field.source, term, evidence: via ? `${base}（${via}）` : base });
      }
    }
  }
  return { score, matched };
}

const sameType = (check: string, typeName: string): boolean => check.toLowerCase() === typeName.toLowerCase();

const hasInputType = (block: IndexEntry, typeName: string): boolean =>
  block.inputs.some((input) => input.type === 1 && (input.check ?? []).some((check) => sameType(check, typeName))) ||
  (block.signature?.inputs ?? []).some((input) => input.check.some((check) => sameType(check, typeName)));

const hasOutputType = (block: IndexEntry, typeName: string): boolean =>
  (block.outputCheck ?? []).some((check) => sameType(check, typeName)) ||
  (block.signature?.outputCheck ?? []).some((check) => sameType(check, typeName));

/**
 * 结构化过滤（输入/输出类型）+ 文本打分。
 *
 * 排序口径：先按分数降序、同分按块类型字典序（码点）取前 `limit` 条；
 * 然后**只在这个窗口内**做一次稳定分区——非 compat 在前、compat 在后，组内保持原分数序。
 *
 * **为什么是窗口内降权，不是全局沉底、更不是过滤**：`compat` 是「已降格为 procedure、
 * 但为打开旧工作区仍保留注册」的身份（`deprecated.ts` 的 `DEPRECATED_BLOCKS` + `ctrl_assign`）。
 * 它们仍在候选集里，界面照旧用 `hit.blockType` 插入。若按身份过滤，旧工作区的用户就只剩
 * 「手写块标识」这一条路；若在**全量**命中上分区，`AES-CTR 计数器模式加密` 的
 * `mode_ctr_encrypt` 会从第 1 掉到第 32，`limit` 一截断就等于被隐藏——两者都与「降权不过滤」矛盾。
 * 窗口内分区只改变同一屏里的先后：原本进了窗口的退役块仍可见、可插入，只是不再压过现役块；
 * 原本没进窗口的也不会被拉回来（用户换更精确的词或调大 `limit` 自然能搜到）。
 *
 * 这是排序规则，不是打分规则：分数与匹配证据都不变，`no-hit` 判据（只看 `hits.length`）
 * 也不会因重排改变——空集合排完还是空集合。
 */
export function search(index: BlockIndex, options: SearchOptions): SearchHit[] {
  const terms = options.text ? buildTerms(options.text) : [];
  /**
   * 与 `SearchHit` 并排存一份 compat 标记：`SearchHit` 是对外类型（6 个消费方），
   * 排序用的分组信息不必泄漏给它们。
   */
  const scored: Array<{ hit: SearchHit; compat: boolean }> = [];
  for (const block of index.blocks) {
    if (options.inTypes.length && !options.inTypes.every((typeName) => hasInputType(block, typeName))) continue;
    if (options.outTypes.length && !options.outTypes.every((typeName) => hasOutputType(block, typeName))) continue;
    const { score, matched } = scoreBlock(block, terms);
    for (const typeName of options.inTypes) {
      const names = block.inputs
        .filter((input) => (input.check ?? []).some((check) => sameType(check, typeName)))
        .map((input) => input.name)
        .filter(Boolean);
      const signatureNames = (block.signature?.inputs ?? [])
        .filter((input) => input.check.some((check) => sameType(check, typeName)))
        .map((input) => input.name)
        .filter(Boolean);
      if (names.length || !signatureNames.length) {
        matched.push({ source: 'input', term: typeName, evidence: `输入 ${names.join('/')} 的 check 含 ${typeName}` });
      }
      if (signatureNames.length) {
        matched.push({
          source: 'signature',
          term: typeName,
          evidence: `模板签名参数 ${signatureNames.join('/')} 的类型是 ${typeName}（非插槽）`,
        });
      }
    }
    for (const typeName of options.outTypes) {
      const fromPorts = (block.outputCheck ?? []).some((check) => sameType(check, typeName));
      matched.push(
        fromPorts || !block.signature
          ? { source: 'output', term: typeName, evidence: `outputCheck 含 ${typeName}` }
          : { source: 'signature', term: typeName, evidence: `模板返回类型是 ${typeName}（非插槽）` },
      );
    }
    scored.push({
      hit: {
        blockType: block.blockType,
        score,
        matched,
        labels: block.labels,
        inputs: block.inputs,
        outputCheck: block.outputCheck,
        ...(block.signature ? { signature: block.signature } : {}),
      },
      compat: block.objectType === 'compat',
    });
  }
  const filtered = options.text && !options.allowTextless ? scored.filter(({ hit }) => hit.score > 0) : scored;
  filtered.sort((a, b) => (b.hit.score !== a.hit.score ? b.hit.score - a.hit.score : compareCodePoint(a.hit.blockType, b.hit.blockType)));
  // limit 先截断（截断口径与改前一致），再对窗口做稳定分区。数组的 filter 保序，
  // 因此两个组内都还是原来的分数序，不会引入第二套排序。
  const window = filtered.slice(0, options.limit);
  // 没有文本词元的结构化筛选没有相关性可降，保持原码点序（旧块先后不变）。
  if (!terms.length) return window.map(({ hit }) => hit);
  return [
    ...window.filter(({ compat }) => !compat),
    ...window.filter(({ compat }) => compat),
  ].map(({ hit }) => hit);
}

// ---------------------------------------------------------------- 缺席判定（absence）
//
// 目的：`search()` 只能回答「哪几个块最像」，答不了「库里有没有」。R3 规格 §2.3 的
// `none` 档判据 A 段（「含『没有现成块』这层意思」）因此一直不可用。
//
// **为什么不改 `search()`**：它已有 6 个消费方（产品 UI、五套题集 eval、R3 探针、
// P4 判定、两组单测），全部按 `SearchHit[]` 使用。缺席是增量能力，必须并列新增。
//
// 判据的取舍见 `experiments/ai-helper-2026-11-14/proposals/R3-ABSENCE-CONTRACT.md` §2/§5：
// 两条更直觉的判据（分数下限、零命中词计数）都做了实测并被否决——它们是查询侧统计量，
// 会被高频词污染（`S 盒` 14.77 分 < `SM4 密钥扩展` 26.99 分，方向是反的）。
//
// 现役判据（`function-missing`）是索引侧事实：点名了某算法，而该算法名下的块
// 没有一个接住查询里的功能维度。
//
// 走到这条判据之前，有过两版被判据实测推翻的写法，别再退回去：
//   1. blockType 前缀当算法族（`sm4_round_func` → `sm4`）。67 个前缀里 `mode`/`data`/
//      `bit`/`pad`/`primitive` 都不是算法名：`AES-CTR 计数器模式加密` 的 top 是
//      `mode_ctr_encrypt`，前缀族 `mode` ≠ `aes`，会被误判成缺席。
//   2. 「功能被接住，但 top 不属于点名算法」也算缺席。`Falcon 采样用什么块` 的正确答案
//      `gauss_pmf` 在库里（tooltip 写着「Falcon 采样分布」），只是 top 被 ML-KEM 的
//      `pq_sample_ntt` 抢走——那是排序不理想，不是库里没有。
// 现在算法归属一律以索引文本为准（`ALGO_MARKERS` 在块全文中匹配，含 tooltip 里的
// `FIPS 203`/`Kyber` 等写法），因此不依赖块名前缀。

/**
 * 块的**全文语料**（算法归属与功能满足都判它）。
 *
 * 为什么必须含 tooltip：算法归属只写在 tooltip 里（`pq_compress` 的 tooltip 写着 FIPS 203，
 * 块名里没有 ml-kem）。实测过「归属看全文、满足只看标签层」的拆分，在 20 条样本上 FP=12
 * ——功能语义同样大量只写在 tooltip（`sm4_round_func` 的「轮函数」只在 tooltip 里），
 * 标签层根本接不住。所以两层都用全文。
 */
/**
 * 缺席判定用的块语料（块名 + 双语标签 + 双语 tooltip + Python 定义 + options，归一化分隔符）。
 *
 * 导出理由：`scripts/ai-helper-none-scan.ts` 要按**同一口径**数「每个算法名下有几块」。
 * 复制一份到脚本里会重演 §183.4 的口径错——测试侧 `corpusOf()` 曾漏掉 `_`→`-` 归一，
 * 导致 ML-KEM 少数两块（`proc_mlkem_encaps` / `proc_mlkem_keygen`），而实现侧认得。
 * 口径只许有一个来源。
 */
export function absenceCorpus(block: IndexEntry): string {
  return [
    block.blockType,
    ...block.labels.zh,
    ...block.labels.en,
    block.tooltips.zh,
    block.tooltips.en,
    ...block.pythonDefinitions,
    ...block.options,
  ]
    .join(' ')
    .toLowerCase()
    // 分隔符归一：块名与标签把多词算法写死成下划线（`proc_mlkem_encaps` / `ML_KEM_Encaps`），
    // 而 `ALGO_MARKERS` 按规范写法带连字符（`ml-kem`）。不归一的话这两个封装模板会认不出归属，
    // 缺席判定于是答「库里没有 ML-KEM 封装」——实测正是这条误报。
    .replace(/_/g, '-')
    // 同形异义先剥掉，再交给功能词匹配。`sign` 既是「签名」也是「符号位」：
    // `falcon_samplerz` 的 tooltip 写「1 byte for the sign bit」，于是「Falcon 签名用哪个块」
    // 被它担保成「已有签名能力」——而 Falcon 的 Keygen/Sign/Verify 全是未实现条目，
    // 采样块只实现 §3.9.3 的 SamplerZ。收紧「签名」的同义词表解决不了：真实签名块的
    // 块名里也都带 `sign`（mldsa_sign / ecdsa_sign / sm2_sign）。只能把这些确定的
    // 非签名短语在语料侧抹掉，`签名` 这一维才不会被符号位沾到。
    .replace(/\bsign(?:ed)?\s+(?:bit|of|extension|magnitude)\b/g, ' ')
    .replace(/符号位/g, ' ');
}

/** 拒答时最多列出几个「同算法已有的块」：界面一行放得下，也不至于把面板撑爆。 */
export const EXISTING_BLOCKS_LIMIT = 6;

export interface AbsenceReport {
  /**
   * `function-missing`：点名某算法，但该名下没有块接住查询的功能维度。
   * `no-hit`：点名了算法，但一条都没命中。
   */
  reason: 'function-missing' | 'no-hit';
  /** 查询里点名、且索引里真有块的算法（规范名如 `ml-kem`/`falcon`）。 */
  namedAlgorithms: string[];
  /** 没被接住的功能维度词（如 `密钥扩展`/`封装`）；`no-hit` 时为空。 */
  missingFunctions: string[];
  /**
   * 点名的算法名下**已有的**块，按与本查询的相关性降序，最多 `EXISTING_BLOCKS_LIMIT` 个。
   *
   * 给的是「组合提示」的原材料：R3 规格 §2.3 的 A 段要求输出至少列出 2 个可组合的
   * `components`，拒答时得让用户知道同类里已经有什么，否则只说了「没有」等于没帮上忙。
   *
   * 排序口径：字典序会让「仅 tooltip 沾边的共享原语」排在前面（`ML-KEM 解封装`
   * 曾先列出 `nt_mod_pow`/`pq_byte_decode`），对组合没有启发。改为复用 `scoreBlock`
   * ——命中算法名与查询词越多的块越靠前，零分块沉底；同分按码点兜底保证确定性。
   */
  existingBlocks: string[];
  /** 判定依据的索引状态：块数一变，这个结论就要重核（同 R3 规格 witness 的思路）。 */
  witness: { indexBlockTypes: number };
}

export interface SearchWithAbsence {
  hits: SearchHit[];
  /** 没有缺席时该字段不存在；调用方 `if (result.absence)` 即可。 */
  absence?: AbsenceReport;
}

/**
 * 在 `search()` 结果之上判定「这条查询要的算法与功能，库里有没有接住」。
 *
 * 返回的 `hits` 与 `search(index, options)` **逐位相同**（同一实现），
 * 所以从 `search` 切过来不会看到排序变化。
 *
 * 判定顺序：
 *   1. `function-missing`：点名算法 A、且查询里有功能词 F，但 A 名下没有块接住 F。
 *   2. `no-hit`：点名了算法但一条都没命中。
 *   3. 其余一律返回原样 hits——**排序不理想不等于库里没有**，这个区分不能丢。
 *
 * **算法归属一律以索引文本为准**（`ALGO_MARKERS` 在块的全文中匹配），不看 blockType
 * 前缀，理由见文件上半部分的注释。
 */
export function searchWithAbsence(index: BlockIndex, options: SearchOptions): SearchWithAbsence {
  const hits = search(index, options);
  const text = (options.text ?? '').toLowerCase();
  if (!text) return { hits };

  const witness = { indexBlockTypes: index.stats.blockTypes };
  const corpora = new Map(index.blocks.map((block) => [block.blockType, absenceCorpus(block)] as const));
  const byType = new Map(index.blocks.map((block) => [block.blockType, block] as const));
  const terms = options.text ? buildTerms(options.text) : [];

  // ---- 点名算法：只认索引里真有块的 ----
  const namedAlgorithms: string[] = [];
  const ownedBlocks = new Map<string, string[]>();
  for (const [algo, markers] of ALGO_MARKERS) {
    if (!markers.some((marker) => text.includes(marker))) continue;
    const family = [...corpora].filter(([, corpus]) => markers.some((marker) => corpus.includes(marker))).map(([type]) => type);
    // 索引里一块都没有的算法不做判定：那是「这个词不认识」，不是「库里没有」。
    if (!family.length) continue;
    // 一个族写在 `ALGO_MARKERS` 里的多个写法未必是同一对象：`sha2` 收了 sha-256/512/224/384
    // 四个**不同算法**（长度与分组宽度都不同），`eddsa` 的 ed25519 才是同一对象。
    // 查询点的是哪个写法，就只让认这个写法的块来担保——否则「SHA-256 填充」会被
    // `hash_sha512_pad` 担保住（1024 位分组，接不住 512 位分组的填充）。
    // 查询写法自己在索引里零块时才退回整族（`Kyber 的 NTT` 就是这种：pq_ntt 只写 ML-KEM）。
    const queryMarkers = markers.filter((marker) => text.includes(marker));
    const precise = family.filter((type) => queryMarkers.some((marker) => (corpora.get(type) ?? '').includes(marker)));
    namedAlgorithms.push(algo);
    ownedBlocks.set(algo, precise.length ? precise : family);
  }
  if (!namedAlgorithms.length) return { hits };

  const existingBlocks = [...new Set(namedAlgorithms.flatMap((algo) => ownedBlocks.get(algo) ?? []))]
    // 按与本查询的相关性排，不按字典序：字典序会把 `nt_mod_pow`（只是 tooltip 里带 Kyber）
    // 排在 `pq_decompress` 前面，用户看到的是「一堆通用原语」，对「自己怎么搭」没有帮助。
    // 复用同一套打分：命中算法名/功能词的块自然靠前，零分块（仅 tooltip 沾边的共享原语）
    // 自然沉底；同分仍按码点兜底，保证输出确定。
    .map((type) => ({ type, score: scoreBlock(byType.get(type)!, terms).score }))
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : compareCodePoint(a.type, b.type)))
    .map(({ type }) => type)
    .slice(0, EXISTING_BLOCKS_LIMIT);
  const base = { namedAlgorithms, missingFunctions: [] as string[], existingBlocks, witness };

  // ---- D2：算法归属 × 功能维度 ----
  const wanted = FUNCTION_TERMS.filter(({ syn }) => syn.some((term) => text.includes(term)));
  const missingFunctions = wanted
    .filter(
      ({ syn }) =>
        !namedAlgorithms.some((algo) =>
          (ownedBlocks.get(algo) ?? []).some((type) => syn.some((term) => (corpora.get(type) ?? '').includes(term))),
        ),
    )
    .map(({ zh }) => zh);
  if (missingFunctions.length) {
    return { hits, absence: { ...base, reason: 'function-missing', missingFunctions } };
  }

  // ---- 无命中 ----
  // 判据仍是「`search()` 返回空」：`search()` 只重排、不按 compat 过滤，空集合重排后
  // 仍是空集合；反之 compat 命中也不会被降成「无命中」。off-by-one 不来自排序。
  if (!hits.length) return { hits, absence: { ...base, reason: 'no-hit' } };

  return { hits };
}
