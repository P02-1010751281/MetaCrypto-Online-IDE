/**
 * D 线「查块」内核（用户侧 AI Helper · 独立检索助手）
 *
 * 两段式：构建期建索引，运行时纯本地查询（不联网、不接模型）。
 *   index：读 BLOCK-IO-CONTRACT.json + code-signatures.json，再用 jsdom+Blockly 起活工作区，
 *          按 en / zh-hans 各取一遍块的真实显示文本；取不到的留空并计入覆盖率。
 *   query：结构化过滤（--in 值输入 check 含该类型，--out outputCheck 含该类型）+ 文本打分
 *          （块类型、中英标签、python 模板、definitions、输入槽名/类型）；每条结果带 matched。
 *   eval：跑 blocksearch-queries.json 的 30 条真实意图查询，算 recall@5 并写 track 报告。
 *
 * 排序确定性：分数降序 → blockType 字典序（逐字符比较）。type=5 是语句输入（check 为 null），
 * 不参与 --in 过滤；--in 只认 type=1 的值输入。
 *
 * 复跑（隔离构建，勿用 verify:build / verify:all）：
 *   AIVERIFY_ENTRY=scripts/ai-helper-blocksearch.ts AIVERIFY_OUTDIR=dist-verify/track-blocksearch \
 *     npx vite build --config vite.verify.config.ts
 *   node dist-verify/track-blocksearch/ai-helper-blocksearch.js index
 *   node dist-verify/track-blocksearch/ai-helper-blocksearch.js eval
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  compareCodePoint,
  search,
  searchWithAbsence,
  type BlockIndex,
  type IndexEntry,
  type SearchHit,
  type SearchOptions,
} from '@/services/ai-helper/block-search';
import { templateSignature } from '@/blocks/procedure/blocks/template-signature';
import { DEPRECATED_BLOCK_TYPES } from '@/blocks/deprecated';

import {
  ExpectError,
  judgeNoneASegment,
  loadExpectContext,
  normalizeExpect,
  type ExpectSpec,
} from './ai-helper-eval-expect';
import { bootBlockly } from './ai-helper-workspace-boot';

const ROOT = process.cwd();
const OUT_DIR = resolve(ROOT, 'experiments/ai-helper-2026-11-14/out');
const CONTRACT_PATH = 'docs/blocks/BLOCK-IO-CONTRACT.json';
const SIGNATURES_PATH = 'experiments/ai-helper-2026-11-14/out/code-signatures.json';
const INDEX_PATH = resolve(OUT_DIR, 'block-index.json');
/** 运行时副本：浏览器侧检索直接读它（`src/services/ai-helper/block-search.ts` 的口径）。 */
const PRODUCT_INDEX_PATH = resolve(process.cwd(), 'src/services/ai-helper/block-index.json');
const QUERIES_PATH = resolve(OUT_DIR, 'blocksearch-queries.json');
const REPORT_PATH = resolve(OUT_DIR, 'track-blocksearch.json');
const HARD_QUERIES_PATH = resolve(OUT_DIR, 'blocksearch-queries-hard.json');
const HARD_REPORT_PATH = resolve(OUT_DIR, 'track-blocksearch-hard.json');
const TARGET_RECALL = 0.8;

// ---------------------------------------------------------------- 类型

interface RawInput { name?: unknown; type?: unknown; check?: unknown }
interface RawContractEntry { inputs?: RawInput[]; outputCheck?: unknown; previousStatement?: unknown; nextStatement?: unknown }
interface RawSignature { type?: unknown; python?: { template?: unknown; definitions?: unknown } }
interface FieldLike { getText?: () => unknown; getValue?: () => unknown; getOptions?: (useCache?: boolean) => unknown }
interface LiveLabelBlock { inputList: Array<{ fieldRow?: FieldLike[] }>; dispose: () => void; getTooltip?: () => unknown }
interface LiveWorkspace { newBlock: (type: string) => LiveLabelBlock; dispose: () => void }
interface Runtime {
  Workspace: new () => LiveWorkspace;
  /** 已注册块类型表：用来补齐契约里没有的模板块与原生块。 */
  Blocks?: Record<string, unknown>;
}
// ---------------------------------------------------------------- 小工具

