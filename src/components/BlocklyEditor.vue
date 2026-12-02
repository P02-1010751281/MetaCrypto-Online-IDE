<template>
  <div ref="blocklyDiv" class="blockly-workspace"></div>
</template>

<script setup lang="ts">
import { ref, shallowRef, onMounted, onUnmounted, watch } from 'vue';
import * as Blockly from 'blockly/core';
import { Workspace } from '@/utils/workspace';
import { closeAllSboxPopups } from '@/blocks/sbox/sbox';

const emit = defineEmits<{
  (_e: 'change'): void;
}>();
const props = defineProps<{ readOnly?: boolean }>();

const blocklyDiv = ref<HTMLElement | null>(null);

const workspaceRef = shallowRef<Blockly.WorkspaceSvg | null>(null);
const isReadyRef = ref(false);

const workspaceApi = Workspace();

let cleanupResizeListener: (() => void) | null = null;
let cleanupContainerObserver: (() => void) | null = null;

onMounted(() => {
  if (!blocklyDiv.value) {
    console.error('容器元素不存在');
    return;
  }

  const result = workspaceApi.initWorkspace(blocklyDiv.value);
  if (result) {
    workspaceRef.value = result;
    isReadyRef.value = workspaceApi.getIsReady();
    if (props.readOnly) result.setIsReadOnly(true);
  }

  // Ensure workspace SVG is properly sized after mount so zoom/trashcan controls
  // are positioned within the visible viewport.
  workspaceApi.resizeWorkspace();

  cleanupResizeListener = workspaceApi.setupResizeListener();

  // 容器自身变化不会触发 window resize：窄屏侧栏开合、项目列表异步加载后把顶部横条
  // 撑高，画布都会停在旧尺寸（实测容器 204.5px 而 SVG 仍为 236px，多出的部分被裁掉）。
  // 盯容器、尺寸真的变了才重绘；比较宽高可避免与 svgResize 自身形成回环。
  const ResizeObs = window.ResizeObserver;
  if (ResizeObs) {
    let lastW = 0;
    let lastH = 0;
    const observer = new ResizeObs((entries) => {
      const box = entries[0]?.contentRect;
      if (!box) return;
      if (Math.abs(box.width - lastW) < 1 && Math.abs(box.height - lastH) < 1) return;
      lastW = box.width;
      lastH = box.height;
      workspaceApi.resizeWorkspace();
    });
    observer.observe(blocklyDiv.value);
    cleanupContainerObserver = () => observer.disconnect();
  }

  if (workspaceRef.value) {
    const changeListener = (event: Blockly.Events.Abstract) => {
      if (event.type !== Blockly.Events.UI) {
        emit('change');
      }
    };
    workspaceRef.value.addChangeListener(changeListener);
  }
});

watch(
  () => props.readOnly,
  (readOnly) => workspaceRef.value?.setIsReadOnly(Boolean(readOnly)),
  { flush: 'sync' },
);

onUnmounted(() => {
  if (cleanupResizeListener) {
    cleanupResizeListener();
    cleanupResizeListener = null;
  }
  if (cleanupContainerObserver) {
    cleanupContainerObserver();
    cleanupContainerObserver = null;
  }

  closeAllSboxPopups();
  workspaceApi.disposeWorkspace();
  workspaceRef.value = null;
  isReadyRef.value = false;
});

const clearWorkspace = () => {
  workspaceApi.clearWorkspace();
};

const zoomInWorkspace = () => {
  workspaceApi.zoomInWorkspace();
};

const zoomOutWorkspace = () => {
  workspaceApi.zoomOutWorkspace();
};

const resetZoomWorkspace = () => {
  workspaceApi.resetZoomWorkspace();
};

const resizeWorkspace = () => {
  workspaceApi.resizeWorkspace();
};

const updateToolbox = () => {
  workspaceApi.updateToolbox();
};

const refreshBlocks = () => {
  workspaceApi.refreshBlocks();
};

const exportWorkspace = (format: 'json' | 'xml'): string => {
  return workspaceApi.exportWorkspace(format);
};

const handleFileUpload = (file: File): Promise<boolean> => {
  return workspaceApi.handleFileUpload(file);
};

const downloadWorkspace = (filename?: string) =>
  workspaceApi.downloadWorkspace(filename);

const loadWorkspace = (
  workspaceText: string,
  type: 'xml' | 'json',
): boolean => {
  return workspaceApi.loadWorkspace(workspaceText, type);
};

const setTheme = (isDark: boolean): void => {
  workspaceApi.setTheme(isDark);
};

defineExpose({
  workspaceRef,
  isReadyRef,
  exportWorkspace,
  clearWorkspace,
  zoomInWorkspace,
  zoomOutWorkspace,
  resetZoomWorkspace,
  resizeWorkspace,
  updateToolbox,
  handleFileUpload,
  downloadWorkspace,
  loadWorkspace,
  setTheme,
  refreshBlocks,
});
</script>

<style scoped>
.blockly-workspace {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

/* 工具箱两个分区标题（`applyToolboxSections` 注入）：上区算法积木、下区函数与过程。
   标题只做视觉分组，`aria-hidden`，不参与键盘焦点。 */
:deep(.cc-toolbox-section) {
  margin-top: 6px;
  padding: 10px 8px 4px;
  border-top: 1px solid var(--color-border);
  color: var(--color-text-tertiary);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  user-select: none;
}

:deep(.cc-toolbox-section--first) {
  margin-top: 0;
  padding-top: 6px;
  border-top: none;
}

:deep(.blocklyMainBackground) {
  stroke: none !important;
}

:deep(.blocklyFlyoutBackground) {
  fill: var(--color-bg-hover) !important;
  fill-opacity: 0.97 !important;
}

:deep(.blocklyFlyout) {
  z-index: 30 !important;
}

:deep(.blocklyWidgetDiv) {
  z-index: 100 !important;
}

:deep(.blocklyDropDownDiv) {
  z-index: 110 !important;
}

:deep(.blocklyTooltipDiv) {
  z-index: 120 !important;
}

:deep(.blocklyScrollbarHandle) {
  fill: var(--color-border-hover) !important;
  rx: 4 !important;
  ry: 4 !important;
}

:deep(.blocklyScrollbarBackground) {
  fill: transparent !important;
}

:deep(.blocklyZoom > image) {
  opacity: 0.6;
}

:deep(.blocklyZoom > image:hover) {
  opacity: 1;
}

@media (max-width: 1200px) {
  .blockly-workspace {
    width: 100% !important;
  }
}
</style>
