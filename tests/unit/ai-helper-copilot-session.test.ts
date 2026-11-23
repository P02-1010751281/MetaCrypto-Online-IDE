// @vitest-environment jsdom
/**
 * 卡片会话层：读提案、判「本会话接不接得了」、落地并写审计。
 *
 * 全部用假端口：这里的判据是编排语义（谁被拦下、审计失败怎么记账），不是 Blockly 行为
 * ——后者已由 `ai-helper-copilot-canvas.test.ts` 用真画布覆盖。
 */
import { describe, expect, it, vi } from 'vitest';

import {
  CONTRACT_CATALOG,
  canonicalProposalJson,
  createMemoryAuditPort,
  createSnapshotPort,
} from '@/services/ai-helper/action';
import type {
  ActionProposal,
  ApplyResult,
  AuditRecord,
  CanvasPort,
  ProposalScope,
} from '@/services/ai-helper/action';
import {
  actionTarget,
  applySelection,
  highRiskIndexes,
  priorApplications,
  readProposal,
  undoApplied,
  unsupportedActions,
} from '@/services/ai-helper/copilot/session';
import type { ProposalSupport } from '@/services/ai-helper/copilot/session';

const SCOPE: ProposalScope = { projectId: 'demo', file: 'main.block.json' };
const CLOCK = '2026-11-22T12:00:00.000Z';
const SUPPORT: ProposalSupport = { run: true, fileWrite: true };

function ctx(
  existingBlocks: Array<{ id: string; blockType: string }> = [],
): { scope: ProposalScope; catalog: typeof CONTRACT_CATALOG; existingBlocks: typeof existingBlocks } {
  return { scope: SCOPE, catalog: CONTRACT_CATALOG, existingBlocks };
}

function insertProposal(): ActionProposal {
  return {
    version: 1,
    scope: SCOPE,
    actions: [
      { kind: 'workspace.insertBlock', id: 'a', blockType: 'aes_shift_rows' },
      { kind: 'workspace.insertBlock', id: 'b', blockType: 'aes_sub_bytes' },
    ],
  };
}

interface FakeCanvas extends CanvasPort {
  readonly blocks: Array<{ id: string; type: string }>;
  readonly log: string[];
}

function fakeCanvas(): FakeCanvas {
  const blocks: Array<{ id: string; type: string }> = [];
  const log: string[] = [];
  let serialized = JSON.stringify({ blocks: { blocks: [] } });
  const sync = (): void => {
    serialized = JSON.stringify({ blocks: { blocks: blocks.map((item) => ({ ...item })) } });
  };
  return {
    blocks,
    log,
    exportJson: () => serialized,
    loadJson: (state: unknown) => {
      log.push('loadJson');
      const parsed = state as { blocks?: { blocks?: Array<{ id: string; type: string }> } };
      blocks.length = 0;
      for (const item of parsed.blocks?.blocks ?? []) blocks.push({ ...item });
      sync();
      return true;
    },
    insertBlock: (blockType: string) => {
      log.push(`insert:${blockType}`);
      const id = `blk-${blocks.length + 1}`;
      blocks.push({ id, type: blockType });
      sync();
      return id;
    },
    connect: () => true,
    connectStatement: () => true,
    setField: () => true,
    deleteBlock: (blockId: string) => {
      const index = blocks.findIndex((item) => item.id === blockId);
      if (index < 0) return false;
      blocks.splice(index, 1);
      sync();
      return true;
    },
  };
}

function deps(canvas: FakeCanvas, over: Record<string, unknown> = {}) {
  const audit = createMemoryAuditPort();
  return {
    audit,
    value: {
      ports: { canvas, run: { run: () => true }, files: { write: () => true } },
      snapshot: createSnapshotPort(canvas, () => CLOCK),
      audit,
      digest: async (text: string) => `d:${text.length}`,
      support: SUPPORT,
      now: () => CLOCK,
      ...over,
    },
  };
}

describe('readProposal', () => {
  it('合法提案 → ok，摘要按危险级计数', () => {
    const raw = JSON.stringify({
      version: 1,
      scope: SCOPE,
      actions: [
        { kind: 'workspace.insertBlock', blockType: 'aes_shift_rows' },
        { kind: 'workspace.deleteBlock', target: 'old' },
      ],
    });

    const read = readProposal(raw, ctx([{ id: 'old', blockType: 'aes_sub_bytes' }]));

    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.summary).toMatchObject({ actions: 2, low: 1, medium: 1, high: 0, deleteBlocks: 1 });
    expect(read.proposal.actions).toHaveLength(2);
  });

  it('不是 JSON → 只报 parseError（用户自己能改的那类）', () => {
    const read = readProposal('{oops', ctx());

    expect(read.ok).toBe(false);
    if (read.ok) return;
    expect(read.problems).toHaveLength(0);
    expect(read.parseError).toBeTruthy();
  });

  it('JSON 合法但动作越权 → problems 非空、没有 parseError', () => {
    const raw = JSON.stringify({
      version: 1,
      scope: SCOPE,
      actions: [{ kind: 'workspace.exec', code: 'x' }],
    });

    const read = readProposal(raw, ctx());

    expect(read.ok).toBe(false);
    if (read.ok) return;
    expect(read.parseError).toBeUndefined();
    expect(read.problems.map((item) => item.code)).toContain('action-kind-unknown');
  });
});