function asStringArray(value: unknown): string[] | null {
  if (typeof value === 'string') return [value];
  if (!Array.isArray(value)) return null;
  const out = value.filter((item): item is string => typeof item === 'string');
  return out.length ? out : null;
}
/** FNV-1a 64 位：只用于来源内容变更检测，不是密码学摘要（构建脚本不引 node:crypto）。 */
function contentHash(text: string): string {
  const mask = 0xffffffffffffffffn;
  let hash = 0xcbf29ce484222325n;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= BigInt(text.charCodeAt(i));
    hash = (hash * 0x100000001b3n) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}
function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8')) as unknown;
}
function errorText(caught: unknown): string {
  return caught instanceof Error ? caught.message : String(caught);
}
function meaningfulLabels(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const text = value.trim();
    if (!text || !/[\p{L}\p{N}]/u.test(text) || seen.has(text)) continue;
    seen.add(text);
    out.push(text);
  }
  return out;
}

// ---------------------------------------------------------------- 索引

async function applyLocale(locale: 'en' | 'zh-hans'): Promise<void> {
  const core = await import('blockly/core');
  if (locale === 'en') core.setLocale(await import('blockly/msg/en'));
  else core.setLocale(await import('blockly/msg/zh-hans'));
  // 块自定义消息（CRYPTO_* / PROC_* 等）在 MetaCrypto Online IDE 的 locale 模块里，不属于 Blockly 上游词表。
  const custom = await import('@/composables/locale');
  const messages = locale === 'en' ? custom.MESSAGES_EN : custom.MESSAGES_ZH_HANS;
  Object.assign(core.Msg as Record<string, string>, messages);
}
function fieldText(field: FieldLike): string | null {
  if (typeof field.getText === 'function') {
    const text = field.getText();
    if (typeof text === 'string' && text.trim()) return text.trim();
  }
  if (typeof field.getValue === 'function') {
    const value = field.getValue();
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number') return String(value);
  }
  return null;
}

function fieldOptions(field: FieldLike): string[] {
  if (typeof field.getOptions !== 'function') return [];
  try {
    const raw = field.getOptions(false);
    if (!Array.isArray(raw)) return [];
    const out: string[] = [];
    for (const item of raw) {
      // FieldDropdown 的选项是 [显示文本, 语言无关值]；也容忍纯字符串/对象形式。
      const label = Array.isArray(item) ? item[0] : typeof item === 'string' ? item : (item as { text?: unknown })?.text;
      if (typeof label === 'string') out.push(label);
    }
    return meaningfulLabels(out);
  } catch {
    return [];
  }
}

