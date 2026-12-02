// @vitest-environment jsdom
/**
 * 拒答原因真的接到界面上：四类原因必须渲染出四句**不同**的话。
 *
 * 为什么单独测渲染而不只测 `AnswerResult.refusal`：`refusal` 字段算出来但没人读，等于没做
 * ——上一轮的教训就是「三种成因算出来了却没进 AnswerResult」。这里从挂载的组件上抓文字，
 * 证明枚举确实被消费；不引入 `@vue/test-utils`（仓库没有），用 `createApp().mount()` 最小挂载。
 */
import { createApp, h, nextTick } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';

import AnswerCard from '@/components/ai-helper/AnswerCard.vue';
import { loadUIMessages, uiLocaleRef } from '@/composables/locale';
import type { AnswerRefusal, AnswerResult } from '@/services/ai-helper/doc-answer';

const REASONS: AnswerRefusal[] = ['no-candidates', 'named-missed', 'pattern-missed', 'low-coverage'];
const mounted: Array<{ unmount: () => void; host: HTMLElement }> = [];

function refusal(reason: AnswerRefusal | null): AnswerResult {
  return { best: null, others: [], terms: ['t'], missing: ['t'], refusal: reason };
}

async function textOf(result: AnswerResult): Promise<string> {
  const host = document.createElement('div');
  document.body.append(host);
  const app = createApp({ render: () => h(AnswerCard, { result, loading: false }) });
  app.mount(host);
  mounted.push({ unmount: () => app.unmount(), host });
  await nextTick();
  return host.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

afterEach(() => {
  for (const entry of mounted.splice(0)) {
    entry.unmount();
    entry.host.remove();
  }
});

describe('拒答原因渲染', () => {
  it('四类原因各出一句不同的话，且都不是通用句', async () => {
    await loadUIMessages('zh-hans');
    uiLocaleRef.value = 'zh-hans';
    const texts = new Map<AnswerRefusal, string>();
    for (const reason of REASONS) texts.set(reason, await textOf(refusal(reason)));
    // 句数不同：四类必须互相不同，否则界面等于没分辨。
    expect(new Set(texts.values()).size).toBe(REASONS.length);
    expect(texts.get('no-candidates')).toContain('语料里没有这个话题');
    expect(texts.get('named-missed')).toContain('点名的对象不在任何候选段落里');
    expect(texts.get('pattern-missed')).toContain('没有你要的那种句式');
    expect(texts.get('low-coverage')).toContain('问题词出现得太少');
  });

  it('没有原因时退回通用句，不把旧调用方标成某一类', async () => {
    await loadUIMessages('zh-hans');
    uiLocaleRef.value = 'zh-hans';
    const generic = await textOf(refusal(null));
    for (const reason of REASONS) expect(generic).not.toBe(await textOf(refusal(reason)));
  });

  it('英文界面同样按原因分开', async () => {
    await loadUIMessages('en');
    uiLocaleRef.value = 'en';
    try {
      const named = await textOf(refusal('named-missed'));
      const low = await textOf(refusal('low-coverage'));
      expect(named).toContain('named object appears in no candidate section');
      expect(low).toContain('too few question terms');
      expect(named).not.toBe(low);
    } finally {
      uiLocaleRef.value = 'zh-hans';
    }
  });
});