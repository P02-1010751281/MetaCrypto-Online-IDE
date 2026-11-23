/**
 * D-3 审计层：三态映射、规范化摘要、注入时间、不泄露正文、内存端口与裁剪。
 *
 * 审计是事后回查的唯一凭据，一旦记录里混进提案正文（写文件的内容、整份工作区状态），
 * 事故复盘就会把敏感数据从一个存储搬到另一个存储。这里逐条钉住「记录只含摘要与逐条结果」，
 * 并用假 digest 证明摘要输入是规范化串而不是提案对象本身。
 */

import { describe, expect, it } from 'vitest';

import {
  ACTION_SCHEMA_VERSION,
  canonicalProposalJson,
  type Action,
  type ActionProposal,
} from '@/services/ai-helper/action';
import {
  AUDIT_LIMIT,
  buildAuditRecord,
  createMemoryAuditPort,
  trimAuditRecords,
  type Digest,
} from '@/services/ai-helper/action/audit';
import type {
  AppliedAction,
  ApplyRequest,
  ApplyResult,
  AuditRecord,
  WorkspaceSnapshot,
} from '@/services/ai-helper/action/ports';

const SCOPE = { projectId: 'proj-1', file: 'main.mcproj' };
const NOW = '2026-11-22T10:00:00.000Z';
const SECRET = 'SECRET-CONTENT-9f3c1a';
const UNUSED_CANONICAL = '落地层递来的串不应被采信';

const insertAction: Action = { kind: 'workspace.insertBlock', blockType: 'aes_sub_bytes' };
const secretFieldAction: Action = {
  kind: 'workspace.setField',
  target: 'blk-1',
  field: 'KEY',
  value: SECRET,
};

const snapshot: WorkspaceSnapshot = {
  takenAt: '2026-11-22T09:59:59.000Z',
  scope: SCOPE,
  json: '{"blocks":{"blocks":[]}}',
};

function proposalOf(actions: readonly Action[]): ActionProposal {
  return { version: ACTION_SCHEMA_VERSION, scope: SCOPE, actions };
}

function requestOf(actions: readonly Action[], now?: string): ApplyRequest {
  return {
    proposal: proposalOf(actions),
    selection: [0],
    ...(now === undefined ? {} : { now }),
  };
}

function resultOf(overrides: Partial<ApplyResult>): ApplyResult {
  return {
    status: 'applied',
    actions: [],
    snapshot: null,
    rolledBack: false,
    canonical: UNUSED_CANONICAL,
    ...overrides,
  };
}

/** 假摘要：记录每次入参，便于断言「摘要收到的是规范化串」。 */
function recordingDigest(value = 'sha256:stub'): { digest: Digest; inputs: string[] } {
  const inputs: string[] = [];
  return {
    inputs,
    digest: async (text: string) => {
      inputs.push(text);
      return value;
    },
  };
}

function hasKey(record: AuditRecord, key: keyof AuditRecord): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function recordAt(at: string): AuditRecord {
  return {
    at,
    scope: SCOPE,
    proposalDigest: `digest-${at}`,
    outcome: 'applied',
    actions: [],
  };
}

describe('三态映射', () => {
  it('applied：有快照才落 snapshotAt，不落 rolledBack', async () => {
    const digest = recordingDigest('sha256:applied');
    const actions: AppliedAction[] = [
      {
        index: 0,
        kind: 'workspace.insertBlock',
        status: 'applied',
        blockId: 'b1',
        detail: '插入成功',
      },
    ];
    const result = resultOf({ status: 'applied', actions, snapshot, rolledBack: false });

    const record = await buildAuditRecord(result, requestOf([insertAction], NOW), digest.digest);

    expect(record.at).toBe(NOW);
    expect(record.scope).toEqual(SCOPE);
    expect(record.proposalDigest).toBe('sha256:applied');
    expect(record.outcome).toBe('applied');
    expect(record.actions).toEqual(actions);
    expect(record.snapshotAt).toBe(snapshot.takenAt);
    expect(hasKey(record, 'snapshotAt')).toBe(true);
    expect(hasKey(record, 'rolledBack')).toBe(false);
    expect(digest.inputs).toHaveLength(1);
  });

  it('refused：零快照时 snapshotAt 与 rolledBack 都不出现', async () => {
    const digest = recordingDigest('sha256:refused');
    const actions: AppliedAction[] = [
      { index: 0, kind: 'workspace.insertBlock', status: 'skipped' },
    ];
    const result = resultOf({ status: 'refused', actions, snapshot: null, rolledBack: false });

    const record = await buildAuditRecord(result, requestOf([insertAction], NOW), digest.digest);

    expect(record.outcome).toBe('refused');
    expect(record.actions).toEqual(actions);
    expect(hasKey(record, 'snapshotAt')).toBe(false);
    expect(hasKey(record, 'rolledBack')).toBe(false);
  });

  it('aborted：rolledBack 以 false 落盘而不是省略', async () => {
    const digest = recordingDigest('sha256:aborted');
    const actions: AppliedAction[] = [
      { index: 0, kind: 'editor.run', status: 'failed', detail: '生成或运行失败' },
    ];
    const result = resultOf({ status: 'aborted', actions, snapshot: null, rolledBack: false });

    const record = await buildAuditRecord(
      result,
      requestOf([secretFieldAction], NOW),
      digest.digest,
    );

    expect(record.outcome).toBe('aborted');
    expect(hasKey(record, 'rolledBack')).toBe(true);
    expect(record.rolledBack).toBe(false);
    expect(hasKey(record, 'snapshotAt')).toBe(false);
  });
});