function collectLabels(runtime: Runtime, blockType: string): { labels: string[]; options: string[]; tooltip: string; error: string | null } {
  const workspace = new runtime.Workspace();
  try {
    const block = workspace.newBlock(blockType);
    const labels: string[] = [];
    const options: string[] = [];
    for (const input of block.inputList) {
      for (const field of input.fieldRow ?? []) {
        const text = fieldText(field);
        if (text) labels.push(text);
        options.push(...fieldOptions(field));
      }
    }
    const rawTooltip = typeof block.getTooltip === 'function' ? block.getTooltip() : null;
    const tooltip = typeof rawTooltip === 'string' ? rawTooltip.trim() : '';
    block.dispose();
    return { labels: meaningfulLabels(labels), options: meaningfulLabels(options), tooltip, error: null };
  } catch (caught) {
    return { labels: [], options: [], tooltip: '', error: errorText(caught) };
  } finally {
    workspace.dispose();
  }
}
const asInputs = (raw: RawInput[] | undefined): IndexInput[] => (raw ?? []).map((input) => ({
  name: typeof input.name === 'string' ? input.name : '',
  type: typeof input.type === 'number' ? input.type : 1,
  check: asStringArray(input.check),
}));
async function runIndex(): Promise<void> {
  const contractText = readFileSync(resolve(ROOT, CONTRACT_PATH), 'utf8');
  const signaturesText = readFileSync(resolve(ROOT, SIGNATURES_PATH), 'utf8');
  const contract = JSON.parse(contractText) as Record<string, RawContractEntry>;
  const signatureFile = JSON.parse(signaturesText) as { signatures?: RawSignature[] };
  const signatures = new Map<string, RawSignature>();
  for (const signature of signatureFile.signatures ?? []) {
    if (typeof signature.type === 'string') signatures.set(signature.type, signature);
  }
  const runtime = (await bootBlockly()) as unknown as Runtime;
  // jsdom 注入之后才能加载注册表（它静态 import blockly/core，会在导入期碰 document）。
  const { TEMPLATE_REGISTRY } = await import('@/blocks/procedure/blocks/shared');
  // 契约只登记「原子块」的端口；模板块（proc_*）与 Blockly 原生块不在其中，但它们同样是
  // 用户能从界面上拖进工作区的积木。只按契约建索引会让检索与缺席判定同时漏掉它们：
  // 实测 `ML-KEM 封装` 会答「库里没有」，而 `proc_mlkem_encaps` 正是从官方 Demo 提取的模板。
  // 这里把「已注册但不在契约里」的块并进来；端口信息契约没有就留空（结构化筛选不认它们）。
  const registered = Object.keys(runtime.Blocks ?? {});
  const contractKeys = Object.keys(contract);
  const contractSet = new Set(contractKeys);
  const extraRegistered = registered.filter((type) => !contractSet.has(type)).sort(compareCodePoint);
  const blockTypes = [...contractKeys, ...extraRegistered].sort(compareCodePoint);
  const labelsByType = new Map<string, { en: string[]; zh: string[] }>();
  const optionsByType = new Map<string, string[]>();
  const tooltipByType = new Map<string, { en: string; zh: string }>();
  const creationErrors: Array<{ blockType: string; locale: string; error: string }> = [];
  for (const locale of ['en', 'zh-hans'] as const) {
    await applyLocale(locale);
    for (const blockType of blockTypes) {
      const { labels, options, tooltip, error } = collectLabels(runtime, blockType);
      const slot = labelsByType.get(blockType) ?? { en: [], zh: [] };
      if (locale === 'en') slot.en = labels;
      else slot.zh = labels;
      labelsByType.set(blockType, slot);
      if (options.length) {
        const merged = new Set(optionsByType.get(blockType) ?? []);
        for (const option of options) merged.add(option);
        optionsByType.set(blockType, [...merged].sort(compareCodePoint));
      }
      if (tooltip) {
        const slot = tooltipByType.get(blockType) ?? { en: '', zh: '' };
        if (locale === 'en') slot.en = tooltip;
        else slot.zh = tooltip;
        tooltipByType.set(blockType, slot);
      }
      if (error) creationErrors.push({ blockType, locale, error });
    }
  }
  const blocks: IndexEntry[] = blockTypes.map((blockType) => {
    const raw = contract[blockType] ?? {};
    const signature = signatures.get(blockType);
    const labels = labelsByType.get(blockType) ?? { en: [], zh: [] };
    // 非契约的模板块没有插槽端口，但有函数签名（参数域类型 + 返回类型）：
    // 不补这一段，「输入 Bytes」这类筛选对 26 个模板全盲。签名不进打分，只进过滤。
    const template = contract[blockType] ? undefined : TEMPLATE_REGISTRY[blockType];
    const inputs = asInputs(raw.inputs);
    const outputCheck = asStringArray(raw.outputCheck);
    const templatePorts =
      template && inputs.length === 0 && !outputCheck
        ? templateSignature(
            blockType,
            template.params ?? [{ name: template.paramName, type: template.paramType }],
          )
        : null;
    // 层级判定顺序：契约 → 模板 → 兼容身份（降格复合块 + `ctrl_assign` 左值兼容块）→ 原生。
    const objectType = contractSet.has(blockType)
      ? 'contract'
      : TEMPLATE_REGISTRY[blockType]
        ? 'template'
        : DEPRECATED_BLOCK_TYPES.has(blockType) || blockType === 'ctrl_assign'
          ? 'compat'
          : 'native';
    return {
      blockType, objectType, inputs, outputCheck,
      previousStatement: asStringArray(raw.previousStatement), nextStatement: asStringArray(raw.nextStatement),
      pythonTemplate: typeof signature?.python?.template === 'string' ? signature.python.template : '',
      pythonDefinitions: asStringArray(signature?.python?.definitions) ?? [],
      labels: { en: labels.en, zh: labels.zh },
      options: optionsByType.get(blockType) ?? [],
      tooltips: tooltipByType.get(blockType) ?? { en: '', zh: '' },
      ...(templatePorts ? { signature: templatePorts } : {}),
    };
  });
  const coverage = (locale: 'en' | 'zh') => {
    const unlabeled = blocks.filter((block) => block.labels[locale].length === 0).map((block) => block.blockType);
    return { labeled: blocks.length - unlabeled.length, total: blocks.length, unlabeled };
  };
  const en = coverage('en');
  const zh = coverage('zh');
  const localizedZh = blocks.filter((block) => block.labels.zh.join('|') !== block.labels.en.join('|')).length;
  const withOptions = blocks.filter((block) => block.options.length > 0);
  const optionTextCount = withOptions.reduce((sum, block) => sum + block.options.length, 0);
  const withTooltip = blocks.filter((block) => block.tooltips.zh || block.tooltips.en).length;
  const index: BlockIndex = {
    schemaVersion: 1,
    sources: {
      contract: { path: CONTRACT_PATH, contentFnv1a64: contentHash(contractText) },
      signatures: { path: SIGNATURES_PATH, contentFnv1a64: contentHash(signaturesText) },
    },
    stats: {
      blockTypes: blocks.length, localizedZh, creationErrors,
      labelCoverage: { en: { labeled: en.labeled, total: en.total }, zh: { labeled: zh.labeled, total: zh.total } },
      unlabeled: { en: en.unlabeled, zh: zh.unlabeled },
    },
    blocks,
  };
  const serialized = `${JSON.stringify(index, null, 2)}\n`;
  writeFileSync(INDEX_PATH, serialized);
  writeFileSync(PRODUCT_INDEX_PATH, serialized);
  console.log(`已写 ${INDEX_PATH}`);
  console.log(`块类型 ${blocks.length}；有显示文本 en ${en.labeled}/${en.total}，zh ${zh.labeled}/${zh.total}；中英标签不同 ${localizedZh}`);
  console.log(`带下拉选项的块 ${withOptions.length} 个，选项文本共 ${optionTextCount} 条；带 tooltip 的块 ${withTooltip} 个`);
  if (creationErrors.length) console.log(`块实例化失败 ${creationErrors.length} 次（已计入未覆盖）`);
}
function loadIndex(): BlockIndex {
  const index = readJson(INDEX_PATH) as BlockIndex;
  if (!Array.isArray(index.blocks) || index.blocks.length === 0) {
    throw new Error(`索引为空或不可读：${INDEX_PATH}，先跑 index`);
  }
  return index;
}

