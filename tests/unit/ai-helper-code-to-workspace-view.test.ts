// @vitest-environment jsdom
/**
 * 面板派生量：`cIncomplete` / `astIncomplete` 只数「没能完整还原」，不数 `semantic-drift`。
 *
 * 背景（C3.36 浏览器验收时看到）：只有一条 `semantic-drift` 时，面板仍显示「其中 1 处
 * 没能完整还原（指针、结构体、展开不了的宏等）」，而同一条诊断在下面被标成「语义可能
 * 不同」。两种诊断的后果不同：一个是块没搭出来、需要手工补；一个是块搭出来了、语义与
 * 原文有差。计数混在一起就把前者说多了。
 */

import { ref } from 'vue';
import { describe, expect, it } from 'vitest';

import { useCodeToWorkspaceView } from '@/components/ai-helper/useCodeToWorkspaceView';
import type { ReverseCodeResult } from '@/services/ai-helper/reverse';

function resultWith(
  path: ReverseCodeResult['path'],
  reasons: Array<'semantic-drift' | 'unsupported'>,
): ReverseCodeResult {
  return {
    state: {
      blocks: { languageVersion: 0, blocks: [] },
      variables: [],
      diagnostics: reasons.map((reason, index) => ({
        line: index + 1,
        reason,
        detail: reason,
        text: '',
      })),
    },
    matchers: [],
    language: 'c',
    path,
    stats: { blockStart: 0, closureDefs: 0, procedures: 0, topLevel: 0, diagnostics: reasons.length },
  } as ReverseCodeResult;
}

function view(result: ReverseCodeResult | null) {
  return useCodeToWorkspaceView(ref(result), ref('sample.c'));
}

describe('代码 → 工作区面板：未还原条数口径', () => {
  it('C 路径：只有 semantic-drift 时不计入「没能完整还原」', () => {
    expect(view(resultWith('c', ['semantic-drift'])).cIncomplete.value).toBe(0);
  });

  it('C 路径：漂移与未识别混在一起时只数未识别', () => {
    const got = view(resultWith('c', ['semantic-drift', 'unsupported', 'semantic-drift']));
    expect(got.cIncomplete.value).toBe(1);
    expect(got.shownDiagnostics.value).toHaveLength(3);
  });

  it('AST 路径同口径', () => {
    expect(view(resultWith('ast', ['semantic-drift'])).astIncomplete.value).toBe(0);
    expect(view(resultWith('ast', ['semantic-drift', 'unsupported'])).astIncomplete.value).toBe(1);
  });

  it('模板路径两条计数都是 0（模板拼出来就没有逐条诊断）', () => {
    const got = view(resultWith('template', []));
    expect(got.cIncomplete.value).toBe(0);
    expect(got.astIncomplete.value).toBe(0);
  });

  it('没有结果时不报数', () => {
    const got = view(null);
    expect(got.cIncomplete.value).toBe(0);
    expect(got.astIncomplete.value).toBe(0);
    expect(got.blockTotal.value).toBe(0);
  });
});
