/**
 * C3.55 切片验收：项目文件清单的入口一致性与显式修复。
 *
 * 缺口：修前 `normalizeProjectFiles` 只把 `isEntry` 原样抄过来，入口由 `pickEntryFileId`
 * 兜底——记录里的 `entryFileId` 指向不存在的文件、多个文件都带入口标记、标记与入口 id
 * 指向不同文件时，入口被**静默**换成另一个文件：文件栏的「入口」徽标与生成顺序跟着改指，
 * 用户看不到任何提示；重复 fileId 更会让「写回哪一份」没有唯一答案。
 *
 * 判据：
 *   1. 修完的清单里**恰好一份**文件带 `isEntry`，且与返回的 `entryFileId` 一致；
 *   2. 每一处修复都带回 `repairs`（种类 + 涉及的 id + 修完的入口），壳层据此提示一次；
 *   3. 本来就自洽的记录不产生任何修复（回归：C3.47 / C3.48 的落库形状原样读回）；
 *   4. 老记录（只有 workspace、没有 files）按「单文件 + 入口」迁移，不算修复。
 */

import { describe, expect, it } from 'vitest';
import type { ProjectFileRecord, ProjectRecord } from '@/services/projects/ProjectStore';
import { useProjectFiles } from '@/composables/useProjectFiles';
import { normalizeProject, normalizeProjectFiles } from '@/utils/projectFiles';

function file(fileId: string, isEntry = false, name = `${fileId}.block.json`): ProjectFileRecord {
  return { fileId, name, workspace: `<xml id="${fileId}">`, format: 'xml', isEntry };
}

function record(
  files: ProjectFileRecord[],
  entryFileId?: string,
): Pick<ProjectRecord, 'workspace' | 'files' | 'entryFileId' | 'format'> {
  return { workspace: files[0]?.workspace ?? '', files, entryFileId, format: 'xml' };
}

function marked(result: { files: ProjectFileRecord[] }): string[] {
  return result.files.filter((item) => item.isEntry).map((item) => item.fileId);
}

