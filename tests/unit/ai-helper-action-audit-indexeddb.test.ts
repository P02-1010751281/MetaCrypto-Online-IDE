// @vitest-environment jsdom
/**
 * 审计持久化适配器：单独数据库、自增键、按时间倒序、只建一次连接。
 *
 * 这里用**手写的假 IDB factory**，不用 fake-indexeddb（仓库没这个依赖，`project-db.test.ts`
 * 也是同一套做法）。假实现只覆盖适配器真正用到的那几个面：open → onupgradeneeded/onsuccess、
 * createObjectStore/createIndex、transaction → objectStore(add/getAll/clear)、事务完成回调。
 *
 * 判据的意义：审计是「事后回查」的唯一凭据，如果倒序错了或旧记录被覆盖，事故复盘就会假装
 * 只有最后一条。所以排序、键分配与清空各自单独断言。
 */

import { describe, expect, it } from 'vitest';

import { createAuditDbPort } from '@/services/ai-helper/action/audit-indexeddb';
import type { AuditRecord } from '@/services/ai-helper/action/ports';

const SCOPE = { projectId: 'p1', file: 'main.mcproj' };

function record(at: string, outcome: AuditRecord['outcome'] = 'applied'): AuditRecord {
  return {
    at,
    scope: SCOPE,
    proposalDigest: 'digest',
    outcome,
    actions: [{ index: 0, kind: 'workspace.insertBlock', status: 'applied', blockId: 'b1' }],
  };
}

interface FakeStore {
  createIndex: (name: string) => void;
  add: (value: unknown) => void;
  getAll: () => { result?: unknown; onsuccess?: () => void; onerror?: () => void };
  clear: () => void;
}

function makeFactory(options: { hasStore?: boolean } = {}) {
  const rows: Record<string, unknown>[] = [];
  const created: string[] = [];
  const indexes: string[] = [];
  let nextId = 1;
  let opens = 0;
  let hasStore = options.hasStore ?? false;

  const store: FakeStore = {
    createIndex: (name) => {
      indexes.push(name);
    },
    add: (value) => {
      rows.push({ ...(value as Record<string, unknown>), id: nextId });
      nextId += 1;
    },
    getAll: () => {
      const request: { result?: unknown; onsuccess?: () => void; onerror?: () => void } = {};
      queueMicrotask(() => {
        request.result = [...rows];
        request.onsuccess?.();
      });
      return request;
    },
    clear: () => {
      rows.length = 0;
    },
  };

  const db = {
    objectStoreNames: { contains: () => hasStore },
    createObjectStore: (name: string) => {
      created.push(name);
      hasStore = true;
      return store;
    },
    transaction: () => {
      const tx = {
        error: null as Error | null,
        oncomplete: undefined as (() => void) | undefined,
        onerror: undefined as (() => void) | undefined,
        onabort: undefined as (() => void) | undefined,
        objectStore: () => store,
      };
      queueMicrotask(() => tx.oncomplete?.());
      return tx;
    },
  };

  const factory = {
    open: () => {
      opens += 1;
      const request: {
        result?: unknown;
        error: Error | null;
        onsuccess?: () => void;
        onerror?: () => void;
        onupgradeneeded?: () => void;
      } = { error: null };
      queueMicrotask(() => {
        request.result = db;
        if (!hasStore) request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    },
  };

  return {
    factory: factory as unknown as IDBFactory,
    rows,
    created,
    indexes,
    opens: () => opens,
  };
}

describe('审计持久化', () => {
  it('第一次写入时建库建表建索引', async () => {
    const fake = makeFactory();
    const port = createAuditDbPort(fake.factory);
    await port.append(record('2026-11-22T10:00:00.000Z'));
    expect(fake.created).toEqual(['audit']);
    expect(fake.indexes).toEqual(['at']);
  });

  it('列表按时间倒序，与写入顺序无关', async () => {
    const fake = makeFactory();
    const port = createAuditDbPort(fake.factory);
    await port.append(record('2026-11-22T09:00:00.000Z'));
    await port.append(record('2026-11-22T11:00:00.000Z'));
    await port.append(record('2026-11-22T10:00:00.000Z'));
    const listed = await port.list();
    expect(listed.map((item) => item.at)).toEqual([
      '2026-11-22T11:00:00.000Z',
      '2026-11-22T10:00:00.000Z',
      '2026-11-22T09:00:00.000Z',
    ]);
  });

  it('记录内容原样保留（含逐条结果与三态）', async () => {
    const fake = makeFactory();
    const port = createAuditDbPort(fake.factory);
    const aborted: AuditRecord = { ...record('2026-11-22T10:00:00.000Z', 'aborted'), rolledBack: true };
    await port.append(aborted);
    const [first] = await port.list();
    expect(first.outcome).toBe('aborted');
    expect(first.rolledBack).toBe(true);
    expect(first.actions[0]).toMatchObject({ kind: 'workspace.insertBlock', status: 'applied', blockId: 'b1' });
  });

  it('清空后列表为空，但连接不重建', async () => {
    const fake = makeFactory();
    const port = createAuditDbPort(fake.factory);
    await port.append(record('2026-11-22T10:00:00.000Z'));
    await port.clear();
    expect(await port.list()).toEqual([]);
    await port.append(record('2026-11-22T12:00:00.000Z'));
    expect(fake.opens()).toBe(1);
  });

  it('已有库时不再建表（升级窗口只走一次）', async () => {
    const fake = makeFactory({ hasStore: true });
    const port = createAuditDbPort(fake.factory);
    await port.append(record('2026-11-22T10:00:00.000Z'));
    expect(fake.created).toEqual([]);
  });
});
