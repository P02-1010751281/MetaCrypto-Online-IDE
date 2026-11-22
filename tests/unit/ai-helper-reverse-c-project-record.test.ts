/**
 * C3.47 切片：项目级入口的落库形状（`CProjectResult` → `ProjectRecord`）。
 *
 * 判据只钉纯函数，不碰 IndexedDB 与路由：
 *   1. **一个源文件一个 block 文件**，名字带 `.block.json` 后缀（与项目面板、`normalizeFileName` 同口径）；
 *   2. **入口**：定义了 `main` 的源文件优先；库样式（没有 `main`）退回第一个；
 *   3. **旧读取方兼容**：`record.workspace` 写入口文件负载，`format` 是 `json`；
 *   4. **来源标记**：`metadata.aiHelper.kind = code-to-project`，与 A 线试点工程的
 *      `standards-to-project` 并列，靠 kind 区分、不靠项目名。
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { cProjectToWorkspaces } from '@/services/ai-helper/reverse/c/workspace';
import {
  REVERSED_PROJECT_KIND,
  reversedProjectToRecord,
} from '@/services/ai-helper/reverse/c/project-record';
import { normalizeProjectFiles, pickEntryFileId } from '@/utils/projectFiles';

const DIR = 'tests/fixtures/ai-helper-reverse-c/c346/project';
const HEADER = readFileSync(resolve(process.cwd(), DIR, 'arith.h'), 'utf8');
const ARITH = readFileSync(resolve(process.cwd(), DIR, 'arith.c'), 'utf8');
const MAIN = readFileSync(resolve(process.cwd(), DIR, 'main.c'), 'utf8');
const NOW = new Date('2026-11-21T12:00:00Z');

function fixtureRecord() {
  const project = cProjectToWorkspaces(
    [{ name: 'arith.c', text: ARITH }, { name: 'main.c', text: MAIN }],
    { includes: new Map([['arith.h', HEADER]]) },
  );
  return reversedProjectToRecord(project, { name: 'arith 项目', now: NOW });
}

describe('C3.47：C 项目 → ProjectRecord', () => {
  it('一个源文件一个 block 文件，名字与格式可被项目面板直接读取', () => {
    const record = fixtureRecord();
    expect(record.name).toBe('arith 项目');
    expect(record.language).toBe('python');
    expect(record.format).toBe('json');
    expect(record.createdAt).toBe(NOW.toISOString());
    expect(record.files?.map((file) => file.name)).toEqual(['arith.c.block.json', 'main.c.block.json']);
    expect(record.files?.map((file) => file.fileId)).toEqual(['file-c0', 'file-c1']);
    for (const file of record.files ?? []) {
      expect(file.format).toBe('json');
      const state = JSON.parse(file.workspace) as { blocks?: unknown };
      expect(state.blocks).toBeTruthy();
    }
  });

  it('没有 main 的库样式：入口退回第一个源文件，旧字段写入口负载', () => {
    const record = fixtureRecord();
    expect(record.entryFileId).toBe('file-c0');
    const entry = record.files?.find((file) => file.fileId === record.entryFileId);
    expect(record.workspace).toBe(entry?.workspace);
    expect(record.files?.filter((file) => file.isEntry).map((file) => file.fileId)).toEqual(['file-c0']);
  });

  it('定义了 main 的源文件才是入口（不按文件名猜）', () => {
    const project = cProjectToWorkspaces([
      { name: 'helpers.c', text: 'int helper(int v) { return v + 1; }' },
      { name: 'entry.c', text: 'int main() { return helper(1); }' },
    ]);
    const record = reversedProjectToRecord(project, { now: NOW });
    expect(record.files?.map((file) => file.name)).toEqual(['helpers.c.block.json', 'entry.c.block.json']);
    expect(record.entryFileId).toBe('file-c1');
    expect(record.name).toBe('entry.c');
  });

  it('来源标记按 kind 区分，清单可被 normalizeProjectFiles 原样读回', () => {
    const record = fixtureRecord();
    expect(record.metadata).toMatchObject({
      aiHelper: { kind: REVERSED_PROJECT_KIND, source: 'c', sources: ['arith.c', 'main.c'] },
    });
    const files = normalizeProjectFiles(record);
    expect(files.map((file) => file.name)).toEqual(['arith.c.block.json', 'main.c.block.json']);
    expect(pickEntryFileId(files, record.entryFileId)).toBe('file-c0');
  });
});
