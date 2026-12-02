<!--
  缺口解释条（B 线）：让模型解释「这几处为什么没能变成块」。

  为什么单独一个组件而不是塞进对话框：`CodeToWorkspaceDialog.vue` 已 481 行，接近本仓库
  500 行的单文件上限；而且这块与解析无关——它只读诊断、只写字，不碰 state。

  三条界面纪律：
    1. **只解释，不改结果。** 这里没有任何按钮能改画布；采纳建议的路径不存在，
       因为建议里没有块（见 `gap-advice.ts` 的不变式）。
    2. **默认不发请求。** 用户点了才开始调用，且一次点击只调一次。
    3. **失败不吞。** 结构化原因照原样显示，并把「确定性解析不受影响」写在同一块里，
       避免用户以为模型失败就等于解析失败。
-->
<template>
  <section v-if="signals.length" class="ga" data-testid="gap-advice">
    <div class="ga-head">
      <span class="ga-title">{{ ui('gapAdviceTitle') }}</span>
      <span class="ga-spacer" />
      <!-- 就地给设置入口（与 A 线同型）：B 线面板上没有这个按钮时，用户只能切到 D 线
           tab 才找得到，而提示语就在眼前说着「先填模型设置」。 -->
      <button
        type="button"
        class="ga-ghost"
        data-testid="gap-advice-model-settings"
        :disabled="busy"
        @click="settingsOpen = true"
      >{{ ui('modelSettings') }}</button>
      <button
        type="button"
        class="ga-primary"
        data-testid="gap-advice-run"
        :disabled="busy || configured === false"
        @click="run"
      >{{ busy ? ui('gapAdviceRunning') : ui('gapAdviceAction') }}</button>
    </div>

    <p v-if="configured === false" class="ga-hint" data-testid="gap-advice-need-config">
      {{ ui('gapAdviceNeedConfig') }}
    </p>

    <p class="ga-note">{{ ui('gapAdviceNote') }}</p>

    <p v-if="failure" class="ga-failure" data-testid="gap-advice-failure" role="alert">
      {{ ui('gapAdviceFailure') }}{{ failureText }}
      <button
        v-if="failure.code === 'not-configured'"
        type="button"
        class="ga-link"
        data-testid="gap-advice-failure-settings"
        @click="settingsOpen = true"
      >{{ ui('modelSettings') }}</button>
    </p>

    <template v-if="advice">
      <p v-if="advice.overview" class="ga-overview">{{ advice.overview }}</p>
      <ul class="ga-list">
        <li v-for="item in advice.explanations" :key="item.index" class="ga-item">
          <span class="ga-which">{{ uiFormat('gapAdviceWhich', { n: item.index + 1 }) }}</span>
          <span v-if="item.intent" class="ga-intent">{{ item.intent }}</span>
          <span v-if="item.missingPrimitive" class="ga-primitive">
            {{ ui('gapAdvicePrimitive') }}{{ item.missingPrimitive }}
          </span>
          <span v-if="item.whyUnsupported" class="ga-why">{{ item.whyUnsupported }}</span>
        </li>
      </ul>
      <p class="ga-usage">{{ usageText }}</p>
    </template>

    <ModelSettingsDialog
      :open="settingsOpen"
      :config="config"
      :remembered="remembered"
      :pricing="pricing"
      @close="settingsOpen = false"
      @save="onSaveConfig"
      @clear="onClearConfig"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 缺口解释条：把 `explainGaps` 的一次调用投影到界面。
 *
 * 组件只持有「这次解释的结果」，不持有解析结果，也不向父组件抛任何可写事件——
 * 这是刻意的：模型在 B 线的角色是**解释器**，不是转换器。
 */
import { computed, ref, watch } from 'vue';

import { ui, uiFormat } from '@/composables/locale';
import { useModelConfig } from '@/composables/useModelConfig';
import type { ModelConfig } from '@/services/ai-helper/model/config';
import type { ModelPricing } from '@/services/ai-helper/model/pricing';
import type { MissingBlockSignal } from '@/services/ai-helper/missing-block-signals';
import {
  explainGaps,
  type ExplainFailure,
  type ExplainFailureCode,
  type GapAdvice,
} from '@/services/ai-helper/reverse/gap-advice';
import ModelSettingsDialog from './ModelSettingsDialog.vue';
import { clearModelAdvice, noteModelAdvice } from './useModelAdviceNotes';

const props = defineProps<{
  /** 本次解析留下的缺口（`collectMissingBlockSignals` 的产出）。 */
  signals: readonly MissingBlockSignal[];
  /** 来源标签：文件名或「粘贴的代码」，进提示词用。 */
  file: string;
}>();

// 与 A/D 线共用同一份配置（进程内单例）：在任一处保存，另两处立刻可见。
const { config, remembered, pricing, configured, save, clear } = useModelConfig();

