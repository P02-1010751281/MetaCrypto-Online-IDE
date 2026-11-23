/**
 * 校验问题码与问题条目。
 *
 * 问题码是**稳定契约**：单测断言它、卡片 UI 按它选文案、审计记录按它归类。所以它单独成文件，
 * 不跟着某个校验函数的实现走——拆分 `validate.ts` 时这张表不该有任何一行变化。
 */

/** 全部问题码，顺序只影响文档可读性。 */
export const PROPOSAL_PROBLEM_CODES = [
  'not-an-object',
  'schema-version-unsupported',
  'scope-missing',
  'scope-invalid',
  'scope-mismatch',
  'actions-empty',
  'actions-too-many',
  'action-not-object',
  'action-kind-unknown',
  'action-id-invalid',
  'action-id-duplicate',
  'action-id-conflict',
  'action-id-not-allowed',
  'ref-invalid',
  'ref-unresolved',
  'self-connection',
  'link-unsupported',
  // 语句链：块本身没有这个方向的连接（契约的 hasNextStatement / hasPreviousStatement 为假），
  // 或该块是原生块、连接存在性不可证。
  'statement-not-allowed',
  'block-type-missing',
  'block-type-unknown',
  // 模型侧独有：块类型在契约里存在，但不在**当前画布摘要**里。模型没拿到它的端口定义，
  // 所以「能连上」无法证明；这条只由 `copilot/generate.ts` 产出，人工导入的提案不受限。
  'block-type-not-on-canvas',
  'output-not-value',
  'input-unknown',
  'type-mismatch',
  'field-missing',
  'field-unknown',
  'field-value-invalid',
  'coordinate-invalid',
  'evidence-invalid',
  'evidence-missing',
  'evidence-unknown',
  'state-invalid',
  'state-too-large',
  'state-too-deep',
  'state-node-invalid',
  'state-inputs-invalid',
  'state-slot-invalid',
  'state-input-unknown',
  'state-type-mismatch',
  'path-invalid',
  'path-traversal',
  'path-out-of-scope',
  'path-forbidden',
  'content-invalid',
  'content-too-large',
] as const;

export type ProposalProblemCode = (typeof PROPOSAL_PROBLEM_CODES)[number];

export interface ProposalProblem {
  code: ProposalProblemCode;
  /** 命中的字段路径，例如 `to.port`；整份级问题为空串。 */
  field: string;
  message: string;
  /** 来自第几条动作（0 基）；整份级问题不带。 */
  actionIndex?: number;
}

/** 构造一条问题。字段名与动作序号都显式传出，避免各处手拼字段路径。 */
export function problem(
  code: ProposalProblemCode,
  field: string,
  message: string,
  actionIndex?: number,
): ProposalProblem {
  const built: ProposalProblem = { code, field, message };
  if (actionIndex !== undefined) built.actionIndex = actionIndex;
  return built;
}

/** 一条问题的人类可读形式（错误提示与日志共用）。 */
export function formatProposalProblem(item: ProposalProblem): string {
  const where = item.actionIndex === undefined ? item.field : `actions[${item.actionIndex}].${item.field}`;
  return `${item.code} @ ${where || '(root)'}: ${item.message}`;
}