describe('能力清单：本会话接不了的动作', () => {
  const proposal: ActionProposal = {
    version: 1,
    scope: SCOPE,
    actions: [
      { kind: 'workspace.insertBlock', blockType: 'aes_shift_rows' },
      { kind: 'editor.run', evidence: [{ kind: 'code-ref', locator: 'src/a.ts:1' }] },
      { kind: 'file.write', path: 'main.block.json', content: '{}', evidence: [{ kind: 'code-ref', locator: 'src/a.ts:2' }] },
    ],
  };

  it('两个端口都没接时，运行与写文件都被列出；插块不受影响', () => {
    expect(unsupportedActions(proposal, { run: false, fileWrite: false })).toEqual([
      { index: 1, kind: 'editor.run' },
      { index: 2, kind: 'file.write' },
    ]);
  });

  it('端口接上后从清单里消失（同一份提案，能力变了结论就变）', () => {
    expect(unsupportedActions(proposal, { run: true, fileWrite: true })).toEqual([]);
    expect(unsupportedActions(proposal, { run: true, fileWrite: false })).toEqual([
      { index: 2, kind: 'file.write' },
    ]);
  });
});

describe('highRiskIndexes', () => {
  it('只挑高危（替换 / 运行 / 写文件），中危的删除不算', () => {
    const proposal: ActionProposal = {
      version: 1,
      scope: SCOPE,
      actions: [
        { kind: 'workspace.insertBlock', blockType: 'aes_shift_rows' },
        { kind: 'workspace.deleteBlock', target: 'old' },
        { kind: 'workspace.replace', state: { blocks: { blocks: [] } }, evidence: [{ kind: 'code-ref', locator: 'src/a.c:1' }] },
        { kind: 'editor.run', evidence: [{ kind: 'doc-anchor', locator: 'FIPS 197 §5' }] },
      ],
    };

    expect(highRiskIndexes(proposal)).toEqual([2, 3]);
  });
});

