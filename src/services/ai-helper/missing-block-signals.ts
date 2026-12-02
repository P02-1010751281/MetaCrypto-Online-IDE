/**
 * 缺块信号与「本次会话」证据报告（用户侧 AI Helper · B 线 · 纯前端）
 *
 * 背景：缺块回流 channel 1 的**数据面**在维护者线（`experiments/ai-helper-2026-11-14/inbox/`），
 * 由 `scripts/ai-helper-inbox.ts` 从 p3 的诊断 JSON 生成。浏览器既读不到仓库内容，也不该
 * 写仓库，所以这里只做两件事：
 *
 *   1. 把一次 B 线解析里「现有块表达不了」的节点挑出来（会话内计数，面板徽标用）；
 *      同一来源只保留最后一次解析的结果，不做跨会话持久化（不写 localStorage / IndexedDB）。
 *   2. 把它们导出成一份**证据报告** JSON，由用户自己交给维护者。
 *
 * 报告不是 ticket：`missing-block-ticket.ts` 的契约要求 `expectedBlock` 写明期望块签名，
 * 而浏览器只看得见「这一行翻不成块」，不知道应该长成什么块。所以报告里 `expectedBlock`
 * 恒为 `null`，由维护者补齐后再 `buildTicket` 入库。来源哈希与去重键沿用同一套口径
 * （`evidenceHashInput` + sha256），维护者可以用 `ai-helper-inbox.ts --report <file>` 校验。
 */
import { evidenceHashInput, normalizeEvidence, normalizeSemanticTag, ticketId } from './missing-block-ticket';
import type { ExpectedBlock } from './missing-block-ticket';
import type { SerializeDiagnostic } from './reverse/serialize';

export const MISSING_BLOCK_SIGNAL_REASONS = ['unresolved', 'unsupported', 'foreign-code'] as const;
export type MissingBlockSignalReason = (typeof MISSING_BLOCK_SIGNAL_REASONS)[number];

export interface MissingBlockSignal {
  reason: MissingBlockSignalReason;
  /** 来源标签：上传文件名，或「粘贴的代码」。 */
  file: string;
  line?: number;
  /** 认不出的原文（面板上那行 `code`，也是证据原文）。 */
  text: string;
  /** 为什么翻不了（面板上那行 `detail`）。 */
  detail?: string;
}

const isSignalReason = (value: unknown): value is MissingBlockSignalReason =>
  MISSING_BLOCK_SIGNAL_REASONS.includes(value as MissingBlockSignalReason);

/** 会话内去重键（同一文件里同一行同一句只算一处）。 */
export function missingBlockSignalKey(signal: MissingBlockSignal): string {
  return [signal.reason, signal.file, signal.line ?? '', normalizeEvidence(signal.text)].join('|');
}

/**
 * 从一次解析的诊断里挑出「现有块表达不了」的那些。
 *
 * `semantic-drift` 不算：块已经出来了，只是语义与原文不同（按位 uint32、range 空区间），
 * 那是映射缺陷、不是缺块；把它算进来会让计数与报告都说错话。`unresolved`（模板没匹上）
 * 与 `foreign-code`（整段外来实现）都算——它们同样是「现有块类型表达不了」。
 */
export function collectMissingBlockSignals(
  file: string,
  diagnostics: readonly SerializeDiagnostic[],
): MissingBlockSignal[] {
  const seen = new Set<string>();
  const signals: MissingBlockSignal[] = [];
  for (const diagnostic of diagnostics) {
    if (!isSignalReason(diagnostic.reason)) continue;
    const signal: MissingBlockSignal = {
      reason: diagnostic.reason,
      file,
      ...(diagnostic.line !== undefined ? { line: diagnostic.line } : {}),
      text: diagnostic.text,
      ...(diagnostic.detail !== undefined ? { detail: diagnostic.detail } : {}),
    };
    const key = missingBlockSignalKey(signal);
    if (seen.has(key)) continue;
    seen.add(key);
    signals.push(signal);
  }
  return signals;
}

export const REPORT_SCHEMA_VERSION = 1;
export const REPORT_KIND = 'missing-block-report';

export interface MissingBlockReportSource {
  kind: 'code-ref';
  file: string;
  line?: number;
  excerpt: string;
  /** `evidenceHashInput(...)` 的 sha256（64 位小写十六进制），与 ticket 契约同一口径。 */
  hash: string;
}

/**
 * 模型对一处缺口的说法（可选、**不是证据**）。
 *
 * 为什么单独一个字段而不是塞进 `expectedBlock`：`expectedBlock` 的契约要求 name /
 * inputs / outputs / codeShape 四项齐全，缺一项 `parseMissingBlockReport` 就拒收，
 * `ai-helper-inbox.ts --report` 也就无法入库。模型在 B 线只看得到「这一行翻不成块」，
 * 它给不出可验证的端口签名——让它填 `expectedBlock` 等于让它编签名，而签名的正确性
 * 恰恰没有任何离线判据（B 线的确定性判据是编译与向量差分，不校验块签名）。
 *
 * 所以这个字段全程标着 `source: "model"`：维护者读它可以省一次理解代码的力气，
 * 但不能拿它当证据，也不进哈希、不进去重键、不影响入库判定。
 */
