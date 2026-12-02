// @vitest-environment node
/**
 * B 线模型接入（`reverse/gap-advice.ts`）的回归。
 *
 * 这条线最要紧的不是「模型说得好不好」，而是**它碰不到什么**：
 *   1. 返回值里没有任何块——B 线的确定性判据（可编译、可跑官方向量）不能被模型替代；
 *   2. 提示词里没有块清单、没有工作区状态——模型编出的块名一定是错的；
 *   3. 一次请求一次调用，不重试；
 *   4. 模型自造的 index 被丢弃，不给不存在的缺口编解释。
 */

import { describe, expect, it, vi } from 'vitest';

import type { MissingBlockSignal } from '@/services/ai-helper/missing-block-signals';
import {
  buildDriftMessages,
  buildExplainMessages,
  explainCallCount,
  explainDrifts,
  explainGaps,
  MAX_EXPLAIN_SIGNALS,
  parseAdvice,
  parseDriftAdvice,
  resetExplainCallCount,
} from '@/services/ai-helper/reverse/gap-advice';
import type { DriftCase } from '@/services/ai-helper/reverse/gap-advice';
import { SLICE_DYNAMIC_SIGN } from '@/services/ai-helper/reverse/diagnostics';
import type { ModelConfig } from '@/services/ai-helper/model/config';

const CONFIG: ModelConfig = {
  baseUrl: 'https://api.example.com/v1',
  modelId: 'cheap-fast',
  apiKey: 'sk-test-123',
  timeoutMs: 20_000,
  maxTokens: 300,
};

const SIGNALS: MissingBlockSignal[] = [
  { reason: 'unresolved', file: 'ref.c', line: 12, text: 'for (i = 0; i < 4; i++) x[i] = gf_mul(a[i], 2);' },
  { reason: 'unsupported', file: 'ref.c', line: 30, text: 'matrix_inv(m);', detail: '不支持的表达式：Call' },
];

function replyFetch(body: unknown): typeof fetch {
  return (async () =>
    new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(body) } }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })) as unknown as typeof fetch;
}

describe('提示词边界：模型看不到块清单', () => {
  it('只带用户代码与判定类别，不带块契约', () => {
    const messages = buildExplainMessages({ file: 'ref.c', signals: SIGNALS });
    const text = messages.map((message) => message.content).join('\n');
    expect(text).toContain('ref.c:12');
    expect(text).toContain('gf_mul');
    expect(text).toContain('判定=unresolved');
    // 没有块类型清单的痕迹：块标识、输入端口语义都不该出现在提示词里
    expect(text).not.toMatch(/variables_get|controls_for|arr_slice|sbox_/);
    expect(text).not.toContain('BLOCK-IO-CONTRACT');
  });

  it('缺口数按上限截断，避免一次点击被按条计费到没底', () => {
    const many: MissingBlockSignal[] = Array.from({ length: MAX_EXPLAIN_SIGNALS + 4 }, (_, index) => ({
      reason: 'unresolved' as const,
      file: 'ref.c',
      line: index + 1,
      text: `line ${index}`,
    }));
    const messages = buildExplainMessages({ file: 'ref.c', signals: many });
    const user = messages[1].content;
    expect(user).toContain(`[${MAX_EXPLAIN_SIGNALS - 1}]`);
    expect(user).not.toContain(`[${MAX_EXPLAIN_SIGNALS}]`);
  });
});

describe('解析：严格验形，自造 index 丢弃', () => {
  it('越界或非整数的 index 整条丢掉，不判整次失败', () => {
    const parsed = parseAdvice(
      {
        overview: '两处缺口',
        items: [
          { index: 0, intent: '做列混合', missingPrimitive: 'GF(2^8) 乘常数', whyUnsupported: '没有对应块' },
          { index: 9, intent: '不存在的缺口', missingPrimitive: '', whyUnsupported: '' },
          { index: 1.5, intent: '非整数', missingPrimitive: '', whyUnsupported: '' },
          { index: 1, intent: '矩阵求逆', missingPrimitive: '有限域矩阵求逆', whyUnsupported: '' },
          { index: 0, intent: '重复', missingPrimitive: '', whyUnsupported: '' },
        ],
      },
      2,
    );
    expect(parsed.overview).toBe('两处缺口');
    expect(parsed.explanations.map((item) => item.index)).toEqual([0, 1]);
    expect(parsed.explanations[0].missingPrimitive).toBe('GF(2^8) 乘常数');
  });

  it('缺 items 数组判 format 失败，不猜意思', () => {
    expect(() => parseAdvice({ overview: '只有总述' }, 2)).toThrow(/items/);
  });

  it('非字符串字段收成空串，不让一条坏字段毁掉整次解释', () => {
    const parsed = parseAdvice({ items: [{ index: 0, intent: 42, missingPrimitive: null }] }, 1);
    expect(parsed.explanations[0]).toEqual({ index: 0, intent: '', missingPrimitive: '', whyUnsupported: '' });
  });
});

