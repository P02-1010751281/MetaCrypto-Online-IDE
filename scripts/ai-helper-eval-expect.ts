/**
 * 任务式问法集的 `expect` 三档解析与**内容校验**（R3 任务集规格 §2、§4.2、§8 第 2 步）。
 *
 * 为什么单列一个文件：`scripts/ai-helper-blocksearch.ts` 已 391 行，把三档解析塞进去会
 * 同时压 R-FILE-01 的余量并把「评测口径」和「索引构建」混在一处。这里只做纯函数：
 * 输入一条 `expect` 值与一份校验上下文，输出规范化后的三档对象，或抛出 `ExpectError`。
 *
 * 三档（互斥，每题有且只有一档）：
 *   blocks —— 期望原子块；`blocks` 里任一进前五即命中（与旧集 `expect: string[]` 同口径）。
 *   demo   —— 期望已过向量回归的组合；自动段只证明「零件找得到」，不证明整体对。
 *   none   —— 期望「仓库里没有现成块」；A 段依赖产品级拒答功能，**2026-11-26 起可机器判**
 *            （`searchWithAbsence()` 返回 `absence`），但**仍不计入通过率**：解除条件是
 *            「components 人工抽检做过并记录抽检人与题号」，不是「功能落地」。
 *
 * 向后兼容：裸 `string[]` 原序规范化成 `{ kind: 'blocks', blocks: [...] }`，五套旧集
 * （95 题）不改一个字节。旧集同时**也要过**内容校验——实测 95 题的期望块全在 257 块索引里，
 * 所以这条不会误伤；真出现不在索引的块名，那本来就是坏题，应当报错而不是静默算 0 分。
 *
 * 校验器能查与不能查（规格 §4.2 第 5 条，2026-11-25 评审记录）：
 *   能查 —— 「这道题写得自洽吗」：块名在索引、`requiredBlocks` ⊆ demo 实际用到的块、
 *           `components` ≥ 2、`witness` 必填且与当前索引一致、`demo` 已登记且用到 ≥2 个块。
 *   不能查 —— 「你该不该选这一档」。`GCM 认证加密怎么搭` 写成 `demo` +
 *           `requiredBlocks: ["gcm_encrypt"]` 会通过全部自洽检查，但该 demo 只用 1 个块，
 *           按 §4.2 第 4 条它应归 `blocks` 档。档位归属只能人签核（`source` / `signedBy`）。
 *
 * 规则出处：`experiments/ai-helper-2026-11-14/proposals/R3-TASK-SET-SPEC.md`。
 * 评审依据：`experiments/ai-helper-2026-11-14/advisory-r4/`（四席，其中 AES 反例是本轮实测）。
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { IndexObjectType } from '@/services/ai-helper/block-search';

/** 通用 Blockly 脚手架块：它们出现在 demo 里不代表该 demo 用到了密码原语。 */
export const SCAFFOLD_BLOCK_TYPES: ReadonlySet<string> = new Set([
  'data_value',
  'math_number',
  'math_arithmetic',
  'math_modulo',
  'math_random_int',
  'text',
  'text_join',
  'logic_boolean',
  'logic_compare',
  'controls_if',
  'variables_get',
  'variables_set',
  'procedures_defreturn',
  'procedures_callreturn',
]);

/** `demo` 档要求演示实际用到 ≥2 个索引内非脚手架块（规格 §4.2 第 4 条）。 */
export const MIN_DEMO_BLOCKS = 2;

/**
 * `blocks` 档的答案单位：声明「答案对象属于哪个命名空间」——
 *   `contract`：契约块（288 个，索引里 `objectType: 'contract'`）；
 *   `template`：procedure 模板（能由基元搭出的组合，30 个）。
 * 注意它**不表示代数上是否可约**：契约里也有整算法黑盒（`rsa_sign`、`mldsa_sign`），
 * 它们仍是单个契约对象。原语/整算法那一维属于块层审计（状态文档 §8–§11），不在这格里。
 * 裸 `string[]`（旧集）记空串 = 未声明。
 */
export type AnswerUnit = 'contract' | 'template';

export interface BlocksExpect {
  kind: 'blocks';
  blocks: string[];
  unit: AnswerUnit | '';
  source: string;
  signedBy: string;
}

export interface DemoExpect {
  kind: 'demo';
  demo: string;
  requiredBlocks: string[];
  source: string;
  signedBy: string;
}

