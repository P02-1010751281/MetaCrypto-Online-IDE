// @vitest-environment jsdom
/**
 * A3 回归：映射阶段（`cToIr` / `irToWorkspace`）抛错时不能把异常穿给面板。
 *
 * 修前 `workspace.ts` 的 try 只包住 `parseC`：源码能解析、但映射层抛错时，异常会越过
 * `cSourceToWorkspace` / `cProjectToWorkspaces` 的返回约定，调用方只能看到未捕获异常
 * （或被上层笼统读成「解析失败」）。这里把 `cToIr` 换成必定抛错，断言两个入口都返回
 * 同一形状的失败结果，`error` 带「映射工作区失败」阶段前缀。
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/services/ai-helper/reverse/c/ir', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/ai-helper/reverse/c/ir')>();
  return {
    ...actual,
    cToIr: () => {
      throw new Error('mapping boom');
    },
  };
});

import { cProjectToWorkspaces, cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';

describe('A3：映射阶段兜底', () => {
  it('单文件入口返回带阶段前缀的失败结果，零块', () => {
    const result = cSourceToWorkspace('int f(void) { return 1; }', { fileName: 'a.c' });
    expect(result.error).toBe('映射工作区失败：mapping boom');
    expect(result.state.blocks.blocks).toEqual([]);
    expect(result.functions).toBe(0);
    expect(result.topLevel).toBe(0);
  });

  it('项目入口逐文件兜底，不影响其它文件的读数形状', () => {
    const result = cProjectToWorkspaces([
      { name: 'a.c', text: 'int f(void) { return 1; }' },
      { name: 'b.c', text: 'int g(void) { return 2; }' },
    ]);
    expect(result.files).toHaveLength(2);
    for (const file of result.files) {
      expect(file.error).toBe('映射工作区失败：mapping boom');
      expect(file.state.blocks.blocks).toEqual([]);
    }
  });
});
