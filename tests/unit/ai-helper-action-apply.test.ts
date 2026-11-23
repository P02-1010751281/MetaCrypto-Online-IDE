/**
 * D-3 落地层（apply）：预检三态、提案顺序、`$id` 解析、失败整体回滚。
 *
 * 假端口只有「内存 JSON 串 + 计数器」：画布状态用 JSON 串表示，回滚是否发生直接看串
 * 是否回到快照值。不加载 Blockly、不碰 IndexedDB、不写文件系统——落地语义必须先在
 * 这一层被钉住，否则浏览器验收只能证明「点得动」。
 */

import { describe, expect, it } from 'vitest';

import { applyProposal } from '@/services/ai-helper/action/apply';
import type {
  CanvasPort,
  EditorPorts,
  FilePort,
  RunPort,
  SnapshotPort,
  WorkspaceSnapshot,
} from '@/services/ai-helper/action/ports';
import type { Action, ActionProposal, ProposalScope } from '@/services/ai-helper/action/schema';
import { canonicalProposalJson } from '@/services/ai-helper/action/schema';
import { createSnapshotPort } from '@/services/ai-helper/action/snapshot';

const SCOPE: ProposalScope = { projectId: 'proj-1', file: 'main.mcproj' };
const CLOCK = '2026-11-22T00:00:00.000Z';

interface FakeWorkspace {
  blocks: Array<{ id: string; type: string }>;
  links: string[];
}

type Failing = 'insertBlock' | 'connect' | 'connectStatement' | 'setField' | 'deleteBlock' | 'loadJson';

function emptyWorkspace(): FakeWorkspace {
  return { blocks: [], links: [] };
}

function workspaceWith(...ids: string[]): FakeWorkspace {
  return { blocks: ids.map((id) => ({ id, type: 'existing' })), links: [] };
}

/**
 * 假画布：状态只以 JSON 串为准，每个写操作改完立即序列化回去。
 * `fail` 让指定端口返回失败值，`throwOn` 让指定端口抛异常，两者都对应真实句柄可能的失败方式。
 */
function createFakeCanvas(
  options: { initial?: FakeWorkspace; fail?: readonly Failing[]; throwOn?: Failing } = {},
) {
  let serialized = JSON.stringify(options.initial ?? emptyWorkspace());
  let sequence = 0;
  const log: string[] = [];
  const counters = {
    exportJson: 0,
    loadJson: 0,
    insertBlock: 0,
    connect: 0,
    connectStatement: 0,
    setField: 0,
    deleteBlock: 0,
  };
  const failing = options.fail ?? [];
  const fail = (name: Failing): boolean => failing.includes(name);
  const explode = (name: Failing): void => {
    if (options.throwOn === name) throw new Error(`${name} boom`);
  };
  const read = (): FakeWorkspace => JSON.parse(serialized) as FakeWorkspace;
  const write = (workspace: FakeWorkspace): void => {
    serialized = JSON.stringify(workspace);
  };

  const canvas: CanvasPort = {
    exportJson(): string {
      counters.exportJson += 1;
      log.push('exportJson');
      return serialized;
    },
    loadJson(state: unknown): boolean {
      counters.loadJson += 1;
      log.push('loadJson');
      explode('loadJson');
      if (fail('loadJson')) return false;
      serialized = JSON.stringify(state) ?? 'null';
      return true;
    },
    insertBlock(blockType: string, position?: { x: number; y: number }): string | null {
      counters.insertBlock += 1;
      log.push(`insertBlock:${blockType}${position ? `@${position.x},${position.y}` : ''}`);
      explode('insertBlock');
      if (fail('insertBlock')) return null;
      sequence += 1;
      const id = `blk-${sequence}`;
      const workspace = read();
      workspace.blocks.push({ id, type: blockType });
      write(workspace);
      return id;
    },
    connect(fromBlockId: string, toBlockId: string, port: string): boolean {
      counters.connect += 1;
      log.push(`connect:${fromBlockId}->${toBlockId}@${port}`);
      explode('connect');
      if (fail('connect')) return false;
      const workspace = read();
      workspace.links.push(`${fromBlockId}->${toBlockId}@${port}`);
      write(workspace);
      return true;
    },
    connectStatement(fromBlockId: string, toBlockId: string): boolean {
      counters.connectStatement += 1;
      log.push(`connectStatement:${fromBlockId}->${toBlockId}`);
      explode('connectStatement');
      if (fail('connectStatement')) return false;
      const workspace = read();
      workspace.links.push(`${fromBlockId}->${toBlockId}@next`);
      write(workspace);
      return true;
    },
    setField(blockId: string, field: string, value: string): boolean {
      counters.setField += 1;
      log.push(`setField:${blockId}.${field}=${value}`);
      explode('setField');
      return !fail('setField');
    },
    deleteBlock(blockId: string): boolean {
      counters.deleteBlock += 1;
      log.push(`deleteBlock:${blockId}`);
      explode('deleteBlock');
      if (fail('deleteBlock')) return false;
      const workspace = read();
      workspace.blocks = workspace.blocks.filter((block) => block.id !== blockId);
      write(workspace);
      return true;
    },
  };

  return { canvas, counters, log, json: (): string => serialized };
}