export interface NoneWitness {
  indexBlockTypes: number;
  commit: string;
  evidence: string;
  /** Ｂ 段要判「前五不出现哪些块」，缺这一项时 B 段不可判（规格 §2.3）。 */
  misleading?: string[];
}

export interface NoneExpect {
  kind: 'none';
  components: string[];
  witness: NoneWitness;
  source: string;
  signedBy: string;
}

export type ExpectSpec = BlocksExpect | DemoExpect | NoneExpect;

export interface ExpectContext {
  /** 当前索引里的全部 blockType。 */
  indexed: ReadonlySet<string>;
  /** 当前索引块数，用于判 `witness.indexBlockTypes` 是否过期。 */
  currentIndexBlockTypes: number;
  /** `demos/tests.json` 登记的键集合（如 `procedures/GCM-Encrypt.json`）。 */
  registeredDemos: ReadonlySet<string>;
  /** 取某个已登记 demo 实际出现的块类型；未登记或读不到时返回 `null`。 */
  demoBlockTypes: (demoPath: string) => string[] | null;
  /** 取某块在对象模型里的层级（索引里的 `objectType`）；不在索引时返回 `undefined`。 */
  objectTypeOf: (blockType: string) => IndexObjectType | undefined;
}

export class ExpectError extends Error {
  readonly issues: string[];

  constructor(label: string, issues: string[]) {
    super(`${label}：${issues.join('；')}`);
    this.name = 'ExpectError';
    this.issues = issues;
  }
}

/** 档位字段 → 档位名：`none` 档的判别字段叫 `components`，不是 `none`。 */
const FIELD_TO_KIND: Readonly<Record<string, 'blocks' | 'demo' | 'none'>> = {
  blocks: 'blocks',
  demo: 'demo',
  components: 'none',
};
const KIND_KEYS = Object.keys(FIELD_TO_KIND);
const COMMIT_PATTERN = /^[0-9a-f]{7,40}$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isNonEmptyString = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

function stringList(value: unknown, field: string, issues: string[]): string[] {
  if (!Array.isArray(value)) {
    issues.push(`${field} 必须是字符串数组`);
    return [];
  }
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') issues.push(`${field} 含非字符串项：${JSON.stringify(item)}`);
    else out.push(item);
  }
  return out;
}

/** 递归取工作区 JSON 里出现的全部块类型（`next` 与 `inputs` 都是 `{block: …}` 包装）。 */
export function workspaceBlockTypes(doc: unknown): string[] {
  const types = new Set<string>();
  const child = (value: unknown): unknown =>
    isRecord(value) && 'block' in value ? (value as { block: unknown }).block : value;
  const visit = (node: unknown): void => {
    if (!isRecord(node)) return;
    const type = node.type;
    if (typeof type === 'string') types.add(type);
    const next = node.next;
    if (next !== undefined) visit(child(next));
    const inputs = node.inputs;
    if (isRecord(inputs)) for (const value of Object.values(inputs)) visit(child(value));
  };
  const blocks = isRecord(doc) && isRecord(doc.blocks) ? doc.blocks.blocks : undefined;
  if (Array.isArray(blocks)) for (const node of blocks) visit(node);
  return [...types].sort();
}

/** demo 眼里「真正的密码积木」= 落在索引里、且不是通用脚手架的那些。 */
export function substantiveDemoBlocks(types: string[], context: ExpectContext): string[] {
  return types.filter((type) => context.indexed.has(type) && !SCAFFOLD_BLOCK_TYPES.has(type));
}

function checkIndexed(types: string[], field: string, context: ExpectContext, issues: string[]): void {
  for (const type of types) {
    if (!context.indexed.has(type)) issues.push(`${field} 的 ${type} 不在索引里（索引 ${context.currentIndexBlockTypes} 块）`);
  }
}

/** 答案单位与对象层级同名同义：`contract` ↔ contract，`template` ↔ template。 */
function checkAnswerUnit(unit: AnswerUnit, types: string[], context: ExpectContext, issues: string[]): void {
  for (const type of types) {
    const actual = context.objectTypeOf(type);
    if (actual === unit) continue;
    issues.push(
      `unit=${unit} 要求 objectType=${unit}，但 ${type} 是 ${actual ?? '未知层级'}（contract 只收契约块，template 只收 procedure 模板；compat/native 两个单位都不收）`,
    );
  }
}

