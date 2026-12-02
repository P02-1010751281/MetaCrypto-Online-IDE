// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import {
  applyToolboxSections,
  isToolboxSectionsApplied,
  TOOLBOX_SECTION_CLASS,
  TOOLBOX_SECTION_FIRST_CLASS,
} from '@/utils/workspace/core';

const LABELS = { block: 'Blocks', functions: 'Function / Procedure' };

/**
 * 造一个与 Blockly 12 渲染结果同构的工具箱容器：
 * `.blocklyToolbox > [role=tree] > ([role=treeitem] > .blocklyToolboxCategory)*`。
 * 行 div 在 treeitem 里面，标题必须插到 treeitem 之前，否则会落进 treeitem 内部。
 */
function toolboxDom(names: readonly string[]): HTMLElement {
  const container = document.createElement('div');
  container.className = 'blocklyToolbox';
  const tree = document.createElement('div');
  tree.setAttribute('role', 'tree');
  for (const name of names) {
    const item = document.createElement('div');
    item.setAttribute('role', 'treeitem');
    const row = document.createElement('div');
    row.className = 'blocklyToolboxCategory';
    const span = document.createElement('span');
    span.textContent = name;
    row.append(span);
    item.append(row);
    tree.append(item);
  }
  container.append(tree);
  return container;
}

function headers(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(`.${TOOLBOX_SECTION_CLASS}`)];
}

function treeChildren(container: HTMLElement): HTMLElement[] {
  return [...(container.querySelector('[role="tree"]')?.children ?? [])] as HTMLElement[];
}

describe('toolbox section headers', () => {
  const names = ['Control Flow', 'Math', 'Hash', 'Functions', 'Crypto Templates'];

  it('inserts one header above the block section and one above the function section', () => {
    const container = toolboxDom(names);
    expect(applyToolboxSections(container, 3, LABELS)).toBe(true);

    const inserted = headers(container);
    expect(inserted.map((node) => node.textContent)).toEqual([LABELS.block, LABELS.functions]);
    expect(inserted[0].nextElementSibling?.textContent).toBe('Control Flow');
    expect(inserted[1].nextElementSibling?.textContent).toBe('Functions');
  });

  it('keeps headers as siblings of the tree items, never inside one', () => {
    const container = toolboxDom(names);
    applyToolboxSections(container, 3, LABELS);

    const children = treeChildren(container);
    expect(
      children.map((node) =>
        node.classList.contains(TOOLBOX_SECTION_CLASS) ? 'header' : node.getAttribute('role'),
      ),
    ).toEqual([
      'header',
      'treeitem',
      'treeitem',
      'treeitem',
      'header',
      'treeitem',
      'treeitem',
    ]);
    for (const header of headers(container)) {
      expect(header.querySelector('.blocklyToolboxCategory')).toBeNull();
    }
  });

  it('marks only the first header so it has no top divider', () => {
    const container = toolboxDom(names);
    applyToolboxSections(container, 3, LABELS);
    const inserted = headers(container);
    expect(inserted[0].classList.contains(TOOLBOX_SECTION_FIRST_CLASS)).toBe(true);
    expect(inserted[1].classList.contains(TOOLBOX_SECTION_FIRST_CLASS)).toBe(false);
  });

  it('stays idempotent when the toolbox re-renders', () => {
    const container = toolboxDom(names);
    applyToolboxSections(container, 3, LABELS);
    applyToolboxSections(container, 3, LABELS);
    applyToolboxSections(container, 3, LABELS);
    expect(headers(container)).toHaveLength(2);
  });

  it('keeps headers out of the accessibility tree and keyboard order', () => {
    const container = toolboxDom(names);
    applyToolboxSections(container, 3, LABELS);
    for (const header of headers(container)) {
      expect(header.getAttribute('aria-hidden')).toBe('true');
      expect(header.hasAttribute('tabindex')).toBe(false);
    }
  });

  it('reports whether the headers are current, so re-renders can be repaired', () => {
    const container = toolboxDom(names);
    expect(isToolboxSectionsApplied(container, 3, LABELS)).toBe(false);
    applyToolboxSections(container, 3, LABELS);
    expect(isToolboxSectionsApplied(container, 3, LABELS)).toBe(true);

    // 切换语言：文案变了就不再算“已就绪”，需要重插。
    expect(
      isToolboxSectionsApplied(container, 3, { block: '算法积木', functions: '函数与过程' }),
    ).toBe(false);
  });

  it('repairs a toolbox re-render that dropped the headers', () => {
    const container = toolboxDom(names);
    applyToolboxSections(container, 3, LABELS);

    // 模拟 Blockly 重建类目：整棵 tree 换成新的行。
    const tree = container.querySelector('[role="tree"]')!;
    tree.innerHTML = '';
    for (const name of names) {
      const item = document.createElement('div');
      item.setAttribute('role', 'treeitem');
      const row = document.createElement('div');
      row.className = 'blocklyToolboxCategory';
      row.textContent = name;
      item.append(row);
      tree.append(item);
    }
    expect(isToolboxSectionsApplied(container, 3, LABELS)).toBe(false);

    expect(applyToolboxSections(container, 3, LABELS)).toBe(true);
    expect(isToolboxSectionsApplied(container, 3, LABELS)).toBe(true);
  });

  it('does nothing before the categories render', () => {
    const empty = document.createElement('div');
    expect(applyToolboxSections(empty, 3, LABELS)).toBe(false);
    expect(headers(empty)).toHaveLength(0);

    const container = toolboxDom(names);
    expect(applyToolboxSections(container, 0, LABELS)).toBe(false);
    expect(applyToolboxSections(container, names.length, LABELS)).toBe(false);
    expect(headers(container)).toHaveLength(0);
  });
});
