<template>
  <section class="pg" data-testid="proposal-generate-bar">
    <div class="pg-head">
      <span class="pg-title">{{ ui('proposalGenerateTitle') }}</span>
      <span v-if="calls > 0" class="pg-calls" data-testid="proposal-generate-calls">{{ uiFormat('proposalGenerateCalls', { count: calls }) }}</span>
    </div>

    <label class="pg-label" for="proposal-generate-question">{{ ui('proposalGenerateQuestion') }}</label>
    <textarea
      id="proposal-generate-question"
      v-model="question"
      class="pg-input"
      data-testid="proposal-generate-question"
      rows="2"
      :placeholder="ui('proposalGeneratePlaceholder')"
      :disabled="busy || disabled"
    />

    <div class="pg-row">
      <span v-if="busy" class="pg-hint">{{ ui('modelRunning') }}</span>
      <span v-else-if="usageText" class="pg-hint" data-testid="proposal-generate-usage">{{ usageText }}</span>
      <span class="pg-spacer" />
      <button
        type="button"
        class="pg-ghost"
        data-testid="proposal-model-settings"
        :disabled="busy"
        @click="settingsOpen = true"
      >
        {{ ui('modelSettings') }}
      </button>
      <button
        type="button"
        class="pg-primary"
        data-testid="proposal-generate"
        :disabled="busy || disabled || !question.trim()"
        @click="generate"
      >
        {{ ui('proposalGenerateAction') }}
      </button>
    </div>

    <p v-if="!configured" class="pg-hint" data-testid="proposal-model-hint">{{ ui('modelConfigureHint') }}</p>

    <div v-if="failure" class="pg-failure" data-testid="proposal-generate-failure" role="alert">
      <p class="pg-failure-title">{{ failureTitle }}</p>
      <p v-if="failure.code === 'not-configured'" class="pg-failure-detail">
        {{ ui('modelConfigureHint') }}
        <button type="button" class="pg-link" data-testid="proposal-failure-settings" @click="settingsOpen = true">
          {{ ui('modelSettings') }}
        </button>
      </p>
      <p v-else-if="failure.message" class="pg-failure-detail">{{ failure.message }}</p>
      <ul v-if="failure.problems.length" class="pg-failure-list">
        <li v-for="(item, index) in failure.problems" :key="index">{{ formatProposalProblem(item) }}</li>
      </ul>
    </div>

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
 * 「让模型生成提案」的输入条（表现层）。
 *
 * 生成内核在 `services/ai-helper/copilot/generate`：这里只做三件事——收需求、调一次生成、
 * 把失败原因与调用计数如实显示。成功时把提案交回卡片，走与「导入 JSON」**同一条**装配路径
 * （卡片只认 `ActionProposal`，不分辨它来自文件还是模型）。
 *
 * 失败不吞：调用错误（未配置 / 超时 / 鉴权 / 额度 / 网络）、格式错误、校验不过各自有文案；
 * 校验失败把逐条问题原样列出，不合并成一句「生成失败」。
 */
import { computed, ref } from 'vue';
import type * as Blockly from 'blockly/core';

import { ui, uiFormat } from '@/composables/locale';
import {
  CONTRACT_CATALOG,
  formatProposalProblem,
  type ActionProposal,
  type ProposalScope,
  type ProposalSummary,
} from '@/services/ai-helper/action';
import { describeWorkspace } from '@/services/ai-helper/copilot/canvas';
import {
  generateProposal,
  modelCallCount,
  type GenerateFailure,
  type GenerateFailureCode,
} from '@/services/ai-helper/copilot/generate';
import { useModelConfig } from '@/composables/useModelConfig';
import type { ModelConfig } from '@/services/ai-helper/model/config';
import type { ModelPricing } from '@/services/ai-helper/model/pricing';
import type { TokenUsage } from '@/services/ai-helper/model/provider';
import ModelSettingsDialog from './ModelSettingsDialog.vue';

/** 生成成功时交回卡片的全部内容（用量与耗时只用于显示，不进审计）。 */
export interface GeneratedPayload {
  readonly proposal: ActionProposal;
  readonly summary: ProposalSummary;
  readonly usage: TokenUsage;
  readonly elapsedMs: number;
}

const props = defineProps<{
  scope: ProposalScope | null;
  workspace: Blockly.WorkspaceSvg | null;
  /** 应用进行中或已应用：生成与导入都不可再开。 */
  disabled?: boolean;
}>();

const emit = defineEmits<{
  generated: [payload: GeneratedPayload];
  failed: [failure: GenerateFailure];
}>();

