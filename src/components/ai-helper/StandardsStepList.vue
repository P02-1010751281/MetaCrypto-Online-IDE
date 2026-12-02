<template>
  <ol class="stw-steps">
    <li v-for="step in steps" :key="step.id" class="stw-step">
      <span class="stw-step-head">
        <span v-if="step.section" class="stw-step-sec">{{ step.section }}</span>
        <span class="stw-step-vis" :class="`stw-vis--${step.visibility}`">{{ visibilityLabel(step.visibility) }}</span>
      </span>
      <span class="stw-step-text">{{ step.text }}</span>
      <span v-if="step.blocks.length" class="stw-blocks">
        <code v-for="block in step.blocks" :key="block" class="stw-block">{{ block }}</code>
      </span>
      <!-- 已降格的块：ID 仍在、旧工作区照旧打开，但工具箱里没有它——不点出替代演示，
           读者会在工具箱里找一个不存在的块。 -->
      <span v-for="note in sunkNotes(step.blocks)" :key="`sunk-${note.block}`" class="stw-step-note">
        {{ uiFormat('stwBlockSunk', { block: note.block, demo: note.demo }) }}
      </span>
      <span v-if="step.note" class="stw-step-note">{{ step.note }}</span>
    </li>
  </ol>
</template>

<script setup lang="ts">
import { uiFormat } from '@/composables/locale';
import { sunkBlockNotes, visibilityLabel } from '@/components/ai-helper/standards-step-labels';
import type { VerdictStep } from '@/services/ai-helper/verdicts';

defineProps<{ steps: readonly VerdictStep[] }>();

function sunkNotes(blocks: readonly string[]) {
  return sunkBlockNotes(blocks);
}
</script>