function createFakeRun(result: boolean | Promise<boolean> = true) {
  let calls = 0;
  const port: RunPort = {
    run(): boolean | Promise<boolean> {
      calls += 1;
      return result;
    },
  };
  return { port, calls: (): number => calls };
}

function createFakeFiles() {
  const writes: Array<{ path: string; content: string }> = [];
  const port: FilePort = {
    write(path: string, content: string): boolean {
      writes.push({ path, content });
      return true;
    },
  };
  return { port, writes };
}

/**
 * 真实快照端口 + 调用计数：回滚是否真的发生既看计数，也看画布 JSON 是否回到快照值。
 *
 * 端口自己的时钟刻意与请求里的 `CLOCK` 不同：只有 `take` 真的透传了 `request.now`，
 * 断言 `takenAt === CLOCK` 才成立；否则会读到端口时钟。
 */
const PORT_CLOCK = '2000-01-01T00:00:00.000Z';

function createSnapshotSpy(canvas: CanvasPort) {
  const real = createSnapshotPort(canvas, () => PORT_CLOCK);
  const counts = { take: 0, restore: 0 };
  const port: SnapshotPort = {
    take(json: string, scope: ProposalScope, now?: string): WorkspaceSnapshot {
      counts.take += 1;
      return real.take(json, scope, now);
    },
    restore(snapshot: WorkspaceSnapshot): boolean {
      counts.restore += 1;
      return real.restore(snapshot);
    },
  };
  return { port, counts };
}

function buildPorts(canvas: CanvasPort, over: Partial<EditorPorts> = {}): EditorPorts {
  return {
    canvas,
    run: { run: (): boolean => true },
    files: { write: (): boolean => true },
    ...over,
  };
}

describe('预检：拒绝时画布零变化、不取快照', () => {
  const insertOnly: ActionProposal = {
    version: 1,
    scope: SCOPE,
    actions: [{ kind: 'workspace.insertBlock', blockType: 'bytes_to_hex' }],
  };

  it('refused：空选择', async () => {
    const fake = createFakeCanvas();
    const snapshot = createSnapshotSpy(fake.canvas);

    const result = await applyProposal({ proposal: insertOnly, selection: [] }, buildPorts(fake.canvas), snapshot.port);

    expect(result.status).toBe('refused');
    expect(result.actions).toEqual([]);
    expect(result.snapshot).toBeNull();
    expect(result.rolledBack).toBe(false);
    expect(result.canonical).toBe(canonicalProposalJson(insertOnly));
    expect(fake.counters.exportJson).toBe(0);
    expect(snapshot.counts.take).toBe(0);
  });

  it('refused：下标越界、非整数、重复', async () => {
    const proposal: ActionProposal = {
      version: 1,
      scope: SCOPE,
      actions: [
        { kind: 'workspace.insertBlock', blockType: 'bytes_to_hex' },
        { kind: 'workspace.insertBlock', blockType: 'aes_sub_bytes' },
      ],
    };

    for (const selection of [[2], [-1], [0.5], [0, 0]]) {
      const fake = createFakeCanvas();
      const snapshot = createSnapshotSpy(fake.canvas);

      const result = await applyProposal({ proposal, selection }, buildPorts(fake.canvas), snapshot.port);

      expect(result.status).toBe('refused');
      expect(result.actions).toEqual([]);
      expect(fake.counters.exportJson).toBe(0);
      expect(snapshot.counts.take).toBe(0);
    }
  });

  it('refused：高危动作没有二次确认', async () => {
    const proposal: ActionProposal = {
      version: 1,
      scope: SCOPE,
      actions: [{ kind: 'editor.run' }],
    };
    const fake = createFakeCanvas();
    const snapshot = createSnapshotSpy(fake.canvas);
    const run = createFakeRun();

    const result = await applyProposal(
      { proposal, selection: [0], doubleConfirmed: [] },
      buildPorts(fake.canvas, { run: run.port }),
      snapshot.port,
    );

    expect(result.status).toBe('refused');
    expect(run.calls()).toBe(0);
    expect(fake.counters.exportJson).toBe(0);
    expect(snapshot.counts.take).toBe(0);
  });
});