function detectKind(raw: Record<string, unknown>, issues: string[]): string | null {
  const declared = raw.kind;
  if (declared !== undefined && typeof declared !== 'string') {
    issues.push(`kind 必须是字符串，收到 ${JSON.stringify(declared)}`);
    return null;
  }
  const present = KIND_KEYS.filter((key) => raw[key] !== undefined);
  const impliedKind = present.length === 1 ? FIELD_TO_KIND[present[0]] : null;
  if (present.length > 1) {
    // 「两档并存」是规格明令禁止的假题形态，必须报错而不是取其一。
    issues.push(`同一题出现多个档位字段：${present.join(' / ')}（三档互斥）`);
    return null;
  }
  if (typeof declared === 'string') {
    if (!['blocks', 'demo', 'none'].includes(declared)) {
      issues.push(`未知 kind：${declared}（只认 blocks / demo / none）`);
      return null;
    }
    if (impliedKind && impliedKind !== declared) {
      issues.push(`kind=${declared} 与字段 ${present[0]} 不一致（该字段对应 ${impliedKind} 档）`);
      return null;
    }
    return declared;
  }
  // 未写 kind：按唯一出现的档位字段推断，这是给出可读报错，不是放宽互斥检查。
  if (impliedKind) {
    issues.push(`缺少 kind 字段（据字段 ${present[0]} 推断为 ${impliedKind}）`);
    return null;
  }
  issues.push('缺少 kind 字段，也没有 blocks / demo / components 之一');
  return null;
}

function readScoreFields(raw: Record<string, unknown>, issues: string[]): { source: string; signedBy: string } {
  const source = raw.source;
  const signedBy = raw.signedBy;
  if (!isNonEmptyString(source)) issues.push('缺少 source（谁出的题面，规格 §4.2 第 5 条）');
  if (!isNonEmptyString(signedBy)) issues.push('缺少 signedBy（谁签核了档位，规格 §4.2 第 5 条）');
  return { source: isNonEmptyString(source) ? source : '', signedBy: isNonEmptyString(signedBy) ? signedBy : '' };
}

function normalizeBlocks(raw: Record<string, unknown>, context: ExpectContext, issues: string[]): BlocksExpect | null {
  const blocks = stringList(raw.blocks, 'blocks', issues);
  if (Array.isArray(raw.blocks) && blocks.length === 0) {
    issues.push('blocks 不得为空数组（空数组等于任何答案都不命中，无法判分）');
  }
  checkIndexed(blocks, 'blocks', context, issues);
  // 显式写的对象必须声明答案单位；裸 `string[]` 是旧集形态，走另一条分支、记空串。
  const rawUnit = raw.unit;
  let unit: AnswerUnit | '' = '';
  if (rawUnit === undefined) {
    issues.push('缺少 unit（blocks 档要声明答案单位：contract=契约块 / template=procedure 模板）');
  } else if (rawUnit !== 'contract' && rawUnit !== 'template') {
    issues.push(`unit 只能是 contract 或 template，收到 ${JSON.stringify(rawUnit)}`);
  } else {
    unit = rawUnit;
    checkAnswerUnit(unit, blocks, context, issues);
  }
  const { source, signedBy } = readScoreFields(raw, issues);
  if (issues.length) return null;
  return { kind: 'blocks', blocks, unit, source, signedBy };
}

function normalizeDemo(raw: Record<string, unknown>, context: ExpectContext, issues: string[]): DemoExpect | null {
  const demo = raw.demo;
  const demoPath = isNonEmptyString(demo) ? demo : '';
  if (!demoPath) issues.push('缺少 demo（取值为 demos/procedures/ 下的文件，如 procedures/GCM-Encrypt.json）');
  let actual: string[] = [];
  if (demoPath) {
    if (!context.registeredDemos.has(demoPath)) {
      issues.push(`demo 未在 demos/tests.json 登记：${demoPath}`);
    } else {
      const found = context.demoBlockTypes(demoPath);
      if (!found) issues.push(`读不到 demo 工作区：${demoPath}`);
      else actual = found;
    }
  }
  const requiredBlocks = stringList(raw.requiredBlocks, 'requiredBlocks', issues);
  if (Array.isArray(raw.requiredBlocks) && requiredBlocks.length === 0) {
    issues.push('requiredBlocks 不得为空数组（空集合下自动段恒真）');
  }
  checkIndexed(requiredBlocks, 'requiredBlocks', context, issues);
  if (actual.length) {
    const actualSet = new Set(actual);
    for (const type of requiredBlocks) {
      if (!actualSet.has(type)) issues.push(`requiredBlocks 的 ${type} 不是该 demo 实际用到的块（假依赖）`);
    }
    const substantive = substantiveDemoBlocks(actual, context);
    if (substantive.length < MIN_DEMO_BLOCKS) {
      issues.push(
        `该 demo 只用到 ${substantive.length} 个索引内非脚手架块（${substantive.join(', ') || '无'}），` +
          `低于 demo 档下限 ${MIN_DEMO_BLOCKS}；按规格 §4.2 第 4 条应归 blocks 档`,
      );
    }
  }
  const { source, signedBy } = readScoreFields(raw, issues);
  if (issues.length) return null;
  return { kind: 'demo', demo: demoPath, requiredBlocks, source, signedBy };
}

