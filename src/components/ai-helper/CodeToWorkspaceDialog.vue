<template>
  <!-- A/B 线入口（B 线：本平台生成的 Python 代码、外部 Python 参考实现、C 子集）。与检索助手
       是两个面板：检索助手是 D 线，A/B 是另一条线，合成一个面板会让两条线共用一份外壳状态。
       同一份内容支持两种形态：`docked`（缺省）停靠在左栏，否则是中心浮层。 -->
  <div
    v-if="visible"
    :class="docked ? 'c2w-dock' : 'c2w-overlay'"
    @click.self="docked ? undefined : emit('close')"
    @keydown.esc="emit('close')"
  >
    <div
      class="c2w"
      role="dialog"
      :aria-modal="!docked"
      :aria-label="ui('codeToWorkspaceTitle')"
    >
      <div class="section-head">
        <span class="section-title">{{ ui('codeToWorkspaceTitle') }}</span>
        <div class="section-actions">
          <button
            class="ghost-btn"
            type="button"
            :title="ui('closePanel')"
            :aria-label="ui('closePanel')"
            @click="emit('close')"
          >×</button>
        </div>
      </div>

      <div class="c2w-body">
        <p class="c2w-intro">{{ ui('codeToWorkspaceIntro') }}</p>

        <div class="c2w-source">
          <textarea
            v-model="source"
            class="c2w-text"
            spellcheck="false"
            :placeholder="ui('codeToWorkspacePlaceholder')"
            :aria-label="ui('codeToWorkspacePlaceholder')"
            @input="resetResult"
          />
          <div class="c2w-source-actions">
            <label class="c2w-file">
              <input
                ref="fileInput"
                type="file"
                accept=".py,.txt,.c,.h,.cpp,.js,.mjs,.ts,.md"
                class="c2w-file-input"
                @change="onFile"
              />
              <span class="c2w-file-btn">{{ ui('codeToWorkspacePickFile') }}</span>
            </label>
            <span v-if="fileName" class="c2w-file-name">{{ fileName }}</span>
            <span class="c2w-spacer" />
            <button
              type="button"
              class="c2w-primary"
              :disabled="parsing || !source.trim()"
              @click="parse"
            >{{ parsing ? ui('codeToWorkspaceParsing') : ui('codeToWorkspaceParse') }}</button>
          </div>
          <!-- 本地包含（C 线 C3.11）：源码里有 `#include "x.c"` 时才出现——浏览器里没有文件系统，
               被包含文件的正文只能由用户一并选进来，否则那一行只能停在「未展开」。 -->
          <div v-if="needsIncludes" class="c2w-source-actions">
            <label class="c2w-file">
              <input
                ref="includeInput"
                type="file"
                multiple
                accept=".c,.h,.cc,.cpp,.cxx,.hpp,.hh"
                class="c2w-file-input"
                @change="onIncludeFiles"
              />
              <span class="c2w-file-btn">{{ ui('codeToWorkspacePickIncludes') }}</span>
            </label>
            <span v-if="includeNames.length" class="c2w-file-name">
              {{ uiFormat('codeToWorkspaceIncludesPicked', { count: includeNames.length, names: includeNames.join('、') }) }}
            </span>
            <span v-else class="c2w-hint">{{ ui('codeToWorkspaceIncludesHint') }}</span>
          </div>
          <!-- 项目口径（C3.47）：参考实现常常是多个文件。这里选的是**同一项目的其它源文件**，
               与上面的「附带 .c 文件」不是一件事：那条只为 `#include "x.c"` 提供正文，
               这里按项目解析——每个 `.c` 生成一个 block 文件，`.h` 只作上下文。
               目录导入（C3.48）：`webkitdirectory` 带相对路径，`src/a.c` 与 `test/a.c`
               因此是两份文件；只读 `.c` / `.h`，其它后缀连正文都不读。 -->
          <div class="c2w-source-actions">
            <label class="c2w-file">
              <input
                ref="projectInput"
                type="file"
                multiple
                accept=".c,.h,.cc,.cpp,.cxx,.hpp,.hh"
                class="c2w-file-input"
                @change="onProjectFiles"
              />
              <span class="c2w-file-btn">{{ ui('codeToWorkspaceProjectPick') }}</span>
            </label>
            <label class="c2w-file">
              <input
                type="file"
                multiple
                webkitdirectory
                class="c2w-file-input"
                @change="onProjectFiles"
              />
              <span class="c2w-file-btn">{{ ui('codeToWorkspaceProjectPickDir') }}</span>
            </label>
            <span v-if="projectNames.length" class="c2w-file-name" :title="projectNames.join('、')">
              {{ uiFormat('codeToWorkspaceProjectPicked', { count: projectNames.length, names: projectNames.join('、') }) }}
            </span>
            <span v-else class="c2w-hint">{{ ui('codeToWorkspaceProjectHint') }}</span>
            <span class="c2w-spacer" />
            <button
              type="button"
              class="c2w-ghost"
              :disabled="!canRunProject"
              @click="runAsProject"
            >{{ projectBusy ? ui('codeToWorkspaceParsing') : ui('codeToWorkspaceProjectParse') }}</button>
          </div>
        </div>

        <p v-if="error || projectError" class="c2w-error" role="alert">{{ error || projectError }}</p>
        <p v-else-if="parsing" class="c2w-hint">{{ ui('codeToWorkspaceAstLoading') }}</p>
        <p v-else-if="!source.trim() && !projectNames.length" class="c2w-hint">{{ ui('codeToWorkspaceEmpty') }}</p>

        <template v-if="project">
          <ReversedProjectSummary :project="project" />
          <div class="c2w-foot">
            <span class="c2w-note">{{ ui('codeToWorkspaceProjectNote') }}</span>
            <span class="c2w-spacer" />
            <button type="button" class="c2w-ghost" @click="emit('close')">{{ ui('cancel') }}</button>
            <button
              type="button"
              class="c2w-primary"
              :disabled="!projectBlocks"
              @click="applyProject"
            >{{ uiFormat('codeToWorkspaceProjectApply', { count: project.files.length }) }}</button>
          </div>
        </template>

        <template v-else-if="result">
          <!-- 形态不支持是一句话能说清的事，不该伪装成一屏「未识别」：JS 的每条语句都不在
               Python 模板表里，逐条列只会让用户以为代码写错了。 -->
          <p v-if="unsupportedLanguage" class="c2w-hint c2w-hint--warn" role="alert">
            {{ ui('codeToWorkspaceUnsupportedJs') }}
          </p>

          <!-- 外来代码：识别到函数却拼不出块。逐条列「未识别」只会让用户以为自己写错，
               这里换成一句说明 + 函数名清单（§38 的结论：明确拒绝，不产半成品）。 -->
          <template v-else-if="foreignDefs.length">
            <p class="c2w-hint c2w-hint--warn" role="alert">
              {{ uiFormat('codeToWorkspaceForeignCode', { count: foreignDefs.length }) }}
            </p>
            <p class="c2w-hint">{{ uiFormat('codeToWorkspaceForeignDefs', { names: foreignNames }) }}</p>
            <p v-if="astError" class="c2w-error" role="alert">
              {{ uiFormat('codeToWorkspaceAstError', { message: astError }) }}
            </p>
          </template>

          <template v-else>
            <!-- C 路径连 AST 都没拿到时说清原因：这一段是语法超子集，不是「没识别出块」。 -->
            <p v-if="cError" class="c2w-error" role="alert">
              {{ uiFormat('codeToWorkspaceCError', { message: cError }) }}
            </p>
            <p v-else-if="astPath && astStats" class="c2w-summary">
              {{ uiFormat('codeToWorkspaceAstSummary', {
                blocks: blockTotal,
                functions: astStats.functions,
                statements: astStats.statements,
              }) }}
            </p>
            <p v-else class="c2w-summary">
              {{ uiFormat('codeToWorkspaceResult', {
                blocks: blockTotal,
                procedures: result.stats.procedures,
                topLevel: result.stats.topLevel,
                diagnostics: result.state.diagnostics.length,
              }) }}
            </p>
            <p v-if="mergedIncludes.length" class="c2w-hint">
              {{ uiFormat('codeToWorkspaceIncludesMerged', { names: mergedIncludes.join('、') }) }}
            </p>

            <!-- 语法树路径必然是有损的：翻不出来的节点必须单独警告，不然用户会以为整段都还原了。 -->
            <p v-if="astIncomplete" class="c2w-hint c2w-hint--warn" role="alert">
              {{ uiFormat('codeToWorkspaceAstIncomplete', { count: astIncomplete }) }}
            </p>
            <!-- C 子集同样有损：指针、结构体、未展开的宏都只给诊断，不给块。 -->
            <p v-else-if="cIncomplete" class="c2w-hint c2w-hint--warn" role="alert">
              {{ uiFormat('codeToWorkspaceCIncomplete', { count: cIncomplete }) }}
            </p>

            <div v-if="shownDiagnostics.length" class="c2w-diagnostics">
              <p class="c2w-diagnostics-head">
                {{ uiFormat(astPath ? 'codeToWorkspaceAstDiagnostics' : 'codeToWorkspaceDiagnostics', {
                  shown: shownDiagnostics.length,
                  total: result.state.diagnostics.length,
                }) }}
              </p>
              <ul class="c2w-diagnostics-list">
                <li v-for="(diagnostic, index) in shownDiagnostics" :key="index">
                  <span v-if="diagnostic.line" class="c2w-line">
                    {{ uiFormat('codeToWorkspaceLine', { line: diagnostic.line }) }}
                  </span>
                  <span class="c2w-reason">{{ diagnosticLabel(diagnostic) }}</span>
                  <code class="c2w-code">{{ diagnostic.text }}</code>
                  <span v-if="diagnostic.detail" class="c2w-detail">{{ diagnostic.detail }}</span>
                </li>
              </ul>
            </div>

            <!-- 模型只解释、不产出块：两类解释落在诊断之后，不参与上面任何判定。
                 缺块（没搭出来）与语义漂移（搭出来了但可能算得不一样）各成一条，
                 挂载与来源标签口径收在 CodeToWorkspaceAdvice 里。 -->
            <CodeToWorkspaceAdvice :gaps="gapSignals" :drifts="driftCases" :file-name="fileName" />

            <MissingBlockReportBar />

            <p v-if="!blockTotal" class="c2w-hint c2w-hint--warn">{{ ui('codeToWorkspaceNoBlocks') }}</p>
          </template>

          <div class="c2w-foot">
            <!-- AST 路径的说明必须与「会替换几块」并列：它描述的是这次识别**有损**，
                 不能因为按钮区已有提示就被 v-else-if 吞掉。 -->
            <span v-if="astPath" class="c2w-note">{{ ui('codeToWorkspaceAstNote') }}</span>
            <span v-if="cPath" class="c2w-note">{{ ui('codeToWorkspaceCNote') }}</span>
            <span v-if="blockTotal" class="c2w-note">
              {{ currentBlockCount
                ? uiFormat('codeToWorkspaceReplaceWarn', { count: currentBlockCount })
                : ui('codeToWorkspaceReplaceEmpty') }}
            </span>
            <span v-else-if="!unsupportedLanguage && !foreignDefs.length" class="c2w-note">{{ ui('codeToWorkspaceHintOnlyGenerated') }}</span>
            <span class="c2w-spacer" />
            <button type="button" class="c2w-ghost" @click="emit('close')">{{ ui('cancel') }}</button>
            <button
              type="button"
              class="c2w-primary"
              :disabled="!blockTotal"
              @click="apply"
            >{{ ui('codeToWorkspaceApply') }}</button>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 代码 → 工作区（用户侧 AI Helper · B 线 B1 入口）。
 *
 * 三件事按顺序发生，每一步都可停：
 *   1. 粘贴 / 选文件 → 解析（`reverseCode`）：只产出状态与诊断，**不碰画布**；
 *   2. 诊断逐条列出：认不出的语句不会被换成意思相近的块，也就不会被静默丢掉；
 *      判成 JavaScript 形态时（当前不支持）换成一句可读说明，不列逐行噪音；
 *   3. 「载入工作区」是显式动作，并写明会替换当前画布多少块——不静默覆盖用户内容。
 *
 * 载荷（160 KB 模板表）在第一次解析时才拉，解析器本身不认识 Blockly。
 */

