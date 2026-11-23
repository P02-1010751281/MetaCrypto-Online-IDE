/**
 * 动作提案的校验入口：列表 / 范围 / 类型 / 证据 / 注入，全是纯函数。
 *
 * 为什么校验一次做完、且必须「全有或全无」：提案是模型写的，它读到的东西（第三方 C 注释、
 * 标准原文、用户粘贴的代码）都不可信。任何一条不合格就整份拒绝——部分应用会让「用户看到并
 * 同意了 A、B」与「实际落地了 A、B、C」之间出现缺口，而那个缺口正是注入要的地方。
 *
 * 五条防线（对应 `proposals/PROPOSAL-D3-ACTION-COPILOT.md` §5）：
 *
 * 1. 动作白名单：kind 不在 7 个之内 → 拒绝，不猜意图；
 * 2. 范围：提案只作用当前打开的文件；`file.write` 的路径必须是相对路径、不含 `..`、
 *    落在允许清单里（见 `./validate-path`）；
 * 3. 类型可证：连线两侧的类型必须相容（`contract.ts` 的 `compatibility`，三值口径）；
 * 4. 证据：高危险动作（替换 / 运行 / 写文件）必须带可回查的 `locator`（见 `./validate-refs`）；
 * 5. 数据不当命令：所有字段按字符串核，不 `eval`、不拼字符串成新动作。
 *
 * 文件分工：问题码在 `./problems`，形状判据在 `./guards`，引用与证据在 `./validate-refs`，
 * 写路径在 `./validate-path`，整份替换在 `./validate-state`。这里只做编排与逐动作分派。
 *
 * 三值口径：相容性只判「可证不符」（mismatch）为错误；两侧任一没说类型就是 unknown，放行但
 * 不宣称相容。原生块在契约里没有条目，端口与输出一律 unknown——真正的拦截在落地时由 Blockly
 * 的连接检查负责。
 */

import { compatibility } from '../contract';
import {
  ACTION_KINDS,
  ACTION_SCHEMA_VERSION,
  INPUT_TYPE_VALUE,
  MAX_ACTIONS,
  MAX_FILE_BYTES,
  dangerOfKind,
  isActionKind,
  type Action,
  type ActionProposal,
  type BlockCatalog,
  type ProposalScope,
} from './schema';
import type { ActionState } from './action-state';
import { isPlainObject, isNonEmptyString, utf8Length } from './guards';
import { problem, type ProposalProblem } from './problems';
import { registerLocalId, resolveRef, validateEvidence, type EvidencePart } from './validate-refs';
import { readWritePath } from './validate-path';
import { validateState } from './validate-state';

export { PROPOSAL_PROBLEM_CODES, formatProposalProblem } from './problems';
export type { ProposalProblem, ProposalProblemCode } from './problems';

/** 画布上已存在的块：校验层需要知道它们的类型才能核端口。 */
export interface ExistingBlock {
  id: string;
  blockType: string;
}

export interface ProposalContext {
  /** 当前打开的项目与文件。提案的 scope 必须与它一致。 */
  scope: ProposalScope;
  catalog: BlockCatalog;
  /** 当前画布的块清单（id + 类型）。 */
  existingBlocks: readonly ExistingBlock[];
  /** `file.write` 允许写的相对路径；缺省只有 `scope.file`。 */
  allowedFiles?: readonly string[];
  /** 可回查的定位串集合；给了就要求证据的 locator 在其中。 */
  knownLocators?: readonly string[];
}

export type ProposalVerdict =
  | { ok: true; proposal: ActionProposal }
  | { ok: false; problems: ProposalProblem[] };

/**
 * 校验一份提案。返回的是**规范化后的副本**：只保留白名单动作已知的字段，
 * 多余字段不会带进落地层（防「提案里夹带一个 apply 会读的字段」）。
 */
