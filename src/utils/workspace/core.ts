import * as Blockly from 'blockly/core';

import {
  createToolboxConfig,
  getFunctionGroupStartIndex,
} from '@/utils/toolbox-config';
import { WORKSPACE_OPTIONS } from '@/constants/workspace-config';

import { createBlocklyTheme, type ThemeOptions } from './theme';
import { registerSboxCategoryCallbacks } from '@/blocks/sbox/category';
import { registerProcedureCallbacks } from '@/blocks/procedure/category';
import { toolboxTemplates } from '@/blocks/procedure/toolbox-state';

export interface WorkspaceState {
  workspace: Blockly.WorkspaceSvg | null;
  isReady: boolean;
}

/** 工具箱分区标题的类名；样式在 `BlocklyEditor.vue` 的 `:deep()` 里。 */
export const TOOLBOX_SECTION_CLASS = 'cc-toolbox-section';
/** 首个分区标题（Block）不带分隔线。 */
export const TOOLBOX_SECTION_FIRST_CLASS = 'cc-toolbox-section--first';

export interface ToolboxSectionLabels {
  /** 上区标题：算法积木。 */
  block: string;
  /** 下区标题：函数与过程。 */
  functions: string;
}

/**
 * 给工具箱加两个分区标题：上区 Block（算法积木），下区 Function / Procedure（函数与过程）。
 *
 * 为什么用 DOM 注入：Blockly 12 的 categoryToolbox 只有类目，没有分区标题项，
 * 而 `kind: 'label'` 只在简单 flyout 里有效。这里只插两个装饰性标题，不改类目内容、
 * 顺序与键盘可达性（标题 `aria-hidden`）。
 *
 * 用注入容器里的类目节点顺序定位（类目按配置顺序渲染，与 `getFunctionGroupStartIndex()`
 * 的下标一一对应）。不依赖 `ToolboxCategory.getDiv()`：实测 Blockly 12 的类别项在
 * 工具箱里取到 null div，而 DOM 节点已经存在。类目可能晚于 inject 渲染，因此由调用方重试；
 * 重复调用先清旧标题再插，保证幂等。
 */
export function applyToolboxSections(
  container: HTMLElement,
  startIndex: number,
  labels: ToolboxSectionLabels,
): boolean {
  const categories = container.querySelectorAll<HTMLElement>('.blocklyToolboxCategory');
  const first = categories[0];
  const sectionStart = categories[startIndex];
  if (!first || !sectionStart || startIndex <= 0) return false;

  container.querySelectorAll(`.${TOOLBOX_SECTION_CLASS}`).forEach((node) => node.remove());

  const makeHeader = (text: string, first: boolean): HTMLElement => {
    const header = container.ownerDocument.createElement('div');
    header.className = first
      ? `${TOOLBOX_SECTION_CLASS} ${TOOLBOX_SECTION_FIRST_CLASS}`
      : TOOLBOX_SECTION_CLASS;
    header.setAttribute('aria-hidden', 'true');
    header.textContent = text;
    return header;
  };

  // 插在 treeitem 之前而不是行 div 之前：`.blocklyToolboxCategory` 是 role=treeitem 里的行，
  // 直接插到行前面会落进 treeitem 内部，重渲染时先被丢掉，且破坏 tree 的角色结构。
  const anchorOf = (row: HTMLElement): HTMLElement => row.closest('[role="treeitem"]') ?? row;
  const firstAnchor = anchorOf(first);
  const sectionAnchor = anchorOf(sectionStart);
  firstAnchor.parentNode?.insertBefore(makeHeader(labels.block, true), firstAnchor);
  sectionAnchor.parentNode?.insertBefore(makeHeader(labels.functions, false), sectionAnchor);
  return true;
}

/** 标题文案：每次重插都重新读语言包，切换语言后标题跟着变。 */
function toolboxSectionLabels(): ToolboxSectionLabels {
  const msg = Blockly.Msg as Record<string, string>;
  return {
    block: msg.CRYPTO_TOOLBOX_SECTION_BLOCK || 'Block',
    functions: msg.CRYPTO_TOOLBOX_SECTION_FUNCTIONS || 'Function / Procedure',
  };
}

