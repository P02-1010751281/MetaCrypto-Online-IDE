/**
 * B 线的模型接入：**只为解析不了的代码解释缺口，绝不产出块**。
 *
 * 这一层为什么存在、以及它被限制成什么形状，三件事写死在这里：
 *
 * 1. **确定性解析仍是唯一判据。** B 线是三条线里唯一有确定性判据的一条：
 *    参考代码可编译、可跑官方向量做差分（60/60 往返靠模板层）。模型一旦参与解析，
 *    这条判据就没有了——"模型觉得这段是 MakeHint" 无法被编译或向量验证。
 *    所以模型碰不到 `state.blocks`：本模块的返回值里**没有任何块**，只有文字。
 *
 * 2. **补的是浏览器测不出来的那一半。** `missing-block-signals.ts` 已经说清：
 *    浏览器只看得见「这一行翻不成块」，不知道应该长成什么块，所以导出的报告里
 *    `expectedBlock` 恒为 `null`，要维护者补齐。模型在这里有真实信息可加
 *    （这段代码在做什么、缺的是哪类原语），而且加错了也不会污染工作区——它只是文字。
 *
 * 3. **一次请求一次调用**（沿用 A 线的 §3.4）：不重试、不续跑。`explainCallCount()`
 *    是验收断言用的真实计数，确认采纳建议不经过这里，所以不会 +2。
 *
 * 注入的依赖只有配置、fetch 与时钟：单测不需要网络。
 */

import type { MissingBlockSignal } from '../missing-block-signals';
import type { ModelConfig } from '../model/config';
import {
  chatComplete,
  extractJsonObject,
  ModelCallError,
  type ChatMessage,
  type ModelCallErrorCode,
  type TokenUsage,
} from '../model/provider';

/** 一次最多解释几处缺口：多了就是按条计费，用户点一次不该被扣到没底。 */
export const MAX_EXPLAIN_SIGNALS = 8;

/**
 * 语义漂移的一条（B 线第二类可解释对象，**不是缺块**）。
 *
 * 为什么不塞进 `MissingBlockSignal`：`MISSING_BLOCK_SIGNAL_REASONS` 刻意不含
 * `semantic-drift`（块已经出来了，只是块模型的语义与原文不同），把它混进去会让缺块
 * 徽标计数与导出报告都说错话。这里另开一个形状，字段更少——漂移一定有确定性的
 * `detail`（诊断自己写明了差在哪），模型只补「这处差异对人有什么后果」。
 */
export interface DriftCase {
  /** 原文片段。 */
  readonly text: string;
  /** 诊断自己给出的「差在哪」（确定性，必须原样进提示词）。 */
  readonly detail: string;
  readonly line?: number;
}

/** 一处漂移的解释：**仍然全是文字**，没有一个字段能改块或改诊断。 */
export interface DriftExplanation {
  /** 对应输入的 drift（按数组下标，模型只能引用，不能自造）。 */
  readonly index: number;
  /** 这个差异在什么情况下会咬人（一句话）。 */
  readonly risk: string;
}

/** 漂移解释的完整结果。`kind` 显式区分来源，避免界面把两类混成同一种「解释」。 */
export interface DriftAdvice {
  readonly overview: string;
  readonly explanations: readonly DriftExplanation[];
  readonly usage: TokenUsage;
  readonly elapsedMs: number;
  readonly text: string;
}

/** 一处缺口的解释：全部是文字，**没有一个字段能落到画布上**。 */
export interface SignalExplanation {
  /** 对应输入的 signal（按数组下标，模型只能引用，不能自造）。 */
  readonly index: number;
  /** 这段代码在做什么（一句话，中文）。 */
  readonly intent: string;
  /** 缺的是哪一类原语（例如「柯西矩阵求逆」「按位旋转」）；说不出就给空串。 */
  readonly missingPrimitive: string;
  /** 为什么现有块表达不了（一句话）；模型不确定就给空串，界面不显示。 */
  readonly whyUnsupported: string;
}

/** 模型给出的建议：一段总述 + 逐条解释。 */
export interface GapAdvice {
  /** 总述（可能为空：模型可能只肯逐条说）。 */
  readonly overview: string;
  readonly explanations: readonly SignalExplanation[];
  readonly usage: TokenUsage;
  readonly elapsedMs: number;
  /** 模型原始回复。留档用：同一份建议要能回到「模型到底写了什么」。 */
  readonly text: string;
}