export function validateProposal(raw: unknown, ctx: ProposalContext): ProposalVerdict {
  const problems: ProposalProblem[] = [];
  const reject = (): ProposalVerdict => ({ ok: false, problems });

  if (!isPlainObject(raw)) {
    problems.push(problem('not-an-object', '', '提案必须是 JSON 对象'));
    return reject();
  }
  if (raw.version !== ACTION_SCHEMA_VERSION) {
    problems.push(
      problem('schema-version-unsupported', 'version', `提案版本必须是 ${ACTION_SCHEMA_VERSION}（实际 ${String(raw.version)}）`),
    );
  }
  const scope = validateScope(raw.scope, ctx.scope, problems);
  if (!Array.isArray(raw.actions)) {
    problems.push(problem('actions-empty', 'actions', '提案缺少 actions 数组'));
    return reject();
  }
  if (!raw.actions.length) {
    problems.push(problem('actions-empty', 'actions', '提案里没有任何动作'));
  }
  if (raw.actions.length > MAX_ACTIONS) {
    problems.push(
      problem('actions-too-many', 'actions', `动作条数 ${raw.actions.length} 超过上限 ${MAX_ACTIONS}；请拆成多份提案`),
    );
  }

  const existing = new Map<string, string>();
  for (const block of ctx.existingBlocks) existing.set(block.id, block.blockType);

  const allowedFiles = ctx.allowedFiles && ctx.allowedFiles.length ? ctx.allowedFiles : [ctx.scope.file];
  const state: ActionState = {
    actions: raw.actions,
    localIds: new Map(),
    existing,
    catalog: ctx.catalog,
    allowedFiles,
    knownLocators: ctx.knownLocators ? new Set(ctx.knownLocators) : null,
    problems,
  };

  const actions: Action[] = [];
  raw.actions.forEach((item, index) => {
    const before = problems.length;
    const validated = validateAction(item, index, state);
    if (problems.length === before && validated) actions.push(validated);
  });

  if (problems.length || !scope) return reject();
  return { ok: true, proposal: { version: ACTION_SCHEMA_VERSION, scope, actions } };
}

function validateScope(
  raw: unknown,
  expected: ProposalScope,
  problems: ProposalProblem[],
): ProposalScope | null {
  if (!isPlainObject(raw)) {
    problems.push(problem('scope-missing', 'scope', '提案必须声明作用范围（项目 + 文件）'));
    return null;
  }
  const projectId = typeof raw.projectId === 'string' ? raw.projectId.trim() : '';
  const file = typeof raw.file === 'string' ? raw.file.trim() : '';
  if (!projectId || !file) {
    problems.push(problem('scope-invalid', 'scope', 'scope.projectId 与 scope.file 都必须是非空字符串'));
    return null;
  }
  if (projectId !== expected.projectId || file !== expected.file) {
    problems.push(
      problem(
        'scope-mismatch',
        'scope',
        `提案作用范围是 ${projectId}/${file}，当前打开的是 ${expected.projectId}/${expected.file}`,
      ),
    );
    return null;
  }
  return { projectId, file };
}

