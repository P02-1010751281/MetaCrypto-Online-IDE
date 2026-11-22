<template>
  <!-- A/B 单入口（PLAN P5）：用户拿一份文件进来，先按扩展名/内容判别，判别结果
       **对用户可见且可改**——开关是预填，不是锁定。两条线各自的界面不改：
       这里只做判别与路由，选「代码」交给 B 线面板（带预填），选「文档」交给 A 线面板。 -->
  <div
    v-if="visible"
    :class="docked ? 'ip-dock' : 'ip-overlay'"
    @click.self="docked ? undefined : emit('close')"
    @keydown.esc="emit('close')"
  >
    <div class="ip" role="dialog" :aria-modal="!docked" :aria-label="ui('intakeTitle')">
      <div class="section-head section-head--divided">
        <span class="section-title">{{ ui('intakeTitle') }}</span>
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

      <div class="ip-body">
        <p class="ip-intro">{{ ui('intakeIntro') }}</p>

        <!-- 会话内的缺块信号：B 线检出「现有块表达不了」时才有内容，
             徽标点进来就能在这里导出证据报告（纯前端 Blob 下载）。 -->
        <MissingBlockReportBar />

        <div class="ip-source">
          <label class="ip-file">
            <input
              ref="fileInput"
              type="file"
              accept=".pdf,.md,.markdown,.txt,.tex,.docx,.rst,.c,.h,.cpp,.cc,.cxx,.hpp,.py,.js,.mjs,.ts,.tsx,.rs,.go"
              class="ip-file-input"
              @change="onFile"
            />
            <span class="ip-file-btn">{{ ui('intakePickFile') }}</span>
          </label>
          <!-- 目录导入（C3.49）：整个参考实现一次选进来。只读 `.c` / `.h`，主文件进输入框，
               其余作为项目文件随载荷带过去；浏览器给的 `webkitRelativePath` 就是文件身份，
               所以 `src/a.c` 与 `test/a.c` 不会互相覆盖。 -->
          <label class="ip-file">
            <input
              ref="dirInput"
              type="file"
              webkitdirectory
              class="ip-file-input"
              @change="onDirectory"
            />
            <span class="ip-file-btn">{{ ui('intakePickDir') }}</span>
          </label>
          <span v-if="fileName" class="ip-file-name" :title="fileName">{{ fileName }}</span>
        </div>

        <textarea
          v-model="source"
          class="ip-text"
          spellcheck="false"
          :placeholder="ui('intakePlaceholder')"
          :aria-label="ui('intakePlaceholder')"
          @input="onText"
        />

        <div v-if="directory" class="ip-source">
          <span class="ip-file-name" :title="directory.names.join('、')">
            {{ uiFormat('intakeDirPicked', { count: directory.count, main: fileName }) }}
          </span>
        </div>

        <!-- 改指主文件（C3.50）：目录里有多份 `.c` 时，进输入框的那一份可以换。
             只列源文件——头文件不产出 block 文件，点了也只会在 B 面报「没有源文件」。 -->
        <div v-if="directory && directory.sources.length > 1" class="ip-dir-main">
          <span class="ip-file-name">{{ ui('intakeDirMainHint') }}</span>
          <div class="ip-dir-files" role="group" :aria-label="ui('intakeDirMainHint')">
            <button
              v-for="name in directory.sources"
              :key="name"
              type="button"
              class="ip-dir-file"
              :class="{ 'ip-dir-file--on': name === fileName }"
              :aria-pressed="name === fileName"
              :title="name"
              @click="pickMain(name)"
            >{{ name }}</button>
          </div>
        </div>

        <!-- 本地包含（C 线 C3.11）：主文件里出现 `#include "x.c"` 时才露出。浏览器没有文件
             系统，被包含文件的正文只能由用户一并选进来；在这里给比路由到 B 面再选少一次往返，
             判据仍是同一条（`hasLocalInclude`），不存在「入口要了文件、合并却不认」。 -->
        <div v-if="needsIncludes && !directory" class="ip-source">
          <label class="ip-file">
            <input
              ref="includeInput"
              type="file"
              multiple
              accept=".c,.h,.cc,.cpp,.cxx,.hpp,.hh"
              class="ip-file-input"
              @change="onIncludeFiles"
            />
            <span class="ip-file-btn">{{ ui('intakePickIncludes') }}</span>
          </label>
          <span v-if="includeNames.length" class="ip-file-name" :title="includeNames.join('、')">
            {{ uiFormat('intakeIncludesPicked', { count: includeNames.length, names: includeNames.join('、') }) }}
          </span>
          <span v-else class="ip-file-name">{{ ui('intakeIncludesHint') }}</span>
        </div>

        <p class="ip-verdict" role="status">
          <span class="ip-verdict-label">{{ ui('intakeVerdict') }}</span>
          <span class="ip-verdict-kind">{{ kindLabel }}</span>
          <span v-if="evidence" class="ip-verdict-evidence">{{ evidence }}</span>
          <span v-if="overridden" class="ip-verdict-note">{{ ui('intakeOverridden') }}</span>
        </p>

        <div class="ip-switch" role="group" :aria-label="ui('intakeSwitchLabel')">
          <button
            type="button"
            class="ip-choice"
            :class="{ 'ip-choice--on': kind === 'doc' }"
            :aria-pressed="kind === 'doc'"
            @click="choose('doc')"
          >{{ ui('intakeKindDoc') }}</button>
          <button
            type="button"
            class="ip-choice"
            :class="{ 'ip-choice--on': kind === 'code' }"
            :aria-pressed="kind === 'code'"
            @click="choose('code')"
          >{{ ui('intakeKindCode') }}</button>
        </div>

        <p v-if="kind === 'unknown'" class="ip-hint ip-hint--warn" role="alert">
          {{ ui('intakeUnknownHint') }}
        </p>
        <p v-else-if="kind === 'doc'" class="ip-hint">{{ ui('intakeDocHint') }}</p>
        <p v-else class="ip-hint">{{ ui('intakeCodeHint') }}</p>
        <p v-if="error" class="ip-error" role="alert">{{ error }}</p>

        <div class="ip-foot">
          <span class="ip-spacer" />
          <button type="button" class="ip-ghost" @click="emit('close')">{{ ui('cancel') }}</button>
          <button
            type="button"
            class="ip-primary"
            :disabled="!canContinue"
            @click="confirm"
          >{{ ui('intakeContinue') }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * A/B 单入口的面板（PLAN §3.1 / P5）。
 *
 * 三件事：
 *   1. 收一份输入（选文件，或直接粘贴）；
 *   2. 调 `detectIntake` 预填「文档 / 代码」开关——判别结果是**可见**的（给依据）；
 *   3. 用户确认后路由：代码 → B 线面板（带预填正文），文档 → A 线面板。
 *
 * 刻意不在这里做解析：B 线要等用户看过诊断才载入，A 线只处理已登记的标准。
 * 这一层只回答「这份东西该去哪条线」，越权做第二件事就会把两条线的判据搅在一起。
 *
 * 唯一多带的一样是**本地包含的附带文件**（C 线 C3.11/C3.12）：它是主文件的一部分，不是
 * 第二份输入——路由时不带过去，B 面就只能把 `#include "x.c"` 停在「未展开」。读取、上限与
 * 失败记录都走 `collectPickedFiles`，与 B 面那份是同一段代码；这部分状态与动作在
 * `useIntakePickedFiles`，本文件只做判别与路由，守住单文件 500 行约定。
 */
import { computed, ref } from 'vue';

import MissingBlockReportBar from '@/components/ai-helper/MissingBlockReportBar.vue';
import { useIntakePickedFiles } from '@/components/ai-helper/useIntakePickedFiles';
import { ui, uiFormat } from '@/composables/locale';
import { detectIntake, isBinaryDoc, type IntakeKind } from '@/services/ai-helper/intake';
import type { PickedCompanion } from '@/services/ai-helper/picked-files';

defineProps<{
  visible: boolean;
  /** 停靠在左栏面板里（缺省）；false 时是中心浮层。 */
  docked?: boolean;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'route-code', payload: { source: string; name: string; companions: PickedCompanion[] }): void;
  (e: 'route-doc', payload: { name: string; text: string }): void;
}>();

