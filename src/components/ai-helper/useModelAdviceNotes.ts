/**
 * 会话内的「模型说法」（用户侧 AI Helper · B 线 · 缺口解释 → 缺块报告的桥）
 *
 * 为什么单独一个模块而不并进 `useMissingBlockSignals`：那个单例的键是“解析结果”，
 * 生命周期由 `noteMissingBlockSignals` 按文件覆盖；这里的键是“模型对某处的解释”，
 * 生命周期跟着一次解释走（换一份代码就该清掉）。两件事混在一个 Map 里会让
 * “重解析后旧解释还留着”这类错话变得可能。
 *
 * 边界（与 `missing-block-signals.ts` 的 `ModelNote` 同一纪律）：
 *   - 这里存的全是**文字**，没有一个字段能落到画布上；
 *   - 不参与去重、不进哈希、不影响 `expectedBlock` 是否为 null；
 *   - 只在本会话内存里活着，不写 localStorage / IndexedDB。
 */
import { computed, ref } from 'vue';

import { missingBlockSignalKey } from '@/services/ai-helper/missing-block-signals';
import type { MissingBlockSignal } from '@/services/ai-helper/missing-block-signals';
import type { ModelNote } from '@/services/ai-helper/missing-block-signals';
import type { GapAdvice } from '@/services/ai-helper/reverse/gap-advice';

const notes = ref<Record<string, ModelNote>>({});

/**
 * 记下一次解释（按信号去重键落位，同一条信号的新解释覆盖旧的）。
 *
 * 只收模型真的给了内容的字段：三项全空的条目没有信息量，记下来只会让报告多一段空话。
 */
export function noteModelAdvice(signals: readonly MissingBlockSignal[], advice: GapAdvice): void {
  const next = { ...notes.value };
  for (const explanation of advice.explanations) {
    const signal = signals[explanation.index];
    // 越界 index 在解析层已被丢弃；这里再挡一次是因为 signals 可能在等待回复期间被换掉。
    if (!signal) continue;
    const note: ModelNote = {
      source: 'model',
      intent: explanation.intent,
      missingPrimitive: explanation.missingPrimitive,
      whyUnsupported: explanation.whyUnsupported,
    };
    if (!note.intent && !note.missingPrimitive && !note.whyUnsupported) continue;
    next[missingBlockSignalKey(signal)] = note;
  }
  notes.value = next;
}

/** 换了一份代码就丢掉全部说法：它描述的是上一份代码的缺口，留着就是错话。 */
export function clearModelAdvice(): void {
  notes.value = {};
}

export const modelAdviceNotes = computed<Readonly<Record<string, ModelNote>>>(() => notes.value);
export const modelAdviceCount = computed<number>(() => Object.keys(notes.value).length);