function validateAction(raw: unknown, index: number, state: ActionState): Action | null {
  const { problems } = state;
  if (!isPlainObject(raw)) {
    problems.push(problem('action-not-object', '', '每个动作必须是对象', index));
    return null;
  }
  const kindRaw = raw.kind;
  if (!isActionKind(kindRaw)) {
    problems.push(
      problem(
        'action-kind-unknown',
        'kind',
        `未知动作 ${String(kindRaw)}；白名单只有 ${ACTION_KINDS.join(' / ')}`,
        index,
      ),
    );
    return null;
  }
  const kind = kindRaw;
  const before = problems.length;
  const evidence = validateEvidence(raw.evidence, index, dangerOfKind(kind) === 'high', state);
  const id = registerLocalId(raw.id, kind, index, state);
  const withEvidence: EvidencePart = evidence ? { evidence } : {};

  let action: Action | null = null;
  switch (kind) {
    case 'workspace.insertBlock': {
      const blockType = raw.blockType;
      if (!isNonEmptyString(blockType)) {
        problems.push(problem('block-type-missing', 'blockType', '插块动作必须给出块类型', index));
        break;
      }
      if (!state.catalog.has(blockType)) {
        problems.push(problem('block-type-unknown', 'blockType', `契约与原生块里都没有 ${blockType}`, index));
        break;
      }
      const x = readCoordinate(raw.x, 'x', index, state);
      const y = readCoordinate(raw.y, 'y', index, state);
      action = {
        kind,
        blockType,
        ...(id ? { id } : {}),
        ...(x !== undefined ? { x } : {}),
        ...(y !== undefined ? { y } : {}),
        ...withEvidence,
      };
      break;
    }
    case 'workspace.connect': {
      action = validateConnect(raw, index, state, withEvidence);
      break;
    }
    case 'workspace.setField': {
      action = validateSetField(raw, index, state, withEvidence);
      break;
    }
    case 'workspace.deleteBlock': {
      const target = resolveRef(raw.target, index, state);
      if (target) action = { kind, target: raw.target as string, ...withEvidence };
      break;
    }
    case 'workspace.replace': {
      const stateProblems = validateState(raw.state, index, state.catalog);
      problems.push(...stateProblems);
      if (!stateProblems.length) action = { kind, state: raw.state, ...withEvidence };
      break;
    }
    case 'editor.run': {
      action = { kind, ...withEvidence };
      break;
    }
    case 'file.write': {
      action = validateWriteFile(raw, index, state, withEvidence);
      break;
    }
  }
  return problems.length === before ? action : null;
}

function readCoordinate(
  raw: unknown,
  field: 'x' | 'y',
  index: number,
  state: ActionState,
): number | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    state.problems.push(problem('coordinate-invalid', field, `${field} 必须是有限数字`, index));
    return undefined;
  }
  return raw;
}

function validateConnect(
  raw: Record<string, unknown>,
  index: number,
  state: ActionState,
  evidence: EvidencePart,
): Action | null {
  const { problems } = state;
  const link = raw.link;
  if (link !== 'value' && link !== 'statement') {
    problems.push(
      problem(
        'link-unsupported',
        'link',
        '连线类型只有 link: "value"（值输入）与 link: "statement"（语句链），其余一律拒绝',
        index,
      ),
    );
    return null;
  }
  const fromRaw = isPlainObject(raw.from) ? raw.from.ref : undefined;
  const toObject = isPlainObject(raw.to) ? raw.to : undefined;
  const toRaw = toObject?.ref;
  const from = resolveRef(fromRaw, index, state);
  const to = resolveRef(toRaw, index, state);
  if (!from || !to) return null;
  if (from.key === to.key) {
    problems.push(problem('self-connection', 'to.ref', '同一个块不能连到自己', index));
    return null;
  }
  const fromEntry = state.catalog.entry(from.blockType);
  const toEntry = state.catalog.entry(to.blockType);
  if (!fromEntry || !toEntry) {
    problems.push(problem('block-type-unknown', 'from.ref', `${from.blockType} 或 ${to.blockType} 不在目录里`, index));
    return null;
  }
  if (link === 'statement') {
    if (fromEntry.native || toEntry.native) {
      problems.push(
        problem(
          'statement-not-allowed',
          'from.ref',
          `${from.blockType} 或 ${to.blockType} 是原生块：契约里没有条目，语句连接存在性不可证`,
          index,
        ),
      );
      return null;
    }
    if (!fromEntry.hasNextStatement) {
      problems.push(
        problem(
          'statement-not-allowed',
          'from.ref',
          `${from.blockType} 没有下方连接，不能作为语句链的上半段`,
          index,
        ),
      );
      return null;
    }
    if (!toEntry.hasPreviousStatement) {
      problems.push(
        problem(
          'statement-not-allowed',
          'to.ref',
          `${to.blockType} 没有上方连接，不能接在语句链的下半段`,
          index,
        ),
      );
      return null;
    }
    return {
      kind: 'workspace.connect',
      link: 'statement',
      from: { ref: fromRaw as string },
      to: { ref: toRaw as string },
      ...evidence,
    };
  }
  const port = toObject?.port;
  if (!isNonEmptyString(port)) {
    problems.push(problem('input-unknown', 'to.port', '连线必须给出目标端口名', index));
    return null;
  }
  if (!toEntry.native) {
    const input = toEntry.inputs.find((item) => item.name === port && item.type === INPUT_TYPE_VALUE);
    if (!input) {
      problems.push(problem('input-unknown', 'to.port', `${to.blockType} 没有名为 ${port} 的值输入`, index));
      return null;
    }
    if (!fromEntry.native) {
      const output = fromEntry.outputCheck;
      if (!output || !output.length) {
        problems.push(
          problem(
            'output-not-value',
            'from.ref',
            `${from.blockType} 没有值输出（语句块），不能接进 ${to.blockType}.${port}`,
            index,
          ),
        );
        return null;
      }
      if (compatibility(input.check, output) === 'mismatch') {
        problems.push(
          problem(
            'type-mismatch',
            'from.ref',
            `${from.blockType} 输出 ${output.join('|')} 接不进 ${to.blockType}.${port}（要求 ${(input.check ?? []).join('|')}）`,
            index,
          ),
        );
        return null;
      }
    }
  }
  return {
    kind: 'workspace.connect',
    link: 'value',
    from: { ref: fromRaw as string },
    to: { ref: toRaw as string, port },
    ...evidence,
  };
}