export type ExplainFailureCode = ModelCallErrorCode | 'empty' | 'format' | 'no-signals';

export interface ExplainFailure {
  readonly code: ExplainFailureCode;
  /** 诊断原文（错误码与 provider 消息）。界面文案按 code 选，不解析这一串。 */
  readonly message: string;
}

export type ExplainOutcome =
  | { readonly ok: true; readonly advice: GapAdvice }
  | { readonly ok: false; readonly failure: ExplainFailure; readonly text: string };

export interface ExplainRequest {
  readonly file: string;
  readonly signals: readonly MissingBlockSignal[];
  /** 可选：用户想问的具体问题（留空 = 「这些为什么没变成块」）。 */
  readonly question?: string;
}

export interface ExplainDeps {
  readonly config: ModelConfig;
  /** 单测注入假 fetch；浏览器缺省用全局 fetch。 */
  readonly fetch?: typeof fetch;
  readonly now?: () => number;
}

/**
 * 真实调用计数：一次成功或失败的解释都只 +1。
 *
 * 与 A 线同一理由：验收要断言的是「用户点了一次，模型被调用了几次」，
 * 而这个数只有调用点知道；返回值里的计数无法证明没有第二次调用。
 */
let explainCalls = 0;

export function explainCallCount(): number {
  return explainCalls;
}

export function resetExplainCallCount(): void {
  explainCalls = 0;
}

const SYSTEM_PROMPT = [
  '你是一位密码学实现工程师，正在帮用户理解一段「没能转换成本平台积木」的代码。',
  '',
  '你的任务只有一件事：解释这些代码片段各自在做什么、缺的是哪一类原语。',
  '',
  '硬性要求：',
  '1. 只输出一个 JSON 对象，形如 {"overview":"...","items":[{"index":0,"intent":"...","missingPrimitive":"...","whyUnsupported":"..."}]}。',
  '2. items 里的 index 必须来自我给你的编号，不许自造；不许重复。',
  '3. 三个文字字段都用中文，各不超过 60 字。intent 写这段代码的意图（例如「对状态矩阵做列混合」）；',
  '   missingPrimitive 写缺的原语名（例如「GF(2^8) 乘常数」）；说不出就填空字符串，不要编。',
  '4. 不要写代码，不要建议块类型名，不要给迁移方案。你看不到这个平台的块清单，编出的块名是错的。',
  '5. 不确定就说不确定。宁可留空，也不要猜一个听起来合理的原语。',
].join('\n');

/** 把一处缺口写进提示词：原文 + 判定类别 + 已有诊断。 */
function signalBlock(signal: MissingBlockSignal, index: number): string {
  const where = signal.line !== undefined ? `${signal.file}:${signal.line}` : signal.file;
  const lines = [`[${index}] (${where}) 判定=${signal.reason}`, `原文：${signal.text}`];
  if (signal.detail) lines.push(`已有诊断：${signal.detail}`);
  return lines.join('\n');
}

/**
 * 构造提示词（导出是为了让单测直接断言「模型看不到块契约」这条边界）。
 *
 * 提示词里只有用户自己的代码与解析器的判定类别，没有块清单、没有工作区状态。
 */
export function buildExplainMessages(request: ExplainRequest): ChatMessage[] {
  const chosen = request.signals.slice(0, MAX_EXPLAIN_SIGNALS);
  const parts = [
    `文件名：${request.file}`,
    `共 ${chosen.length} 处没能转换的代码片段。`,
    '',
    ...chosen.map((signal, index) => signalBlock(signal, index)),
  ];
  if (request.question?.trim()) {
    parts.push('', `用户的问题：${request.question.trim()}`);
  }
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: parts.join('\n') },
  ];
}

/** 文字字段归一：非字符串、超长、空白都收成空串或截断，不让一条坏字段毁掉整次解释。 */
function textField(value: unknown, limit: number): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return trimmed.length > limit ? `${trimmed.slice(0, limit - 1)}…` : trimmed;
}

/**
 * 解析模型回复。
 *
 * 与 A 线的解析同一口径：先宽松取 JSON 对象，再**严格验形**。形状不对一律当
 * `format` 失败——宁可让用户看到「模型没按要求回答」，也不要猜它的意思。
 *
 * `index` 越界的条目**整条丢弃**而不是判整次失败：模型多说一条无害，
 * 但它不能凭空给一个不存在的缺口编解释。
 */