describe('规范化摘要', () => {
  it('digest 收到 canonicalProposalJson 的结果，键序不同的同一提案得到同一串', async () => {
    const ordered: ActionProposal = {
      version: ACTION_SCHEMA_VERSION,
      scope: { projectId: 'p1', file: 'main.mcproj' },
      actions: [{ kind: 'workspace.setField', target: 'b1', field: 'VALUE', value: '42' }],
    };
    const shuffled: ActionProposal = {
      actions: [{ value: '42', field: 'VALUE', target: 'b1', kind: 'workspace.setField' }],
      scope: { file: 'main.mcproj', projectId: 'p1' },
      version: ACTION_SCHEMA_VERSION,
    };
    const canonical = canonicalProposalJson(ordered);
    const first = recordingDigest('sha256:1');
    const second = recordingDigest('sha256:2');

    await buildAuditRecord(
      resultOf({ actions: [{ index: 0, kind: 'workspace.setField', status: 'applied' }] }),
      { proposal: ordered, selection: [0], now: NOW },
      first.digest,
    );
    await buildAuditRecord(
      resultOf({ actions: [{ index: 0, kind: 'workspace.setField', status: 'applied' }] }),
      { proposal: shuffled, selection: [0], now: NOW },
      second.digest,
    );

    expect(first.inputs[0]).toBe(canonical);
    expect(typeof first.inputs[0]).toBe('string');
    // 落地层带来的 canonical 串不参与摘要：审计只认规范化规则。
    expect(first.inputs[0]).not.toBe(UNUSED_CANONICAL);
    expect(second.inputs[0]).toBe(first.inputs[0]);
    expect(canonicalProposalJson(shuffled)).toBe(canonical);
  });
});

describe('时间', () => {
  it('给了 request.now 就用它，没给时写合法 ISO 串', async () => {
    const digest = recordingDigest();
    const fixed = await buildAuditRecord(
      resultOf({}),
      requestOf([insertAction], NOW),
      digest.digest,
    );
    expect(fixed.at).toBe(NOW);

    const result = resultOf({});
    const withoutNow = requestOf([insertAction], undefined);
    expect('now' in withoutNow).toBe(false);
    const generated = await buildAuditRecord(result, withoutNow, digest.digest);
    expect(Number.isNaN(Date.parse(generated.at))).toBe(false);
    expect(new Date(generated.at).toISOString()).toBe(generated.at);
  });
});

describe('不泄露提案正文', () => {
  it('动作正文（setField 的 value）不进入序列化后的记录', async () => {
    const digest = recordingDigest('sha256:no-leak');
    const result = resultOf({
      status: 'applied',
      actions: [{ index: 0, kind: 'workspace.setField', status: 'applied' }],
      snapshot,
    });

    const record = await buildAuditRecord(result, requestOf([secretFieldAction]), digest.digest);
    const serialized = JSON.stringify(record);

    expect(serialized).not.toContain(SECRET);
    expect(serialized).not.toContain('"content"');
    expect(serialized).not.toContain('"value"');
    expect(serialized).not.toContain('"state"');
  });
});

describe('内存审计端口', () => {
  it('append 后 list 最新在前，clear 清空，且不改传入的初始数组', async () => {
    const first = recordAt('2026-11-22T10:00:00.000Z');
    const second = recordAt('2026-11-22T10:01:00.000Z');
    const third = recordAt('2026-11-22T10:02:00.000Z');
    const seed = [first];
    const port = createMemoryAuditPort(seed);

    await port.append(second);
    await port.append(third);

    expect(port.list().map((record) => record.at)).toEqual([third.at, second.at, first.at]);
    expect(seed).toEqual([first]);
    expect(seed).toHaveLength(1);

    port.clear();
    expect(port.list()).toEqual([]);
    expect(seed).toEqual([first]);
  });
});

describe('裁剪', () => {
  const records = [
    recordAt('2026-11-22T10:00:00.000Z'),
    recordAt('2026-11-22T10:01:00.000Z'),
    recordAt('2026-11-22T10:02:00.000Z'),
    recordAt('2026-11-22T10:03:00.000Z'),
    recordAt('2026-11-22T10:04:00.000Z'),
  ];

  it('超过 limit 时按时间保留最新 N 条，不改入参', () => {
    const trimmed = trimAuditRecords(records, 3);
    expect(trimmed.map((record) => record.at)).toEqual([
      '2026-11-22T10:02:00.000Z',
      '2026-11-22T10:03:00.000Z',
      '2026-11-22T10:04:00.000Z',
    ]);
    expect(records).toHaveLength(5);
    expect(trimmed).not.toBe(records);
  });

  it('limit<=0 返回空数组', () => {
    expect(trimAuditRecords(records, 0)).toEqual([]);
    expect(trimAuditRecords(records, -2)).toEqual([]);
  });

  it('默认上限是 AUDIT_LIMIT，且按时间而不是数组下标挑最新', () => {
    const many = Array.from({ length: AUDIT_LIMIT + 3 }, (_, index) =>
      recordAt(new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString()),
    );
    const trimmed = trimAuditRecords(many);
    expect(trimmed).toHaveLength(AUDIT_LIMIT);
    expect(trimmed[0].at).toBe(many[3].at);
    expect(trimmed[trimmed.length - 1].at).toBe(many[many.length - 1].at);

    const shuffled = [records[2], records[0], records[4], records[1], records[3]];
    expect(trimAuditRecords(shuffled, 2).map((record) => record.at)).toEqual([
      records[4].at,
      records[3].at,
    ]);
  });
});
