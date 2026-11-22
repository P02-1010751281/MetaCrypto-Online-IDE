/**
 * 面板的「项目口径」状态与动作（C 线 C3.47–C3.48）。
 *
 * 与单文件解析分开的理由：单文件口径回答「这份文件能翻出多少块」，项目口径要回答
 * 「这个项目里每个文件各翻出多少块、跨文件调用还缺不缺」。两者的输入集合、错误口径与
 * 载入去向都不同，混在一个函数里会让「按项目解析」变成单文件解析的一次附带运行。
 *
 * 面板只负责把 `intake` 与选中的文件喂进来；本函数不碰 DOM（除了读 `FileList`）、
 * 不碰画布、不写库——载入去向由壳层按载荷里的 `kind` 决定。
 *
 * C3.48 起文件身份是**项目内相对路径**（目录导入）：`src/a.c` 与 `test/a.c` 是两份文件。
 * 扩展名只认最后一段里的点，非 `.c` / `.h` 连正文都不读。
 */

import { computed, ref, type Ref } from 'vue';

import { ui, uiFormat } from '@/composables/locale';
import { noteMissingBlockSignals } from '@/components/ai-helper/useMissingBlockSignals';
import {
  cFileKind,
  collectPickedFiles,
  MAX_PICKED_BYTES,
  MAX_PROJECT_FILES,
  pickedFileIdentity,
  type PickedCompanion,
  type PickedFile,
} from '@/services/ai-helper/picked-files';
import { countStateBlocks } from '@/services/ai-helper/reverse';
import type { ReversedProjectPayload } from '@/services/ai-helper/reverse/c/project-record';
import {
  cProjectToWorkspaces,
  type CProjectResult,
  type CProjectSource,
} from '@/services/ai-helper/reverse/c/workspace';

interface Options {
  /** 面板主输入框的正文（从单入口路由过来时已预填）。 */
  source: Ref<string>;
  /** 主输入框的文件名；空串时按 `main.c` 记。 */
  fileName: Ref<string>;
  /** 单文件口径的附带包含（`#include "x.c"` 的正文），项目里一并当上下文。 */
  includeTexts: Ref<ReadonlyMap<string, string>>;
}

/** 只有 `.c` 系列产出 block 文件；`.h` 是上下文，不是编译单元（判据在 `picked-files`）。 */
function isCSource(name: string): boolean {
  return cFileKind(name) === 'source';
}

function isCFile(name: string): boolean {
  return cFileKind(name) !== 'other';
}

/** 报错文案里的文件名清单：只列前几个——64 条路径塞进 460px 面板没人看得完。 */
function firstNames(list: readonly string[], limit = 5): string {
  return list.length > limit ? `${list.slice(0, limit).join('、')} …` : list.join('、');
}