/** 失败码 → 文案键。键都在语言包里（复用模型设置那批，加两条提案专属）。 */
const FAILURE_KEYS: Record<GenerateFailureCode, string> = {
  'not-configured': 'modelErrorNotConfigured',
  timeout: 'modelErrorTimeout',
  unauthorized: 'modelErrorUnauthorized',
  forbidden: 'modelErrorForbidden',
  'rate-limited': 'modelErrorRateLimited',
  'http-error': 'modelErrorFormat',
  network: 'modelErrorNetwork',
  format: 'modelErrorFormat',
  empty: 'modelErrorEmpty',
  invalid: 'proposalGenerateInvalid',
  'canvas-too-large': 'proposalGenerateTooLarge',
};

// 与 D 线共用同一份配置（进程内单例）：在任一处保存，另一处立刻可见。
const { config, remembered, pricing, configured, save, clear } = useModelConfig();

const question = ref('');
const busy = ref(false);
const calls = ref(0);
const usageText = ref('');
const failure = ref<GenerateFailure | null>(null);
const settingsOpen = ref(false);

const failureTitle = computed(() => (failure.value ? ui(FAILURE_KEYS[failure.value.code]) : ''));

/**
 * 保存 / 清除：对话框已用同一套 `checkConfig`、`checkPricing` 校验过，
 * 这里只负责落存储并关窗（落盘口径全在 `useModelConfig`）。
 */
function onSaveConfig(payload: { config: ModelConfig; remember: boolean; pricing: ModelPricing | null }): void {
  save(payload.config, payload.remember, payload.pricing);
  settingsOpen.value = false;
  // 一旦配置可用，上次那条「未配置」的失败原因就已过期，不该继续停在面板上。
  if (failure.value?.code === 'not-configured') failure.value = null;
}

function onClearConfig(): void {
  clear();
  settingsOpen.value = false;
  if (failure.value?.code === 'not-configured') failure.value = null;
}

function fail(value: GenerateFailure): void {
  failure.value = value;
  emit('failed', value);
}

async function generate(): Promise<void> {
  const scope = props.scope;
  const workspace = props.workspace;
  if (!scope || !workspace || busy.value || props.disabled) return;

  const active = config.value;
  if (!active) {
    fail({ code: 'not-configured', message: '', problems: [] });
    settingsOpen.value = true;
    return;
  }

  busy.value = true;
  failure.value = null;
  usageText.value = '';
  try {
    const outcome = await generateProposal(
      { question: question.value, scope, canvas: describeWorkspace(workspace) },
      { config: active, catalog: CONTRACT_CATALOG },
    );
    // 计数只读一次：这是「一次请求一次提案」在界面上的可核对值。
    calls.value = modelCallCount();
    if (!outcome.ok) {
      fail(outcome.failure);
      return;
    }
    usageText.value =
      outcome.usage.totalTokens > 0
        ? uiFormat('modelUsage', { total: outcome.usage.totalTokens, ms: outcome.elapsedMs })
        : ui('modelUsageMissing');
    emit('generated', {
      proposal: outcome.proposal,
      summary: outcome.summary,
      usage: outcome.usage,
      elapsedMs: outcome.elapsedMs,
    });
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.pg {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px var(--panel-pad-x);
  border-bottom: 1px solid var(--color-border);
  background: var(--color-bg-subtle);
}

.pg-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.pg-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text);
}

.pg-calls,
.pg-label,
.pg-hint {
  font-size: 11px;
  color: var(--color-text-secondary);
}

.pg-label {
  color: var(--color-text-light);
}

.pg-input {
  width: 100%;
  box-sizing: border-box;
  resize: vertical;
  padding: 6px 8px;
  font-family: inherit;
  font-size: 12px;
  color: var(--color-text);
  background: var(--color-bg-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
}

.pg-input:focus {
  outline: none;
  border-color: var(--color-primary);
}

.pg-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.pg-spacer {
  flex: 1;
}

.pg-primary {
  padding: 4px 12px;
  font-size: 12px;
  color: var(--color-bg-card);
  background: var(--color-primary);
  border: 1px solid var(--color-primary);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.pg-ghost {
  padding: 4px 10px;
  font-size: 12px;
  color: var(--color-text-secondary);
  background: none;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.pg-ghost:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 「模型设置」在失败提示里是可点链接：提示与入口在同一处，用户不用去别处找。 */
.pg-link {
  padding: 0;
  font: inherit;
  color: var(--color-primary);
  background: none;
  border: none;
  text-decoration: underline;
  cursor: pointer;
}

.pg-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.pg-failure {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px 8px;
  border-left: 3px solid var(--color-danger);
  background: var(--color-bg-elevated);
  border-radius: var(--radius-sm);
}

.pg-failure-title {
  font-size: 12px;
  color: var(--color-danger);
}

.pg-failure-detail {
  font-size: 11px;
  color: var(--color-text-secondary);
  word-break: break-word;
}

.pg-failure-list {
  margin: 0;
  padding-left: 16px;
  font-family: var(--font-family-mono);
  font-size: 11px;
  color: var(--color-text-secondary);
}
</style>
