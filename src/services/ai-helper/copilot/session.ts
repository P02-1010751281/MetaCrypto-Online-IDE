/**
 * 提案卡片的**会话层**：把「读文本 → 校验 → 勾选 → 落地 → 审计」串成可测的纯逻辑。
 *
 * 为什么不在组件里直接拼：卡片要回答的问题（这份 JSON 是不是提案、哪些动作本会话接不了、
 * 应用后审计有没有落盘）都与渲染无关。把这些判断放进 `.vue` 就只能靠浏览器验收，
 * 而浏览器验收恰好是最贵、最难复跑的一层。
 *
 * 这里不 import Vue、DOM 或 Blockly：画布、运行、文件、快照、审计全部由调用方注入，
 * 单测用假端口即可覆盖「不支持的动作被拦下」「审计失败不改变落地结果」这类分支。
 */

import type { Action, ActionKind, ActionProposal, ProposalSummary } from '../action/schema';
import { dangerOf, summarizeProposal } from '../action/schema';
import { applyProposal } from '../action/apply';
import { buildAuditRecord } from '../action/audit';
import type { Digest } from '../action/audit';
import type {
  ApplyRequest,
  ApplyResult,
  AuditPort,
  AuditOutcome,
  AuditRecord,
  EditorPorts,
  SnapshotPort,
} from '../action/ports';
import type { ProposalContext, ProposalProblem } from '../action/validate';
import { validateProposal } from '../action/validate';

/**
 * 本会话接了哪些端口。没接的动作不进选择，也不能被选择——这是能力清单，不是提示文案：
 * 界面据此禁用行，`applySelection` 据此拒绝，两处同一个布尔。
 */
export interface ProposalSupport {
  /** `editor.run`：没有可调用「生成并运行」的句柄时为 false。 */
  readonly run: boolean;
  /** `file.write`：本仓当前没有项目内文本文件落点，恒为 false（见提案文档 §13.5）。 */
  readonly fileWrite: boolean;
}

export type ProposalRead =
  | { readonly ok: true; readonly proposal: ActionProposal; readonly summary: ProposalSummary }
  | {
      readonly ok: false;
      readonly problems: readonly ProposalProblem[];
      /** JSON 本身不合法时的信息；校验失败时缺省。 */
      readonly parseError?: string;
    };

/**
 * 一段文本 → 可勾选的提案。
 *
 * 解析失败与校验失败要分开报：前者用户能自己改（少个逗号），后者是提案内容的问题，
 * 混在一条消息里会让用户在两处都不知所措。
 */
export function readProposal(text: string, ctx: ProposalContext): ProposalRead {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    return {
      ok: false,
      problems: [],
      parseError: error instanceof Error ? error.message : String(error),
    };
  }
  const verdict = validateProposal(raw, ctx);
  if (!verdict.ok) return { ok: false, problems: verdict.problems };
  return { ok: true, proposal: verdict.proposal, summary: summarizeProposal(verdict.proposal) };
}

export interface UnsupportedAction {
  readonly index: number;
  readonly kind: ActionKind;
}

/** 提案里本会话接不了的动作（按提案顺序）。卡片把它们的勾选框禁用。 */
export function unsupportedActions(
  proposal: ActionProposal,
  support: ProposalSupport,
): UnsupportedAction[] {
  const out: UnsupportedAction[] = [];
  proposal.actions.forEach((action, index) => {
    if (action.kind === 'editor.run' && !support.run) out.push({ index, kind: action.kind });
    if (action.kind === 'file.write' && !support.fileWrite) out.push({ index, kind: action.kind });
  });
  return out;
}

/** 需要二次确认的动作下标（高危）。危险级来自数据，与落地层的判据是同一份。 */
export function highRiskIndexes(proposal: ActionProposal): number[] {
  const out: number[] = [];
  proposal.actions.forEach((action, index) => {
    if (dangerOf(action) === 'high') out.push(index);
  });
  return out;
}

export interface ApplyDeps {
  readonly ports: EditorPorts;
  readonly snapshot: SnapshotPort;
  readonly audit: AuditPort;
  readonly digest: Digest;
  readonly support: ProposalSupport;
  /** 注入时钟：同一份应用里快照时间与审计时间必须同源。 */
  readonly now: () => string;
}

export interface ApplyOutcome {
  readonly result: ApplyResult;
  /** 审计是否落盘。失败不改变落地结果——画布已经变了，如实显示比谎报更重要。 */
  readonly auditWritten: boolean;
}