export function useReversedProjectIntake(options: Options) {
  const project = ref<CProjectResult | null>(null);
  const busy = ref(false);
  const error = ref('');
  /**
   * 项目文件里选中的正文：键是**项目内相对路径**（`src/a.c`）。
   *
   * 目录选择时浏览器给 `webkitRelativePath`，`src/a.c` 与 `test/a.c` 因此是两份文件；
   * 单文件/多选没有这一项，退回家名（C3.47 的口径不变）。
   */
  const texts = ref<ReadonlyMap<string, string>>(new Map());
  const names = ref<string[]>([]);

  /**
   * 项目源文件：面板里的主文件（有正文时）+ 项目文件里选中的 `.c`，按名字去重。
   *
   * 主文件也算一个源文件：从单入口路由过来时正文就在面板里，用户不必把它再选一遍。
   */
  function sources(): CProjectSource[] {
    const list: CProjectSource[] = [];
    if (options.source.value.trim()) {
      list.push({ name: options.fileName.value.trim() || 'main.c', text: options.source.value });
    }
    for (const [name, text] of texts.value) {
      if (!isCSource(name)) continue;
      if (list.some((item) => item.name === name)) continue;
      list.push({ name, text });
    }
    return list;
  }

  const sourceCount = computed(() => sources().length);
  /**
   * 只有 C 形态才启用：项目口径走的是 C 子集解析器，拿 Python/JS 正文进来只会得到一屏
   * 「未识别」。判据是文件名——面板主文件的扩展名或选中的 `.c` 任一成立即可。
   */
  const looksLikeC = computed(() => (
    isCSource(options.fileName.value)
    || [...texts.value.keys()].some((name) => isCSource(name))
  ));
  const canRun = computed(() => !busy.value && sourceCount.value > 0 && looksLikeC.value);
  const blockTotal = computed(() => (project.value
    ? project.value.files.reduce((total, file) => total + countStateBlocks(file.state), 0)
    : 0));

  function reset(): void {
    project.value = null;
    busy.value = false;
    error.value = '';
  }

  /**
   * 单入口带过来的附带文件同样算项目文件：用户在入口处选过 `.c`，到面板不该再选一遍。
   * 只有 `.c` 进项目源文件，`.h` 由 `run()` 归到上下文——与面板自己选的文件同一套判据。
   */
  function seed(companions?: readonly PickedCompanion[]): void {
    const list = companions ?? [];
    texts.value = new Map(list.map((item) => [item.name, item.text]));
    names.value = list.map((item) => item.name);
  }

  /**
   * 项目文件：多选 `.c` / `.h`，或选一个目录（`webkitdirectory`）。
   *
   * 目录选择会带进 README、构建产物、编辑器临时文件：**只读 `.c` / `.h`**，其余连正文都
   * 不读——选错成家目录时不该把几万个文件读进内存。目录里一个源文件都没有时给一句提示，
   * 而不是让面板停在「什么都没发生」。
   */
  async function onFiles(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const pickedFiles = Array.from(input.files ?? []);
    input.value = '';
    if (!pickedFiles.length) return;
    reset();
    const cFiles: PickedFile[] = pickedFiles.filter((file) => isCFile(pickedFileIdentity(file)));
    if (!cFiles.length) {
      error.value = ui('codeToWorkspaceProjectNoCFile');
      return;
    }
    const picked = await collectPickedFiles(cFiles, { maxFiles: MAX_PROJECT_FILES });
    texts.value = picked.texts;
    names.value = [...picked.names];
    if (picked.tooLarge.length) {
      error.value = uiFormat('includesTooLarge', {
        kb: Math.round(MAX_PICKED_BYTES / 1024),
        names: firstNames(picked.tooLarge),
      });
    } else if (picked.failed.length) {
      error.value = uiFormat('includesReadFailed', {
        names: firstNames(picked.failed.map((item) => item.name)),
      });
    } else if (picked.ignored.length) {
      error.value = uiFormat('codeToWorkspaceProjectTooMany', {
        max: MAX_PROJECT_FILES,
        count: picked.ignored.length,
        names: firstNames(picked.ignored),
      });
    }
  }

  /**
   * 按项目解析：每个 `.c` 各自映射，别的文件的函数签名作为外部符号喂进映射（C3.46）。
   *
   * 不自动替用户按下：与单文件解析同一条纪律——先给读数（逐文件块数 / 函数 / 诊断、
   * 项目级问题），载入是显式动作。
   */
  async function run(): Promise<void> {
    if (busy.value) return;
    const list = sources();
    if (!list.length) {
      error.value = ui('codeToWorkspaceProjectNoSources');
      return;
    }
    busy.value = true;
    error.value = '';
    project.value = null;
    try {
      const headers = new Map<string, string>(options.includeTexts.value);
      for (const [name, text] of texts.value) {
        if (!isCSource(name)) headers.set(name, text);
      }
      const parsed = cProjectToWorkspaces(list, { includes: headers });
      project.value = parsed;
      noteMissingBlockSignals(
        options.fileName.value.trim() || ui('missingBlockSourcePasted'),
        parsed.files.flatMap((file) => file.state.diagnostics),
      );
    } catch (cause) {
      error.value = uiFormat('codeToWorkspaceParseFailed', {
        message: cause instanceof Error ? cause.message : String(cause),
      });
    } finally {
      busy.value = false;
    }
  }

  /** 载入载荷：不带块的项目不给（与单文件口径「零块不能载入」一致）。 */
  function payload(): ReversedProjectPayload | null {
    if (!project.value || !blockTotal.value) return null;
    return { kind: 'reversed-project', project: project.value };
  }

  return {
    project,
    projectBusy: busy,
    projectError: error,
    projectTexts: texts,
    projectNames: names,
    projectSourceCount: sourceCount,
    projectLooksLikeC: looksLikeC,
    canRunProject: canRun,
    projectBlocks: blockTotal,
    onProjectFiles: onFiles,
    seedProjectCompanions: seed,
    runAsProject: run,
    resetProject: reset,
    projectPayload: payload,
  };
}