export interface ModelNote {
  /** 恒为 `"model"`：让报告读者一眼看出这段文字没有确定性来源。 */
  source: 'model';
  /** 这段代码在做什么（模型说法）。 */
  intent: string;
  /** 模型认为缺的是哪一类原语；说不出就是空串。 */
  missingPrimitive: string;
  /** 模型对「为什么现有块表达不了」的说法；不确定就是空串。 */
  whyUnsupported: string;
}

export interface MissingBlockReportItem {
  semanticTag: string;
  summary: string;
  reason: MissingBlockSignalReason;
  source: MissingBlockReportSource;
  /**
   * 浏览器不知道期望块签名，导出时恒为 `null`，交维护者补齐；
   * 维护者补齐后再跑 `ai-helper-inbox.ts --report` 就能入库（见该脚本）。
   *
   * **模型永远不填这个字段**，理由见 `ModelNote`。
   */
  expectedBlock: ExpectedBlock | null;
  /** 模型说法（可选）：只有用户在 B 线点了「让模型解释」才会出现。 */
  modelNote?: ModelNote;
  reproduction: { kind: 'code'; locator: string; content: string; note?: string };
}

export interface MissingBlockReport {
  schemaVersion: typeof REPORT_SCHEMA_VERSION;
  kind: typeof REPORT_KIND;
  generatedAt: string;
  total: number;
  items: MissingBlockReportItem[];
}

/** 摘要入参：测试可注入，浏览器传 `sha256Hex`、脚本传 `node:crypto` 版本。 */
export type Digest = (text: string) => Promise<string>;

/** 浏览器侧 sha256（`crypto.subtle`；localhost 与 https 都算安全上下文）。 */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

const SUMMARY_LIMIT = 200;

function summaryOf(signal: MissingBlockSignal): string {
  const where = signal.line !== undefined ? `${signal.file}:${signal.line}` : signal.file;
  const text = `${where} ${signal.detail ?? signal.text}`;
  return text.length > SUMMARY_LIMIT ? `${text.slice(0, SUMMARY_LIMIT - 1)}…` : text;
}

/** 把会话内信号变成可交付的证据报告。报告不是 ticket，`expectedBlock` 恒为 null。 */
export async function buildMissingBlockReport(
  signals: readonly MissingBlockSignal[],
  options: {
    digest: Digest;
    now?: Date;
    /**
     * 可选的模型说法：键是 `missingBlockSignalKey`（与去重键同一口径）。
     *
     * 不匹配上任何信号的条目**静默丢弃**：模型可能引用了一个已经被重解析换掉的缺口，
     * 那种说法对应的是上一份代码，写进报告就是错话。
     */
    modelNotes?: Readonly<Record<string, ModelNote>>;
  },
): Promise<MissingBlockReport> {
  const items: MissingBlockReportItem[] = [];
  const seen = new Set<string>();
  for (const signal of signals) {
    const semanticTag = normalizeSemanticTag(`missing-${signal.reason}`);
    const hash = await options.digest(evidenceHashInput('code-ref', signal.file, signal.text));
    const id = ticketId(semanticTag, hash);
    if (seen.has(id)) continue;
    seen.add(id);
    const note = options.modelNotes?.[missingBlockSignalKey(signal)];
    items.push({
      semanticTag,
      summary: summaryOf(signal),
      reason: signal.reason,
      source: {
        kind: 'code-ref',
        file: signal.file,
        ...(signal.line !== undefined ? { line: signal.line } : {}),
        excerpt: signal.text,
        hash,
      },
      expectedBlock: null,
      ...(note ? { modelNote: note } : {}),
      reproduction: {
        kind: 'code',
        locator: signal.line !== undefined ? `${signal.file}:${signal.line}` : signal.file,
        content: signal.text,
        ...(signal.detail !== undefined ? { note: signal.detail } : {}),
      },
    });
  }
  const now = options.now ?? new Date();
  return {
    schemaVersion: REPORT_SCHEMA_VERSION,
    kind: REPORT_KIND,
    generatedAt: now.toISOString(),
    total: items.length,
    items,
  };
}

/** 模型说法的固定键序（与报告其它部分同一纪律：同一份输入导两次逐字节相同）。 */
function orderedModelNote(note: ModelNote): ModelNote {
  return {
    source: 'model',
    intent: note.intent,
    missingPrimitive: note.missingPrimitive,
    whyUnsupported: note.whyUnsupported,
  };
}

