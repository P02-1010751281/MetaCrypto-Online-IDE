/**
 * 入口面板的「附带文件 + 目录导入」状态（C 线 C3.11 / C3.12 / C3.49 / C3.50）。
 *
 * 从 `IntakePanel.vue` 拆出来只有一条理由：面板越过 500 行约定，而这段状态与面板的
 * 判别/路由无关——它只回答「除了主文件，还有哪些正文要一起带过去」。三种来源共用一张表：
 *
 *   1. **本地包含**（C3.11）：主文件里 `#include "x.c"` 的正文，按文件名建表；
 *   2. **目录导入**（C3.49）：整个参考实现，身份是浏览器给的项目内相对路径；
 *   3. **换主文件**（C3.50）：在目录清单里点另一份源文件，主文件与附带文件互换。
 *
 * 不碰画布、不写库、不路由：面板拿到载荷后交给壳层。`File` 只在事件里读一次，换主文件
 * 要用的正文留在 `directoryFiles` 里（第二次点选时 `File` 已经不在手里）。
 */

import { computed, ref, type Ref } from 'vue';

import { ui, uiFormat } from '@/composables/locale';
import type { IntakeKind } from '@/services/ai-helper/intake';
import {
  cFileKind,
  collectPickedFiles,
  MAX_PICKED_BYTES,
  MAX_PICKED_FILES,
  MAX_PROJECT_FILES,
  pickedFileIdentity,
  splitDirectoryFiles,
  type DirectorySplit,
  type PickedCompanion,
} from '@/services/ai-helper/picked-files';
import { hasLocalInclude } from '@/services/ai-helper/reverse/c/includes';

interface Options {
  /** 面板主输入框的正文。 */
  readonly source: Ref<string>;
  /** 主输入框的文件名（目录导入时是项目内相对路径）。 */
  readonly fileName: Ref<string>;
  /** 用户显式改过的开关；换主文件时置成「代码」。 */
  readonly chosen: Ref<IntakeKind | null>;
  /** 当前判定的类别：只有代码线才要附带文件。 */
  readonly kind: Ref<IntakeKind>;
  /** 面板的错误行（读取超限、读失败、目录里没有源文件）。 */
  readonly error: Ref<string>;
}

