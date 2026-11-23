/**
 * 集成：校验 → 落地 → 审计三层串起来跑，用假端口，不加载 Blockly / IndexedDB。
 *
 * 为什么要单独一条集成用例，而不是把三层各自的单测加起来：三层的**接缝**才是这次交付的
 * 风险点——校验层产出的提案形状必须正好是落地层吃的形状，落地层算出的规范化串必须与审计层
 * 重算的一致，审计记录里的三态必须与落地结果一一对应。这些断言在任何单层测试里都不成立。
 *
 * 判据：
 *   1. 合法提案 → applied，审计 outcome = applied，且有 snapshotAt；
 *   2. 审计的摘要输入等于落地层返回的 canonical（同一条串，不是各算各的）；
 *   3. 未二次确认的高危动作 → refused，审计 outcome = refused，没有 snapshotAt；
 *   4. 端口失败 → aborted，审计带 rolledBack，且记录里不含写文件的内容。
 */

import { describe, expect, it } from 'vitest';

import {
  CONTRACT_CATALOG,
  applyProposal,
  buildAuditRecord,
  canonicalProposalJson,
  createMemoryAuditPort,
  createSnapshotPort,
  validateProposal,
  type ApplyRequest,
  type AuditRecord,
  type CanvasPort,
  type EditorPorts,
  type ProposalContext,
} from '@/services/ai-helper/action';
import type { ActionProposal } from '@/services/ai-helper/action';

const SCOPE = { projectId: 'p1', file: 'main.mcproj' };
const NOW = '2026-11-22T08:00:00.000Z';
const SECRET = '密钥不该进审计';

const context = (): ProposalContext => ({
  scope: SCOPE,
  catalog: CONTRACT_CATALOG,
  existingBlocks: [{ id: 'old', blockType: 'aes_shift_rows' }],
});

/** 假画布：JSON 字符串 + 写入日志；`failOn` 让指定操作返回 false。 */
function createCanvas(initial = '{"blocks":{"blocks":[]}}', failOn: readonly string[] = []) {
  let serialized = initial;
  let nextId = 1;
  const log: string[] = [];
  const refuse = (op: string): boolean => failOn.includes(op);

  const canvas: CanvasPort = {
    exportJson: () => {
      log.push('exportJson');
      return serialized;
    },
    loadJson: (state) => {
      log.push('loadJson');
      if (refuse('loadJson')) return false;
      serialized = JSON.stringify(state);
      return true;
    },
    insertBlock: (blockType) => {
      log.push(`insert:${blockType}`);
      if (refuse('insertBlock')) return null;
      const id = `blk-${nextId}`;
      nextId += 1;
      return id;
    },
    connect: () => {
      log.push('connect');
      return !refuse('connect');
    },
    connectStatement: () => {
      log.push('connectStatement');
      return !refuse('connectStatement');
    },
    setField: () => !refuse('setField'),
    deleteBlock: () => !refuse('deleteBlock'),
  };
  return { canvas, log, json: (): string => serialized };
}

function portsOf(canvas: CanvasPort, over: Partial<EditorPorts> = {}): EditorPorts {
  return { canvas, run: { run: () => true }, files: { write: () => true }, ...over };
}

/** 校验 → 落地 → 审计：三个入口按顺序调，返回三层的结果。 */
async function pipeline(
  raw: unknown,
  request: Partial<ApplyRequest>,
  canvas: CanvasPort,
  over: Partial<EditorPorts> = {},
): Promise<{ audit: AuditRecord; record: ReturnType<typeof createMemoryAuditPort> } | { problems: string[] }> {
  const verdict = validateProposal(raw, context());
  if (!verdict.ok) return { problems: verdict.problems.map((item) => item.code) };
  const proposal: ActionProposal = verdict.proposal;
  const applyRequest: ApplyRequest = {
    proposal,
    selection: proposal.actions.map((_action, index) => index),
    now: NOW,
    ...request,
  };
  const result = await applyProposal(applyRequest, portsOf(canvas, over), createSnapshotPort(canvas, () => NOW));
  const seen: string[] = [];
  const record = await buildAuditRecord(result, applyRequest, async (text) => {
    seen.push(text);
    return 'digest-1';
  });
  // 摘要必须只算一次，且输入就是落地层返回的那条规范化串。
  expect(seen).toEqual([result.canonical]);
  expect(result.canonical).toBe(canonicalProposalJson(proposal));
  const port = createMemoryAuditPort();
  await port.append(record);
  return { audit: record, record: port };
}