import { computed, ref, watch } from 'vue';

import CodeToWorkspaceAdvice from '@/components/ai-helper/CodeToWorkspaceAdvice.vue';
import MissingBlockReportBar from '@/components/ai-helper/MissingBlockReportBar.vue';
import ReversedProjectSummary from '@/components/ai-helper/ReversedProjectSummary.vue';
import { useCodeToWorkspaceView } from '@/components/ai-helper/useCodeToWorkspaceView';
import { useReversedProjectIntake } from '@/components/ai-helper/useReversedProjectIntake';
import { noteMissingBlockSignals } from '@/components/ai-helper/useMissingBlockSignals';
import { ui, uiFormat } from '@/composables/locale';
import {
  collectPickedFiles,
  MAX_PICKED_BYTES,
  MAX_PICKED_FILES,
  seedCompanionTexts,
  type PickedCompanion,
} from '@/services/ai-helper/picked-files';
import { loadFieldPayload, reverseCodeAuto } from '@/services/ai-helper/reverse';
import type { ReverseCodeResult, SerializedWorkspace } from '@/services/ai-helper/reverse';
import { hasLocalInclude } from '@/services/ai-helper/reverse/c/includes';
import type { ReversedProjectPayload } from '@/services/ai-helper/reverse/c/project-record';
import { parsePythonAst } from '@/runtime/python-parse';

