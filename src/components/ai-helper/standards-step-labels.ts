/**
 * 标准 → 工作区面板的两处映射：步骤可见性文案、已降格块的替代提示。
 *
 * 抽成模块而不是留在组件里，是因为步骤列表要拆成子组件（R-FILE-01 的 500 行上限），
 * 两处都要用同一份映射；顺带让「块是否已降格」这件事可以脱离 Vue 单测。
 */
import { DEPRECATED_BLOCKS } from '@/blocks/deprecated';
import { ui } from '@/composables/locale';
import type { StepVisibility } from '@/services/ai-helper/verdicts';

const VISIBILITY_LABEL_KEYS: Record<StepVisibility, string> = {
  canvas: 'stwVisibilityCanvas',
  internal: 'stwVisibilityInternal',
  none: 'stwVisibilityNone',
};

export function visibilityLabel(visibility: StepVisibility): string {
  return ui(VISIBILITY_LABEL_KEYS[visibility]);
}

export interface SunkBlockNote {
  block: string;
  /** 替代演示工作区的短名（`demos/procedures/Mode-CBC.json` → `Mode-CBC`）。 */
  demo: string;
}

/**
 * 步骤里点名的块中，哪些已降格为过程。降格后块 ID 仍在、旧工作区照旧打开，但工具箱里
 * 已经没有它——面板只显示名字会让读者找不到，所以要把替代演示点出来。
 */
export function sunkBlockNotes(blocks: readonly string[]): SunkBlockNote[] {
  const notes: SunkBlockNote[] = [];
  for (const block of blocks) {
    const entry = DEPRECATED_BLOCKS[block];
    if (!entry) continue;
    const file = entry.demo.split('/').pop() ?? entry.demo;
    notes.push({ block, demo: file.replace(/\.json$/, '') });
  }
  return notes;
}