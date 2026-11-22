/**
 * 引用解析与证据校验。
 *
 * 两件事放在一起，是因为它们都是「动作之外的输入」：引用指向画布或本提案前面的动作，
 * 证据指向仓库里的某一行。两者都必须能回查，不能凭模型自述。
 *
 * ## 引用规则
 *
 * `$name` = 本提案里前面某个 `insertBlock` 的 `id`；裸字符串 = 画布上已有块的 id。
 * **只允许向后看**：后面才声明的 id 一律算未解析——否则「先连线、后插块」会让落地顺序
 * 变成提案里的顺序问题，而顺序是作者可见的语义。
 */

import type { ActionEvidence, ActionKind, EvidenceKind } from './schema';
import { EVIDENCE_KINDS, LOCAL_ID_PATTERN, LOCAL_REF_PREFIX } from './schema';
import type { ActionState } from './action-state';
import { hasControlChar, isNonEmptyString, isPlainObject } from './guards';
import { problem } from './problems';

const EVIDENCE_KIND_SET: ReadonlySet<string> = new Set<EvidenceKind>(EVIDENCE_KINDS);

export type EvidencePart = { evidence?: readonly ActionEvidence[] };

/** 声明一个局部 id；只有插块动作可以声明。返回规范化后的 id。 */
export function registerLocalId(
  rawId: unknown,
  kind: ActionKind,
  index: number,
  state: ActionState,
): string | undefined {
  if (rawId === undefined) return undefined;
  const { problems } = state;
  if (kind !== 'workspace.insertBlock') {
    problems.push(problem('action-id-not-allowed', 'id', '只有插块动作可以声明局部 id', index));
    return undefined;
  }
  if (typeof rawId !== 'string' || !LOCAL_ID_PATTERN.test(rawId)) {
    problems.push(problem('action-id-invalid', 'id', '局部 id 必须是小写字母开头的 1–32 位标识符', index));
    return undefined;
  }
  if (state.localIds.has(rawId)) {
    problems.push(problem('action-id-duplicate', 'id', `局部 id ${rawId} 在同一份提案里重复`, index));
    return undefined;
  }
  if (state.existing.has(rawId)) {
    problems.push(problem('action-id-conflict', 'id', `局部 id ${rawId} 与画布上已有块的 id 冲突`, index));
    return undefined;
  }
  state.localIds.set(rawId, index);
  return rawId;
}

export interface ResolvedRef {
  /** 规范化后的引用键：`$name` 或 `#id`，用于判「自己连自己」。 */
  key: string;
  blockType: string;
}

export function resolveRef(raw: unknown, index: number, state: ActionState): ResolvedRef | null {
  const { problems } = state;
  if (!isNonEmptyString(raw)) {
    problems.push(problem('ref-invalid', 'ref', '引用必须是非空字符串', index));
    return null;
  }
  if (raw.startsWith(LOCAL_REF_PREFIX)) {
    const name = raw.slice(LOCAL_REF_PREFIX.length);
    if (!LOCAL_ID_PATTERN.test(name)) {
      problems.push(problem('ref-invalid', 'ref', `局部引用 ${raw} 的写法不合法`, index));
      return null;
    }
    const declared = state.localIds.get(name);
    if (declared === undefined || declared >= index) {
      problems.push(
        problem('ref-unresolved', 'ref', `${raw} 必须引用本提案前面某个插块动作声明的 id`, index),
      );
      return null;
    }
    const referenced = state.actions[declared];
    const blockType = isPlainObject(referenced) ? referenced.blockType : undefined;
    if (!isNonEmptyString(blockType)) {
      problems.push(problem('ref-unresolved', 'ref', `${raw} 指向的动作没有块类型`, index));
      return null;
    }
    return { key: raw, blockType };
  }
  const blockType = state.existing.get(raw);
  if (!blockType) {
    problems.push(problem('ref-unresolved', 'ref', `画布上没有 id 为 ${raw} 的块`, index));
    return null;
  }
  return { key: `#${raw}`, blockType };
}

/**
 * 校验证据数组。高危险动作缺证据 = 拒绝（它只能当「建议」，不能当动作）。
 *
 * `knownLocators` 由调用方给：真浏览器里是检索/解析层能点开的 locator 集合，单测里可以不给，
 * 那就只核形状。给了就必须命中——「格式对但指向不存在的一行」不算证据。
 */
export function validateEvidence(
  raw: unknown,
  index: number,
  highDanger: boolean,
  state: ActionState,
): readonly ActionEvidence[] | undefined {
  const { problems } = state;
  if (raw === undefined) {
    if (highDanger) {
      problems.push(
        problem('evidence-missing', 'evidence', '高危险动作必须带一条可回查的证据（doc-anchor 或 code-ref）', index),
      );
    }
    return undefined;
  }
  if (!Array.isArray(raw) || !raw.length) {
    problems.push(problem('evidence-invalid', 'evidence', 'evidence 必须是非空数组', index));
    return undefined;
  }
  const normalized: ActionEvidence[] = [];
  raw.forEach((item, position) => {
    if (!isPlainObject(item)) {
      problems.push(problem('evidence-invalid', `evidence[${position}]`, '证据必须是对象', index));
      return;
    }
    const { kind, locator } = item;
    if (typeof kind !== 'string' || !EVIDENCE_KIND_SET.has(kind)) {
      problems.push(
        problem('evidence-invalid', `evidence[${position}].kind`, '证据种类必须是 doc-anchor 或 code-ref', index),
      );
      return;
    }
    if (!isNonEmptyString(locator) || hasControlChar(locator)) {
      problems.push(
        problem('evidence-invalid', `evidence[${position}].locator`, '证据定位串不能为空或含控制字符', index),
      );
      return;
    }
    if (state.knownLocators && !state.knownLocators.has(locator)) {
      problems.push(
        problem('evidence-unknown', `evidence[${position}].locator`, `证据定位串 ${locator} 不在可回查清单里`, index),
      );
      return;
    }
    normalized.push({ kind: kind as EvidenceKind, locator: locator.trim() });
  });
  if (!normalized.length && highDanger) {
    problems.push(problem('evidence-missing', 'evidence', '高危险动作没有一条有效证据', index));
  }
  return normalized.length ? normalized : undefined;
}