/** 标题是否已经在正确位置且文案最新（幂等判据，供监听器与重试共用）。 */
export function isToolboxSectionsApplied(
  container: HTMLElement,
  startIndex: number,
  labels: ToolboxSectionLabels,
): boolean {
  const tree = container.querySelector('[role="tree"]');
  if (!tree) return false;
  const children = [...tree.children] as HTMLElement[];
  const headers = children.filter((node) => node.classList.contains(TOOLBOX_SECTION_CLASS));
  if (headers.length !== 2) return false;
  const items = children.filter((node) => !node.classList.contains(TOOLBOX_SECTION_CLASS));
  const [blockHeader, functionHeader] = headers;
  return (
    items[0]?.previousElementSibling === blockHeader &&
    items[startIndex]?.previousElementSibling === functionHeader &&
    blockHeader.textContent === labels.block &&
    functionHeader.textContent === labels.functions
  );
}

/**
 * 给工具箱加两个分区标题：上区 Block（算法积木），下区 Function / Procedure（函数与过程）。
 *
 * Blockly 会在切换语言、重建类目时整段重渲染工具箱，把注入的标题丢掉或留在原位；
 * 因此先重试到首次成功，再用 MutationObserver 盯住 tree 的子节点变化，按幂等判据重插。
 * 观察器在容器从文档里移除后自行断开，避免工作区销毁后仍持有节点。
 */
function markFunctionToolboxGroup(workspace: Blockly.WorkspaceSvg): void {
  const startIndex = getFunctionGroupStartIndex();
  if (startIndex < 0) return;

  let attempts = 0;
  let observer: MutationObserver | null = null;

  const sync = (): boolean => {
    const root = workspace.getInjectionDiv?.() ?? null;
    if (!root) return false;
    const labels = toolboxSectionLabels();
    if (isToolboxSectionsApplied(root, startIndex, labels)) return true;
    return applyToolboxSections(root, startIndex, labels);
  };

  const observe = (): void => {
    if (observer) return;
    const tree = workspace.getInjectionDiv?.()?.querySelector('[role="tree"]');
    if (!tree || typeof MutationObserver === 'undefined') return;
    observer = new MutationObserver(() => {
      if (!tree.isConnected) {
        observer?.disconnect();
        observer = null;
        return;
      }
      requestAnimationFrame(() => {
        sync();
      });
    });
    observer.observe(tree, { childList: true });
  };

  const tryMark = (): void => {
    attempts += 1;
    if (sync()) {
      observe();
      return;
    }
    if (attempts < 40) requestAnimationFrame(tryMark);
  };
  tryMark();
}

/** 注册 Crypto Templates 动态类目：flyout 内容来自 Manager 添加的模板列表。 */
function registerCryptoTemplateCallbacks(workspace: Blockly.WorkspaceSvg): void {
  workspace.registerToolboxCategoryCallback('CRYPTO_TEMPLATES', () => {
    return toolboxTemplates.value.map((type) => ({
      kind: 'block' as const,
      type,
    }));
  });
}

export function createWorkspace(
  container: HTMLElement | null,
): WorkspaceState | null {
  if (!container) {
    console.error('容器元素不存在');
    return null;
  }

  try {
    const isDark = document.documentElement.classList.contains('dark');
    const theme = createBlocklyTheme(isDark);

    const workspace = Blockly.inject(container, {
      toolbox: createToolboxConfig() as Blockly.utils.toolbox.ToolboxDefinition,
      theme,
      ...WORKSPACE_OPTIONS,
    });

    registerSboxCategoryCallbacks(workspace);
    registerProcedureCallbacks(workspace);
    registerCryptoTemplateCallbacks(workspace);
    markFunctionToolboxGroup(workspace);

    return {
      workspace,
      isReady: true,
    };
  } catch (error) {
    console.error('初始化工作空间失败:', error);
    return null;
  }
}

export function setWorkspaceTheme(
  workspace: Blockly.WorkspaceSvg | null,
  isDark: boolean,
  customOptions?: Partial<ThemeOptions>,
): void {
  if (!workspace) return;
  workspace.setTheme(createBlocklyTheme(isDark, customOptions));
}

export function resizeWorkspace(workspace: Blockly.WorkspaceSvg | null): void {
  if (!workspace) {
    console.error('工作空间不存在');
    return;
  }
  Blockly.svgResize(workspace);
}

export function disposeWorkspace(workspace: Blockly.WorkspaceSvg | null): void {
  if (!workspace) {
    console.error('工作空间不存在');
    return;
  }
  workspace.dispose();
}