/** 与 B 线面板同一口径：参考实现通常几十 KB，超过 2 MB 多半是选错了文件。 */
const MAX_FILE_BYTES = 2 * 1024 * 1024;

const source = ref('');
const fileName = ref('');
const error = ref('');
/** 用户显式改过开关就以用户为准；只按判别结果预填（PLAN：判别不锁定）。 */
const chosen = ref<IntakeKind | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);

const verdict = computed(() => detectIntake({ name: fileName.value, text: source.value }));
/** 没被用户改过时跟着判别走；改过就固定。 */
const kind = computed<IntakeKind>(() => chosen.value ?? verdict.value.kind);

const kindLabel = computed(() => {
  if (kind.value === 'doc') return ui('intakeKindDoc');
  if (kind.value === 'code') return ui('intakeKindCode');
  return ui('intakeKindUnknown');
});

/** 依据按当前显示的类别取：用户改成代码后，展示的是「为什么像代码」。 */
const evidence = computed(() => {
  const items = verdict.value.evidence;
  if (!items.length) return '';
  return items.join(ui('intakeEvidenceJoin'));
});

/** 用户改判过：机器判的是另一类。界面上要能看出「这是你改的」，不是判别说的。 */
const overridden = computed(() => chosen.value !== null && chosen.value !== verdict.value.kind);