describe('C3.55：入口一致性归一', () => {
  it('自洽的记录不产生修复：isEntry 与 entryFileId 原样读回', () => {
    const source = record([file('file-a', true), file('file-b')], 'file-a');
    const result = normalizeProject(source);
    expect(result.repairs).toEqual([]);
    expect(result.entryFileId).toBe('file-a');
    expect(marked(result)).toEqual(['file-a']);
    expect(normalizeProjectFiles(source)).toEqual(result.files);
  });

  it('入口 id 不在清单里：改指已标记的文件，并报一条 unknown-entry-id', () => {
    const result = normalizeProject(record([file('file-a'), file('file-b', true)], 'file-gone'));
    expect(result.entryFileId).toBe('file-b');
    expect(marked(result)).toEqual(['file-b']);
    expect(result.repairs).toEqual([
      { kind: 'unknown-entry-id', fileIds: ['file-gone'], entryFileId: 'file-b', entryName: 'file-b.block.json' },
    ]);
  });

  it('入口 id 也不在、也没有标记：回落到第一个文件，同样报一条', () => {
    const result = normalizeProject(record([file('file-a'), file('file-b')], 'file-gone'));
    expect(result.entryFileId).toBe('file-a');
    expect(result.repairs.map((repair) => repair.kind)).toEqual(['unknown-entry-id']);
  });

  it('多个文件都带入口标记：只留第一个，并报一条 multiple-entry-flags', () => {
    const result = normalizeProject(record([file('file-a', true), file('file-b', true)]));
    expect(result.entryFileId).toBe('file-a');
    expect(marked(result)).toEqual(['file-a']);
    expect(result.repairs).toEqual([
      {
        kind: 'multiple-entry-flags',
        fileIds: ['file-a', 'file-b'],
        entryFileId: 'file-a',
        entryName: 'file-a.block.json',
      },
    ]);
  });

  it('入口 id 与入口标记指向不同文件：以入口 id 为准，报一条 entry-flag-mismatch', () => {
    const result = normalizeProject(record([file('file-a', true), file('file-b')], 'file-b'));
    expect(result.entryFileId).toBe('file-b');
    expect(marked(result)).toEqual(['file-b']);
    expect(result.repairs).toEqual([
      {
        kind: 'entry-flag-mismatch',
        fileIds: ['file-a'],
        entryFileId: 'file-b',
        entryName: 'file-b.block.json',
      },
    ]);
  });

  it('重复 fileId 只留第一份：内容不合并，报一条 duplicate-file-id', () => {
    const first = { ...file('file-a', true), workspace: '<xml id="first">' };
    const second = { ...file('file-a'), workspace: '<xml id="second">' };
    const result = normalizeProject(record([first, second, file('file-b')], 'file-a'));
    expect(result.files.map((item) => item.fileId)).toEqual(['file-a', 'file-b']);
    expect(result.files[0].workspace).toBe('<xml id="first">');
    expect(result.repairs).toEqual([
      {
        kind: 'duplicate-file-id',
        fileIds: ['file-a'],
        entryFileId: 'file-a',
        entryName: 'file-a.block.json',
      },
    ]);
  });

  it('多处不一致按「重复 → 未知入口 → 多入口 → 标记不一致」的顺序各报一条', () => {
    const result = normalizeProject(
      record([file('file-a', true), file('file-a'), file('file-b', true)], 'file-gone'),
    );
    expect(result.files.map((item) => item.fileId)).toEqual(['file-a', 'file-b']);
    expect(result.entryFileId).toBe('file-a');
    expect(result.repairs.map((repair) => repair.kind)).toEqual([
      'duplicate-file-id',
      'unknown-entry-id',
      'multiple-entry-flags',
    ]);
  });

  it('老记录（只有 workspace）：单文件 + 入口，不算修复', () => {
    const result = normalizeProject({ workspace: '<xml id="legacy">', format: 'xml' });
    expect(result.files).toEqual([
      { fileId: 'file-main', name: 'main.block.json', workspace: '<xml id="legacy">', format: 'xml', isEntry: true },
    ]);
    expect(result.entryFileId).toBe('file-main');
    expect(result.repairs).toEqual([]);
  });

  it('useProjectFiles.applyProject 用归一的入口，并把修复明细交回调用方', () => {
    const projectFiles = useProjectFiles();
    const repairs = projectFiles.applyProject(record([file('file-a'), file('file-b', true)], 'file-gone'));
    expect(projectFiles.entryFileId.value).toBe('file-b');
    expect(projectFiles.activeFileId.value).toBe('file-b');
    expect(projectFiles.files.value.filter((item) => item.isEntry).map((item) => item.fileId)).toEqual(['file-b']);
    expect(repairs.map((repair) => repair.kind)).toEqual(['unknown-entry-id']);
  });

  it('载入自洽项目时不报修复（回归：打开正常项目不多一条提示）', () => {
    const projectFiles = useProjectFiles();
    const repairs = projectFiles.applyProject(
      record([{ ...file('file-a'), name: 'src/main.c.block.json' }, file('file-b')], 'file-a'),
    );
    expect(repairs).toEqual([]);
    expect(projectFiles.files.value[0].name).toBe('src/main.c.block.json');
  });

  it('files 非空但全部缺 fileId：报 invalid-file-entries，fileIds 能看出丢了什么，workspace 兜底保留', () => {
    const result = normalizeProject({
      workspace: '<xml id="legacy">',
      files: [
        { name: 'src/a.c.block.json', workspace: '<xml id="a">' },
        { name: ' ', workspace: '' },
        { workspace: '<xml id="c">' },
      ] as unknown as ProjectFileRecord[],
      format: 'xml',
    });
    // workspace 兜底照旧，不是静默换成「清单为空」的迁移口径。
    expect(result.files).toEqual([
      { fileId: 'file-main', name: 'main.block.json', workspace: '<xml id="legacy">', format: 'xml', isEntry: true },
    ]);
    expect(result.entryFileId).toBe('file-main');
    expect(result.repairs).toEqual([
      {
        kind: 'invalid-file-entries',
        fileIds: ['src/a.c.block.json', '#2', '#3'],
        entryFileId: 'file-main',
        entryName: 'main.block.json',
      },
    ]);
  });

  it('清单部分条目非法：合法文件照常归一，被丢弃的条目也报出来', () => {
    const result = normalizeProject({
      workspace: '<xml id="legacy">',
      files: [file('file-a', true), { name: 'lost.block.json' }] as unknown as ProjectFileRecord[],
      entryFileId: 'file-a',
      format: 'xml',
    });
    expect(result.files.map((item) => item.fileId)).toEqual(['file-a']);
    expect(result.repairs).toEqual([
      {
        kind: 'invalid-file-entries',
        fileIds: ['lost.block.json'],
        entryFileId: 'file-a',
        entryName: 'file-a.block.json',
      },
    ]);
  });

  it('files 是空数组：仍是老项目迁移口径，不产生修复', () => {
    const result = normalizeProject({ workspace: '<xml id="legacy">', files: [], format: 'xml' });
    expect(result.repairs).toEqual([]);
    expect(result.entryFileId).toBe('file-main');
  });
});
