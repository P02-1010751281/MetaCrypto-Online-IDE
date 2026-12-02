<!--
  B 线的两条模型解释条（缺块 + 语义漂移）的挂载点。

  为什么再抽一层：`CodeToWorkspaceDialog.vue` 已贴着 500 行上限，两条 bar 各自带 file
  prop 与 fallback 表达式，直接写在对话框里会把它顶破。抽成一层后对话框里只有一行，
  并且「两类解释总是成对出现、参数口径一致」变成结构事实，不再靠两处手抄。

  两者仍然分开渲染：缺块是「没搭出来」，漂移是「搭出来了但可能算得不一样」——
  混成一条会让用户以为漂移也是没转换（见 `GapAdviceBar.vue` / `DriftAdviceBar.vue` 文件头）。
-->
<template>
  <GapAdviceBar :signals="gaps" :file="sourceLabel" />
  <DriftAdviceBar :drifts="drifts" :file="sourceLabel" />
</template>

<script setup lang="ts">
import { computed } from 'vue';

import { ui } from '@/composables/locale';
import type { MissingBlockSignal } from '@/services/ai-helper/missing-block-signals';
import type { DriftCase } from '@/services/ai-helper/reverse';

import DriftAdviceBar from './DriftAdviceBar.vue';
import GapAdviceBar from './GapAdviceBar.vue';

const props = defineProps<{
  /** 本次解析的缺块信号（`collectMissingBlockSignals` 的产出）。 */
  gaps: readonly MissingBlockSignal[];
  /** 本次解析的语义漂移（派生视图的 `driftCases`）。 */
  drifts: readonly DriftCase[];
  /** 文件名；空串表示粘贴的代码。 */
  fileName: string;
}>();

/** 来源标签只有一处口径：两个组件的提示词都用它，不该各写一遍 fallback。 */
const sourceLabel = computed(() => props.fileName.trim() || ui('missingBlockSourcePasted'));
</script>
