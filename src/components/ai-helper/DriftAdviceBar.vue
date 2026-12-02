<!--
  语义漂移解释条（B 线）：让模型说明「块已经搭出来了，但语义可能与原文不同」会怎样咬人。

  为什么与 `GapAdviceBar` 分开：
    1. **对象不同。** 缺块是「没搭出来」，漂移是「搭出来了但可能算得不一样」。混成一条会
       让用户以为漂移也是没转换，而漂移恰恰更危险——块看着对。
    2. **模型的信息量不同。** 缺口那一路模型要猜缺哪类原语；漂移这一路差异由解析器写死
       （`detail`），模型只补后果。两种提示词的硬性要求不同，合成一个组件必然把约束搅浑。

  纪律与缺口条一致：只解释、不产出块、不改诊断；一次点击一次调用；失败不吞。
-->
<template>
  <section v-if="drifts.length" class="da" data-testid="drift-advice">
    <div class="da-head">
      <span class="da-title">{{ ui('driftAdviceTitle') }}</span>
      <span class="da-spacer" />
      <button
        type="button"
        class="da-ghost"
        data-testid="drift-advice-model-settings"
        :disabled="busy"
        @click="settingsOpen = true"
      >{{ ui('modelSettings') }}</button>
      <button
        type="button"
        class="da-primary"
        data-testid="drift-advice-run"
        :disabled="busy || configured === false"
        @click="run"
      >{{ busy ? ui('gapAdviceRunning') : ui('driftAdviceAction') }}</button>
    </div>

    <p v-if="configured === false" class="da-hint" data-testid="drift-advice-need-config">
      {{ ui('gapAdviceNeedConfig') }}
    </p>

    <p class="da-note">{{ ui('driftAdviceNote') }}</p>

    <!-- 确定性那一半先摆出来：差异是解析器说的，模型没说清也不影响它。 -->
    <ul class="da-facts">
      <li v-for="(drift, index) in shownDrifts" :key="index" class="da-fact">
        <span class="da-which">{{ uiFormat('gapAdviceWhich', { n: index + 1 }) }}</span>
        <code class="da-code">{{ drift.text }}</code>
        <span class="da-detail">{{ drift.detail }}</span>
      </li>
    </ul>

    <p v-if="failure" class="da-failure" data-testid="drift-advice-failure" role="alert">
      {{ ui('gapAdviceFailure') }}{{ failureText }}
    </p>

    <template v-if="advice">
      <p v-if="advice.overview" class="da-overview">{{ advice.overview }}</p>
      <ul class="da-list">
        <li v-for="item in advice.explanations" :key="item.index" class="da-item">
          <span class="da-which">{{ uiFormat('gapAdviceWhich', { n: item.index + 1 }) }}</span>
          <span class="da-risk">{{ item.risk }}</span>
        </li>
      </ul>
      <p class="da-usage">{{ usageText }}</p>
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
 * 漂移解释条：把 `explainDrifts` 的一次调用投影到界面。
 *
 * 组件只持有「这次解释的结果」，不持有解析结果，也不向父组件抛任何可写事件——
 * 与缺口条同一条理由：模型在 B 线是解释器，不是转换器。
 */
import { computed, ref, watch } from 'vue';

import { ui, uiFormat } from '@/composables/locale';
import { useModelConfig } from '@/composables/useModelConfig';
import type { ModelConfig } from '@/services/ai-helper/model/config';
import type { ModelPricing } from '@/services/ai-helper/model/pricing';
import { explainDrifts, type DriftAdvice, type DriftCase } from '@/services/ai-helper/reverse';
import type { ExplainFailure, ExplainFailureCode } from '@/services/ai-helper/reverse';
import ModelSettingsDialog from './ModelSettingsDialog.vue';

const props = defineProps<{
  /** 本次解析留下的语义漂移（派生视图的 `driftCases`）。 */
  drifts: readonly DriftCase[];
  /** 来源标签：文件名或「粘贴的代码」，进提示词用。 */
  file: string;
}>();

/** 一次最多摆几处确定性差异：再多也不适合在浮层里读。 */
const MAX_FACTS = 8;

const { config, remembered, pricing, configured, save, clear } = useModelConfig();

const busy = ref(false);
const advice = ref<DriftAdvice | null>(null);
const failure = ref<ExplainFailure | null>(null);
const settingsOpen = ref(false);

const shownDrifts = computed(() => props.drifts.slice(0, MAX_FACTS));

/** 换了一份代码就丢掉上一次解释：它描述的是上一份代码的漂移。 */
watch(
  () => props.drifts,
  () => {
    advice.value = null;
    failure.value = null;
  },
);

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
  return key ? ui(key) : `${current.code}：${current.message}`;
});

const usageText = computed(() => {
  const current = advice.value;
  if (!current) return '';
  if (current.usage.totalTokens <= 0) return ui('modelUsageMissing');
  return uiFormat('modelUsage', { total: current.usage.totalTokens, ms: current.elapsedMs });
});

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

async function run(): Promise<void> {
  const active = config.value;
  if (!active || busy.value || props.drifts.length === 0) return;
  busy.value = true;
  failure.value = null;
  advice.value = null;
  try {
    const outcome = await explainDrifts({ file: props.file, drifts: props.drifts }, { config: active });
    if (outcome.ok) advice.value = outcome.advice;
    else failure.value = outcome.failure;
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.da {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 0;
  border-top: 1px solid var(--color-border);
}
.da-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.da-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-warning, var(--color-text));
}
.da-spacer {
  flex: 1;
}
.da-hint,
.da-note,
.da-usage {
  margin: 0;
  font-size: 11px;
  color: var(--color-text-secondary);
}
.da-primary {
  padding: 2px 10px;
  font-size: 12px;
  color: var(--color-bg-card);
  background: var(--color-primary);
  border: 1px solid var(--color-primary);
  border-radius: var(--radius-sm);
  cursor: pointer;
}
.da-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.da-ghost {
  padding: 2px 8px;
  font-size: 12px;
  color: var(--color-text-secondary);
  background: transparent;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  cursor: pointer;
}
.da-ghost:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.da-facts,
.da-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.da-fact,
.da-item {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
  font-size: 11px;
}
.da-which {
  flex: none;
  color: var(--color-text-secondary);
}
.da-code {
  padding: 1px 4px;
  font-size: 11px;
  color: var(--color-text);
  background: var(--color-bg-elevated);
  border-radius: var(--radius-sm);
}
.da-detail,
.da-risk {
  color: var(--color-text);
}
.da-failure {
  margin: 0;
  padding: 6px 8px;
  font-size: 11px;
  color: var(--color-danger);
  background: var(--color-bg-elevated);
  border-left: 3px solid var(--color-danger);
  border-radius: var(--radius-sm);
}
.da-overview {
  margin: 0;
  font-size: 12px;
  color: var(--color-text);
}
</style>