describe('执行：按提案顺序落地', () => {
  it('applied：两个 insert + 一个 connect（$id 解析）+ 未勾选的 delete 记 skipped', async () => {
    const fake = createFakeCanvas();
    const snapshot = createSnapshotSpy(fake.canvas);
    const proposal: ActionProposal = {
      version: 1,
      scope: SCOPE,
      actions: [
        { kind: 'workspace.insertBlock', id: 'a', blockType: 'aes_sub_bytes', x: 10, y: 20 },
        { kind: 'workspace.insertBlock', id: 'b', blockType: 'bytes_to_hex' },
        { kind: 'workspace.connect', link: 'value', from: { ref: '$a' }, to: { ref: '$b', port: 'IN' } },
        { kind: 'workspace.deleteBlock', target: 'kept' },
      ],
    };

    const result = await applyProposal(
      { proposal, selection: [0, 1, 2], doubleConfirmed: [], now: CLOCK },
      buildPorts(fake.canvas),
      snapshot.port,
    );

    expect(result.status).toBe('applied');
    expect(result.rolledBack).toBe(false);
    expect(result.snapshot).not.toBeNull();
    expect(result.snapshot?.json).toBe(JSON.stringify(emptyWorkspace()));
    // 快照时间取请求里的 now，而不是端口自己的时钟：审计与快照必须同一时刻。
    expect(result.snapshot?.takenAt).toBe(CLOCK);
    expect(result.canonical).toBe(canonicalProposalJson(proposal));
    expect(result.actions.map((item) => item.status)).toEqual(['applied', 'applied', 'applied', 'skipped']);
    expect(result.actions[0].blockId).toBe('blk-1');
    expect(result.actions[1].blockId).toBe('blk-2');
    expect(result.actions[3].detail).toBeUndefined();
    // 快照必须夹在第一条动作之前，且只导出一次。
    expect(fake.log).toEqual([
      'exportJson',
      'insertBlock:aes_sub_bytes@10,20',
      'insertBlock:bytes_to_hex',
      'connect:blk-1->blk-2@IN',
    ]);
    expect(snapshot.counts).toEqual({ take: 1, restore: 0 });
    expect(fake.counters.exportJson).toBe(1);
  });

  it('applied：语句链连线走 connectStatement，不经过值输入端口', async () => {
    const fake = createFakeCanvas();
    const snapshot = createSnapshotSpy(fake.canvas);
    const proposal: ActionProposal = {
      version: 1,
      scope: SCOPE,
      actions: [
        { kind: 'workspace.insertBlock', id: 'a', blockType: 'sbox_sub' },
        { kind: 'workspace.insertBlock', id: 'b', blockType: 'crypto_return' },
        { kind: 'workspace.connect', link: 'statement', from: { ref: '$a' }, to: { ref: '$b' } },
      ],
    };

    const result = await applyProposal(
      { proposal, selection: [0, 1, 2] },
      buildPorts(fake.canvas),
      snapshot.port,
    );

    expect(result.status).toBe('applied');
    expect(fake.log).toEqual([
      'exportJson',
      'insertBlock:sbox_sub',
      'insertBlock:crypto_return',
      'connectStatement:blk-1->blk-2',
    ]);
    expect(fake.counters.connect).toBe(0);
    expect(fake.counters.connectStatement).toBe(1);
  });

  it('语句链连线被画布拒绝 → 整份 aborted 并回滚', async () => {
    const fake = createFakeCanvas({ fail: ['connectStatement'] });
    const snapshot = createSnapshotSpy(fake.canvas);
    const proposal: ActionProposal = {
      version: 1,
      scope: SCOPE,
      actions: [
        { kind: 'workspace.insertBlock', id: 'a', blockType: 'sbox_sub' },
        { kind: 'workspace.insertBlock', id: 'b', blockType: 'crypto_return' },
        { kind: 'workspace.connect', link: 'statement', from: { ref: '$a' }, to: { ref: '$b' } },
      ],
    };

    const result = await applyProposal({ proposal, selection: [0, 1, 2] }, buildPorts(fake.canvas), snapshot.port);

    expect(result.status).toBe('aborted');
    expect(result.rolledBack).toBe(true);
    expect(result.actions[2].status).toBe('failed');
    expect(result.actions[2].detail).toContain('语句链');
    expect(snapshot.counts.restore).toBe(1);
  });

  it('执行顺序 = 提案顺序，勾选倒序不影响', async () => {
    const fake = createFakeCanvas();
    const snapshot = createSnapshotSpy(fake.canvas);
    const proposal: ActionProposal = {
      version: 1,
      scope: SCOPE,
      actions: [
        { kind: 'workspace.insertBlock', blockType: 'first' },
        { kind: 'workspace.insertBlock', blockType: 'second' },
        { kind: 'workspace.insertBlock', blockType: 'third' },
      ],
    };

    const result = await applyProposal({ proposal, selection: [2, 0, 1] }, buildPorts(fake.canvas), snapshot.port);

    expect(result.status).toBe('applied');
    expect(result.actions.map((item) => item.blockId)).toEqual(['blk-1', 'blk-2', 'blk-3']);
    expect(fake.log).toEqual([
      'exportJson',
      'insertBlock:first',
      'insertBlock:second',
      'insertBlock:third',
    ]);
  });

  it('高危动作二次确认后照常执行，Promise 端口被 await', async () => {
    const fake = createFakeCanvas();
    const snapshot = createSnapshotSpy(fake.canvas);
    const run = createFakeRun(Promise.resolve(true));
    const files = createFakeFiles();
    const proposal: ActionProposal = {
      version: 1,
      scope: SCOPE,
      actions: [
        {
          kind: 'file.write',
          path: 'main.mcproj',
          content: 'v1',
          evidence: [{ kind: 'code-ref', locator: 'src/a.c:1' }],
        },
        { kind: 'editor.run', evidence: [{ kind: 'code-ref', locator: 'src/a.c:1' }] },
      ],
    };

    const result = await applyProposal(
      { proposal, selection: [0, 1], doubleConfirmed: [0, 1] },
      buildPorts(fake.canvas, { run: run.port, files: files.port }),
      snapshot.port,
    );

    expect(result.status).toBe('applied');
    expect(files.writes).toEqual([{ path: 'main.mcproj', content: 'v1' }]);
    expect(run.calls()).toBe(1);
  });

  it('不修改输入：冻结的提案、动作数组与勾选照样能应用', async () => {
    const fake = createFakeCanvas();
    const snapshot = createSnapshotSpy(fake.canvas);
    const actions: readonly Action[] = Object.freeze([
      { kind: 'workspace.insertBlock', id: 'a', blockType: 'bytes_to_hex' },
      { kind: 'workspace.insertBlock', id: 'b', blockType: 'aes_sub_bytes' },
    ]);
    const proposal: ActionProposal = Object.freeze({ version: 1, scope: SCOPE, actions });
    const selection: readonly number[] = Object.freeze([1, 0]);

    const result = await applyProposal({ proposal, selection }, buildPorts(fake.canvas), snapshot.port);

    expect(result.status).toBe('applied');
    expect(selection).toEqual([1, 0]);
    expect(actions).toHaveLength(2);
  });
});