const busy = ref(false);
const advice = ref<GapAdvice | null>(null);
const failure = ref<ExplainFailure | null>(null);
const settingsOpen = ref(false);

/**
 * 设置保存后要丢掉一条过期提示：`not-configured` 指的是**上一次**没有配置，
 * 现在已经填好了，留在面板上就是错话（与 A 线 `ProposalGenerateBar` 同口径）。
 */
function onSaveConfig(payload: {
  config: ModelConfig;
  remember: boolean;
  pricing: ModelPricing | null;
}): void {
  save(payload.config, payload.remember, payload.pricing);
  settingsOpen.value = false;
  if (failure.value?.code === 'not-configured') failure.value = null;
}

function onClearConfig(): void {
  clear();
  settingsOpen.value = false;
  if (failure.value?.code === 'not-configured') failure.value = null;
}

/** 换了一份代码就丢掉上一次解释：它描述的是上一份代码的缺口，留着就是错话。 */
watch(
  () => props.signals,
  () => {
    advice.value = null;
    failure.value = null;
    // 会话级说法同样要清：否则导出的报告会把 A 文件的说法安到 B 文件的缺口上。
    clearModelAdvice();
  },
);

/**
 * 失败码 → 文案键。未知码走兜底：宁可把码本身显示出来，也不要给一句空话。
 * `no-signals` 不会走到这里（没有缺口时按钮不出现），但保留键以免漏配。
 */
const FAILURE_KEYS: Record<ExplainFailureCode, string> = {
  'not-configured': 'modelErrorNotConfigured',
  timeout: 'modelErrorTimeout',
  unauthorized: 'modelErrorUnauthorized',
  forbidden: 'modelErrorForbidden',
  'rate-limited': 'modelErrorRateLimited',
  'http-error': 'modelErrorFormat',
  network: 'modelErrorNetwork',
  format: 'modelErrorFormat',
  empty: 'modelErrorEmpty',
  'no-signals': 'gapAdviceNoSignals',
};

const failureText = computed(() => {
  const current = failure.value;
  if (!current) return '';
  const key = FAILURE_KEYS[current.code];
  // 带状态码的失败把码也报出来：用户据此判断是 key 错了还是 provider 抽风。
  return key ? ui(key) : `${current.code}：${current.message}`;
});

const usageText = computed(() => {
  const current = advice.value;
  if (!current) return '';
  if (current.usage.totalTokens <= 0) return ui('modelUsageMissing');
  return uiFormat('modelUsage', { total: current.usage.totalTokens, ms: current.elapsedMs });
});

async function run(): Promise<void> {
  const active = config.value;
  if (!active || busy.value || props.signals.length === 0) return;
  busy.value = true;
  failure.value = null;
  advice.value = null;
  try {
    const outcome = await explainGaps({ file: props.file, signals: props.signals }, { config: active });
    if (outcome.ok) {
      advice.value = outcome.advice;
      // 说法存进会话级单例，缺块报告导出时才带得出去（报告本身仍是证据，见 ModelNote）。
      noteModelAdvice(props.signals, outcome.advice);
    } else {
      failure.value = outcome.failure;
    }
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.ga {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 0;
  border-top: 1px solid var(--color-border);
}
.ga-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.ga-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text);
}
.ga-spacer {
  flex: 1;
}
.ga-hint,
.ga-note,
.ga-usage {
  margin: 0;
  font-size: 11px;
  color: var(--color-text-secondary);
}
.ga-primary {
  padding: 2px 10px;
  font-size: 12px;
  color: var(--color-bg-card);
  background: var(--color-primary);
  border: 1px solid var(--color-primary);
  border-radius: var(--radius-sm);
  cursor: pointer;
}
.ga-ghost {
  padding: 2px 8px;
  font-size: 12px;
  color: var(--color-text-secondary);
  background: transparent;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  cursor: pointer;
}
.ga-ghost:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.ga-link {
  margin-left: 4px;
  padding: 0;
  font-size: 11px;
  color: var(--color-primary);
  background: transparent;
  border: none;
  text-decoration: underline;
  cursor: pointer;
}
.ga-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.ga-failure {
  margin: 0;
  padding: 6px 8px;
  font-size: 11px;
  color: var(--color-danger);
  background: var(--color-bg-elevated);
  border-left: 3px solid var(--color-danger);
  border-radius: var(--radius-sm);
}
.ga-overview {
  margin: 0;
  font-size: 12px;
  color: var(--color-text);
}
.ga-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.ga-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-left: 8px;
  border-left: 2px solid var(--color-border);
}
.ga-which {
  font-size: 11px;
  font-weight: 600;
  color: var(--color-text-secondary);
}
.ga-intent {
  font-size: 12px;
  color: var(--color-text);
}
.ga-primitive,
.ga-why {
  font-size: 11px;
  color: var(--color-text-secondary);
}
</style>
