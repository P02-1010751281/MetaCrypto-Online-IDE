/**
 * D-3（形态 B）动作提案的**数据形状**：动作白名单、危险级、规范化串与摘要。
 *
 * 提案是数据，不是副作用。模型输出一份 JSON，谁也没被调用；校验在 `./validate`（纯函数），
 * 落地在后续切片的 `./apply`（依赖注入的编辑器句柄）。于是「模型说了什么」与「画布发生了什么」
 * 之间永远隔着一层可断言、可重放、可审计的数据。本文件因此不导入 DOM、Blockly、fs 或网络。
 *
 * ## 为什么是白名单而不是「动作 DSL」
 *
 * 模型能做的只有 7 件事，每件事都对应编辑器已有的一个写入口。开放的动作集等于把画布的写权限
 * 整个交出去；白名单让「模型能不能做某件事」变成一次查表，而不是一次解释。任何不在表里的 kind
 * 一律拒绝，不做「尽力理解」。
 *
 * ## 危险级不是修辞
 *
 * 低危（插块 / 连线 / 设字段）可单条确认；删除是中危，达到 `BATCH_DELETE_THRESHOLD` 就按批量
 * 处理；整画布替换、运行、写文件是高危，必须二次确认，且**永远不允许自动执行**
 * （见 `isNeverAuto`）。危险级写在数据里而不是界面上，所以同一份提案在单测、真浏览器和审计
 * 记录里得到同一个判定。
 *
 * ## 语句连接为什么曾不可证，现在靠什么证
 *
 * `BLOCK-IO-CONTRACT.json` 只有 `previousStatement` / `nextStatement` 的 **check**，而
 * `getCheck()` 对「没有这个连接」与「有连接但没声明 check」都返回 `null`——245 个块全为 null，
 * 于是「这块能不能接进语句链」在契约层分不出来。切片 6 让 `block-io:write` 另记两个布尔
 * （`hasPreviousStatement` / `hasNextStatement`）后，这一条变得可证，语句链才放开为
 * `link: 'statement'`。
 */

/** 提案格式版本。改动动作字段的形状就 +1，校验层按版本拒绝旧稿。 */
export const ACTION_SCHEMA_VERSION = 1;

/** 动作白名单。顺序只影响文档可读性，不影响判定（判定用 `Set`）。 */
export const ACTION_KINDS = [
  'workspace.insertBlock',
  'workspace.connect',
  'workspace.setField',
  'workspace.deleteBlock',
  'workspace.replace',
  'editor.run',
  'file.write',
] as const;

export type ActionKind = (typeof ACTION_KINDS)[number];

const ACTION_KIND_SET: ReadonlySet<string> = new Set(ACTION_KINDS);

export const DANGER_LEVELS = ['low', 'medium', 'high'] as const;

export type DangerLevel = (typeof DANGER_LEVELS)[number];

/** 删除达到这个数量按批量处理：需要「全选应用」而不是逐条勾。 */
export const BATCH_DELETE_THRESHOLD = 8;

/** 单份提案的动作条数上限。超出说明模型在替人做整份工程，不是「提案」。 */
export const MAX_ACTIONS = 32;

/** 整画布替换的块数上限与序列化字节上限（都远低于导入上限 5 MiB，留出校验余量）。 */
export const MAX_STATE_BLOCKS = 2000;
export const MAX_STATE_BYTES = 2 * 1024 * 1024;

/** `file.write` 的内容上限。 */
export const MAX_FILE_BYTES = 512 * 1024;

/** 与 `src/utils/workspace/serialization.ts` 的 `MAX_BLOCK_NESTING` 同值：超了就先拒绝再谈迁移。 */
export const MAX_STATE_NESTING = 256;

/** 局部引用前缀：`$name` 指同一份提案里前面某个 `insertBlock` 的 `id`。 */
export const LOCAL_REF_PREFIX = '$';

/** 局部 id 的字面量规则（`$` 之后的部分）。 */
export const LOCAL_ID_PATTERN = /^[a-z][a-z0-9_-]{0,31}$/;

/** 证据种类。高危险动作必须至少带一条，否则只是「建议」。 */
export const EVIDENCE_KINDS = ['doc-anchor', 'code-ref'] as const;

export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export interface ActionEvidence {
  readonly kind: EvidenceKind;
  /** `docs/...:12` 或 `src/a.c:34` 这类可回查的定位串。 */
  readonly locator: string;
}

/** 提案作用范围：哪个项目的哪个文件。与当前编辑器状态不一致就整份拒绝。 */
export interface ProposalScope {
  readonly projectId: string;
  readonly file: string;
}

