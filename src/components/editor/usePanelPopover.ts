import { computed, onMounted, onUnmounted, ref } from 'vue';

/**
 * 窄屏（≤1200px）面板浮层的锚点与关闭行为。
 *
 * 横条高度随断点变（≤1200px 单行、≤560px 折成两行），写死像素会在折行时压住横条，
 * 所以按侧栏（`.editor-sidebar`）实际底边算，并在窗口尺寸变化时重算。
 *
 * 项目面板与演示面板共用这一份：演示面板曾自己写 `inset: 0 auto 0 0`，结果浮层盖住
 * 横条、遮罩又复用了另一个组件的 scoped 类（取不到样式，实测 0×0，点外部关不掉）。
 */
export function usePanelPopover(options: { isOpen: () => boolean; onClose: () => void }) {
  /** 浮层顶边：横条下沿 + 4px；横条未渲染时退回 47（历史默认值）。 */
  const popoverTop = ref(47);
  /** 遮罩顶边：从横条下沿开始，横条里的活动条必须仍可点。 */
  const backdropTop = computed(() => popoverTop.value - 4);

  function sync(): void {
    const bar = document.querySelector('.editor-sidebar');
    popoverTop.value = bar ? Math.round(bar.getBoundingClientRect().bottom + 4) : 47;
  }
  function onWindowResize(): void {
    if (options.isOpen()) sync();
  }
  // 只用得到 key，写成结构类型：KeyboardEvent 没进仓库 eslint 的 globals 白名单。
  function onKeydown(event: { key: string }): void {
    if (options.isOpen() && event.key === 'Escape') options.onClose();
  }

  onMounted(() => {
    sync();
    window.addEventListener('resize', onWindowResize);
    window.addEventListener('keydown', onKeydown);
  });
  onUnmounted(() => {
    window.removeEventListener('resize', onWindowResize);
    window.removeEventListener('keydown', onKeydown);
  });

  return { popoverTop, backdropTop };
}