// @vitest-environment jsdom
/**
 * C 路径语义漂移的**端到端**取证：真实 C 源码 → `cSourceToWorkspace` → `useCodeToWorkspaceView`。
 *
 * 为什么需要这一层：`ai-helper-code-to-workspace-view.test.ts` 的分流断言（§195.2）喂的是
 * 手造的 `ReverseCodeResult`，只能证明「视图按 reason 分开」，证明不了**真实 C 解析器产出的
 * 漂移**会走到那个字段上。中间隔着 lexer / parser / ir / workspace 四层，任何一层的
 * `reason` 写丢，派生视图那条断言仍然全绿。
 *
 * 取样点选 `int-division` 与 `bitwise-not` 两处：它们是 C 路径里**出块但语义不同**的
 * 典型（块出来了、看起来对、算出来不一样），而且判定是纯语法的、不依赖运行期带了什么值，
 * 因此可以在单测里稳定复现。
 *
 * 同时锁住反向不变式：这两处漂移**必须进不了 `gapSignals`**。漂移混进缺块通道会让用户
 * 按「缺块」去读一条其实已经出块的诊断，徽标计数与导出报告也会跟着说错话。
 */

import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/python';
import { useCodeToWorkspaceView } from '@/components/ai-helper/useCodeToWorkspaceView';
import type { ReverseCodeResult } from '@/services/ai-helper/reverse';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import { collectMissingBlockSignals } from '@/services/ai-helper/missing-block-signals';
import { ref } from 'vue';

setLocale(enMessages as unknown as Record<string, string>);

/**
 * 同时含两处漂移源的最小 C 片段，且都是**能出块**的形态：
 *   - `x / 3`：C 向零截断，块落 `floor`，负数不整除时不同（`int-division`）；
 *   - `~y`：C 的 int 取反是负值，块按 32 位无符号承接（`bitwise-not`）。
 */
const SOURCE = [
  'int div_demo(int x) {',
  '  int q = x / 3;',
  '  return q;',
  '}',
  '',
  'int not_demo(int y) {',
  '  int z = ~y;',
  '  return z;',
  '}',
].join('\n');

function viewOf(source: string) {
  const parsed = cSourceToWorkspace(source, { fileName: 'drift.c' });
  // 解析失败会让后面的断言失去意义，所以先在失败处炸掉，而不是让空数组「通过」。
  expect(parsed.error, `真实 C 解析应成功，实际报：${parsed.error ?? ''}`).toBeUndefined();

  /**
   * `cSourceToWorkspace` 返回的是 C 路自己的结果形状（`functions` / `topLevel` / `includes`），
   * 面板接的 `ReverseCodeResult` 多带 matchers / language / stats。这里补上**只为满足面板
   * 派生视图的入参形状**，不做任何语义折算：diagnostics 原样透传，所以下面断言到的漂移
   * 全部是解析器真实产出的那几条。
   */
  const result: ReverseCodeResult = {
    state: parsed.state,
    matchers: [],
    language: 'c',
    path: 'c',
    stats: {
      blockStart: 0,
      closureDefs: 0,
      procedures: parsed.functions,
      topLevel: parsed.topLevel,
      diagnostics: parsed.state.diagnostics.length,
    },
  };
  return { result, view: useCodeToWorkspaceView(ref(result), ref('drift.c')) };
}

describe('C 路径漂移：真实源码 → 派生视图', () => {
  it('真实解析确实产出 semantic-drift（两处：整数除法 + 位取反）', () => {
    const { result } = viewOf(SOURCE);
    const drifts = result.state.diagnostics.filter((diagnostic) => diagnostic.reason === 'semantic-drift');
    expect(drifts.length).toBeGreaterThanOrEqual(2);

    const details = drifts.map((diagnostic) => diagnostic.detail ?? '').join('\n');
    expect(details, '整数除法漂移应带向零截断的说明').toContain('向零截断');
    expect(details, '位取反漂移应带 32 位无符号承接的说明').toContain('位取反');
  });

  it('这些漂移全部进 driftCases，且每条都带解析器给的 detail', () => {
    const { result, view } = viewOf(SOURCE);
    const expected = result.state.diagnostics.filter((diagnostic) => diagnostic.reason === 'semantic-drift');

    expect(view.driftCases.value).toHaveLength(expected.length);
    for (const [index, drift] of view.driftCases.value.entries()) {
      // detail 必须来自解析器，不能被视图改写成空串或原文片段
      expect(drift.detail.trim().length, `第 ${index + 1} 条漂移的 detail 为空`).toBeGreaterThan(0);
      expect(drift.detail).toBe(expected[index].detail?.trim() || expected[index].text);
    }
  });

  it('这些漂移一条都不进 gapSignals（不把「已出块」算成缺块）', () => {
    const { result, view } = viewOf(SOURCE);
    const driftDetails = new Set(
      result.state.diagnostics
        .filter((diagnostic) => diagnostic.reason === 'semantic-drift')
        .map((diagnostic) => diagnostic.detail ?? ''),
    );
    expect(driftDetails.size).toBeGreaterThanOrEqual(2);

    for (const signal of view.gapSignals.value) {
      expect(
        driftDetails.has(signal.detail ?? ''),
        `漂移「${signal.detail}」混进了缺块通道`,
      ).toBe(false);
    }

    // 同一判据在服务层再来一次：面板视图与导出报告必须同口径
    const collected = collectMissingBlockSignals('drift.c', result.state.diagnostics);
    expect(collected).toHaveLength(view.gapSignals.value.length);
  });

  it('带漂移的解析仍然出块（这是「块出来了但语义不同」的定义）', () => {
    const { view } = viewOf(SOURCE);
    expect(view.blockTotal.value).toBeGreaterThan(0);
  });
});
