/**
 * D-3 动作提案的**审计记录构造**：纯函数，不碰 IndexedDB / fs / DOM。
 *
 * 审计是事后回查的唯一凭据，因此这里只回答两个问题：「这次应用的是哪份提案」
 * 与「每条动作最后怎么了」。前者用规范化串的摘要（`proposalDigest`），后者用
 * `AppliedAction` 的逐条结果；提案正文（写文件的内容、整份工作区状态）一律不进来。
 *
 * ## 为什么摘要输入是 `canonicalProposalJson` 而不是 `result.canonical`
 *
 * 规范化规则只该有一份（`schema.ts`）。审计若采信落地层递来的串，两边任何一次
 * 序列化差异都会让同一份提案在审计里对不上号；这里重算一遍，比较的始终是提案内容，
 * 不是它排版或传递的样子。
 *
 * ## 为什么时间要在 `await digest` 之前取
 *
 * 摘要可能是异步的（浏览器用 `crypto.subtle`）。若取时间放在哈希之后，慢哈希会把
 * 记录时间推到摘要完成的那一刻，事故时间线就会偏移；取「构造审计记录请求时」的时间
 * 才是可解释的。
 *
 * 真实存储由主线程的适配器负责（见 `audit-indexeddb.ts`），本文件只定义可测的纯逻辑。
 */

import { canonicalProposalJson } from './schema';
import type {
  AppliedAction,
  ApplyRequest,
  ApplyResult,
  AuditPort,
  AuditRecord,
} from './ports';

/** 摘要函数由调用方注入：浏览器用 `crypto.subtle`、脚本用 `node:crypto`，本层不绑定算法。 */
export type Digest = (text: string) => Promise<string>;

/** 审计表保留上限。超过就丢更早的，避免一次会话把浏览器存储写满。 */
export const AUDIT_LIMIT = 200;

/**
 * 只复制审计需要的字段，不整个透传 `AppliedAction`。
 *
 * 类型上 `AppliedAction` 只有 index/kind/status（另有可选的 blockId/detail），但运行时
 * 对象可能来自更宽松的构造（例如落地层顺手带上了 `value` / `content`）。审计记录要跨
 * 会话长期保存，逐字段重建才能保证「提案正文不进审计」不依赖调用方自觉。
 */
function copyAction(action: AppliedAction): AppliedAction {
  return {
    index: action.index,
    kind: action.kind,
    status: action.status,
    ...(action.blockId !== undefined ? { blockId: action.blockId } : {}),
    ...(action.detail !== undefined ? { detail: action.detail } : {}),
  };
}

/**
 * 一条应用结果 → 一条审计记录。
 *
 * 可选字段只在语义成立时出现，而不是赋 `undefined` 占位：`snapshotAt` 仅当真的取了快照，
 * `rolledBack` 仅在状态是 `aborted` 时出现——值 `false` 表示恢复失败，本身就是一条要留档的
 * 事实。这样序列化出来的记录没有空洞字段，回查脚本也不必区分「没发生」与「发生了但为 undefined」。
 */
export async function buildAuditRecord(
  result: ApplyResult,
  request: ApplyRequest,
  digest: Digest,
): Promise<AuditRecord> {
  const at = request.now ?? new Date().toISOString();
  const proposalDigest = await digest(canonicalProposalJson(request.proposal));
  return {
    at,
    // 复制范围而不是引用调用方的对象：记录可能比请求活得更久，不能让后续改动串进历史。
    scope: {
      projectId: request.proposal.scope.projectId,
      file: request.proposal.scope.file,
    },
    proposalDigest,
    outcome: result.status,
    actions: result.actions.map(copyAction),
    ...(result.snapshot !== null ? { snapshotAt: result.snapshot.takenAt } : {}),
    ...(result.status === 'aborted' ? { rolledBack: result.rolledBack } : {}),
  };
}

/** 内存端口：比 `AuditPort` 多读与清空，供单测和离线演示查看历史。 */
export interface MemoryAuditPort extends AuditPort {
  /** 最新在前。 */
  list(): readonly AuditRecord[];
  clear(): void;
}

/**
 * 创建内存审计端口。
 *
 * 初始数组先复制一份：调用方可能还持有它（例如测试里的 fixture 或演示数据），
 * `append` 不该悄悄把记录写回别人的数组。`list` 也返回副本，外部拿到的只读视图
 * 不能反向操作内部存储。
 */
export function createMemoryAuditPort(initial: AuditRecord[] = []): MemoryAuditPort {
  const records: AuditRecord[] = [...initial];
  return {
    async append(record) {
      records.push(record);
    },
    list() {
      // 追加顺序是时间顺序；展示要最新在前，所以反转副本而不是排序（同一时间的多条也稳定）。
      return [...records].reverse();
    },
    clear() {
      records.length = 0;
    },
  };
}

/**
 * 按时间保留最新 `limit` 条，其余丢弃；返回新数组，不改入参。
 *
 * 选择依据是 `at`，不是数组下标：审计表可能从持久层按「最新在前」读出，也可能由调用方
 * 按追加顺序传入，两种顺序都应该得到同一批「最新的 N 条」。返回时保留入参中的相对顺序，
 * 这样调用方的展示顺序不会被裁剪悄悄翻转。
 *
 * 同一时间（ISO 串相等）按下标判定：越靠后越新，与「追加即更新」的语义一致。
 */
export function trimAuditRecords(
  records: readonly AuditRecord[],
  limit = AUDIT_LIMIT,
): AuditRecord[] {
  if (limit <= 0) return [];
  if (records.length <= limit) return [...records];
  const ranked = records
    .map((record, index) => ({ record, index }))
    .sort((left, right) => {
      if (left.record.at < right.record.at) return -1;
      if (left.record.at > right.record.at) return 1;
      return left.index - right.index;
    });
  const kept = new Set(ranked.slice(ranked.length - limit).map((item) => item.index));
  return records.filter((_record, index) => kept.has(index));
}