/** 稳定序列化：键序固定、2 空格缩进、末尾换行——同一份信号导两次必须逐字节相同。 */
export function serializeMissingBlockReport(report: MissingBlockReport): string {
  const ordered = {
    schemaVersion: report.schemaVersion,
    kind: report.kind,
    generatedAt: report.generatedAt,
    total: report.items.length,
    items: report.items.map((item) => ({
      semanticTag: item.semanticTag,
      summary: item.summary,
      reason: item.reason,
      source: {
        kind: item.source.kind,
        file: item.source.file,
        ...(item.source.line !== undefined ? { line: item.source.line } : {}),
        excerpt: item.source.excerpt,
        hash: item.source.hash,
      },
      expectedBlock: item.expectedBlock,
      ...(item.modelNote ? { modelNote: orderedModelNote(item.modelNote) } : {}),
      reproduction: {
        kind: item.reproduction.kind,
        locator: item.reproduction.locator,
        content: item.reproduction.content,
        ...(item.reproduction.note !== undefined ? { note: item.reproduction.note } : {}),
      },
    })),
  };
  return `${JSON.stringify(ordered, null, 2)}\n`;
}

/** 下载文件名：`missing-block-report-2026-11-19T12-34-56.json`（毫秒不进文件名）。 */
export function reportFileName(generatedAt: string): string {
  const stamp = generatedAt.replace(/\.\d+Z$/u, '').replace(/:/gu, '-');
  return `missing-block-report-${stamp}.json`;
}

export interface ReportProblem {
  field: string;
  message: string;
}

const HASH_PATTERN = /^[0-9a-f]{64}$/;
const TAG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** 结构校验（不算哈希）：脚本侧读完文件先走这里，坏文件要能指名哪一项坏了。 */
export function parseMissingBlockReport(
  raw: unknown,
): { ok: true; report: MissingBlockReport } | { ok: false; problems: ReportProblem[] } {
  const problems: ReportProblem[] = [];
  const fail = (field: string, message: string): void => {
    problems.push({ field, message });
  };
  if (!isObject(raw)) return { ok: false, problems: [{ field: '(root)', message: '报告必须是对象' }] };
  if (raw.schemaVersion !== REPORT_SCHEMA_VERSION) fail('schemaVersion', `只支持 ${REPORT_SCHEMA_VERSION}`);
  if (raw.kind !== REPORT_KIND) fail('kind', `必须是 ${REPORT_KIND}`);
  if (!Array.isArray(raw.items)) fail('items', 'items 必须是数组');
  const items = Array.isArray(raw.items) ? raw.items : [];
  items.forEach((item, index) => {
    const at = `items[${index}]`;
    if (!isObject(item)) {
      fail(at, '条目必须是对象');
      return;
    }
    const tag = String(item.semanticTag ?? '');
    if (!TAG_PATTERN.test(tag)) fail(`${at}.semanticTag`, `必须是 kebab-case（实际 ${JSON.stringify(tag)}）`);
    if (!String(item.summary ?? '').trim()) fail(`${at}.summary`, '缺失语义的一句话不能为空');
    if (!isSignalReason(item.reason)) fail(`${at}.reason`, `必须是 ${MISSING_BLOCK_SIGNAL_REASONS.join(' / ')}`);
    const source = item.source;
    if (!isObject(source)) {
      fail(`${at}.source`, '缺少来源');
    } else {
      if (source.kind !== 'code-ref') fail(`${at}.source.kind`, '浏览器导出只产生 code-ref');
      if (!String(source.file ?? '').trim()) fail(`${at}.source.file`, '来源必须给 file');
      if (!String(source.excerpt ?? '').trim()) fail(`${at}.source.excerpt`, '证据原文不能为空');
      if (!HASH_PATTERN.test(String(source.hash ?? ''))) fail(`${at}.source.hash`, '必须是 64 位小写十六进制');
    }
    if (item.expectedBlock !== null) {
      const block = item.expectedBlock;
      if (!isObject(block)) {
        fail(`${at}.expectedBlock`, '要么是 null（浏览器导出），要么是补齐后的期望块对象');
      } else {
        if (!String(block.name ?? '').trim()) fail(`${at}.expectedBlock.name`, '补齐后期望块必须有名字');
        if (!String(block.codeShape ?? '').trim()) fail(`${at}.expectedBlock.codeShape`, '补齐后必须写清代码形态');
        if (!Array.isArray(block.inputs) || !Array.isArray(block.outputs)) {
          fail(`${at}.expectedBlock`, 'inputs / outputs 必须是数组');
        }
      }
    }
    // 模型说法：可选，但出现时必须自报 `source: "model"`——这一段没有确定性来源，
    // 读者要能一眼分辨它和 `expectedBlock`（维护者补齐的可入库契约）不是一回事。
    if (item.modelNote !== undefined) {
      const note = item.modelNote;
      if (!isObject(note)) {
        fail(`${at}.modelNote`, '要么不出现，要么是 {source:"model", intent, missingPrimitive, whyUnsupported}');
      } else {
        if (note.source !== 'model') fail(`${at}.modelNote.source`, '必须显式标成 "model"');
        for (const field of ['intent', 'missingPrimitive', 'whyUnsupported'] as const) {
          if (typeof note[field] !== 'string') fail(`${at}.modelNote.${field}`, '必须是字符串（可以是空串）');
        }
      }
    }
  });
  if (problems.length) return { ok: false, problems };
  return { ok: true, report: raw as unknown as MissingBlockReport };
}