function normalizeNone(raw: Record<string, unknown>, context: ExpectContext, issues: string[]): NoneExpect | null {
  const components = stringList(raw.components, 'components', issues);
  if (Array.isArray(raw.components) && components.length < MIN_DEMO_BLOCKS) {
    issues.push(
      `components 至少 ${MIN_DEMO_BLOCKS} 项，收到 ${components.length}（裸 none 不可判：` +
        '判「前五里没有正确块」会让任何错答案都算通过）',
    );
  }
  checkIndexed(components, 'components', context, issues);
  const witness = raw.witness;
  let parsed: NoneWitness | null = null;
  if (!isRecord(witness)) {
    issues.push('缺少 witness（none 档必须记判定依据的仓库状态）');
  } else {
    const indexBlockTypes = witness.indexBlockTypes;
    const commit = witness.commit;
    const evidence = witness.evidence;
    if (typeof indexBlockTypes !== 'number' || !Number.isInteger(indexBlockTypes)) {
      issues.push('witness.indexBlockTypes 必须是整数');
    } else if (indexBlockTypes !== context.currentIndexBlockTypes) {
      issues.push(
        `witness.indexBlockTypes=${indexBlockTypes} 与当前索引 ${context.currentIndexBlockTypes} 不一致：题目已过期，须重出`,
      );
    }
    if (!isNonEmptyString(commit)) issues.push('witness.commit 必填（不许留 "<sha>" 这类占位）');
    else if (!COMMIT_PATTERN.test(commit.trim())) {
      issues.push(`witness.commit 不是 7–40 位小写十六进制：${commit}（占位符会被当成已填而溜过校验）`);
    }
    if (!isNonEmptyString(evidence)) issues.push('witness.evidence 必填');
    let misleading: string[] | undefined;
    if (witness.misleading !== undefined) {
      misleading = stringList(witness.misleading, 'witness.misleading', issues);
      checkIndexed(misleading, 'witness.misleading', context, issues);
    }
    if (
      typeof indexBlockTypes === 'number' &&
      isNonEmptyString(commit) &&
      isNonEmptyString(evidence)
    ) {
      parsed = { indexBlockTypes, commit: commit.trim(), evidence };
      if (misleading) parsed.misleading = misleading;
    }
  }
  const { source, signedBy } = readScoreFields(raw, issues);
  if (issues.length || !parsed) return null;
  return { kind: 'none', components, witness: parsed, source, signedBy };
}

/**
 * 把一条 `expect` 值规范化成三档对象。裸 `string[]` 等价于 `blocks` 档（向后兼容）。
 * 任何不自洽都抛 `ExpectError`，`issues` 里是可直接贴进报告的逐条原因。
 */
export function normalizeExpect(raw: unknown, context: ExpectContext, label = 'expect'): ExpectSpec {
  if (Array.isArray(raw)) {
    const issues: string[] = [];
    const blocks = stringList(raw, 'expect', issues);
    if (blocks.length === 0) {
      issues.push('空数组：裸 none 不可判（见规格 §2.3），要表达「没有现成块」请写完整的 none 对象');
    }
    checkIndexed(blocks, 'expect', context, issues);
    // 裸数组没有 unit 字段，但规格 §2.1 的档名就是「期望是原子块」——按定义核层级，
    // 不要求补签核字段，也不把「没声明」说成「声明了 atomic」。
    for (const type of blocks) {
      const actual = context.objectTypeOf(type);
      if (actual !== 'contract') {
        issues.push(`旧集按规格 §2.1 视为契约块，但 ${type} 是 ${actual ?? '未知层级'}（模板请改成带 unit 的对象）`);
      }
    }
    if (issues.length) throw new ExpectError(label, issues);
    // 旧集是冻结的，没有 source / signedBy；这里不编造，留空串并在报告口径里注明。
    // 同样不伪标答案单位：裸数组只说明「期望这些块」，不说明它属于哪一层。
    return { kind: 'blocks', blocks, unit: '', source: '', signedBy: '' };
  }
  if (!isRecord(raw)) {
    throw new ExpectError(label, [`expect 必须是字符串数组或三档对象，收到 ${raw === null ? 'null' : typeof raw}`]);
  }
  const issues: string[] = [];
  const kind = detectKind(raw, issues);
  if (!kind) throw new ExpectError(label, issues);
  const spec =
    kind === 'blocks'
      ? normalizeBlocks(raw, context, issues)
      : kind === 'demo'
        ? normalizeDemo(raw, context, issues)
        : normalizeNone(raw, context, issues);
  if (!spec) throw new ExpectError(label, issues);
  return spec;
}

