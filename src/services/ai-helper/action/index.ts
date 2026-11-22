/**
 * D-3（形态 B）动作提案层的公共入口。
 *
 * 本切片只导出「数据 + 校验」：`schema` 定义提案形状与危险级，`validate` 做纯函数校验，
 * `catalog` 把块契约适配成块类型目录。落地（`apply`）、快照撤销、审计表属于后续切片，
 * 不在这里导出——上层拿不到写画布的入口，就不会绕过校验。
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
