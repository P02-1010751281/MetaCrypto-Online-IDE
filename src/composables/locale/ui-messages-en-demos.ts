/**
 * UI messages (English) · Demo panel
 *
 * Demo workspaces live in their own panel: not in the block toolbox, and not mixed
 * into the project or file lists.
 */
export const demos: Record<string, string> = {
  demos: 'Demos',
  demosPanelTitle: 'Demo workspaces',
  demosPanelIntro:
    'Demo workspaces registered in the repository. Opening one copies it into the current project as an editable file; the originals under `demos/` and the regression gates stay untouched.',
  demosGroupAtomic: 'Atomic-block demos',
  demosGroupProcedure: 'Function-wrapped demos',
  demosSearchPlaceholder: 'Filter demos',
  demosOpenCopy: 'Open copy',
  demosEmpty: 'No matching demo',
  demosLoadFailed: 'Failed to load the demo workspace',
};