/** 从仓库根读索引与 demo 登记表，构造校验上下文。脚本与单测共用。 */
export function loadExpectContext(root: string): ExpectContext {
  const indexPath = resolve(root, 'src/services/ai-helper/block-index.json');
  const testsPath = resolve(root, 'demos/tests.json');
  const index = JSON.parse(readFileSync(indexPath, 'utf8')) as {
    stats?: { blockTypes?: number };
    blocks?: Array<{ blockType?: unknown; objectType?: unknown }>;
  };
  const blocks = Array.isArray(index.blocks) ? index.blocks : [];
  const indexed = new Set<string>();
  const objectTypes = new Map<string, IndexObjectType>();
  for (const entry of blocks) {
    if (typeof entry.blockType !== 'string') continue;
    indexed.add(entry.blockType);
    const objectType = entry.objectType;
    if (objectType === 'contract' || objectType === 'template' || objectType === 'compat' || objectType === 'native') {
      objectTypes.set(entry.blockType, objectType);
    }
  }
  const objectTypeOf = (blockType: string): IndexObjectType | undefined => objectTypes.get(blockType);
  const registry = JSON.parse(readFileSync(testsPath, 'utf8')) as Record<string, unknown>;
  const registeredDemos = new Set(Object.keys(registry));
  const cache = new Map<string, string[] | null>();
  const demoBlockTypes = (demoPath: string): string[] | null => {
    const cached = cache.get(demoPath);
    if (cached !== undefined) return cached;
    const file = resolve(root, 'demos', demoPath);
    const value = existsSync(file) ? workspaceBlockTypes(JSON.parse(readFileSync(file, 'utf8'))) : null;
    cache.set(demoPath, value);
    return value;
  };
  return {
    indexed,
    currentIndexBlockTypes: typeof index.stats?.blockTypes === 'number' ? index.stats.blockTypes : indexed.size,
    registeredDemos,
    demoBlockTypes,
    objectTypeOf,
  };
}

// ---------------------------------------------------------------- none 档 A 段判据
//
// 规格 §2.3 的 A 段：「输出是否给出组合提示（含『没有现成块』这层意思 + 至少列出 2 个
// `components`）」。2026-11-26 拒答功能落地后这两半都可机器判：
//   - 「这层意思」→ `searchWithAbsence()` 的 `absence != null`
//   - `components` → `absence.existingBlocks`（全部是索引里真实存在的块名）
//
// 但**它不计入通过率**：解除条件是「components 人工抽检做过并记录抽检人与题号」，
// 不是「功能落地」——「这些块能否真拼出目标」无从机器验证（规格 §2.3 第 153 行）。
//
// 为什么抽成纯函数：判据若内联在 `runEval` 里就没法单测，而它恰恰是「none 题不许
// 变成永远通过的假题」那条硬约束的落点，必须有独立的阴性对照。

/** A 段判定结果；`shortfall` 为 `null` 表示满足。 */
export interface NoneASegmentVerdict {
  satisfied: boolean;
  /** `null` 表示满足；否则说明哪一半不成立。 */
  shortfall: 'no-absence' | 'components<2' | null;
  components: string[];
}

/**
 * 判一条 `none` 题是否满足 A 段。
 *
 * `absence` 传 `null` 表示判据没报缺席——那这条查询根本不该是 `none` 档
 * （功能被接住了，或没点名算法），A 段直接不成立，不去看 components。
 */
export function judgeNoneASegment(absence: { existingBlocks: readonly string[] } | null): NoneASegmentVerdict {
  const components = absence ? [...absence.existingBlocks] : [];
  if (!absence) return { satisfied: false, shortfall: 'no-absence', components };
  const satisfied = components.length >= MIN_DEMO_BLOCKS;
  return { satisfied, shortfall: satisfied ? null : 'components<2', components };
}
