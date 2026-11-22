// @vitest-environment jsdom
/**
 * C3.47 切片：项目载荷的壳层编排（`useCodeToWorkspaceImport`）。
 *
 * 判据是「写库 → 收起面板 → 导航」这三步的**顺序与失败语义**：
 *   1. 项目载荷写一条本机记录再导航，**不**调 `loadWorkspace`（不覆盖当前画布）；
 *   2. 写库失败时面板不收起、不导航，只提示——关掉面板才发现项目没了的体验不可接受；
 *   3. 单文件载荷的口径逐字不动（照旧载入 + 提示）。
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const routerMock = vi.hoisted(() => ({
  push: vi.fn(async (_path: string) => undefined as unknown),
}));
const storeMock = vi.hoisted(() => ({
  save: vi.fn(async (_record: unknown) => 42),
}));

vi.mock('vue-router', () => ({ useRouter: () => routerMock }));
vi.mock('@/services/projects', () => ({ projectStore: storeMock }));

import { useCodeToWorkspaceImport } from '@/components/editor/useCodeToWorkspaceImport';
import type { CProjectResult } from '@/services/ai-helper/reverse/c/workspace';
import { cProjectToWorkspaces } from '@/services/ai-helper/reverse/c/workspace';

const DIR = 'tests/fixtures/ai-helper-reverse-c/c346/project';
const read = (name: string): string => readFileSync(resolve(process.cwd(), DIR, name), 'utf8');

function project(): CProjectResult {
  return cProjectToWorkspaces(
    [{ name: 'arith.c', text: read('arith.c') }, { name: 'main.c', text: read('main.c') }],
    { includes: new Map([['arith.h', read('arith.h')]]) },
  );
}

/** 等壳层里 `void applyReversedProject(...)` 的微任务链跑完。 */
const flush = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

function setup() {
  const calls: string[] = [];
  const notify = vi.fn();
  const importApi = useCodeToWorkspaceImport({
    openPanel: () => calls.push('open'),
    closePanel: () => calls.push('close'),
    loadWorkspace: vi.fn(() => {
      calls.push('load');
      return true;
    }),
    notify,
    afterApplied: () => calls.push('after'),
  });
  return { importApi, calls, notify };
}

describe('C3.47：项目载荷 → 本机项目 + 导航', () => {
  it('写库后收起面板并导航到 /editor/:id，不覆盖当前画布', async () => {
    storeMock.save.mockClear();
    routerMock.push.mockClear();
    const { importApi, calls } = setup();
    importApi.onApplyReversedWorkspace({ kind: 'reversed-project', project: project() });
    await flush();

    expect(storeMock.save).toHaveBeenCalledTimes(1);
    const record = storeMock.save.mock.calls[0][0] as {
      name: string;
      files: { name: string }[];
      entryFileId: string;
    };
    // 夹具是库样式（没有 `main`），入口与项目名都按「第一个源文件」这条规则。
    expect(record.name).toContain('arith.c');
    expect(record.files.map((file) => file.name)).toEqual(['arith.c.block.json', 'main.c.block.json']);
    expect(record.entryFileId).toBe('file-c0');
    expect(routerMock.push).toHaveBeenCalledWith('/editor/42');
    // 顺序：写库 → 收起面板 → 导航；整个过程不碰当前画布。
    expect(calls).toEqual(['close']);
  });

  it('写库失败：面板不收起、不导航，只记一条失败提示', async () => {
    storeMock.save.mockClear();
    routerMock.push.mockClear();
    storeMock.save.mockRejectedValueOnce(new Error('quota exceeded'));
    const { importApi, calls, notify } = setup();
    importApi.onApplyReversedWorkspace({ kind: 'reversed-project', project: project() });
    await flush();

    expect(calls).toEqual([]);
    expect(routerMock.push).not.toHaveBeenCalled();
    expect(String(notify.mock.calls[0]?.[0])).toContain('quota exceeded');
    expect(notify.mock.calls[0]?.[1]).toBe(6000);
  });

  it('单文件载荷口径不动：载入 + 收起面板 + 提示，不写项目库', () => {
    storeMock.save.mockClear();
    const { importApi, calls, notify } = setup();
    importApi.onApplyReversedWorkspace({
      blocks: { languageVersion: 0, blocks: [] },
      variables: [],
      diagnostics: [],
    });
    expect(calls).toEqual(['load', 'after', 'close']);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(storeMock.save).not.toHaveBeenCalled();
  });
});
