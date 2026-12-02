<template>
  <!-- 窄屏浮层：点卡片外部关闭；卡片在遮罩上层，点卡片本身不会冒到遮罩。 -->
  <div
    v-if="overlay"
    class="panel-backdrop"
    :style="{ top: `${backdropTop}px` }"
    @click.self="emit('close')"
  ></div>
  <section
    class="demo-panel panel-shell"
    :class="{ 'demo-panel--popover': overlay }"
    :style="overlay ? { top: `${popoverTop}px` } : undefined"
  >
    <div class="section-head">
      <span class="section-title">{{ ui('demosPanelTitle') }}</span>
      <div class="section-actions">
        <button class="ghost-btn" :title="ui('closePanel')" :aria-label="ui('closePanel')" @click="emit('close')">×</button>
      </div>
    </div>
    <div class="panel-body">
      <p class="demo-intro">{{ ui('demosPanelIntro') }}</p>
    <input v-model="query" class="side-search" :placeholder="ui('demosSearchPlaceholder')" />
    <p v-if="loadFailed" class="section-hint demo-error">{{ ui('demosLoadFailed') }}</p>
    <p v-if="groups.length === 0" class="section-hint">{{ ui('demosEmpty') }}</p>
    <!-- 只有一个滚动容器：分组各自滚动时，两段的滚动位置与标题归属会互相错位。 -->
    <div v-else class="demo-groups">
      <section v-for="group in groups" :key="group.key" class="demo-group">
        <h3 class="demo-group-title">{{ ui(group.label) }}</h3>
        <ul class="demo-list">
          <li
            v-for="entry in group.entries"
            :key="entry.id"
            class="panel-row demo-row"
            :title="entry.id"
          >
            <span class="row-label">{{ entry.name }}</span>
            <button
              class="row-text-btn"
              :disabled="busyId === entry.id"
              @click="openCopy(entry)"
            >
              {{ ui('demosOpenCopy') }}
            </button>
          </li>
          </ul>
        </section>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * Demo 面板：列出仓库登记的演示工作区，点一下复制成当前项目的可编辑文件。
 *
 * 它刻意不放进积木工具箱：演示是「整体工作区」，工具箱给的是「单块积木」与
 * 「函数/模板」，两类对象混排会让人以为演示也能拖进画布。
 */
import { computed, ref } from 'vue';
import { ui } from '@/composables/locale';
import { DEMO_ENTRIES, type DemoEntry, type DemoGroup } from '@/services/demos/catalog';
import { usePanelPopover } from './usePanelPopover';

const props = withDefaults(
  defineProps<{
    overlay?: boolean;
  }>(),
  { overlay: false },
);

const emit = defineEmits<{
  (event: 'close'): void;
  (event: 'open-copy', payload: { name: string; json: string }): void;
}>();

// 窄屏浮层的锚点与 Esc 关闭与项目面板共用一份：本面板曾自己写 `inset: 0 auto 0 0`，
// 结果浮层从视口顶端开始、盖住横条，遮罩又复用了项目面板的 scoped 类（0×0，点外部关不掉）。
const { popoverTop, backdropTop } = usePanelPopover({
  isOpen: () => Boolean(props.overlay),
  onClose: () => emit('close'),
});

/** 读取中的演示 id：同一时刻只锁一行，避免重复点击重复读文件。 */
const busyId = ref<string | null>(null);
const query = ref('');
const loadFailed = ref(false);

const GROUP_META: Record<DemoGroup, { key: DemoGroup; label: string }> = {
  atomic: { key: 'atomic', label: 'demosGroupAtomic' },
  procedure: { key: 'procedure', label: 'demosGroupProcedure' },
};

const filteredEntries = computed<DemoEntry[]>(() => {
  const keyword = query.value.trim().toLowerCase();
  if (!keyword) return [...DEMO_ENTRIES];
  return DEMO_ENTRIES.filter(
    (entry) => entry.name.toLowerCase().includes(keyword) || entry.id.toLowerCase().includes(keyword),
  );
});

const groups = computed(() =>
  (['atomic', 'procedure'] as const)
    .map((group) => ({
      ...GROUP_META[group],
      entries: filteredEntries.value.filter((entry) => entry.group === group),
    }))
    .filter((group) => group.entries.length > 0),
);

async function openCopy(entry: DemoEntry): Promise<void> {
  if (busyId.value) return;
  busyId.value = entry.id;
  loadFailed.value = false;
  try {
    const json = await entry.load();
    emit('open-copy', { name: entry.name, json });
  } catch (error) {
    // 读取失败就地提示，不发出半截 payload：上层不会拿到空工作区去覆盖文件。
    console.error('演示工作区读取失败:', entry.id, error);
    loadFailed.value = true;
  } finally {
    busyId.value = null;
  }
}
</script>

<style scoped>
/* 尺寸全部走 variables.css 的骨架 token（--panel-pad-x / --row-h / --radius-control / --control-h），
   检索框、行内文字与文字按钮复用全局 panel-chrome.css，与文件/项目面板同一套观感。 */
.demo-panel {
  display: flex;
  flex-direction: column;
  /* 头部与正文之间不加 gap：唯一来源是 .panel-body 的 padding-top（全局 panel-chrome.css）。 */
  min-height: 0;
  padding: 0;
  overflow: hidden;
}

/* 窄屏（≤1200px）浮层：与项目面板同一套锚点（usePanelPopover），top 由行内样式给。
   左右/底边仍贴边，保持「抽屉」观感；只把顶边收到横条下沿，横条的活动条保持可点。 */
.demo-panel--popover {
  position: fixed;
  inset: 0 auto 0 0;
  width: min(320px, 86vw);
  background: var(--color-bg-elevated);
  box-shadow: var(--shadow-popover, 0 8px 24px rgba(0, 0, 0, 0.18));
  /* 必须高于全局遮罩（.panel-backdrop 的 400）：低一层时遮罩盖住整个浮层，
     点「打开副本」会先撞到遮罩上，表现为点一下面板就关掉。 */
  z-index: 401;
}

.demo-intro {
  flex: none;
  margin: 0;
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 1.5;
}

/* 唯一滚动区：分组与行都随内容增长，滚动条只出现在这一层。 */
.demo-groups {
  /* 与上方检索框的 8px 由 .panel-body 的 gap 给，这里不再叠一层。 */
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: var(--spacing-md);
  min-height: 0;
  overflow-y: auto;
}

.demo-group {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xs);
}

.demo-group-title {
  margin: 0;
  color: var(--color-text-tertiary);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.demo-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.demo-row {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  height: var(--row-h);
  padding: 0 8px;
  border-radius: var(--radius-control);
  /* 行底色由 --row-bg 承载（全局 .panel-row 给变量与 :hover），否则悬浮态不生效。 */
  background: var(--row-bg, transparent);
}

.demo-error {
  color: var(--color-danger);
}
</style>
