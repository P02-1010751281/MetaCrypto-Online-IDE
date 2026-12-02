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

/**
 * 两类诊断的分流是两条独立通道，不能互相渗透：
 *   - `gapSignals`（「这些为什么没变成块」）只认 unresolved / unsupported / foreign-code；
 *   - `driftCases`（「这些块算出来可能不一样」）只认 semantic-drift。
 *
 * C 路径是**唯一**两类都可能同时出现的地方（它既报 unsupported，也报 slice / wide /
 * 未初始化数组等语义漂移）。只测计数口径测不出串道：把 drift 漏进 gapSignals 会让
 * 用户按「缺块」去读一条其实已经出块的诊断，反之亦然。
 */
describe('代码 → 工作区面板：缺块与漂移的分流', () => {
  it('C 路径混合诊断：gapSignals 只收 unsupported，driftCases 只收 semantic-drift', () => {
    const got = view(resultWith('c', ['unsupported', 'semantic-drift', 'semantic-drift']));

    expect(got.gapSignals.value).toHaveLength(1);
    expect(got.gapSignals.value[0].reason).toBe('unsupported');

    expect(got.driftCases.value).toHaveLength(2);
    for (const drift of got.driftCases.value) {
      // DriftCase 没有 reason 字段，靠 detail 的落点证明收的是漂移那两条
      expect(drift.detail).toBe('semantic-drift');
    }
  });

  it('只有漂移时 gapSignals 为空（不把「已出块」算成缺口）', () => {
    const got = view(resultWith('c', ['semantic-drift']));
    expect(got.gapSignals.value).toHaveLength(0);
    expect(got.driftCases.value).toHaveLength(1);
  });

  it('只有未识别时 driftCases 为空', () => {
    const got = view(resultWith('c', ['unsupported']));
    expect(got.gapSignals.value).toHaveLength(1);
    expect(got.driftCases.value).toHaveLength(0);
  });

  it('AST 路径同样分流', () => {
    const got = view(resultWith('ast', ['semantic-drift', 'unsupported']));
    expect(got.gapSignals.value.map((signal) => signal.reason)).toEqual(['unsupported']);
    expect(got.driftCases.value).toHaveLength(1);
  });
});
