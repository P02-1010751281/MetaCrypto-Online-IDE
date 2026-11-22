<template>
  <div class="pp-confirm-overlay" @click.self="emit('cancel')">
    <div class="pp-confirm" data-testid="proposal-confirm" role="dialog" aria-modal="true" :aria-label="ui('proposalConfirmTitle')">
      <p class="pp-confirm-title">{{ ui('proposalConfirmTitle') }}</p>
      <p class="pp-confirm-body">{{ ui('proposalConfirmBody') }}</p>
      <ul class="pp-confirm-list">
        <li v-for="item in items" :key="item.index">{{ item.text }}</li>
      </ul>
      <div class="pp-confirm-foot">
        <button type="button" class="pp-ghost" :disabled="busy" @click="emit('cancel')">{{ ui('proposalCancel') }}</button>
        <button type="button" class="pp-primary" data-testid="proposal-confirm-ok" :disabled="busy" @click="emit('confirm')">{{ ui('proposalConfirmOk') }}</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 高危动作的二次确认层（表现层）。
 *
 * 从卡片里拆出来只为两件事：卡片本身逼近 R-FILE-01 的 500 行；这层是**纯展示 + 两个事件**，
 * 判断「哪些动作需要确认」留在卡片（`confirmItems` 由数据层的危险级算出），这里不复制判据。
 *
 * 整层的显示由调用方决定（`v-if`）：`items` 为空时按钮点下去也不该留下一个空弹窗。
 */
import { ui } from '@/composables/locale';

defineProps<{
  /** 被勾选的高危动作：下标 + 一行「将发生什么」。 */
  items: readonly { index: number; text: string }[];
  /** 应用进行中：两个按钮都禁用，避免重复提交。 */
  busy: boolean;
}>();

const emit = defineEmits<{ cancel: []; confirm: [] }>();
</script>

<style scoped>
.pp-confirm-overlay {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: color-mix(in srgb, var(--color-text) 32%, transparent);
}

.pp-confirm {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  max-width: 420px;
  padding: 14px 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-control);
  background: var(--color-bg-elevated);
  box-shadow: var(--shadow-lg);
}

.pp-confirm-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}

.pp-confirm-body {
  margin: 0;
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.pp-confirm-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding-left: 16px;
  font-size: 12px;
  line-height: 1.5;
}

.pp-confirm-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 4px;
}
</style>
