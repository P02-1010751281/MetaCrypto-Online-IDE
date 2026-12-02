<template>
  <!-- 缺块回流（纯前端）：只在本次会话真的检出「现有块表达不了」时出现。
       报告是**证据**不是 ticket——浏览器不知道期望块签名，`expectedBlock` 恒为 null。 -->
  <div v-if="count" class="mbr" data-testid="missing-block-bar">
    <p class="mbr-line">{{ uiFormat('missingBlockCount', { count }) }}</p>
    <button
      class="mbr-export"
      type="button"
      :disabled="exporting"
      data-testid="missing-block-export"
      @click="exportReport"
    >
      {{ exporting ? ui('missingBlockExporting') : ui('missingBlockExport') }}
    </button>
    <p
      v-if="notice"
      class="mbr-note"
      :class="{ 'mbr-note--error': failed }"
      role="status"
      data-testid="missing-block-notice"
    >
      {{ notice }}
    </p>
  </div>
</template>

<script setup lang="ts">
/**
 * 会话内缺块信号的「一句话 + 导出」条。
 *
 * 数据来自 `useMissingBlockSignals`（模块级单例，B 线解析时写入）。导出走纯前端
 * Blob 下载：不联网、不写仓库、不存 key。用户拿到 JSON 后自己交给维护者，维护者
 * 用 `ai-helper-inbox.ts --report <file>` 校验哈希与去重后再补 `expectedBlock` 入库。
 */
import { ref } from 'vue';

import { ui, uiFormat } from '@/composables/locale';
import {
  buildMissingBlockReport,
  reportFileName,
  serializeMissingBlockReport,
  sha256Hex,
} from '@/services/ai-helper/missing-block-signals';

import { missingBlockSignalCount, missingBlockSignals } from './useMissingBlockSignals';
import { modelAdviceNotes } from './useModelAdviceNotes';

const count = missingBlockSignalCount;
const exporting = ref(false);
const notice = ref('');
const failed = ref(false);

async function exportReport(): Promise<void> {
  if (exporting.value || !count.value) return;
  exporting.value = true;
  notice.value = '';
  failed.value = false;
  try {
    const report = await buildMissingBlockReport(missingBlockSignals.value, {
      digest: sha256Hex,
      // 用户点过「让模型解释」才有内容；不带则报告与原来逐字节相同（仍不是 ticket）。
      modelNotes: modelAdviceNotes.value,
    });
    const blob = new Blob([serializeMissingBlockReport(report)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = reportFileName(report.generatedAt);
    anchor.rel = 'noopener';
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    // 立刻 revoke 会让部分浏览器的下载拿不到内容，延后一拍再释放。
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notice.value = uiFormat('missingBlockExported', { count: report.items.length });
  } catch (cause) {
    failed.value = true;
    notice.value = uiFormat('missingBlockExportFailed', {
      message: cause instanceof Error ? cause.message : String(cause),
    });
  } finally {
    exporting.value = false;
  }
}
</script>

<style scoped>
.mbr {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  padding: 8px 10px;
  margin-bottom: 8px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md, 6px);
  background: var(--color-bg-subtle);
}

.mbr-line {
  margin: 0;
  font-size: 12px;
  color: var(--color-text-secondary);
  flex: 1 1 200px;
}

.mbr-export {
  flex: 0 0 auto;
  padding: 3px 10px;
  font-size: 12px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm, 4px);
  background: transparent;
  color: var(--color-text);
  cursor: pointer;
}

.mbr-export:disabled {
  opacity: 0.6;
  cursor: default;
}

.mbr-note {
  flex: 1 1 100%;
  margin: 0;
  font-size: 12px;
  color: var(--color-text-secondary);
}

.mbr-note--error {
  color: var(--color-danger);
}
</style>
