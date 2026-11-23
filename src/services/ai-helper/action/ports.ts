/**
 * 落地层的**端口契约**：画布、运行、文件、快照、审计。全部依赖注入。
 *
 * 为什么落地层不直接 import Blockly / IndexedDB / fetch：
 *
 * - 可测：单测用假画布（一个 JSON 字符串 + 几个计数器）就能断言「失败即整体回滚」，
 *   不需要浏览器；
 * - 可核：真浏览器验收里同一份 `applyProposal` 被接到真句柄上，行为由端口实现负责，
 *   语义只在这一层定义一次；
 * - 可控：端口是能力清单。模型产出的提案最终只能走到这些方法，多一个都调不到。
 *
 * ## 三态结果（不要合并成一个布尔）
 *
 * - `applied`：选中的动作全部成功，快照可用于撤销；
 * - `refused`：**预检不过**，画布零变化、没取快照（下标非法、空选择、高危动作没二次确认）；
 * - `aborted`：执行到某条失败，已恢复快照；`rolledBack` 表示恢复是否成功。
 *
 * 「部分应用」不存在：`aborted` 时不能留下前几条的效果，否则用户看到的勾选与画布状态会不一致，
 * 而那个缺口正是注入想利用的地方。
 */

import type { ActionKind, ActionProposal, ProposalScope } from './schema';

/** 画布写入口：细粒度四个 + 整份载入 + 导出（快照与回落都用导出）。 */
export interface CanvasPort {
  /** 当前画布序列化 JSON。同一状态必须导出同一份字节（快照撤销就是按字节比对）。 */
  exportJson(): string;
  /** 整份载入；失败返回 false（由实现负责自己的迁移与回滚）。 */
  loadJson(state: unknown): boolean;
  /** 插块；返回新块 id，失败返回 null。 */
  insertBlock(blockType: string, position?: { x: number; y: number }): string | null;
  /** 值输入连线：`fromBlockId` 的输出接进 `toBlockId` 的 `port`。 */
  connect(fromBlockId: string, toBlockId: string, port: string): boolean;
  /**
   * 语句链连线：`fromBlockId` 的下方接 `toBlockId` 的上方（next → previous）。
   *
   * 任一端已被占用就返回 false：端口没有「顶掉原连线」的语义，静默挪走用户自己的块
   * 等于执行了一条提案里没有的删除。
   */
  connectStatement(fromBlockId: string, toBlockId: string): boolean;
  setField(blockId: string, field: string, value: string): boolean;
  deleteBlock(blockId: string): boolean;
}

/** 生成并运行当前画布。失败（生成器没就绪、沙箱未加载）返回 false。 */
export interface RunPort {
  run(): boolean | Promise<boolean>;
}

/** 写项目文件（相对路径由校验层保证合法）。 */
export interface FilePort {
  write(path: string, content: string): boolean | Promise<boolean>;
}

export interface EditorPorts {
  canvas: CanvasPort;
  run: RunPort;
  files: FilePort;
}

/** 应用前快照：字节 + 取的时间 + 作用范围，足够在没有画布引用时也能核对来源。 */
export interface WorkspaceSnapshot {
  readonly takenAt: string;
  readonly scope: ProposalScope;
  readonly json: string;
}

/**
 * 快照端口：`take` 收导出串与作用范围，`restore` 自己负责回到画布。
 *
 * `takenAt` 由端口内部的注入时钟给（不在参数里传），这样单测能固定时间而调用方无需关心。
 */
export interface SnapshotPort {
  /**
   * `now` 由调用方透传（落地层把 `ApplyRequest.now` 传进来），缺省才用端口自己的时钟。
   * 这样同一份请求里的「快照时间」与「审计时间」来自同一个值，单测也能固定。
   */
  take(json: string, scope: ProposalScope, now?: string): WorkspaceSnapshot;
  restore(snapshot: WorkspaceSnapshot): boolean;
}

/** 单条动作的落地结果。`skipped` = 用户没勾，不是失败。 */
export interface AppliedAction {
  readonly index: number;
  readonly kind: ActionKind;
  readonly status: 'applied' | 'skipped' | 'failed';
  /** 插块成功后拿到的真实块 id，供审计与后续动作引用解析。 */
  readonly blockId?: string;
  /** 失败原因（人类可读，不含提案正文）。 */
  readonly detail?: string;
}

export type ApplyStatus = 'applied' | 'refused' | 'aborted';

export interface ApplyRequest {
  readonly proposal: ActionProposal;
  /** 勾选要应用的动作下标；未勾 = `skipped`。 */
  readonly selection: readonly number[];
  /** 已做二次确认的高危动作下标；缺失则整份 refused。 */
  readonly doubleConfirmed?: readonly number[];
  /** 注入时钟（ISO 串），审计与快照时间都用它，测试可固定。 */
  readonly now?: string;
}

export interface ApplyResult {
  readonly status: ApplyStatus;
  readonly actions: readonly AppliedAction[];
  /**
   * 应用前快照。只要取到过就非 null——`applied` 时它是撤销目标，`aborted` 时它是**唯一可重试的
   * 基线**（回滚失败尤其需要它，丢掉等于把用户困在坏状态里）。只有 `refused`（零动作）与
   * 「快照阶段就失败」两种情况为 null。
   */
  readonly snapshot: WorkspaceSnapshot | null;
  /** `aborted` 时快照是否恢复成功。 */
  readonly rolledBack: boolean;
  /** 提案的规范化串，审计与去重键的输入。 */
  readonly canonical: string;
}

export type AuditOutcome = ApplyStatus;

/**
 * 一条审计记录。不含提案正文原文，只留摘要与逐条结果。
 *
 * 只记 `snapshotAt` 而不另存快照范围：`apply.ts` 唯一入口决定了快照恒以 `proposal.scope`
 * 取（见 `applyProposal` 的预检后第一行），所以范围与记录里的 `scope` 必然一致；再存一份
 * 只会制造「两份范围不一致」这种本不该存在的状态。若将来允许多范围快照，再加字段。
 */
export interface AuditRecord {
  readonly at: string;
  readonly scope: ProposalScope;
  /** 提案规范化串的摘要（调用方注入哈希，`audit.ts` 不绑定具体算法）。 */
  readonly proposalDigest: string;
  readonly outcome: AuditOutcome;
  readonly actions: readonly AppliedAction[];
  readonly snapshotAt?: string;
  readonly rolledBack?: boolean;
}

/** 审计写入端口。实现可以是 IndexedDB、内存数组或测试替身。 */
export interface AuditPort {
  append(record: AuditRecord): Promise<void>;
}
