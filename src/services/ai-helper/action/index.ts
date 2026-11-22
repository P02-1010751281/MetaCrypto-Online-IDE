/**
 * D-3（形态 B）动作提案层的公共入口。
 *
 * 三层都在这里：`schema` / `validate`（数据与校验）、`apply` / `snapshot`（落地与回退）、
 * `audit`（审计）。落地层不直接 import Blockly / IndexedDB：它只认 `ports.ts` 里的端口，
 * 所以这里的导出不包含任何浏览器对象，测试与脚本用假端口就能跑完整链路。
 *
 * 入口顺序即调用顺序：`validateProposal` → `applyProposal` → `buildAuditRecord`。
 * 任何上层都拿不到「跳过校验直接写画布」的入口——`applyProposal` 期望的是已经规范化的
 * 提案，而唯一产出它的函数是校验层。
 *
 * 证据与权限规则见 `schema.ts` 文件头与 `proposals/PROPOSAL-D3-ACTION-COPILOT.md` §4–§5。
 */

export {
  ACTION_KINDS,
  ACTION_SCHEMA_VERSION,
  BATCH_DELETE_THRESHOLD,
  DANGER_LEVELS,
  EVIDENCE_KINDS,
  INPUT_TYPE_STATEMENT,
  INPUT_TYPE_VALUE,
  LOCAL_ID_PATTERN,
  LOCAL_REF_PREFIX,
  MAX_ACTIONS,
  MAX_FILE_BYTES,
  MAX_STATE_BLOCKS,
  MAX_STATE_BYTES,
  MAX_STATE_NESTING,
  NEVER_AUTO_KINDS,
  canonicalProposalJson,
  dangerOf,
  dangerOfKind,
  deleteBlockCount,
  isActionKind,
  isBulkDelete,
  isNeverAuto,
  requiresDoubleConfirm,
  summarizeProposal,
  type Action,
  type ActionEvidence,
  type ActionKind,
  type ActionProposal,
  type BlockCatalog,
  type CatalogEntry,
  type CatalogField,
  type CatalogInput,
  type ConnectAction,
  type DangerLevel,
  type DeleteBlockAction,
  type EvidenceKind,
  type InsertBlockAction,
  type ProposalScope,
  type ProposalSummary,
  type ReplaceAction,
  type RunAction,
  type SetFieldAction,
  type WriteFileAction,
} from './schema';

export {
  PROPOSAL_PROBLEM_CODES,
  formatProposalProblem,
  validateProposal,
  type ExistingBlock,
  type ProposalContext,
  type ProposalProblem,
  type ProposalProblemCode,
  type ProposalVerdict,
} from './validate';

export { CONTRACT_CATALOG, NATIVE_BLOCK_TYPES, contractCatalog } from './catalog';

export type {
  AppliedAction,
  ApplyRequest,
  ApplyResult,
  ApplyStatus,
  AuditOutcome,
  AuditPort,
  AuditRecord,
  CanvasPort,
  EditorPorts,
  FilePort,
  RunPort,
  SnapshotPort,
  WorkspaceSnapshot,
} from './ports';

export { applyProposal } from './apply';
export { createSnapshotPort } from './snapshot';

export {
  AUDIT_LIMIT,
  buildAuditRecord,
  createMemoryAuditPort,
  trimAuditRecords,
  type Digest,
  type MemoryAuditPort,
} from './audit';

export { createAuditDbPort, type AuditDbPort } from './audit-indexeddb';