const props = defineProps<{
  visible: boolean;
  /** 当前画布已有多少块：只用于「将替换 N 块」的提示，不参与判定。 */
  currentBlockCount?: number;
  /** 停靠在左栏面板里（缺省入口）；false 时是中心浮层，窄屏与其它调用点仍可复用。 */
  docked?: boolean;
  /**
   * A/B 单入口路由过来的正文（非空时预填），`companions` 是本地包含的附带文件（C 线 C3.12）。
   *
   * 用 prop 而不是 shared state：预填是一次性的输入，面板关掉就该消失；
   * 留一份全局状态会让「上次导入的代码」在下次打开时阴魂不散。
   */
  intake?: { source: string; name: string; companions?: readonly PickedCompanion[] } | null;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  /** 单文件载入给 `SerializedWorkspace`；项目口径给带 `kind` 的载荷，由壳层分流。 */
  (e: 'apply', payload: SerializedWorkspace | ReversedProjectPayload): void;
}>();

/** 选文件的读取上限：参考实现通常几十 KB，超过 2 MB 多半是选错了文件。 */
const MAX_FILE_BYTES = 2 * 1024 * 1024;

const source = ref('');
const fileName = ref('');
const parsing = ref(false);
const error = ref('');
const result = ref<ReverseCodeResult | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
/** 附带文件（C 线 C3.11）：键是文件名，值是正文；本地 `#include "x.c"` 按它取正文。 */
const includeTexts = ref<ReadonlyMap<string, string>>(new Map());
const includeNames = ref<string[]>([]);
const includeInput = ref<HTMLInputElement | null>(null);
const projectInput = ref<HTMLInputElement | null>(null);
/**
 * 项目口径（C3.47）：状态与动作单列在 `useReversedProjectIntake`，面板只读它给的读数。
 * `.c` 进项目源文件、`.h` 进上下文；`.h` 不产出 block 文件。
 */
