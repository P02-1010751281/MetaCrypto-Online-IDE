/**
 * 界面文案（简体中文）：ui() 的语言包之一，按语言懒加载——不进入口 chunk。
 *
 * 为什么拆：入口 chunk 的 64KiB 预算曾被整份文案表占满（加一句中文就顶红）。
 * 现在两种语言各是一个动态 import 的 chunk，入口只留访问器；加载由
 * loadUIMessages() 在挂载前完成（见 src/main.ts），切换语言时再按需加载另一种。
 *
 * 键位契约仍由 tests/unit/locale-ui-messages.test.ts 守：源码里每个 ui(字面量键) 都必须在中英两侧落地；两表键集与 {占位符} 集合必须一致。
 * 具体条目按领域拆在同级文件（ui-messages-zh-core / -search / -editor / -workspace-entry / -proposal），此处只按原顺序合并。
 */
import { core } from './ui-messages-zh-core';
import { search } from './ui-messages-zh-search';
import { editor } from './ui-messages-zh-editor';
import { workspaceEntry } from './ui-messages-zh-workspace-entry';
import { proposal } from './ui-messages-zh-proposal';
import { demos } from './ui-messages-zh-demos';

export const UI_MESSAGES_ZH_HANS: Record<string, string> = {
  ...core,
  ...search,
  ...editor,
  ...workspaceEntry,
  ...proposal,
  ...demos,
};