export function useIntakePickedFiles(options: Options) {
  /** 附带文件（C 线 C3.11）：键是文件名，值是正文；本地 `#include "x.c"` 按它取正文。 */
  const includeTexts = ref<ReadonlyMap<string, string>>(new Map());
  const includeNames = ref<string[]>([]);
  const includeInput = ref<HTMLInputElement | null>(null);
  const dirInput = ref<HTMLInputElement | null>(null);

  /**
   * 目录导入读到的清单（C3.49；C3.50 起主文件可换指）。
   *
   * 正文两份都要留着：换主文件时要把那一份正文放回输入框、其余重新当附带文件；只留读数
   * 的话第二次点选就得重读文件（`File` 已经不在手里）。展示用的读数由 `directory` 派生，
   * 不另存一份，避免「清单说 A、输入框是 B」。
   */
  const directoryFiles = ref<{
    names: readonly string[];
    texts: ReadonlyMap<string, string>;
  } | null>(null);

  const directory = computed(() => {
    const files = directoryFiles.value;
    if (!files) return null;
    return {
      count: files.names.length,
      names: [...files.names],
      sources: files.names.filter((name) => cFileKind(name) === 'source'),
    };
  });

  /**
   * 只有「已选代码」且正文里有双引号包含时才露出附带文件一行。
   *
   * 用户改判成文档时不该还在要 `.c` 文件——那会读成「这条线也要代码」。判据与合并层同一条
   * （`hasLocalInclude`），不需要第二个正则。
   */
  const needsIncludes = computed(
    () => options.kind.value === 'code' && hasLocalInclude(options.source.value),
  );

  /** 路由载荷：名字 + 正文成对给，B 面据此建表，顺序就是用户选的顺序。 */
  const companions = computed<PickedCompanion[]>(() =>
    includeNames.value.map((name) => ({ name, text: includeTexts.value.get(name) ?? '' })),
  );

  /** 换主文件就把附带文件清掉：旧清单属于上一份主文件，留着只会让人以为已经选过了。 */
  function clearIncludes(): void {
    includeTexts.value = new Map();
    includeNames.value = [];
    directoryFiles.value = null;
  }

  /**
   * 附带文件：一次可选多个，按文件名建表（浏览器里没有目录语义）。
   *
   * 只读正文、不判断能不能用上——能否用上由主文件里的 `#include` 决定（合并层说了算）。
   * 超限与读失败逐个报名：静默跳过会让人以为「已经带上了」，路由过去才发现还是「未展开」。
   */
  async function onIncludeFiles(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    options.error.value = '';
    const picked = await collectPickedFiles(files, { maxFiles: MAX_PICKED_FILES });
    includeTexts.value = picked.texts;
    includeNames.value = [...picked.names];
    reportPickedProblems(picked, MAX_PICKED_FILES, 'includesTooMany');
  }

  /**
   * 一次选择里的问题按「没读 → 太大 → 读失败」各报一句。
   *
   * 静默跳过会让人以为「已经带上了」，路由过去才发现还是「未展开」；文案与 B 面同一批键，
   * 两个入口对同一件事说法一致。`max` 与 `tooManyKey` 由调用点给：附带文件是 8 个、项目目录
   * 是 64 个，数字必须是这次真正生效的上限，措辞也不能拿「项目文件」去报附带文件。
   */
  function reportPickedProblems(picked: {
    readonly tooLarge: readonly string[];
    readonly failed: readonly { readonly name: string }[];
    readonly ignored: readonly string[];
  }, max: number, tooManyKey: 'includesTooMany' | 'codeToWorkspaceProjectTooMany'): void {
    if (picked.ignored.length) {
      options.error.value = uiFormat(tooManyKey, {
        max,
        count: picked.ignored.length,
        names: picked.ignored.slice(0, 5).join('、'),
      });
    } else if (picked.tooLarge.length) {
      options.error.value = uiFormat('includesTooLarge', {
        kb: Math.round(MAX_PICKED_BYTES / 1024),
        names: picked.tooLarge.join('、'),
      });
    } else if (picked.failed.length) {
      options.error.value = uiFormat('includesReadFailed', {
        names: picked.failed.map((item) => item.name).join('、'),
      });
    }
  }

  /**
   * 把一次分工落到主输入框与附带文件上：新选目录与在清单里换主文件共用这一处。
   *
   * 没有主文件（只有头文件）时说一句就停：项目口径至少要一个 `.c`，别到 B 面才报。
   */
  function applyDirectorySplit(split: DirectorySplit): void {
    if (!split.main) {
      options.error.value = ui('intakeDirNoSource');
      return;
    }
    options.fileName.value = split.main.name;
    options.source.value = split.main.text;
    includeNames.value = split.companions.map((item) => item.name);
    includeTexts.value = new Map(split.companions.map((item) => [item.name, item.text]));
    options.chosen.value = 'code';
  }

  /**
   * 在目录清单里点另一份源文件（C3.50）：输入框换成它，其余（含原来的主文件）回到附带文件。
   *
   * 输入框里改过的正文会被这一份的原文替换——换主文件就是换整份输入，不把两份正文混在一起。
   * 点当前这一份是空操作，免得把用户刚改的正文无故洗掉。
   */
  function pickMain(name: string): void {
    if (!directoryFiles.value || name === options.fileName.value) return;
    const split = splitDirectoryFiles(directoryFiles.value, name);
    applyDirectorySplit(split);
    options.error.value = '';
  }

  /**
   * 目录导入（C3.49）：整个参考实现一次选进来。
   *
   * 只读 `.c` / `.h`（选错成家目录时不该把几万个文件读进内存，超出的逐个报出来）。主文件进
   * 输入框、其余随载荷带过去当项目文件——B 面的「按项目解析」直接可用，不必再选一遍。
   * 文件身份是浏览器给的该项目内相对路径，`src/a.c` 与 `test/a.c` 因此不会合并。
   */
  async function onDirectory(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    options.error.value = '';
    options.chosen.value = null;
    // 一次目录选择替换掉上一份输入：读到一半失败时不该留着旧主文件让人误以为这就是所选目录。
    clearIncludes();
    options.source.value = '';
    options.fileName.value = '';
    const cFiles = files.filter((file) => cFileKind(pickedFileIdentity(file)) !== 'other');
    if (!cFiles.length) {
      options.error.value = ui('intakeDirNoSource');
      return;
    }
    const picked = await collectPickedFiles(cFiles, { maxFiles: MAX_PROJECT_FILES });
    const split = splitDirectoryFiles(picked);
    if (!split.main) {
      // 只有头文件：项目口径至少要一个 `.c`，在这里说清楚。
      options.error.value = ui('intakeDirNoSource');
      reportPickedProblems(picked, MAX_PROJECT_FILES, 'codeToWorkspaceProjectTooMany');
      return;
    }
    directoryFiles.value = { names: picked.names, texts: picked.texts };
    applyDirectorySplit(split);
    reportPickedProblems(picked, MAX_PROJECT_FILES, 'codeToWorkspaceProjectTooMany');
  }

  return {
    includeTexts,
    includeNames,
    includeInput,
    dirInput,
    directory,
    needsIncludes,
    companions,
    clearIncludes,
    onIncludeFiles,
    onDirectory,
    pickMain,
  };
}
