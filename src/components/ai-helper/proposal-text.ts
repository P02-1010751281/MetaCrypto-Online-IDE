/**
 * 提案卡片的**文案映射**：动作 kind → 文案键、危险级 → 文案键、目标列与确认层的可读片段。
 *
 * 抽出来的理由不是行数：这三件事要同时被卡片、确认层与审计列表用，而它们其实是纯函数
 * （输入动作、输出字符串）。留在 `.vue` 里就只能靠浏览器验收，单测无从断言「这一行写的是
 * 哪个块」。`ui()` 在这里可以直接调用——它读的是当前语言的响应式引用，不需要组件实例。
 */
import { ui, uiFormat } from '@/composables/locale';
import { dangerOf, type Action, type ActionKind, type ActionProposal } from '@/services/ai-helper/action';
import { actionTarget, replaceBlockCount } from '@/services/ai-helper/copilot/session';

/** 动作 kind → 文案键。新增 kind 时这里必须同时有对应键，否则界面会露出键名。 */
export const ACTION_LABEL_KEYS: Record<ActionKind, string> = {
  'workspace.insertBlock': 'actionInsertBlock',
  'workspace.connect': 'actionConnect',
  'workspace.setField': 'actionSetField',
  'workspace.deleteBlock': 'actionDeleteBlock',
  'workspace.replace': 'actionReplace',
  'editor.run': 'actionRun',
  'file.write': 'actionWriteFile',
};

export const DANGER_LABEL_KEYS: Record<'low' | 'medium' | 'high', string> = {
  low: 'dangerLow',
  medium: 'dangerMedium',
  high: 'dangerHigh',
};

export function dangerLabel(action: Action): string {
  return ui(DANGER_LABEL_KEYS[dangerOf(action)]);
}

/**
 * 目标列的可读片段。
 *
 * 替换动作给的是块数，单位必须随语言走（`actionTarget` 给的是数据串 `"2 blocks"`）；
 * 其余动作直接用数据串——那里没有可翻译的词。
 */
export function targetOf(proposal: ActionProposal | null, index: number): string {
  const action = proposal?.actions[index];
  if (!action) return '';
  if (action.kind === 'workspace.replace') {
    return uiFormat('proposalBlockCount', { count: replaceBlockCount(action.state) });
  }
  return actionTarget(action);
}

/** 二次确认层的一行：高危动作各自的「将发生什么」。 */
export function confirmText(action: Action): string {
  if (action.kind === 'workspace.replace') {
    return uiFormat('proposalConfirmReplace', { count: replaceBlockCount(action.state) });
  }
  if (action.kind === 'editor.run') return ui('proposalConfirmRun');
  if (action.kind === 'file.write') return uiFormat('proposalConfirmWrite', { path: action.path });
  return actionTarget(action);
}
