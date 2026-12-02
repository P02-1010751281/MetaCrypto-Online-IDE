/**
 * 界面文案（English）：ui() 的语言包之一，按语言懒加载——不进入口 chunk。
 *
 * 为什么拆：入口 chunk 的 64KiB 预算曾被整份文案表占满（加一句中文就顶红）。
 * 现在两种语言各是一个动态 import 的 chunk，入口只留访问器；加载由
 * loadUIMessages() 在挂载前完成（见 src/main.ts），切换语言时再按需加载另一种。
 *
 * 键位契约仍由 tests/unit/locale-ui-messages.test.ts 守：键集与 {占位符} 集合必须与中文侧一致；英文文案里不许残留中文。
 * Entries are split by domain into sibling files (ui-messages-en-core / -search / -editor / -workspace-entry); this file only merges them in their original order.
 */
import { core } from './ui-messages-en-core';
import { search } from './ui-messages-en-search';
import { editor } from './ui-messages-en-editor';
import { workspaceEntry } from './ui-messages-en-workspace-entry';
import { proposal } from './ui-messages-en-proposal';
import { demos } from './ui-messages-en-demos';

export const UI_MESSAGES_EN: Record<string, string> = {
  ...core,
  ...search,
  ...editor,
  ...workspaceEntry,
  ...proposal,
  ...demos,
};