export type ApplyAttempt =
  | { readonly status: 'blocked'; readonly unsupported: readonly UnsupportedAction[] }
  | { readonly status: 'done'; readonly outcome: ApplyOutcome };

/**
 * 应用勾选的动作并写一条审计。
 *
 * 入口处再拦一次「不支持的动作」：界面禁用只是界面，选择集可能来自脚本、回填或以后的
 * 自动流程；真正的门在数据这一层。
 */
export async function applySelection(
  proposal: ActionProposal,
  selection: readonly number[],
  doubleConfirmed: readonly number[],
  deps: ApplyDeps,
): Promise<ApplyAttempt> {
  const blocked = unsupportedActions(proposal, deps.support).filter((item) =>
    selection.includes(item.index),
  );
  if (blocked.length) return { status: 'blocked', unsupported: blocked };

  const request: ApplyRequest = { proposal, selection, doubleConfirmed, now: deps.now() };
  const result = await applyProposal(request, deps.ports, deps.snapshot);

  let auditWritten = true;
  try {
    await deps.audit.append(await buildAuditRecord(result, request, deps.digest));
  } catch (error) {
    console.warn('提案审计写入失败（落地结果不受影响）', error);
    auditWritten = false;
  }
  return { status: 'done', outcome: { result, auditWritten } };
}

/** 撤销一次 `applied`：没有快照就没有撤销目标，如实返回 false。 */
export function undoApplied(result: ApplyResult, snapshot: SnapshotPort): boolean {
  if (!result.snapshot) return false;
  try {
    return snapshot.restore(result.snapshot);
  } catch (error) {
    console.warn('撤销失败', error);
    return false;
  }
}

/** 一份提案在本浏览器里的历史应用；只带展示需要的字段（提案正文不在审计里）。 */
export interface PriorApplication {
  readonly at: string;
  readonly outcome: AuditOutcome;
  readonly actions: number;
}

/**
 * 同一份提案（按规范化串摘要比对）应用过哪些次，最新在前。
 *
 * 摘要相同即内容相同：导入的、生成的、重新排版过的同一份提案都落在同一个摘要上，所以
 * 「重复导入提示」不需要另建索引，直接筛审计记录即可。空数组表示没记录过——导入时的常态，
 * 调用方据此不显示提示。
 *
 * **只提示、不阻断**：提案是建议，重复应用也可能是用户想要的（先撤销再应用、换文件再试）。
 * 这里也不读提案正文，与审计「不落正文」的口径一致。
 */
export function priorApplications(
  records: readonly AuditRecord[],
  proposalDigest: string,
): PriorApplication[] {
  return records
    .filter((record) => record.proposalDigest === proposalDigest)
    .map((record) => ({ at: record.at, outcome: record.outcome, actions: record.actions.length }))
    .sort((left, right) => (left.at < right.at ? 1 : left.at > right.at ? -1 : 0));
}

/**
 * 动作目标的可读片段（块类型、`$a → $b.STATE`、字段赋值、路径……）。
 *
 * 只返回**数据**，不返回译文：文案键与排序属于界面层，这里保持纯字符串，
 * 单测也就能直接断言「卡片上写的是哪一个块」。
 */
export function actionTarget(action: Action): string {
  switch (action.kind) {
    case 'workspace.insertBlock':
      return action.blockType;
    case 'workspace.connect':
      // 语句链没有端口名：两端各只有一个上下连接，写出来是「A ↓ B」而不是「A → B.port」。
      return action.link === 'statement'
        ? `${action.from.ref} ↓ ${action.to.ref}`
        : `${action.from.ref} → ${action.to.ref}.${action.to.port}`;
    case 'workspace.setField':
      return `${action.target}.${action.field} = ${action.value}`;
    case 'workspace.deleteBlock':
      return action.target;
    case 'workspace.replace':
      return `${replaceBlockCount(action.state)} blocks`;
    case 'editor.run':
      return '';
    case 'file.write':
      return action.path;
  }
}

/** 整份替换状态里的块数：确认层要显示「将替换成几块」，与 `actionTarget` 同一份解析。 */
export function replaceBlockCount(state: unknown): number {
  const root = state as { blocks?: { blocks?: unknown } } | null;
  const blocks = root?.blocks?.blocks;
  return Array.isArray(blocks) ? blocks.length : 0;
}