export function parseAdvice(raw: unknown, count: number): { overview: string; explanations: SignalExplanation[] } {
  if (typeof raw !== 'object' || raw === null) throw new ModelCallError('format', '模型回复不是 JSON 对象');
  const record = raw as Record<string, unknown>;
  if (!Array.isArray(record.items)) throw new ModelCallError('format', '模型回复里没有 items 数组');

  const seen = new Set<number>();
  const explanations: SignalExplanation[] = [];
  for (const item of record.items) {
    if (typeof item !== 'object' || item === null) continue;
    const entry = item as Record<string, unknown>;
    const index = entry.index;
    if (typeof index !== 'number' || !Number.isInteger(index)) continue;
    if (index < 0 || index >= count) continue;
    if (seen.has(index)) continue;
    seen.add(index);
    explanations.push({
      index,
      intent: textField(entry.intent, 120),
      missingPrimitive: textField(entry.missingPrimitive, 60),
      whyUnsupported: textField(entry.whyUnsupported, 120),
    });
  }
  return { overview: textField(record.overview, 200), explanations };
}

function failureFrom(error: unknown): ExplainFailure {
  if (error instanceof ModelCallError) return { code: error.code, message: error.message };
  return { code: 'network', message: error instanceof Error ? error.message : String(error) };
}

/**
 * 让模型解释一次解析留下的缺口（**一次调用**）。
 *
 * 注意这里的返回值里**没有块**：这是本模块最重要的不变式，不是疏忽。
 */
export async function explainGaps(request: ExplainRequest, deps: ExplainDeps): Promise<ExplainOutcome> {
  const chosen = request.signals.slice(0, MAX_EXPLAIN_SIGNALS);
  if (chosen.length === 0) {
    return { ok: false, text: '', failure: { code: 'no-signals', message: '这次解析没有留下缺口，没有需要解释的代码' } };
  }

  explainCalls += 1;
  let outcome;
  try {
    outcome = await chatComplete(deps.config, buildExplainMessages(request), {
      ...(deps.fetch ? { fetch: deps.fetch } : {}),
      ...(deps.now ? { now: deps.now } : {}),
    });
  } catch (error) {
    return { ok: false, text: '', failure: failureFrom(error) };
  }

  try {
    const parsed = parseAdvice(extractJsonObject(outcome.text), chosen.length);
    if (parsed.explanations.length === 0) {
      return {
        ok: false,
        text: outcome.text,
        failure: { code: 'empty', message: '模型没有给出任何可用的解释' },
      };
    }
    return {
      ok: true,
      advice: {
        overview: parsed.overview,
        explanations: parsed.explanations,
        usage: outcome.usage,
        elapsedMs: outcome.elapsedMs,
        text: outcome.text,
      },
    };
  } catch (error) {
    return { ok: false, text: outcome.text, failure: failureFrom(error) };
  }
}

/* ───────────────────────── 第二类：语义漂移的解释 ───────────────────────── */

/**
 * 漂移提示词。与缺口提示词的差别只有一处、但很关键：**差异本身不是模型给的**。
 *
 * 缺口那一路，模型要猜「缺哪类原语」；漂移这一路，解析器已经把差异写死在 `detail` 里
 * （例如「bit_operation 会把操作数强制成 uint32」），模型只补「这处差异在什么情况下
 * 会咬人」。所以这里禁止模型重述或质疑诊断——它没有运行期证据，重述只会引入噪音。
 */
const DRIFT_SYSTEM_PROMPT = [
  '你是一位密码学实现工程师，正在帮用户理解：这些代码已经转换成了积木，但积木的语义与原文可能不同。',
  '',
  '每一条我都给了「已知差异」——那是解析器确定的结论，不是你的推测。',
  '',
  '你的任务只有一件事：说明这处差异在什么情况下会得出不同的结果。',
  '',
  '硬性要求：',
  '1. 只输出一个 JSON 对象，形如 {"overview":"...","items":[{"index":0,"risk":"..."}]}。',
  '2. items 里的 index 必须来自我给你的编号，不许自造、不许重复。',
  '3. risk 用中文，不超过 60 字，写清「什么输入/什么情况下结果会不一样」。',
  '4. 不要重述或质疑「已知差异」，不要写代码，不要建议块类型名，不要给修复方案。',
  '5. 说不清就填空字符串。宁可留白，也不要编一个听起来合理的场景。',
].join('\n');