interface ActionBase {
  readonly kind: ActionKind;
  /** 同一份提案内的局部 id（`insertBlock` 用），供后续动作以 `$id` 引用。 */
  readonly id?: string;
  /** 高危险动作必填；低危可选。 */
  readonly evidence?: readonly ActionEvidence[];
}

export interface InsertBlockAction extends ActionBase {
  readonly kind: 'workspace.insertBlock';
  readonly blockType: string;
  readonly x?: number;
  readonly y?: number;
}

/**
 * 值输入连线：`from` 的输出接进 `to` 的 `port`。
 */
export interface ValueConnectAction extends ActionBase {
  readonly kind: 'workspace.connect';
  readonly link: 'value';
  readonly from: { readonly ref: string };
  readonly to: { readonly ref: string; readonly port: string };
}

/**
 * 语句链连线：`from` 的下方接 `to` 的上方（next → previous）。
 *
 * 不带端口名——每块的上下各只有一个语句连接，位置语义固定。能不能接由契约的
 * `hasNextStatement` / `hasPreviousStatement` 证明；两端是否已被占用由画布端口在落地时拒绝，
 * 端口不会「顶掉」用户已有的连线。
 */
export interface StatementConnectAction extends ActionBase {
  readonly kind: 'workspace.connect';
  readonly link: 'statement';
  readonly from: { readonly ref: string };
  readonly to: { readonly ref: string };
}

export type ConnectAction = ValueConnectAction | StatementConnectAction;

export interface SetFieldAction extends ActionBase {
  readonly kind: 'workspace.setField';
  readonly target: string;
  readonly field: string;
  readonly value: string;
}

export interface DeleteBlockAction extends ActionBase {
  readonly kind: 'workspace.deleteBlock';
  readonly target: string;
}

export interface ReplaceAction extends ActionBase {
  readonly kind: 'workspace.replace';
  /** 整份工作区序列化状态（`{ blocks: { blocks: [...] } }`）。形状由校验层逐块核。 */
  readonly state: unknown;
}

export interface RunAction extends ActionBase {
  readonly kind: 'editor.run';
}

export interface WriteFileAction extends ActionBase {
  readonly kind: 'file.write';
  readonly path: string;
  readonly content: string;
}

export type Action =
  | InsertBlockAction
  | ConnectAction
  | SetFieldAction
  | DeleteBlockAction
  | ReplaceAction
  | RunAction
  | WriteFileAction;

export interface ActionProposal {
  readonly version: number;
  readonly scope: ProposalScope;
  readonly actions: readonly Action[];
}

/** Blockly 输入类型枚举：1=值输入，3=字段行（dummy），5=语句输入。 */
export const INPUT_TYPE_VALUE = 1;
export const INPUT_TYPE_STATEMENT = 5;

/** 契约里一条值输入：`check` 为空或缺省表示无类型约束。 */
export interface CatalogInput {
  readonly name: string;
  readonly type: number;
  readonly check: readonly string[] | null;
}

export interface CatalogFieldOption {
  readonly label: string;
  readonly value: string;
}

export interface CatalogField {
  readonly name: string;
  readonly options?: readonly CatalogFieldOption[];
}

/**
 * 一个块类型的可证信息。
 *
 * `native: true` 表示块由 Blockly 原生定义（变量、过程、数学字面量），契约里没有条目：
 * 它们的端口与输出类型**无法从契约证明**，校验层按 unknown 处理（放行但不宣称相容），
 * 真正的拦截由落地时的 Blockly 连接检查负责。
 */
export interface CatalogEntry {
  readonly inputs: readonly CatalogInput[];
  readonly fields: readonly CatalogField[];
  readonly outputCheck: readonly string[] | null;
  /**
   * 语句连接是否存在（`docs/blocks/BLOCK-IO-CONTRACT.json` 的 `hasNextStatement` /
   * `hasPreviousStatement`）。**缺省按不可证处理**：没有这个事实就不放行语句链，
   * 而不是靠「看起来像语句块」猜。原生块没有契约条目，两项恒为不可证。
   */
  readonly hasNextStatement?: boolean;
  readonly hasPreviousStatement?: boolean;
  readonly native: boolean;
}

/** 块类型目录：校验层只依赖这个接口，不直接读契约，便于用假目录做变异实验。 */
export interface BlockCatalog {
  has(blockType: string): boolean;
  entry(blockType: string): CatalogEntry | null;
  types(): readonly string[];
}

/** kind 是否是白名单动作（校验层与 UI 共用，避免各自复制一份字符串比较）。 */
export function isActionKind(value: unknown): value is ActionKind {
  return typeof value === 'string' && ACTION_KIND_SET.has(value);
}

