// @vitest-environment jsdom
/**
 * 真实画布适配的验收：Blockly 工作区 → `CanvasPort`。
 *
 * 这里用**真实 Blockly**（无头 `Blockly.Workspace` + 两个真实块模块）而不是假画布：
 * 端口要证明的正是「Blockly 的哪几个 API 恰好等于端口语义」，假画布只能证明端口被调用过。
 * 最后一例把校验 → 落地 → 撤销整条链跑在真画布上，对应提案 §7 的判据 1 与 3。
 */
import * as Blockly from 'blockly/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import '@/blocks/bitwise/operation';
import '@/blocks/bitwise/rotate';
import '@/blocks/logic/operation';
import '@/blocks/symmetric/aes/blocks';

import { createBlocklyCanvas, listExistingBlocks } from '@/services/ai-helper/copilot/canvas';
import {
  CONTRACT_CATALOG,
  applyProposal,
  createSnapshotPort,
  validateProposal,
} from '@/services/ai-helper/action';
import type { ActionProposal, ProposalScope } from '@/services/ai-helper/action';

const SCOPE: ProposalScope = { projectId: 'demo', file: 'main.block.json' };
const CLOCK = '2026-11-22T12:00:00.000Z';

describe('createBlocklyCanvas：导出与项目保存同源', () => {
  let workspace: Blockly.Workspace;

  beforeEach(() => {
    workspace = new Blockly.Workspace();
  });

  afterEach(() => {
    workspace.dispose();
  });

  it('exportJson 与 Blockly 原生序列化逐字节相同（撤销判据按字节比较）', () => {
    workspace.newBlock('aes_sub_bytes');
    const canvas = createBlocklyCanvas(workspace);

    const expected = JSON.stringify(Blockly.serialization.workspaces.save(workspace));

    expect(canvas.exportJson()).toBe(expected);
  });
});

describe('createBlocklyCanvas：插入', () => {
  let workspace: Blockly.Workspace;
  let canvas: ReturnType<typeof createBlocklyCanvas>;

  beforeEach(() => {
    workspace = new Blockly.Workspace();
    canvas = createBlocklyCanvas(workspace);
  });

  afterEach(() => {
    workspace.dispose();
  });

  it('返回真实块 id，块落在画布上且类型正确', () => {
    const id = canvas.insertBlock('aes_shift_rows');

    expect(id).toBeTruthy();
    const block = workspace.getBlockById(id!);
    expect(block?.type).toBe('aes_shift_rows');
    expect(workspace.getAllBlocks(false)).toHaveLength(1);
  });

  it('带坐标插入后块就在该坐标（转换层不吞坐标）', () => {
    const id = canvas.insertBlock('aes_shift_rows', { x: 120, y: -40 });

    expect(workspace.getBlockById(id!)?.getRelativeToSurfaceXY()).toEqual({ x: 120, y: -40 });
  });

  it('未注册的类型返回 null 而不是抛异常，画布块数不变', () => {
    expect(canvas.insertBlock('workspace_exec')).toBeNull();
    expect(workspace.getAllBlocks(false)).toHaveLength(0);
  });
});

describe('createBlocklyCanvas：值输入连线', () => {
  let workspace: Blockly.Workspace;
  let canvas: ReturnType<typeof createBlocklyCanvas>;
  let from: string;
  let to: string;

  beforeEach(() => {
    workspace = new Blockly.Workspace();
    canvas = createBlocklyCanvas(workspace);
    from = canvas.insertBlock('aes_shift_rows')!;
    to = canvas.insertBlock('aes_sub_bytes')!;
  });

  afterEach(() => {
    workspace.dispose();
  });

  it('类型相容的两块连上，序列化里记录为 to.inputs.STATE', () => {
    expect(canvas.connect(from, to, 'STATE')).toBe(true);
    expect(workspace.getBlockById(to)?.getInputTargetBlock('STATE')?.id).toBe(from);

    const state = JSON.parse(canvas.exportJson()) as {
      blocks: { blocks: Array<{ inputs?: { STATE?: { block?: { type?: string } } } }> };
    };
    const targets = state.blocks.blocks.filter((item) => item.inputs?.STATE?.block);
    expect(targets).toHaveLength(1);
    expect(targets[0].inputs?.STATE?.block?.type).toBe('aes_shift_rows');
  });

  it('端口名不存在时返回 false（不猜端口）', () => {
    expect(canvas.connect(from, to, 'state')).toBe(false);
    expect(workspace.getBlockById(to)?.getInputTargetBlock('STATE')).toBeNull();
  });

  it('块 id 不存在时返回 false', () => {
    expect(canvas.connect('no-such-block', to, 'STATE')).toBe(false);
    expect(canvas.connect(from, 'no-such-block', 'STATE')).toBe(false);
  });

  it('类型不兼容时返回 false 且不抛（运行期 setCheck 比契约更严）', () => {
    const numberBlock = canvas.insertBlock('bit_operation')!;

    expect(canvas.connect(numberBlock, to, 'STATE')).toBe(false);
    expect(workspace.getBlockById(to)?.getInputTargetBlock('STATE')).toBeNull();
  });

  it('值输入已被真实块占用时拒绝，不静默顶掉用户自己的连线', () => {
    expect(canvas.connect(from, to, 'STATE')).toBe(true);
    const another = canvas.insertBlock('aes_shift_rows')!;

    expect(canvas.connect(another, to, 'STATE')).toBe(false);
    expect(workspace.getBlockById(to)?.getInputTargetBlock('STATE')?.id).toBe(from);
  });
});