// ---------------------------------------------------------------- 查询子命令

function parseQueryArgs(argv: string[]): SearchOptions {
  const options: SearchOptions = { inTypes: [], outTypes: [], text: null, limit: 5 };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const nextValue = (): string => {
      i += 1;
      const value = argv[i];
      if (value == null) throw new Error(`缺少 ${arg} 的值`);
      return value;
    };
    if (arg === '--in') options.inTypes.push(nextValue());
    else if (arg === '--out') options.outTypes.push(nextValue());
    else if (arg === '--text') options.text = nextValue();
    else if (arg === '--allow-textless') options.allowTextless = true;
    else if (arg === '--json') continue;
    else if (arg === '--limit') {
      const limit = Number(nextValue());
      if (!Number.isInteger(limit) || limit < 1) throw new Error('--limit 必须为正整数');
      options.limit = limit;
    } else {
      throw new Error(`未知参数 ${arg}`);
    }
  }
  if (!options.inTypes.length && !options.outTypes.length && !options.text) {
    throw new Error('至少要给 --in / --out / --text 之一');
  }
  return options;
}

function printHits(hits: SearchHit[], asJson: boolean, options: SearchOptions): void {
  if (asJson) {
    console.log(JSON.stringify({ query: options, results: hits }, null, 2));
    return;
  }
  if (!hits.length) {
    console.log('没有匹配的块。');
    return;
  }
  hits.forEach((hit, position) => {
    const labels = [...new Set([...hit.labels.zh, ...hit.labels.en])];
    console.log(`${position + 1}. ${hit.blockType}  score=${hit.score.toFixed(2)}`);
    if (labels.length) console.log(`   标签: ${labels.join(' | ')}`);
    const reasons = hit.matched.slice(0, 5).map((reason) => `${reason.source}:"${reason.term}" (${reason.evidence})`);
    console.log(`   命中: ${reasons.join('; ') || '仅结构过滤'}`);
  });
}

