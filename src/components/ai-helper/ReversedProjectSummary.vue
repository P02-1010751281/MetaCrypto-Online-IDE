<template>
  <!-- 项目口径的读数：逐源文件一行（块 / 函数 / 诊断），加上项目级问题与入口标记。
       只做展示与计数——哪个文件当入口由 `reversedProjectEntryName` 定，**不在这里重算**，
       否则面板说一套、落库写另一套。 -->
  <section class="c2w-project">
    <p class="c2w-project-summary">
      {{ uiFormat('codeToWorkspaceProjectSummary', {
        files: rows.length,
        blocks: totals.blocks,
        functions: totals.functions,
        diagnostics: totals.diagnostics,
      }) }}
    </p>
    <table class="c2w-project-table">
      <thead>
        <tr>
          <th scope="col">{{ ui('codeToWorkspaceProjectFileColumn') }}</th>
          <th scope="col">{{ ui('codeToWorkspaceProjectBlocksColumn') }}</th>
          <th scope="col">{{ ui('codeToWorkspaceProjectFunctionsColumn') }}</th>
          <th scope="col">{{ ui('codeToWorkspaceProjectDiagnosticsColumn') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.name" :class="{ 'c2w-project-row--error': row.error }">
          <td class="c2w-project-name" :title="row.name">
            {{ row.name }}
            <span v-if="row.entry" class="c2w-project-entry">{{ ui('codeToWorkspaceProjectEntry') }}</span>
          </td>
          <td>{{ row.blocks }}</td>
          <td>{{ row.functions }}</td>
          <td>{{ row.error ? '—' : row.diagnostics }}</td>
        </tr>
      </tbody>
    </table>
    <p v-if="project.problems.length" class="c2w-project-problems" role="alert">
      {{ uiFormat('codeToWorkspaceProjectProblems', {
        count: project.problems.length,
        problems: project.problems.join('；'),
      }) }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';

import { ui, uiFormat } from '@/composables/locale';
import { countStateBlocks } from '@/services/ai-helper/reverse';
import { reversedProjectEntryName } from '@/services/ai-helper/reverse/c/project-record';
import type { CProjectResult } from '@/services/ai-helper/reverse/c/workspace';

const props = defineProps<{ project: CProjectResult }>();

const rows = computed(() => {
  const entryName = reversedProjectEntryName(props.project);
  return props.project.files.map((file) => ({
    name: file.name,
    entry: file.name === entryName,
    blocks: countStateBlocks(file.state),
    functions: file.functions,
    diagnostics: file.state.diagnostics.length,
    error: file.error,
  }));
});

const totals = computed(() => rows.value.reduce(
  (sum, row) => ({
    blocks: sum.blocks + row.blocks,
    functions: sum.functions + row.functions,
    diagnostics: sum.diagnostics + row.diagnostics,
  }),
  { blocks: 0, functions: 0, diagnostics: 0 },
));
</script>

<style scoped>
.c2w-project {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
/* 面板的 `.c2w-summary` / `.c2w-hint` 是对话面板的 scoped 样式，照不到子组件里的元素；
   这里不再复用那两个类名，免得「样式为什么没生效」又要查一遍。 */
.c2w-project-summary {
  margin: 0;
  font-weight: 600;
  line-height: 1.5;
}
.c2w-project-problems {
  margin: 0;
  color: #f56c6c;
  line-height: 1.5;
}
.c2w-project-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
.c2w-project-table th,
.c2w-project-table td {
  padding: 4px 6px;
  border-bottom: 1px solid var(--color-border, #d0d3d9);
  text-align: right;
  white-space: nowrap;
}
.c2w-project-table th:first-child,
.c2w-project-table td:first-child {
  text-align: left;
}
.c2w-project-table th {
  color: var(--color-text-secondary);
  font-weight: 500;
}
.c2w-project-name {
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.c2w-project-row--error td {
  color: #f56c6c;
}
.c2w-project-entry {
  margin-left: 6px;
  padding: 0 4px;
  border: 1px solid var(--color-border, #d0d3d9);
  border-radius: 4px;
  color: var(--color-text-secondary);
  font-size: 11px;
}
</style>