const {
  project,
  projectBusy,
  projectError,
  projectNames,
  canRunProject,
  projectBlocks,
  onProjectFiles,
  seedProjectCompanions,
  runAsProject,
  resetProject,
  projectPayload,
} = useReversedProjectIntake({ source, fileName, includeTexts });
/** 只有源码里出现双引号形式的 `#include` 时才需要附带文件（尖括号是系统头，没有正文可给）。 */
const needsIncludes = computed(() => hasLocalInclude(source.value));
const mergedIncludes = computed(() => result.value?.cIncludes ?? []);

// 派生视图（路径判别、诊断标签、扩展名提示）单列在组合函数里，面板模板与样式已近 500 行上限。
const {
  blockTotal,
  gapSignals,
  driftCases,
  shownDiagnostics,
  unsupportedLanguage,
  foreignDefs,
  astPath,
  astStats,
  astError,
  cPath,
  cError,
  cIncomplete,
  astIncomplete,
  diagnosticLabel,
  foreignNames,
  languageFromFileName,
} = useCodeToWorkspaceView(result, fileName);

function resetResult(): void {
  result.value = null;
  error.value = '';
  resetProject();
}

/**
 * 单入口路由的预填：只覆盖正文与文件名，不自动解析。
 *
 * 不自动解析是刻意的——B 线的判据是「诊断先看、载入后点」，替用户按下解析
 * 等于替他跳过了一次检查。`immediate` 让「先路由、后挂载」也能生效。
 */