function runQuery(argv: string[]): void {
  const options = parseQueryArgs(argv);
  printHits(search(loadIndex(), options), argv.includes('--json'), options);
}

// ---------------------------------------------------------------- eval 子命令

interface EvalQuery { id: string; query?: string; in?: string[] | string; out?: string[] | string; text: string; expect: unknown; note?: string }
interface EvalRow {
  id: string; query: string; in: string[]; out: string[]; expected: string[];
  top5: Array<{ blockType: string; score: number; matched: MatchedReason[] }>;
  hit: boolean; covered: string[]; missingExpected: string[];
}

const asTypes = (value: string[] | string | undefined): string[] => (value == null ? [] : Array.isArray(value) ? value : [value]);

/**
 * 三档规范化：`expect` 一定是 `string[]` 或三档对象。任何不自洽都抛 `ExpectError`，
 * 逐条原因直接进 stderr——坏题必须在跑分之前红，而不是静默算成 0 分。
 *
 * 全部题目都是 `blocks` 档且没有 `source`/`signedBy` 时（五套旧集就是这种），报表仍走 v1 格式，
 * 保证与已提交版本 `cmp` 逐字节相同。出现新档位才切 v2：不设 `target`/`pass`（规格 §5.3）。
 */
function normalizeQueries(queryPath: string, entries: EvalQuery[]): { id: string; text: string; spec: ExpectSpec }[] {
  const context = loadExpectContext(ROOT);
  const issues: string[] = [];
  const out = entries.map((entry) => {
    try {
      return { id: entry.id, text: entry.text, spec: normalizeExpect(entry.expect, context, `${queryPath} ${entry.id}`) };
    } catch (caught) {
      if (!(caught instanceof ExpectError)) throw caught;
      issues.push(...caught.issues);
      return null;
    }
  });
  if (issues.length) throw new Error(`expect 校验未通过（${issues.length} 处）：\n- ${issues.join('\n- ')}`);
  return out as { id: string; text: string; spec: ExpectSpec }[];
}

