// @vitest-environment jsdom
/**
 * 「模型说法」的会话内桥（`useModelAdviceNotes`）：解释结果 → 缺块报告。
 *
 * 钉住四件事：
 *   1. 越界 index 不落位（信号可能在被等回复期间被换掉）；
 *   2. 三项全空的解释不记（记下来只会让报告多一段空话）；
 *   3. 同一条信号的新解释覆盖旧的，不同信号各占一位；
 *   4. 键与 `missingBlockSignalKey` 同口径——报告那边按同一个键去取。
 */

import { beforeEach, describe, expect, it } from 'vitest';

import { clearModelAdvice, modelAdviceCount, modelAdviceNotes, noteModelAdvice } from '@/components/ai-helper/useModelAdviceNotes';
import { missingBlockSignalKey } from '@/services/ai-helper/missing-block-signals';
import type { MissingBlockSignal } from '@/services/ai-helper/missing-block-signals';
import type { GapAdvice } from '@/services/ai-helper/reverse/gap-advice';

const SIGNALS: MissingBlockSignal[] = [
  { reason: 'unresolved', file: 'ref.c', line: 12, text: 'x = a & b' },
  { reason: 'unsupported', file: 'ref.c', line: 30, text: 'matrix_inv(m);' },
];

function adviceOf(items: GapAdvice['explanations']): GapAdvice {
  return { overview: '', explanations: items, usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 }, elapsedMs: 1, text: '' };
}

beforeEach(() => clearModelAdvice());

describe('模型说法落位', () => {
  it('按信号去重键落位', () => {
    noteModelAdvice(SIGNALS, adviceOf([{ index: 0, intent: '按位与', missingPrimitive: '按位与', whyUnsupported: '' }]));
    expect(modelAdviceCount.value).toBe(1);
    const note = modelAdviceNotes.value[missingBlockSignalKey(SIGNALS[0])];
    expect(note).toEqual({ source: 'model', intent: '按位与', missingPrimitive: '按位与', whyUnsupported: '' });
  });

  it('越界 index 不落位（信号在等回复期间可能被换掉）', () => {
    noteModelAdvice(SIGNALS, adviceOf([{ index: 5, intent: '凭空', missingPrimitive: 'x', whyUnsupported: '' }]));
    expect(modelAdviceCount.value).toBe(0);
  });

  it('三项全空的解释不记', () => {
    noteModelAdvice(SIGNALS, adviceOf([{ index: 0, intent: '', missingPrimitive: '', whyUnsupported: '' }]));
    expect(modelAdviceCount.value).toBe(0);
  });

  it('同一信号的新解释覆盖旧的，不同信号各占一位', () => {
    noteModelAdvice(SIGNALS, adviceOf([{ index: 0, intent: '旧说法', missingPrimitive: '', whyUnsupported: '' }]));
    noteModelAdvice(SIGNALS, adviceOf([{ index: 0, intent: '新说法', missingPrimitive: '', whyUnsupported: '' }]));
    expect(modelAdviceCount.value).toBe(1);
    expect(modelAdviceNotes.value[missingBlockSignalKey(SIGNALS[0])]?.intent).toBe('新说法');

    noteModelAdvice(SIGNALS, adviceOf([{ index: 1, intent: '另一处', missingPrimitive: '矩阵求逆', whyUnsupported: '' }]));
    expect(modelAdviceCount.value).toBe(2);
  });

  it('clear 之后一条不剩（换一份代码时要清）', () => {
    noteModelAdvice(SIGNALS, adviceOf([{ index: 0, intent: 'a', missingPrimitive: 'b', whyUnsupported: '' }]));
    clearModelAdvice();
    expect(modelAdviceCount.value).toBe(0);
    expect(modelAdviceNotes.value).toEqual({});
  });
});