watch(
  () => props.intake,
  (value) => {
    if (!value) return;
    source.value = value.source;
    fileName.value = value.name;
    // 单入口里选过的附带文件一并接过来（C 线 C3.12）：不接，B 面就又要人再选一遍，
    // 或者那一行 `#include` 只能停在「未展开」。
    const seeded = seedCompanionTexts(value.companions);
    includeTexts.value = seeded.texts;
    includeNames.value = seeded.names;
    // 单入口里选过的 `.c` 同时是项目源文件（C3.47）：项目口径下不必再选一遍。
    seedProjectCompanions(value.companions);
    resetResult();
  },
  { immediate: true },
);

async function onFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  resetResult();
  if (file.size > MAX_FILE_BYTES) {
    fileName.value = file.name;
    error.value = uiFormat('codeToWorkspaceFileTooBig', {
      kb: Math.round(MAX_FILE_BYTES / 1024),
    });
    return;
  }
  try {
    source.value = await file.text();
    fileName.value = file.name;
  } catch (cause) {
    fileName.value = file.name;
    error.value = uiFormat('codeToWorkspaceParseFailed', {
      message: cause instanceof Error ? cause.message : String(cause),
    });
  }
}

/**
 * 附带文件：一次可以选多个，按文件名建表（浏览器里没有目录语义）。
 *
 * 只读正文、不解析：能不能用上由源码里的 `#include` 决定，面板不替它猜。超限、读失败与
 * 超出数量按**文件名**报一句——只说「文件过大」而不说是哪个，用户没法决定该换哪一个文件。
 * 读取本身走 `collectPickedFiles`（与单入口同一段代码，上限与失败口径不会两样）：上限是
 * 附带文件的 8 个，超出部分必须有提示，不能静默丢掉。
 */
async function onIncludeFiles(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = '';
  if (!files.length) return;
  resetResult();
  const picked = await collectPickedFiles(files, { maxFiles: MAX_PICKED_FILES });
  includeTexts.value = picked.texts;
  includeNames.value = [...picked.names];
  if (picked.ignored.length) {
    error.value = uiFormat('includesTooMany', {
      max: MAX_PICKED_FILES,
      count: picked.ignored.length,
      names: picked.ignored.slice(0, 5).join('、'),
    });
  } else if (picked.tooLarge.length) {
    error.value = uiFormat('includesTooLarge', {
      kb: Math.round(MAX_PICKED_BYTES / 1024),
      names: picked.tooLarge.join('、'),
    });
  } else if (picked.failed.length) {
    error.value = uiFormat('includesReadFailed', {
      names: picked.failed.map((item) => item.name).join('、'),
    });
  }
}

async function parse(): Promise<void> {
  if (parsing.value || !source.value.trim()) return;
  parsing.value = true;
  resetResult();
  try {
    const payload = await loadFieldPayload();
    // 模板优先、AST 兜底、C 单独一路：见 reverseCodeAuto 的注释（模板能回填字段取值，
    // AST 只还原结构，C 走子集解析器）。
    result.value = await reverseCodeAuto(source.value, payload, {
      astRunner: (script) => parsePythonAst(script),
      language: languageFromFileName(),
      cIncludes: includeTexts.value,
      cFileName: fileName.value.trim(),
    });
    // 会话级缺块计数（活动条徽标）：只记「现有块表达不了」的那几类诊断，
    // 语义漂移不算缺块。来源用文件名，粘贴的代码单独一个标签。
    noteMissingBlockSignals(
      fileName.value.trim() || ui('missingBlockSourcePasted'),
      result.value.state.diagnostics,
    );
  } catch (cause) {
    error.value = uiFormat('codeToWorkspaceParseFailed', {
      message: cause instanceof Error ? cause.message : String(cause),
    });
  } finally {
    parsing.value = false;
  }
}

function apply(): void {
  if (!result.value || !blockTotal.value) return;
  emit('apply', result.value.state);
}

/** 项目载入：载荷带 `kind`，壳层据此写库 + 导航，不覆盖当前画布。 */
function applyProject(): void {
  const payload = projectPayload();
  if (payload) emit('apply', payload);
}
</script>

<style scoped src="./code-to-workspace-dialog.css"></style>