describe('applySelection', () => {
  it('勾选里含不支持的动作 → blocked，画布零变化、不写审计', async () => {
    const canvas = fakeCanvas();
    const harness = deps(canvas);
    const proposal: ActionProposal = {
      version: 1,
      scope: SCOPE,
      actions: [
        { kind: 'workspace.insertBlock', blockType: 'aes_shift_rows' },
        { kind: 'file.write', path: 'x', content: 'y', evidence: [{ kind: 'code-ref', locator: 'src/a.c:1' }] },
      ],
    };

    const attempt = await applySelection(proposal, [0, 1], [], {
      ...harness.value,
      support: { run: false, fileWrite: false },
    });

    expect(attempt.status).toBe('blocked');
    if (attempt.status !== 'blocked') return;
    expect(attempt.unsupported).toEqual([{ index: 1, kind: 'file.write' }]);
    expect(canvas.log).toEqual([]);
    expect(harness.audit.list()).toHaveLength(0);
  });

  it('合法勾选 → applied，并按规范化串写一条审计', async () => {
    const canvas = fakeCanvas();
    const seen: string[] = [];
    const harness = deps(canvas, {
      digest: async (text: string) => {
        seen.push(text);
        return 'digest-1';
      },
    });
    const proposal = insertProposal();

    const attempt = await applySelection(proposal, [0, 1], [], harness.value);

    expect(attempt.status).toBe('done');
    if (attempt.status !== 'done') return;
    expect(attempt.outcome.result.status).toBe('applied');
    expect(attempt.outcome.auditWritten).toBe(true);
    expect(canvas.blocks.map((item) => item.type)).toEqual(['aes_shift_rows', 'aes_sub_bytes']);
    // digest 收到的是规范化串，不是原对象或原文本。
    expect(seen).toEqual([canonicalProposalJson(proposal)]);
    const records = harness.audit.list();
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ outcome: 'applied', proposalDigest: 'digest-1', at: CLOCK });
    expect(JSON.stringify(records[0])).not.toContain('aes_sub_bytes');
  });

  it('审计写入失败 → auditWritten=false，但落地结果与画布不变', async () => {
    const canvas = fakeCanvas();
    const harness = deps(canvas, {
      audit: {
        append: async () => {
          throw new Error('quota');
        },
      },
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const attempt = await applySelection(insertProposal(), [0, 1], [], harness.value);

      expect(attempt.status).toBe('done');
      if (attempt.status !== 'done') return;
      expect(attempt.outcome.result.status).toBe('applied');
      expect(attempt.outcome.auditWritten).toBe(false);
      expect(canvas.blocks).toHaveLength(2);
      expect(warn).toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it('refused（空选择）也留审计：这是一次有记录的尝试', async () => {
    const canvas = fakeCanvas();
    const harness = deps(canvas);

    const attempt = await applySelection(insertProposal(), [], [], harness.value);

    expect(attempt.status).toBe('done');
    if (attempt.status !== 'done') return;
    expect(attempt.outcome.result.status).toBe('refused');
    expect(canvas.log).toEqual([]);
    expect(harness.audit.list()[0].outcome).toBe('refused');
  });
});

describe('undoApplied', () => {
  it('applied 后撤销 → 画布回到应用前，返回 true', async () => {
    const canvas = fakeCanvas();
    const harness = deps(canvas);
    const attempt = await applySelection(insertProposal(), [0, 1], [], harness.value);
    expect(attempt.status).toBe('done');
    if (attempt.status !== 'done') return;

    expect(undoApplied(attempt.outcome.result, harness.value.snapshot)).toBe(true);
    expect(canvas.blocks).toHaveLength(0);
  });

  it('没有快照就没有撤销目标 → false', () => {
    const refused: ApplyResult = {
      status: 'refused',
      actions: [],
      snapshot: null,
      rolledBack: false,
      canonical: '{}',
    };

    expect(undoApplied(refused, { take: () => { throw new Error('unused'); }, restore: () => true })).toBe(false);
  });
});

describe('actionTarget', () => {
  it('按动作类型给出可读片段（数据，不是译文）', () => {
    const proposal = insertProposal();
    expect(actionTarget(proposal.actions[0])).toBe('aes_shift_rows');
    expect(
      actionTarget({ kind: 'workspace.connect', link: 'value', from: { ref: '$a' }, to: { ref: '$b', port: 'STATE' } }),
    ).toBe('$a → $b.STATE');
    expect(actionTarget({ kind: 'workspace.setField', target: 'blk-1', field: 'OP', value: 'XOR' })).toBe(
      'blk-1.OP = XOR',
    );
    expect(actionTarget({ kind: 'workspace.deleteBlock', target: 'blk-2' })).toBe('blk-2');
    expect(
      actionTarget({ kind: 'workspace.replace', state: { blocks: { blocks: [{ type: 'a' }, { type: 'b' }] } } }),
    ).toBe('2 blocks');
    expect(actionTarget({ kind: 'editor.run' })).toBe('');
    expect(actionTarget({ kind: 'file.write', path: 'main.block.json', content: '' })).toBe('main.block.json');
  });
});

describe('priorApplications', () => {
  function record(at: string, proposalDigest: string, outcome: AuditRecord['outcome']): AuditRecord {
    return {
      at,
      scope: { ...SCOPE },
      proposalDigest,
      outcome,
      actions: [{ index: 0, kind: 'workspace.insertBlock', status: 'applied' }],
    };
  }

  it('同一份提案的历史按时间倒序，只带展示字段', () => {
    const records = [
      record('2026-11-22T10:00:00.000Z', 'aaa', 'applied'),
      record('2026-11-22T12:30:00.000Z', 'aaa', 'aborted'),
      record('2026-11-22T11:00:00.000Z', 'bbb', 'applied'),
    ];

    const prior = priorApplications(records, 'aaa');

    expect(prior).toEqual([
      { at: '2026-11-22T12:30:00.000Z', outcome: 'aborted', actions: 1 },
      { at: '2026-11-22T10:00:00.000Z', outcome: 'applied', actions: 1 },
    ]);
    // 除展示字段外什么都不带：提案正文不进审计，也不该在这里被重新拼一份。
    expect(Object.keys(prior[0]).sort()).toEqual(['actions', 'at', 'outcome']);
  });

  it('摘要对不上或没有记录 → 空数组（导入时的常态）', () => {
    expect(priorApplications([], 'aaa')).toEqual([]);
    expect(priorApplications([record('2026-11-22T10:00:00.000Z', 'bbb', 'applied')], 'aaa')).toEqual([]);
  });

  it('同一时间的两条都保留（不按时间去重）', () => {
    const records = [
      record('2026-11-22T10:00:00.000Z', 'aaa', 'refused'),
      record('2026-11-22T10:00:00.000Z', 'aaa', 'applied'),
    ];

    expect(priorApplications(records, 'aaa')).toHaveLength(2);
  });
});