describe('三层集成', () => {
  const validProposal = {
    version: 1,
    scope: SCOPE,
    actions: [
      { kind: 'workspace.insertBlock', id: 'sub', blockType: 'aes_sub_bytes' },
      { kind: 'workspace.connect', link: 'value', from: { ref: '$sub' }, to: { ref: 'old', port: 'STATE' } },
    ],
  };

  it('合法提案：applied，审计有 snapshotAt，摘要与落地层的 canonical 一致', async () => {
    const fake = createCanvas();
    const outcome = await pipeline(validProposal, {}, fake.canvas);
    if ('problems' in outcome) throw new Error(outcome.problems.join(','));

    expect(outcome.audit.outcome).toBe('applied');
    expect(outcome.audit.at).toBe(NOW);
    expect(outcome.audit.snapshotAt).toBe(NOW);
    expect(outcome.audit.rolledBack).toBeUndefined();
    expect(outcome.audit.actions.map((item) => item.status)).toEqual(['applied', 'applied']);
    expect(outcome.record.list()).toHaveLength(1);
  });

  it('高危动作未二次确认：refused，审计没有 snapshotAt，画布零变化', async () => {
    const fake = createCanvas();
    const before = fake.json();
    const outcome = await pipeline(
      { version: 1, scope: SCOPE, actions: [{ kind: 'editor.run', evidence: [{ kind: 'code-ref', locator: 'a.c:1' }] }] },
      {},
      fake.canvas,
    );
    if ('problems' in outcome) throw new Error(outcome.problems.join(','));

    expect(outcome.audit.outcome).toBe('refused');
    expect(outcome.audit.snapshotAt).toBeUndefined();
    expect(outcome.audit.actions).toEqual([]);
    expect(fake.json()).toBe(before);
    expect(fake.log).toEqual([]);
  });

  it('高危动作已二次确认：按勾选应用，运行端口真的被调用', async () => {
    const fake = createCanvas();
    let runs = 0;
    const outcome = await pipeline(
      { version: 1, scope: SCOPE, actions: [{ kind: 'editor.run', evidence: [{ kind: 'code-ref', locator: 'a.c:1' }] }] },
      { doubleConfirmed: [0] },
      fake.canvas,
      { run: { run: () => { runs += 1; return true; } } },
    );
    if ('problems' in outcome) throw new Error(outcome.problems.join(','));
    expect(outcome.audit.outcome).toBe('applied');
    expect(runs).toBe(1);
  });

  it('端口失败：aborted，审计带 rolledBack，且不含写文件内容', async () => {
    const fake = createCanvas(undefined, ['connect']);
    const outcome = await pipeline(
      {
        version: 1,
        scope: SCOPE,
        actions: [
          { kind: 'workspace.insertBlock', id: 'sub', blockType: 'aes_sub_bytes' },
          { kind: 'workspace.connect', link: 'value', from: { ref: '$sub' }, to: { ref: 'old', port: 'STATE' } },
          { kind: 'file.write', path: 'main.mcproj', content: SECRET, evidence: [{ kind: 'code-ref', locator: 'a.c:1' }] },
        ],
      },
      // 第 2 条是写文件（高危），必须显式二次确认，否则预检就 refused，测不到 aborted。
      { doubleConfirmed: [2] },
      fake.canvas,
    );
    if ('problems' in outcome) throw new Error(outcome.problems.join(','));

    expect(outcome.audit.outcome).toBe('aborted');
    expect(outcome.audit.rolledBack).toBe(true);
    expect(outcome.audit.snapshotAt).toBe(NOW);
    expect(outcome.audit.actions.map((item) => item.status)).toEqual(['applied', 'failed', 'skipped']);
    expect(JSON.stringify(outcome.audit)).not.toContain(SECRET);
  });

  it('校验就不过：不进入落地层，也就没有审计记录', async () => {
    const fake = createCanvas();
    const outcome = await pipeline(
      { version: 1, scope: SCOPE, actions: [{ kind: 'workspace.exec' }] },
      {},
      fake.canvas,
    );
    expect('problems' in outcome).toBe(true);
    expect(fake.log).toEqual([]);
  });
});
