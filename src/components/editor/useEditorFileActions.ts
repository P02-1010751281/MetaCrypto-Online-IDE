/**
 * 编辑器壳的多文件操作编排。
 *
 * 抽出来的理由不是行数，是顺序：切换 / 新建 / 删除文件之前都必须先把画布里
 * 的最新内容写回活动文件，否则改动只活在 Blockly 内存里，一落库就丢。这条
 * 顺序以前散在 App.vue 的六个事件处理里、只靠注释维持；现在集中在这里，
 * 并由 tests/unit/editor-file-actions.test.ts 锁住。
 */
import type { Ref } from 'vue';
import type { WorkspaceHandle } from '@/components/editor/editor-handles';
import { ui, uiFormat } from '@/composables/locale';
import { useProjectFiles } from '@/composables/useProjectFiles';
import type {
  ProjectFileRecord,
  ProjectRecord,
} from '@/services/projects/ProjectStore';
import type { EntryRepair } from '@/utils/projectFiles';
import { extractProjectSymbols } from '@/utils/projectCodegen';

/**
 * 把读取时修掉的入口问题拼成一句提示（C3.55）。
 *
 * 修理工发生在 `normalizeProject` 里，这里只负责说出来：入口被换掉、重复 id 被合并都不是
 * 用户刚做的操作，静默修会让文件栏里的「入口」徽标与生成顺序莫名改指，所以每次都提示一次。
 * 文案全部走 `ui` / `uiFormat`（中英键集与占位符集合一致），不在组件里拼中文。
 */
function describeEntryRepairs(repairs: EntryRepair[]): string {
  const details = repairs.map((repair) => {
    switch (repair.kind) {
      case 'unknown-entry-id':
        return uiFormat('entryRepairUnknown', {
          ids: repair.fileIds.join(', '),
          name: repair.entryName,
        });
      case 'multiple-entry-flags':
        return uiFormat('entryRepairMultiple', {
          count: repair.fileIds.length,
          name: repair.entryName,
        });
      case 'entry-flag-mismatch':
        return uiFormat('entryRepairMismatch', { name: repair.entryName });
      case 'duplicate-file-id':
        return uiFormat('entryRepairDuplicate', {
          count: repair.fileIds.length,
          ids: repair.fileIds.join(', '),
        });
      case 'invalid-file-entries':
        return uiFormat('entryRepairInvalid', {
          count: repair.fileIds.length,
          names: repair.fileIds.join(', '),
        });
      default:
        return '';
    }
  }).filter(Boolean);
  return uiFormat('entryRepairsNotice', {
    details: details.join(ui('entryRepairsSeparator')),
  });
}

interface Options {
  /** BlocklyEditor 实例（挂载前为 null）。 */
  editor: Ref<WorkspaceHandle | null>;
  /** 文件清单变化后置保存层的脏标记，由 useEditorProject 提供。 */
  markFilesChanged: () => void;
  /** 轻提示（如「至少保留一个文件」）。 */
  notify: (message: string) => void;
  /**
   * 画布内容被换掉后的刷新回调（切换文件、新建文件清空）。
   * Blockly 的载入路径在 Events.disable() 里，不会触发 change，壳里的派生状态
   * （底部积木数）必须在这里补一次；这里刻意不置脏——单纯切换文件不是编辑。
   */
  afterWorkspaceSwitch?: () => void;
}