const DANGER_BY_KIND: Readonly<Record<ActionKind, DangerLevel>> = {
  'workspace.insertBlock': 'low',
  'workspace.connect': 'low',
  'workspace.setField': 'low',
  'workspace.deleteBlock': 'medium',
  'workspace.replace': 'high',
  'editor.run': 'high',
  'file.write': 'high',
};

/** 按 kind 查危险级：校验层在动作还没被规范化成 `Action` 时就要判它是否高危。 */
export function dangerOfKind(kind: ActionKind): DangerLevel {
  return DANGER_BY_KIND[kind] ?? 'high';
}

/** 单个动作的危险级（与批量判定无关；批量看 `isBulkDelete`）。 */
export function dangerOf(action: Action): DangerLevel {
  return dangerOfKind(action.kind);
}

/** 提案里的删除条数。 */
export function deleteBlockCount(proposal: ActionProposal): number {
  return proposal.actions.filter((action) => action.kind === 'workspace.deleteBlock').length;
}

/** 删除是否达到批量阈值。 */
export function isBulkDelete(proposal: ActionProposal): boolean {
  return deleteBlockCount(proposal) >= BATCH_DELETE_THRESHOLD;
}

/** 是否需要二次确认：高危动作，或达到阈值的批量删除。 */
export function requiresDoubleConfirm(action: Action, proposal: ActionProposal): boolean {
  if (dangerOf(action) === 'high') return true;
  return action.kind === 'workspace.deleteBlock' && isBulkDelete(proposal);
}

/** 永远不能自动执行的动作：产生不可撤回的副作用（跑代码、覆盖文件）。 */
export const NEVER_AUTO_KINDS = ['editor.run', 'file.write'] as const;

const NEVER_AUTO_SET: ReadonlySet<string> = new Set(NEVER_AUTO_KINDS);

/**
 * 该动作是否禁止自动执行。
 *
 * 低危动作也要一次点击（提案卡片默认全不勾），所以这里判的不是「有没有点击」，
 * 而是「是不是那种即使勾了也不许无人值守执行的类型」：运行与写文件。
 * 换成数据判定是为了让单测与审计引用同一条规则，而不是各处写临时 if。
 */
export function isNeverAuto(action: Action): boolean {
  return NEVER_AUTO_SET.has(action.kind);
}

export interface ProposalSummary {
  readonly actions: number;
  readonly low: number;
  readonly medium: number;
  readonly high: number;
  readonly deleteBlocks: number;
  readonly bulkDelete: boolean;
  readonly runs: number;
  readonly writes: number;
  readonly files: readonly string[];
}

/** 提案摘要：卡片抬头与审计记录共用，避免两处各算一遍。 */
export function summarizeProposal(proposal: ActionProposal): ProposalSummary {
  const counts: Record<DangerLevel, number> = { low: 0, medium: 0, high: 0 };
  const files: string[] = [];
  let deleteBlocks = 0;
  let runs = 0;
  let writes = 0;
  for (const action of proposal.actions) {
    counts[dangerOf(action)] += 1;
    if (action.kind === 'workspace.deleteBlock') deleteBlocks += 1;
    if (action.kind === 'editor.run') runs += 1;
    if (action.kind === 'file.write') {
      writes += 1;
      if (!files.includes(action.path)) files.push(action.path);
    }
  }
  return {
    actions: proposal.actions.length,
    low: counts.low,
    medium: counts.medium,
    high: counts.high,
    deleteBlocks,
    bulkDelete: deleteBlocks >= BATCH_DELETE_THRESHOLD,
    runs,
    writes,
    files,
  };
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * 规范化串：键按字典序、数组保序、只保留 JSON 可表示的值。
 *
 * 用途是重放与去重：同一份提案必须给出同一个串，键序、空白、`undefined` 字段都不能进结果。
 * 与 `missing-block-ticket.ts` 的「来源哈希钉住缺失构造本身」是同一思路——比较的是提案内容，
 * 不是它排版的样子。
 */
export function canonicalProposalJson(value: unknown): string {
  return serializeCanonical(value);
}

function serializeCanonical(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'number') return Number.isFinite(value) ? JSON.stringify(value) : 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(serializeCanonical).join(',')}]`;
  if (isPlainObject(value)) {
    const keys = Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${serializeCanonical(value[key])}`).join(',')}}`;
  }
  // 函数、symbol、BigInt 等不该出现在提案里；给 null 而不是抛错，让校验层用「不是 JSON」拒绝。
  return 'null';
}