describe('失败：整体回滚一次，不留部分应用', () => {
  it('aborted：第二条端口返回 false → restore 一次、画布回到快照值', async () => {
    const fake = createFakeCanvas({ initial: workspaceWith('old'), fail: ['connect'] });
    const snapshot = createSnapshotSpy(fake.canvas);
    const before = fake.json();
    const proposal: ActionProposal = {
      version: 1,
      scope: SCOPE,
      actions: [
        { kind: 'workspace.insertBlock', id: 'a', blockType: 'aes_sub_bytes' },
        { kind: 'workspace.connect', link: 'value', from: { ref: '$a' }, to: { ref: 'old', port: 'IN' } },
        { kind: 'workspace.insertBlock', id: 'c', blockType: 'bytes_to_hex' },
      ],
    };

    const result = await applyProposal(
      { proposal, selection: [0, 1, 2] },
      buildPorts(fake.canvas),
      snapshot.port,
    );

    expect(result.status).toBe('aborted');
    expect(result.rolledBack).toBe(true);
    expect(result.snapshot?.json).toBe(before);
    expect(snapshot.counts.restore).toBe(1);
    expect(fake.json()).toBe(before);
    expect(result.actions.map((item) => item.status)).toEqual(['applied', 'failed', 'skipped']);
    expect(result.actions[0].blockId).toBe('blk-1');
    expect(result.actions[1].detail).toBe('画布拒绝该值输入连线');
  });

  it('aborted：restore 也失败时 rolledBack 如实为 false，并保留可重试的快照', async () => {
    const fake = createFakeCanvas({ fail: ['connect', 'loadJson'] });
    const snapshot = createSnapshotSpy(fake.canvas);
    const before = fake.json();
    const proposal: ActionProposal = {
      version: 1,
      scope: SCOPE,
      actions: [
        { kind: 'workspace.insertBlock', id: 'a', blockType: 'aes_sub_bytes' },
        { kind: 'workspace.connect', link: 'value', from: { ref: '$a' }, to: { ref: 'old', port: 'IN' } },
      ],
    };

    const result = await applyProposal({ proposal, selection: [0, 1] }, buildPorts(fake.canvas), snapshot.port);

    expect(result.status).toBe('aborted');
    expect(result.rolledBack).toBe(false);
    // 回滚失败时快照是唯一能重试恢复的基线，必须交出去而不是丢掉。
    expect(result.snapshot?.json).toBe(before);
    expect(snapshot.counts.restore).toBe(1);
    // 回滚失败会留下插入的块，这正是「如实返回 false」要让人看到的状态。
    expect(JSON.parse(fake.json()).blocks).toHaveLength(1);
  });

  it('aborted：单条动作抛异常不冒泡，仍走回滚', async () => {
    const fake = createFakeCanvas({ throwOn: 'connect' });
    const snapshot = createSnapshotSpy(fake.canvas);
    const before = fake.json();
    const proposal: ActionProposal = {
      version: 1,
      scope: SCOPE,
      actions: [
        { kind: 'workspace.insertBlock', id: 'a', blockType: 'aes_sub_bytes' },
        { kind: 'workspace.connect', link: 'value', from: { ref: '$a' }, to: { ref: 'old', port: 'IN' } },
      ],
    };

    const result = await applyProposal({ proposal, selection: [0, 1] }, buildPorts(fake.canvas), snapshot.port);

    expect(result.status).toBe('aborted');
    expect(result.rolledBack).toBe(true);
    expect(result.actions[1].status).toBe('failed');
    expect(result.actions[1].detail).toContain('boom');
    expect(snapshot.counts.restore).toBe(1);
    expect(fake.json()).toBe(before);
  });

  it('aborted：$id 解析不到时该条失败，不调用端口', async () => {
    const fake = createFakeCanvas();
    const snapshot = createSnapshotSpy(fake.canvas);
    const before = fake.json();
    const proposal: ActionProposal = {
      version: 1,
      scope: SCOPE,
      actions: [
        { kind: 'workspace.insertBlock', id: 'a', blockType: 'aes_sub_bytes' },
        { kind: 'workspace.connect', link: 'value', from: { ref: '$missing' }, to: { ref: 'old', port: 'IN' } },
      ],
    };

    const result = await applyProposal({ proposal, selection: [0, 1] }, buildPorts(fake.canvas), snapshot.port);

    expect(result.status).toBe('aborted');
    expect(result.rolledBack).toBe(true);
    expect(result.actions[1].detail).toContain('$missing');
    expect(fake.counters.connect).toBe(0);
    expect(fake.json()).toBe(before);
  });

  it('aborted：应用前快照取不到时零执行', async () => {
    const fake = createFakeCanvas();
    const before = fake.json();
    let restoreCalls = 0;
    const broken: SnapshotPort = {
      take(): WorkspaceSnapshot {
        throw new Error('disk full');
      },
      restore(): boolean {
        restoreCalls += 1;
        return true;
      },
    };
    const proposal: ActionProposal = {
      version: 1,
      scope: SCOPE,
      actions: [{ kind: 'workspace.insertBlock', blockType: 'bytes_to_hex' }],
    };

    const result = await applyProposal({ proposal, selection: [0] }, buildPorts(fake.canvas), broken);

    expect(result.status).toBe('aborted');
    expect(result.rolledBack).toBe(false);
    expect(result.snapshot).toBeNull();
    expect(result.actions[0].status).toBe('failed');
    expect(result.actions[0].detail).toContain('快照');
    expect(restoreCalls).toBe(0);
    expect(fake.counters.insertBlock).toBe(0);
    expect(fake.json()).toBe(before);
  });
});
