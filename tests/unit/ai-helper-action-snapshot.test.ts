/**
 * 快照端口：take 记「字节 + 作用范围 + 时间」，restore 把 JSON 串解析后交回画布。
 *
 * 撤销的验收判据是字节级一致，所以这里断言的是 `exportJson` 与快照 json 字符串相等，
 * 不是「块数差不多」。非法 JSON 必须返回 false——恢复失败是一条可上报的结果。
 */

import { describe, expect, it } from 'vitest';

import type { CanvasPort } from '@/services/ai-helper/action/ports';
import type { ProposalScope } from '@/services/ai-helper/action/schema';
import { createSnapshotPort } from '@/services/ai-helper/action/snapshot';

const SCOPE: ProposalScope = { projectId: 'proj-1', file: 'main.mcproj' };
const CLOCK = '2026-11-22T09:30:00.000Z';

interface FakeWorkspace {
  blocks: Array<{ id: string; type: string }>;
  links: string[];
}

function workspace(): FakeWorkspace {
  return { blocks: [{ id: 'b1', type: 'aes_sub_bytes' }], links: ['b1->b2@IN'] };
}

/**
 * 假画布：`loadJson` 只把收到的值序列化回去，并用 `loads` 留下原件，
 * 这样「恢复的是解析后的对象还是原始字符串」可以被区分开。
 */
function createCanvas(initial: FakeWorkspace, loadResult = true) {
  let serialized = JSON.stringify(initial);
  const loads: unknown[] = [];
  const canvas: CanvasPort = {
    exportJson: (): string => serialized,
    loadJson(state: unknown): boolean {
      loads.push(state);
      if (!loadResult) return false;
      serialized = JSON.stringify(state) ?? 'null';
      return true;
    },
    insertBlock: (): string => 'blk-new',
    connect: (): boolean => true,
    connectStatement: (): boolean => true,
    setField: (): boolean => true,
    deleteBlock: (): boolean => true,
  };
  return {
    canvas,
    loads,
    json: (): string => serialized,
    replace: (value: FakeWorkspace): void => {
      serialized = JSON.stringify(value);
    },
  };
}

describe('createSnapshotPort', () => {
  it('take：记录注入的时钟、作用范围与字节', () => {
    const fake = createCanvas(workspace());
    const port = createSnapshotPort(fake.canvas, () => CLOCK);

    const snapshot = port.take('{"blocks":[]}', SCOPE);

    expect(snapshot.takenAt).toBe(CLOCK);
    expect(snapshot.scope).toEqual(SCOPE);
    expect(snapshot.json).toBe('{"blocks":[]}');
  });

  it('take 每次都取当前时钟，不缓存第一次的值', () => {
    const fake = createCanvas(workspace());
    let tick = 0;
    const port = createSnapshotPort(fake.canvas, () => `tick-${++tick}`);

    expect(port.take('{}', SCOPE).takenAt).toBe('tick-1');
    expect(port.take('{}', SCOPE).takenAt).toBe('tick-2');
  });

  it('take：显式传入的时间覆盖端口时钟（审计与快照同一时刻）', () => {
    const fake = createCanvas(workspace());
    const port = createSnapshotPort(fake.canvas, () => CLOCK);

    expect(port.take('{}', SCOPE, '2026-11-22T12:34:56.000Z').takenAt).toBe('2026-11-22T12:34:56.000Z');
    expect(port.take('{}', SCOPE).takenAt).toBe(CLOCK);
  });

  it('take/restore 往返后 exportJson 与快照 json 字符串相等', () => {
    const fake = createCanvas(workspace());
    const port = createSnapshotPort(fake.canvas, () => CLOCK);
    const before = fake.canvas.exportJson();

    const snapshot = port.take(before, SCOPE);
    fake.replace({ blocks: [], links: [] });
    expect(fake.canvas.exportJson()).not.toBe(snapshot.json);

    expect(port.restore(snapshot)).toBe(true);
    expect(fake.canvas.exportJson()).toBe(snapshot.json);
  });

  it('restore 交给 loadJson 的是 JSON.parse 后的对象', () => {
    const fake = createCanvas(workspace());
    const port = createSnapshotPort(fake.canvas, () => CLOCK);
    const snapshot = port.take(fake.canvas.exportJson(), SCOPE);

    port.restore(snapshot);

    expect(fake.loads).toHaveLength(1);
    expect(fake.loads[0]).toEqual(workspace());
  });

  it('非法 JSON：restore 返回 false，且不调用 loadJson', () => {
    const fake = createCanvas(workspace());
    const port = createSnapshotPort(fake.canvas, () => CLOCK);
    const before = fake.canvas.exportJson();
    const broken = { takenAt: CLOCK, scope: SCOPE, json: '{not json' };

    expect(port.restore(broken)).toBe(false);
    expect(fake.loads).toHaveLength(0);
    expect(fake.canvas.exportJson()).toBe(before);
  });

  it('画布拒绝载入：restore 如实返回 false', () => {
    const fake = createCanvas(workspace(), false);
    const port = createSnapshotPort(fake.canvas, () => CLOCK);
    const snapshot = port.take(fake.canvas.exportJson(), SCOPE);

    expect(port.restore(snapshot)).toBe(false);
    expect(fake.loads).toHaveLength(1);
  });
});