async function runEval(queryPath = QUERIES_PATH, reportPath = REPORT_PATH): Promise<void> {
  const index = loadIndex();
  const queryFile = readJson(queryPath) as { queries?: EvalQuery[] };
  const queries = queryFile.queries ?? [];
  if (!queries.length) throw new Error(`没有可评测的查询：${queryPath}`);
  const specs = normalizeQueries(queryPath, queries);
  const legacy = specs.every((item) => item.spec.kind === 'blocks' && !item.spec.source && !item.spec.signedBy);
  const rows: EvalRow[] = queries.map((entry, position) => {
    const spec = specs[position].spec;
    // 只有 blocks 档有机器判据；demo 的自动段与 none 的 A/B 段另立读数，不混进 hit。
    const expected = spec.kind === 'blocks' ? spec.blocks : spec.kind === 'demo' ? spec.requiredBlocks : spec.components;
    const options: SearchOptions = { inTypes: asTypes(entry.in), outTypes: asTypes(entry.out), text: entry.text, limit: 5 };
    const hits = search(index, options);
    const top5 = hits.map((hit) => ({ blockType: hit.blockType, score: hit.score, matched: hit.matched }));
    const topTypes = top5.map((hit) => hit.blockType);
    const covered = expected.filter((type) => topTypes.includes(type));
    const judgeable = spec.kind === 'blocks';
    return {
      id: entry.id,
      query: entry.query ?? entry.text,
      in: options.inTypes,
      out: options.outTypes,
      expected,
      top5,
      hit: judgeable ? covered.length > 0 : false,
      covered,
      missingExpected: expected.filter((type) => !topTypes.includes(type)),
    };
  });
  const hits = rows.filter((row) => row.hit).length;
  const recallAt5 = rows.length ? hits / rows.length : 0;
  const meanExpectedRecall = rows.length
    ? rows.reduce((sum, row) => sum + row.covered.length / Math.max(row.expected.length, 1), 0) / rows.length
    : 0;
  const meta = {
    index: { path: 'experiments/ai-helper-2026-11-14/out/block-index.json', blockTypes: index.stats.blockTypes, labelCoverage: index.stats.labelCoverage, localizedZh: index.stats.localizedZh },
  };
  if (legacy) {
    const report = {
      schemaVersion: 1,
      ...meta,
      target: TARGET_RECALL, pass: recallAt5 >= TARGET_RECALL, recallAt5, meanExpectedRecall, queries: rows,
      misses: rows.filter((row) => !row.hit).map((row) => ({ id: row.id, query: row.query, expected: row.expected, top5: row.top5.map((hit) => hit.blockType) })),
    };
    writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`recall@5 = ${(recallAt5 * 100).toFixed(1)}% (${hits}/${rows.length})，期望集合平均召回 ${(meanExpectedRecall * 100).toFixed(1)}%`);
  } else {
    // v2：分档报数，不加权、不设通过线（规格 §5.1、§5.3）。
    const byKind = { blocks: 0, demo: 0, none: 0 };
    for (const item of specs) byKind[item.spec.kind] += 1;
    const blocksRows = rows
      .map((row, index2) => ({ row, spec: specs[index2].spec }))
      .filter((item) => item.spec.kind === 'blocks');
    const blocksHits = blocksRows.filter((item) => item.row.hit).length;
    const readingOf = (unit: string) => {
      const subset = blocksRows.filter((item) => item.spec.kind === 'blocks' && item.spec.unit === unit);
      const hits = subset.filter((item) => item.row.hit).length;
      return { total: subset.length, hits, rate: subset.length ? hits / subset.length : null };
    };
    // none 档 A 段（2026-11-26 起可机器判）：拒答功能由 `searchWithAbsence` 提供，
    // 「含『没有现成块』这层意思」落到 `absence != null`，`components` 落到
    // `absence.existingBlocks`。但**仍不计入通过率**——规格 §2.3 的解除条件没变：
    // 「这些块能否真拼出目标」要靠人工抽检（components 人工抽检并记录抽检人与题号）。
    const noneReadings = rows
      .map((row, index2) => ({ row, spec: specs[index2].spec }))
      .filter(({ spec }) => spec.kind === 'none')
      .map(({ row, spec }) => {
        const absence = searchWithAbsence(index, {
          inTypes: row.in,
          outTypes: row.out,
          text: String(row.query),
          limit: 5,
        }).absence;
        // 判据抽在 `judgeNoneASegment` 里，这里只取数（那个函数有独立单测与阴性对照）。
        const verdict = judgeNoneASegment(absence ?? null);
        return {
          id: row.id,
          query: row.query,
          declared: spec.kind === 'none' ? spec.components : [],
          absence: absence ? { reason: absence.reason, missingFunctions: absence.missingFunctions } : null,
          components: verdict.components,
          satisfied: verdict.satisfied,
          shortfall: verdict.shortfall,
        };
      });
    const noneSatisfied = noneReadings.filter((item) => item.satisfied).length;
    const report = {
      schemaVersion: 2,
      ...meta,
      counts: byKind,
      readings: {
        blocksHitRate: blocksRows.length ? blocksHits / blocksRows.length : null,
        // 答案单位分列：同一 `blocks` 档里「原子块」与「procedure 模板」不是同一种答案，
        // 合并成一个命中率会把「找到零件」与「找到整算法」算成一个数。
        blocksAtomic: readingOf('atomic'),
        blocksComposition: readingOf('composition'),
        blocksLegacyAtomic: readingOf(''),
        demoAutoSegment: 'not-scored',
        // A 段已可机器判，但**只登记读数**：解除条件仍是人工抽检 components（规格 §2.3）。
        noneRegistration: 'not-scored',
        noneASegment: noneReadings.length
          ? {
              judgeable: 'absence!=null && components>=2',
              satisfied: noneSatisfied,
              total: noneReadings.length,
              note: '只登记读数，不计入通过率；解除条件见 R3-TASK-SET-SPEC.md §2.3',
            }
          : null,
      },
      noneReadings,
      queries: rows.map((row, index2) => ({ ...row, spec: specs[index2].spec })),
      misses: rows
        .map((row, index2) => ({ row, spec: specs[index2].spec }))
        .filter(({ row, spec }) => spec.kind === 'blocks' && !row.hit)
        .map(({ row }) => ({ id: row.id, query: row.query, expected: row.expected, top5: row.top5.map((hit) => hit.blockType) })),
    };
    writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
    console.log(
      `分档题数 blocks=${byKind.blocks} demo=${byKind.demo} none=${byKind.none}；` +
        `blocks 档命中 ${blocksHits}/${blocksRows.length}；demo 自动段与 none 仅登记，不计通过率`,
    );
    const atomicReading = readingOf('atomic');
    const compositionReading = readingOf('composition');
    const unspecifiedReading = readingOf('');
    if (atomicReading.total + compositionReading.total + unspecifiedReading.total > 0) {
      console.log(
        `答案单位：atomic ${atomicReading.hits}/${atomicReading.total}、composition ${compositionReading.hits}/${compositionReading.total}` +
          `${unspecifiedReading.total ? `、旧集（未声明单位，按 §2.1 视为原子）${unspecifiedReading.hits}/${unspecifiedReading.total}` : ''}`,
      );
    }
    if (noneReadings.length) {
      console.log(`none 档 A 段：满足 ${noneSatisfied}/${noneReadings.length}（只登记，不计通过率）`);
      for (const item of noneReadings.filter((entry) => !entry.satisfied)) {
        console.log(`  A 段未满足 ${item.id} 「${item.query}」${item.shortfall === 'components<2' ? `components 只有 ${item.components.length} 个` : '判据未报缺席'}`);
      }
    }
  }
  for (const row of rows.filter((item) => !item.hit)) {
    const kind = specs[rows.indexOf(row)]?.spec.kind;
    if (kind !== 'blocks') continue;
    console.log(`未命中 ${row.id} 「${row.query}」期望 ${row.expected.join(', ')}；前5 ${row.top5.map((hit) => hit.blockType).join(', ')}`);
  }
  for (const row of rows.filter((item) => item.hit && item.missingExpected.length)) {
    console.log(`部分命中 ${row.id} 「${row.query}」缺 ${row.missingExpected.join(', ')}；前5 ${row.top5.map((hit) => hit.blockType).join(', ')}`);
  }
  console.log(`已写 ${reportPath}`);
}

