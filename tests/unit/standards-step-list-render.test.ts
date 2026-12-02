// @vitest-environment jsdom
/**
 * 步骤列表子组件的渲染：已降格的块要在界面上点出替代演示（中英各一次）。
 *
 * 为什么不用组件测试库：仓库没有 `@vue/test-utils`，这里用 `createApp().mount()` 做
 * 最小挂载即可——断言的是渲染出来的文字，不是内部状态，比引入新依赖更轻。
 * 语言包是懒加载的（`ui()` 未加载时退回键名），所以挂载前必须先 `loadUIMessages()`。
 */
import { createApp, nextTick } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';

import StandardsStepList from '@/components/ai-helper/StandardsStepList.vue';
import { loadUIMessages, uiLocaleRef } from '@/composables/locale';
import type { VerdictStep } from '@/services/ai-helper/verdicts';

const STEPS: VerdictStep[] = [
  {
    id: 's1',
    section: '§6.2',
    text: 'C_i = E_K(C_{i-1} ⊕ M_i)',
    blocks: ['mode_cbc_encrypt', 'ctrl_iterate'],
    visibility: 'canvas',
  },
  {
    id: 's2',
    section: '§6.2',
    text: 'T = E_K(X ⊕ M_last)',
    blocks: ['aes_encrypt_block', 'data_bytes_xor'],
    visibility: 'canvas',
  },
];

let host: HTMLElement | null = null;

afterEach(() => {
  host?.remove();
  host = null;
});

async function render(locale: 'zh-hans' | 'en'): Promise<string> {
  await loadUIMessages(locale);
  uiLocaleRef.value = locale;
  host = document.createElement('div');
  document.body.append(host);
  createApp(StandardsStepList, { steps: STEPS }).mount(host);
  await nextTick();
  return host.textContent ?? '';
}

describe('步骤列表：已降格块的替代提示', () => {
  it('中文：降格块后面跟着替代演示，活动块不跟着提示', async () => {
    const text = await render('zh-hans');
    expect(text).toContain('mode_cbc_encrypt 已降格为过程；替代演示：Mode-CBC');
    expect(text).not.toContain('aes_encrypt_block 已降格');
    // 两条步骤都渲染出来了，提示没有把正文挤掉。
    expect(text).toContain('C_i = E_K(C_{i-1} ⊕ M_i)');
    expect(text).toContain('T = E_K(X ⊕ M_last)');
  });

  it('英文：同一份数据走英文文案', async () => {
    const text = await render('en');
    expect(text).toContain('mode_cbc_encrypt is now a procedure; replacement demo: Mode-CBC');
    expect(text).not.toContain('aes_encrypt_block is now a procedure');
  });
});