describe('一次请求一次调用', () => {
  it('成功路径只调一次，且返回值里没有任何块', async () => {
    resetExplainCallCount();
    const fetchImpl = replyFetch({
      overview: '这两处都缺有限域原语',
      items: [
        { index: 0, intent: '列混合', missingPrimitive: 'GF(2^8) 乘常数', whyUnsupported: '无此块' },
        { index: 1, intent: '矩阵求逆', missingPrimitive: '有限域矩阵求逆', whyUnsupported: '' },
      ],
    });
    const outcome = await explainGaps({ file: 'ref.c', signals: SIGNALS }, { config: CONFIG, fetch: fetchImpl });
    expect(outcome.ok).toBe(true);
    expect(explainCallCount()).toBe(1);
    if (!outcome.ok) return;
    // 不变式：建议里没有任何可落到画布的东西
    expect(Object.keys(outcome.advice)).not.toContain('blocks');
    expect(JSON.stringify(outcome.advice)).not.toMatch(/"type"\s*:/);
  });

  it('没有缺口时不发请求', async () => {
    resetExplainCallCount();
    const fetchImpl = vi.fn();
    const outcome = await explainGaps({ file: 'ref.c', signals: [] }, { config: CONFIG, fetch: fetchImpl as unknown as typeof fetch });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.failure.code).toBe('no-signals');
    expect(explainCallCount()).toBe(0);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('模型一条都不给可用解释时报 empty，不静默成功', async () => {
    resetExplainCallCount();
    const fetchImpl = replyFetch({ overview: '说不出来', items: [{ index: 7, intent: '越界' }] });
    const outcome = await explainGaps({ file: 'ref.c', signals: SIGNALS }, { config: CONFIG, fetch: fetchImpl });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.failure.code).toBe('empty');
  });
});

/**
 * 语义漂移的解释（第二类可解释对象）。
 *
 * 钉住与缺口那一路**不同**的两件事：
 *   1. 差异本身来自解析器（`detail`），模型不许重述或质疑——提示词里必须原样带着它；
 *   2. 漂移不是缺块：它单独成类型，不能混进 `MissingBlockSignal` 的判定，
 *      否则缺块徽标与导出报告的读数都会错。
 */
describe('语义漂移：差异是解析器给的，模型只补后果', () => {
  const DRIFTS: DriftCase[] = [
    { text: 'x = a & 0xffffffff', detail: '按位运算映射到 bit_operation 块：该块会把操作数强制成 uint32', line: 7 },
    { text: '[i:j]', detail: SLICE_DYNAMIC_SIGN, line: 21 },
  ];

  it('提示词原样带确定性差异，且不含块清单', () => {
    const text = buildDriftMessages({ file: 'ref.py', drifts: DRIFTS })
      .map((message) => message.content)
      .join('\n');
    expect(text).toContain(DRIFTS[0].detail);
    expect(text).toContain(DRIFTS[1].detail);
    expect(text).toContain('已知差异');
    // 与缺口那一路同一条边界：模型看不到块契约
    expect(text).not.toContain('BLOCK-IO');
    expect(text).not.toMatch(/procedures_def/);
  });

  it('越界 / 重复 / 空 risk 的条目整条丢弃，不判整次失败', () => {
    const parsed = parseDriftAdvice(
      { overview: '两处', items: [
        { index: 0, risk: '输入超过 32 位时高位被截断' },
        { index: 0, risk: '重复的下标' },
        { index: 9, risk: '越界' },
        { index: 1, risk: '   ' },
        { index: 1, risk: '两端异号时取到多一个元素' },
      ] },
      2,
    );
    expect(parsed.overview).toBe('两处');
    expect(parsed.explanations).toEqual([
      { index: 0, risk: '输入超过 32 位时高位被截断' },
      { index: 1, risk: '两端异号时取到多一个元素' },
    ]);
  });

  it('成功路径只调一次，且返回值里没有任何块', async () => {
    resetExplainCallCount();
    const fetchImpl = replyFetch({
      overview: '两处都可能算出不同结果',
      items: [
        { index: 0, risk: '操作数超过 32 位时高位被截断' },
        { index: 1, risk: '两端异号时长度算错' },
      ],
    });
    const outcome = await explainDrifts({ file: 'ref.py', drifts: DRIFTS }, { config: CONFIG, fetch: fetchImpl });
    expect(outcome.ok).toBe(true);
    expect(explainCallCount()).toBe(1);
    if (!outcome.ok) return;
    expect(Object.keys(outcome.advice)).not.toContain('blocks');
    expect(JSON.stringify(outcome.advice)).not.toMatch(/"type"\s*:/);
  });

  it('没有漂移时不发请求、不计数', async () => {
    resetExplainCallCount();
    const fetchImpl = vi.fn();
    const outcome = await explainDrifts(
      { file: 'ref.py', drifts: [] },
      { config: CONFIG, fetch: fetchImpl as unknown as typeof fetch },
    );
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.failure.code).toBe('no-signals');
    expect(explainCallCount()).toBe(0);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('漂移不是缺块：它进不了缺块信号与导出报告', async () => {
    resetExplainCallCount();
    // 这条断言跨模块：把漂移原始诊断喂给缺块判定，一条都不该被收下。
    const { collectMissingBlockSignals } = await import('@/services/ai-helper/missing-block-signals');
    const collected = collectMissingBlockSignals(
      'ref.py',
      DRIFTS.map((drift) => ({ text: drift.text, detail: drift.detail, reason: 'semantic-drift' as const })),
    );
    expect(collected).toEqual([]);
  });
});