/** 只校验不跑分：给第 3 步出题时用，能在写进集子之前就拒掉坏题。 */
function runCheckExpect(queryPath: string): void {
  const queryFile = readJson(queryPath) as { queries?: EvalQuery[] };
  const queries = queryFile.queries ?? [];
  if (!queries.length) throw new Error(`没有可校验的查询：${queryPath}`);
  const specs = normalizeQueries(queryPath, queries);
  const byKind = { blocks: 0, demo: 0, none: 0 };
  for (const item of specs) byKind[item.spec.kind] += 1;
  console.log(`校验通过 ${queries.length} 题：blocks=${byKind.blocks} demo=${byKind.demo} none=${byKind.none}`);
}

// ---------------------------------------------------------------- 入口
function usage(): void {
  console.log('用法: ai-helper-blocksearch <index|query|eval|eval-hard|check-expect> [选项]');
  console.log('  query --in <Type> --out <Type> --text <词> --limit N [--json]');
  console.log('  check-expect <查询文件>   只校验 expect 三档，不跑分（出题时用）');
}

async function main(): Promise<void> {
  const [command, ...rest] = process.argv.slice(2);
  if (command === 'index') {
    await runIndex();
    return;
  }
  if (command === 'query') {
    runQuery(rest);
    return;
  }
  if (command === 'eval') {
    // eval [查询文件] [报告文件]：不给参数就跑常规集，便于跑一次性留出集。
    await runEval(rest[0] ? resolve(ROOT, rest[0]) : QUERIES_PATH, rest[1] ? resolve(ROOT, rest[1]) : REPORT_PATH);
    return;
  }
  if (command === 'eval-hard') {
    await runEval(HARD_QUERIES_PATH, HARD_REPORT_PATH);
    return;
  }
  if (command === 'check-expect') {
    runCheckExpect(rest[0] ? resolve(ROOT, rest[0]) : QUERIES_PATH);
    return;
  }
  usage();
  process.exitCode = 1;
}
main().catch((caught: unknown) => {
  console.error(errorText(caught));
  process.exitCode = 1;
});