export function useEditorFileActions(options: Options) {
  const { editor, markFilesChanged, notify, afterWorkspaceSwitch } = options;
  const projectFiles = useProjectFiles();
  const { files, activeFileId, entryFileId, activeFile } = projectFiles;

  /** 当前画布负载（XML）。 */
  const activeFileXml = (): string => editor.value?.exportWorkspace('xml') || '';

  /** 把画布最新内容写回活动文件；切换 / 新建 / 删除 / 保存前必须先调用。 */
  function syncActiveFile(): void {
    projectFiles.syncActiveWorkspace(activeFileXml(), 'xml');
  }

  /** 把某个文件的负载装进画布（空文件等价于清空）。 */
  function loadFileIntoWorkspace(fileId: string): void {
    const file = files.value.find((item) => item.fileId === fileId);
    if (!file) return;
    if (!file.workspace) {
      editor.value?.clearWorkspace();
      afterWorkspaceSwitch?.();
      return;
    }
    editor.value?.loadWorkspace(
      file.workspace,
      file.format === 'json' ? 'json' : 'xml',
    );
    afterWorkspaceSwitch?.();
  }

  function onSelectProjectFile(fileId: string): void {
    if (fileId === activeFileId.value) return;
    syncActiveFile();
    if (!projectFiles.selectFile(fileId)) return;
    loadFileIntoWorkspace(fileId);
  }

  function onAddProjectFile(): void {
    syncActiveFile();
    const file = projectFiles.addFile('untitled');
    projectFiles.selectFile(file.fileId);
    editor.value?.clearWorkspace();
    afterWorkspaceSwitch?.();
    markFilesChanged();
  }

  function onRenameProjectFile(fileId: string, name: string): void {
    projectFiles.renameFile(fileId, name);
    markFilesChanged();
  }

  function onDeleteProjectFile(fileId: string): void {
    const wasActive = fileId === activeFileId.value;
    if (!projectFiles.removeFile(fileId)) {
      notify(ui('keepOneFile'));
      return;
    }
    // removeFile 已把 activeFileId 挪到入口文件（或剩余第一个），这里照它装载。
    if (wasActive) loadFileIntoWorkspace(activeFileId.value);
    markFilesChanged();
  }

  function onSetEntryFile(fileId: string): void {
    projectFiles.setEntry(fileId);
    markFilesChanged();
    notify(ui('entryFile'));
  }

  /**
   * 把入口文件载入画布（`useEditorProject` 的 `loadWorkspace` 钩子）。
   *
   * 必须在这里补一次 `afterWorkspaceSwitch`：Blockly 的载入把 clear + load 包在
   * `Events.disable()` 里，不发 change，底部积木数不会自己刷新——打开一个多文件项目后
   * 状态栏会一直显示「块 0」，直到用户碰一下画布。
   */
  function loadProjectWorkspace(payload: string, format: 'json' | 'xml' = 'xml'): boolean {
    const loaded = editor.value?.loadWorkspace(payload, format) ?? false;
    if (loaded) afterWorkspaceSwitch?.();
    return loaded;
  }

  // ---- 供 useEditorProject 的落库钩子（保存层不直接碰 useProjectFiles）----

  /**
   * 载入项目时初始化文件清单，返回要装进画布的入口负载**与格式**。
   *
   * 格式必须一起回传：JSON 工程按 XML 解析会失败（画布被清空、状态显示「加载失败」），
   * 而项目记录里的 `format` 是旧的单文件字段，多文件时以入口文件自己的 `format` 为准。
   */
  /**
   * 项目符号必须在**载入任何文件之前**登记。
   *
   * 跨文件调用的 NAME 下拉在反序列化时校验取值，别的文件定义的函数不在符号表里会被
   * 静默回落成画布上第一个已定义过程（C3.46 实测：`add_into` 变 `run`）。生成路径
   * 靠 `generateProjectBundle` 里的 `extractProjectSymbols` 做这一步，打开已有项目
   * （深链、项目列表、刚生成的新项目）走的是这里——不补，调用块在第一次生成之前一直错。
   */
  function registerProjectSymbols(): void {
    const { errors } = extractProjectSymbols(files.value);
    if (errors.length) {
      // 符号扫描失败不该拦住打开项目：画布照常载入，问题在生成时报同一批错误。
      console.warn('[project] 项目符号扫描有问题：', errors.join('；'));
    }
  }

  function applyProject(
    record: Pick<ProjectRecord, 'workspace' | 'files' | 'entryFileId' | 'format'>,
  ): { workspace: string; format?: 'json' | 'xml' } {
    const repairs = projectFiles.applyProject(record);
    if (repairs.length > 0) notify(describeEntryRepairs(repairs));
    registerProjectSymbols();
    return {
      workspace: activeFile.value?.workspace ?? record.workspace ?? '',
      format: activeFile.value?.format ?? record.format,
    };
  }

  function getFiles(): ProjectFileRecord[] {
    syncActiveFile();
    return projectFiles.snapshot().files;
  }

  function getEntryFileId(): string {
    return entryFileId.value;
  }

  function getEntryWorkspace(): string {
    syncActiveFile();
    const entry = files.value.find(
      (file) => file.fileId === entryFileId.value,
    );
    return entry?.workspace || '';
  }

  return {
    files,
    activeFileId,
    entryFileId,
    activeFile,
    activeFileXml,
    syncActiveFile,
    loadFileIntoWorkspace,
    onSelectProjectFile,
    onAddProjectFile,
    onRenameProjectFile,
    onDeleteProjectFile,
    onSetEntryFile,
    applyProject,
    loadProjectWorkspace,
    getFiles,
    getEntryFileId,
    getEntryWorkspace,
  };
}