describe('createBlocklyCanvas：语句链连线', () => {
  let workspace: Blockly.Workspace;
  let canvas: ReturnType<typeof createBlocklyCanvas>;
  let head: string;
  let tail: string;

  beforeEach(() => {
    workspace = new Blockly.Workspace();
    canvas = createBlocklyCanvas(workspace);
    head = canvas.insertBlock('bit_rotate_left')!;
    tail = canvas.insertBlock('lgc_operation')!;
  });

  afterEach(() => {
    workspace.dispose();
  });

  it('语句块上下相接，回读两边指针都指向对方', () => {
    expect(canvas.connectStatement(head, tail)).toBe(true);
    expect(workspace.getBlockById(head)?.getNextBlock()?.id).toBe(tail);
    expect(workspace.getBlockById(tail)?.getPreviousBlock()?.id).toBe(head);

    const state = JSON.parse(canvas.exportJson()) as {
      blocks: { blocks: Array<{ next?: { block?: { type?: string } } }> };
    };
    const chained = state.blocks.blocks.filter((item) => item.next?.block);
    expect(chained).toHaveLength(1);
    expect(chained[0].next?.block?.type).toBe('lgc_operation');
  });

  it('目标上方已被占用时拒绝，原链一字未动（不顶掉用户的块）', () => {
    expect(canvas.connectStatement(head, tail)).toBe(true);
    const another = canvas.insertBlock('bit_rotate_left')!;

    expect(canvas.connectStatement(another, tail)).toBe(false);
    expect(workspace.getBlockById(tail)?.getPreviousBlock()?.id).toBe(head);
    expect(workspace.getBlockById(another)?.getNextBlock()).toBeNull();
  });

  it('源块下方已被占用时拒绝，原链一字未动', () => {
    expect(canvas.connectStatement(head, tail)).toBe(true);
    const another = canvas.insertBlock('lgc_operation')!;

    expect(canvas.connectStatement(head, another)).toBe(false);
    expect(workspace.getBlockById(head)?.getNextBlock()?.id).toBe(tail);
    expect(workspace.getBlockById(another)?.getPreviousBlock()).toBeNull();
  });

  it('值块没有上下连接时返回 false（不是所有块都能进语句链）', () => {
    const value = canvas.insertBlock('aes_sub_bytes')!;

    expect(canvas.connectStatement(value, tail)).toBe(false);
    expect(canvas.connectStatement(head, value)).toBe(false);
    expect(workspace.getBlockById(value)?.getNextBlock()).toBeNull();
    expect(workspace.getBlockById(value)?.getPreviousBlock()).toBeNull();
  });
});

describe('createBlocklyCanvas：设字段', () => {
  let workspace: Blockly.Workspace;
  let canvas: ReturnType<typeof createBlocklyCanvas>;

  beforeEach(() => {
    workspace = new Blockly.Workspace();
    canvas = createBlocklyCanvas(workspace);
  });

  afterEach(() => {
    workspace.dispose();
  });

  it('真实下拉字段设成合法选项 → true 且值真的变了', () => {
    const id = canvas.insertBlock('bit_operation')!;

    expect(canvas.setField(id, 'OP', 'XOR')).toBe(true);
    expect(workspace.getBlockById(id)?.getFieldValue('OP')).toBe('XOR');
  });

  it('字段不存在 → false', () => {
    const id = canvas.insertBlock('bit_operation')!;

    expect(canvas.setField(id, 'NOPE', 'XOR')).toBe(false);
  });

  it('下拉收到不在选项里的值 → false，且保留旧值（Blockly 不报错，只能回读）', () => {
    const id = canvas.insertBlock('bit_operation')!;
    canvas.setField(id, 'OP', 'XOR');

    expect(canvas.setField(id, 'OP', 'BOGUS')).toBe(false);
    expect(workspace.getBlockById(id)?.getFieldValue('OP')).toBe('XOR');
  });
});