function validateSetField(
  raw: Record<string, unknown>,
  index: number,
  state: ActionState,
  evidence: EvidencePart,
): Action | null {
  const { problems } = state;
  const target = resolveRef(raw.target, index, state);
  if (!target) return null;
  const field = raw.field;
  if (!isNonEmptyString(field)) {
    problems.push(problem('field-missing', 'field', '设字段动作必须给出字段名', index));
    return null;
  }
  if (typeof raw.value !== 'string') {
    problems.push(problem('field-missing', 'value', '字段值必须是字符串', index));
    return null;
  }
  const entry = state.catalog.entry(target.blockType);
  if (!entry) {
    problems.push(problem('block-type-unknown', 'target', `${target.blockType} 不在目录里`, index));
    return null;
  }
  if (!entry.native) {
    const declared = entry.fields.find((item) => item.name === field);
    if (!declared) {
      problems.push(problem('field-unknown', 'field', `${target.blockType} 没有名为 ${field} 的字段`, index));
      return null;
    }
    if (declared.options && declared.options.length) {
      const allowed = declared.options.map((option) => option.value);
      if (!allowed.includes(raw.value)) {
        problems.push(
          problem(
            'field-value-invalid',
            'value',
            `${target.blockType}.${field} 的取值必须是 ${allowed.join(' / ')} 之一`,
            index,
          ),
        );
        return null;
      }
    }
  }
  return { kind: 'workspace.setField', target: raw.target as string, field, value: raw.value, ...evidence };
}

function validateWriteFile(
  raw: Record<string, unknown>,
  index: number,
  state: ActionState,
  evidence: EvidencePart,
): Action | null {
  const { problems } = state;
  const resolved = readWritePath(raw.path, index, state.allowedFiles);
  if (!resolved.ok) {
    problems.push(resolved.problem);
    return null;
  }
  if (typeof raw.content !== 'string') {
    problems.push(problem('content-invalid', 'content', '写文件动作必须给出字符串内容', index));
    return null;
  }
  const bytes = utf8Length(raw.content);
  if (bytes > MAX_FILE_BYTES) {
    problems.push(problem('content-too-large', 'content', `内容 ${bytes} 字节超过上限 ${MAX_FILE_BYTES}`, index));
    return null;
  }
  return { kind: 'file.write', path: resolved.path, content: raw.content, ...evidence };
}
