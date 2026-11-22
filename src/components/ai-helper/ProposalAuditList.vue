<template>
  <section class="pa" data-testid="proposal-audit">
    <div class="pa-head">
      <span class="pa-title">{{ ui('proposalAuditTitle') }}</span>
      <span class="pa-spacer" />
      <button
        type="button"
        class="pa-refresh"
        data-testid="proposal-audit-refresh"
        :disabled="loading"
        @click="reload"
      >
        {{ ui('proposalAuditRefresh') }}
      </button>
    </div>

    <p v-if="error" class="pa-note pa-note--error" role="alert">{{ ui('proposalAuditLoadFailed') }}</p>
    <p v-else-if="!records.length" class="pa-note">{{ ui('proposalAuditEmpty') }}</p>
    <ul v-else class="pa-list">
      <li v-for="record in records" :key="record.at" class="pa-item" data-testid="proposal-audit-item">
        <span class="pa-outcome" :class="`pa-outcome--${record.outcome}`">{{ outcomeLabel(record.outcome) }}</span>
        <span class="pa-meta">{{ uiFormat('proposalAuditLine', { at: shortTime(record.at), actions: record.actions.length }) }}</span>
        <code class="pa-digest" :title="record.proposalDigest">{{ record.proposalDigest.slice(0, 12) }}…</code>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
/**
 * 审计记录列表（只读）。记录由 `action/audit.ts` 构造、IndexedDB 适配器存取，这里只显示
 * 「什么时候、什么结果、几条动作、哪份提案」——提案正文不在记录里，所以这里也拿不到。
 *
 * 列表按时间倒序截断（最近 20 条）：审计是回查最近发生了什么，不是全量导出；
 * 全量导出要另做，不把它塞进侧栏。
 */
import { onMounted, ref, watch } from 'vue';

import { ui, uiFormat } from '@/composables/locale';
import type { AuditDbPort, AuditOutcome, AuditRecord } from '@/services/ai-helper/action';

const props = defineProps<{
  port: AuditDbPort;
  /** 应用成功后由卡片 +1，触发重新读取（写入是异步的，不刷新就看不到新记录）。 */
  version?: number;
}>();

const LIST_LIMIT = 20;

const records = ref<readonly AuditRecord[]>([]);
const loading = ref(false);
const error = ref(false);

const OUTCOME_KEYS: Record<AuditOutcome, string> = {
  applied: 'proposalAuditApplied',
  refused: 'proposalAuditRefused',
  aborted: 'proposalAuditAborted',
};

function outcomeLabel(outcome: AuditOutcome): string {
  return ui(OUTCOME_KEYS[outcome]);
}

/** ISO 时间只留时分秒：列表里日期重复度高，完整时间放 `title` 里。 */
function shortTime(at: string): string {
  const match = /T(\d{2}:\d{2}:\d{2})/.exec(at);
  return match ? match[1] : at;
}

async function reload(): Promise<void> {
  loading.value = true;
  error.value = false;
  try {
    const list = await props.port.list();
    records.value = [...list].sort((left, right) => (left.at < right.at ? 1 : -1)).slice(0, LIST_LIMIT);
  } catch (err) {
    // 读失败是可见状态（列表区给一句话），不静默当成「没有记录」。
    console.error('提案审计读取失败', err);
    error.value = true;
    records.value = [];
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void reload();
});

watch(
  () => props.version,
  () => {
    void reload();
  },
);
</script>

<style scoped>
.pa {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px var(--panel-pad-x) 14px;
  border-top: 1px solid var(--color-border);
}

.pa-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.pa-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text);
}

.pa-spacer {
  flex: 1;
}

.pa-refresh {
  padding: 2px 8px;
  font-size: 11px;
  color: var(--color-text-secondary);
  background: transparent;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.pa-refresh:hover:not(:disabled) {
  color: var(--color-text);
  border-color: var(--color-border-hover);
}

.pa-note {
  margin: 0;
  font-size: 11px;
  color: var(--color-text-light);
}

.pa-note--error {
  color: var(--color-danger);
}

.pa-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.pa-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: var(--color-text-secondary);
}

.pa-outcome {
  flex: 0 0 auto;
  padding: 0 6px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border);
}

.pa-outcome--applied {
  color: var(--color-success);
  border-color: var(--color-success);
}

.pa-outcome--refused {
  color: var(--color-warning);
  border-color: var(--color-warning);
}

.pa-outcome--aborted {
  color: var(--color-danger);
  border-color: var(--color-danger);
}

.pa-meta {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pa-digest {
  flex: 0 0 auto;
  font-family: var(--font-family-mono);
  font-size: 10px;
  color: var(--color-text-light);
}
</style>