describe('createBlocklyCanvas：删块', () => {
  let workspace: Blockly.Workspace;
  let canvas: ReturnType<typeof createBlocklyCanvas>;

  beforeEach(() => {
    workspace = new Blockly.Workspace();
    canvas = createBlocklyCanvas(workspace);
  });

  afterEach(() => {
    workspace.dispose();
  });

  it('删父块连带值输入里的子块，两块一起消失', () => {
    const child = canvas.insertBlock('aes_shift_rows')!;
    const parent = canvas.insertBlock('aes_sub_bytes')!;
    canvas.connect(child, parent, 'STATE');

    expect(canvas.deleteBlock(parent)).toBe(true);
    expect(workspace.getAllBlocks(false)).toHaveLength(0);
    expect(workspace.getBlockById(child)).toBeNull();
  });

  it('未知 id → false', () => {
    expect(canvas.deleteBlock('no-such-block')).toBe(false);
  });
});

describe('listExistingBlocks', () => {
  let workspace: Blockly.Workspace;

  beforeEach(() => {
    workspace = new Blockly.Workspace();
  });

  afterEach(() => {
    workspace.dispose();
  });

  it('含嵌套在值输入里的块（漏了它会把合法提案判成越界引用）', () => {
    const canvas = createBlocklyCanvas(workspace);
    const child = canvas.insertBlock('aes_shift_rows')!;
    const parent = canvas.insertBlock('aes_sub_bytes')!;
    canvas.connect(child, parent, 'STATE');

    const listed = listExistingBlocks(workspace);

    expect(listed).toHaveLength(2);
    expect(listed).toContainEqual({ id: child, blockType: 'aes_shift_rows' });
    expect(listed).toContainEqual({ id: parent, blockType: 'aes_sub_bytes' });
  });
});

describe('快照撤销：字节级一致（提案 §7 判据 3）', () => {
  let workspace: Blockly.Workspace;

  beforeEach(() => {
    workspace = new Blockly.Workspace();
  });

  afterEach(() => {
    workspace.dispose();
  });

  it('take → 改动 → restore 后 exportJson 与快照逐字节相等', () => {
    const canvas = createBlocklyCanvas(workspace);
    canvas.insertBlock('aes_sub_bytes');
    const port = createSnapshotPort(canvas, () => CLOCK);
    const snapshot = port.take(canvas.exportJson(), SCOPE);
    const before = snapshot.json;

    canvas.insertBlock('aes_shift_rows');
    canvas.deleteBlock(workspace.getTopBlocks(false)[0].id);
    expect(canvas.exportJson()).not.toBe(before);

    expect(port.restore(snapshot)).toBe(true);
    expect(canvas.exportJson()).toBe(before);
    expect(workspace.getAllBlocks(false)).toHaveLength(1);
  });
});

describe('整条链落在真画布上：校验 → 落地 → 撤销', () => {
  let workspace: Blockly.Workspace;

  beforeEach(() => {
    workspace = new Blockly.Workspace();
  });

  afterEach(() => {
    workspace.dispose();
  });

  it('合法提案 applied 后两块相连；撤销回到空画布', async () => {
    const canvas = createBlocklyCanvas(workspace);
    const raw = {
      version: 1,
      scope: SCOPE,
      actions: [
        { kind: 'workspace.insertBlock', id: 'top', blockType: 'aes_sub_bytes' },
        { kind: 'workspace.insertBlock', id: 'arg', blockType: 'aes_shift_rows' },
        { kind: 'workspace.connect', link: 'value', from: { ref: '$arg' }, to: { ref: '$top', port: 'STATE' } },
      ],
    };

    const verdict = validateProposal(raw, {
      scope: SCOPE,
      catalog: CONTRACT_CATALOG,
      existingBlocks: listExistingBlocks(workspace),
    });
    if (!verdict.ok) throw new Error(JSON.stringify(verdict.problems));

    const proposal: ActionProposal = verdict.proposal;
    const snapshotPort = createSnapshotPort(canvas, () => CLOCK);
    const result = await applyProposal(
      { proposal, selection: [0, 1, 2], now: CLOCK },
      { canvas, run: { run: () => true }, files: { write: () => true } },
      snapshotPort,
    );

    expect(result.status).toBe('applied');
    expect(result.actions.map((item) => item.status)).toEqual(['applied', 'applied', 'applied']);
    const blocks = workspace.getAllBlocks(false);
    expect(blocks).toHaveLength(2);
    const parent = blocks.find((block) => block.type === 'aes_sub_bytes');
    expect(parent?.getInputTargetBlock('STATE')?.type).toBe('aes_shift_rows');

    expect(snapshotPort.restore(result.snapshot!)).toBe(true);
    expect(workspace.getAllBlocks(false)).toHaveLength(0);
    expect(canvas.exportJson()).toBe(result.snapshot!.json);
  });
});