const hasInput = computed(() => fileName.value.length > 0 || source.value.trim().length > 0);
const canContinue = computed(() => {
  if (!hasInput.value) return false;
  if (kind.value === 'unknown') return false;
  // 走 B 线必须有正文；只选了 PDF/DOCX 不可能走代码，开关也不该给出这条假路。
  if (kind.value === 'code') return source.value.trim().length > 0;
  return true;
});

/**
 * 附带文件与目录导入（C 线 C3.11/C3.12/C3.49/C3.50）。
 *
 * 状态与动作拆在组合函数里：面板只剩「收输入 → 判别 → 路由」，这段逻辑与判别无关，
 * 留在模板文件里会把单文件推过 500 行约定。
 */
const {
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
} = useIntakePickedFiles({ source, fileName, chosen, kind, error });

function onText(): void {
  chosen.value = null;
  error.value = '';
}

function choose(next: IntakeKind): void {
  if (next === 'unknown') return;
  chosen.value = next;
  error.value = '';
}

async function onFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  error.value = '';
  chosen.value = null;
  fileName.value = file.name;
  source.value = '';
  clearIncludes();
  // 二进制文档不读正文：解出来是乱码，喂给内容判据只会误判（判别内核也只按扩展名）。
  if (isBinaryDoc(file.name)) return;
  if (file.size > MAX_FILE_BYTES) {
    error.value = ui('intakeFileTooLarge');
    return;
  }
  try {
    source.value = await file.text();
  } catch (readError) {
    error.value = `${ui('intakeReadFailed')}${readError instanceof Error ? readError.message : String(readError)}`;
  }
}

function confirm(): void {
  if (!canContinue.value) return;
  if (kind.value === 'code') {
    emit('route-code', {
      source: source.value,
      name: fileName.value,
      companions: companions.value,
    });
    return;
  }
  // 文档路由带上正文：A 线只用它按编号认条目，二进制（PDF/DOCX）本来就没读，这里自然是空串。
  emit('route-doc', { name: fileName.value, text: source.value });
}
</script>

<style scoped src="./intake-panel.css"></style>