/** 把一处漂移写进提示词：原文 + 解析器给出的确定性差异。 */
function driftBlock(drift: DriftCase, index: number): string {
  const where = drift.line !== undefined ? `第 ${drift.line} 行` : '未给行号';
  return [`[${index}] (${where})`, `原文：${drift.text}`, `已知差异：${drift.detail}`].join('\n');
}

/** 构造漂移提示词（导出供单测断言「模型看不到块契约」）。 */
export function buildDriftMessages(request: {
  file: string;
  drifts: readonly DriftCase[];
}): ChatMessage[] {
  const chosen = request.drifts.slice(0, MAX_EXPLAIN_SIGNALS);
  const parts = [
    `文件名：${request.file}`,
    `共 ${chosen.length} 处「块已生成但语义可能不同」。`,
    '',
    ...chosen.map((drift, index) => driftBlock(drift, index)),
  ];
  return [
    { role: 'system', content: DRIFT_SYSTEM_PROMPT },
    { role: 'user', content: parts.join('\n') },
  ];
}

/**
 * 解析漂移回复。与缺口那一路同一纪律：严格验形，自造 index 整条丢弃。
 */
export function parseDriftAdvice(
  raw: unknown,
  count: number,
): { overview: string; explanations: DriftExplanation[] } {
  if (typeof raw !== 'object' || raw === null) throw new ModelCallError('format', '模型回复不是 JSON 对象');
  const record = raw as Record<string, unknown>;
  if (!Array.isArray(record.items)) throw new ModelCallError('format', '模型回复里没有 items 数组');

  const seen = new Set<number>();
  const explanations: DriftExplanation[] = [];
  for (const item of record.items) {
    if (typeof item !== 'object' || item === null) continue;
    const entry = item as Record<string, unknown>;
    const index = entry.index;
    if (typeof index !== 'number' || !Number.isInteger(index)) continue;
    if (index < 0 || index >= count) continue;
    if (seen.has(index)) continue;
    const risk = textField(entry.risk, 120);
    // 空风险等于没解释：留着只会在界面上多一行「第 N 处：」后面什么都没有。
    // 注意**先判空再占位**：模型可能先给一条空 risk、再给一条有效 risk，
    // 若先 `seen.add` 会把有效的那条当重复丢掉（实测踩到，见本轮测试）。
    if (!risk) continue;
    seen.add(index);
    explanations.push({ index, risk });
  }
  return { overview: textField(record.overview, 200), explanations };
}

/**
 * 让模型解释一次解析留下的语义漂移（**一次调用**）。
 *
 * 与 `explainGaps` 共用 `explainCalls` 计数：对用户来说都是「点了一次、调了一次」，
 * 分成两个计数器只会让验收断言写两遍、并且漏掉一条路径。
 */
export async function explainDrifts(
  request: { file: string; drifts: readonly DriftCase[] },
  deps: ExplainDeps,
): Promise<{ ok: true; advice: DriftAdvice } | { ok: false; failure: ExplainFailure; text: string }> {
  const chosen = request.drifts.slice(0, MAX_EXPLAIN_SIGNALS);
  if (chosen.length === 0) {
    return { ok: false, text: '', failure: { code: 'no-signals', message: '这次解析没有语义漂移，没有需要解释的代码' } };
  }

  explainCalls += 1;
  let outcome;
  try {
    outcome = await chatComplete(deps.config, buildDriftMessages(request), {
      ...(deps.fetch ? { fetch: deps.fetch } : {}),
      ...(deps.now ? { now: deps.now } : {}),
    });
  } catch (error) {
    return { ok: false, text: '', failure: failureFrom(error) };
  }

  try {
    const parsed = parseDriftAdvice(extractJsonObject(outcome.text), chosen.length);
    if (parsed.explanations.length === 0) {
      return {
        ok: false,
        text: outcome.text,
        failure: { code: 'empty', message: '模型没有给出任何可用的解释' },
      };
    }
    return {
      ok: true,
      advice: {
        overview: parsed.overview,
        explanations: parsed.explanations,
        usage: outcome.usage,
        elapsedMs: outcome.elapsedMs,
        text: outcome.text,
      },
    };
  } catch (error) {
    return { ok: false, text: outcome.text, failure: failureFrom(error) };
  }
}
