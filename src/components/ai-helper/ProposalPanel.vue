<template>
  <div
    v-if="visible"
    :class="docked ? 'pp-dock' : 'pp-overlay'"
    @click.self="docked ? undefined : emit('close')"
    @keydown.esc="onEscape"
  >
    <div class="pp" role="dialog" :aria-modal="!docked" :aria-label="ui('proposalPanel')" data-testid="proposal-panel">
      <div class="section-head section-head--divided">
        <span class="section-title">{{ ui('proposalPanel') }}</span>
        <div class="section-actions">
          <button class="ghost-btn" type="button" :title="ui('closePanel')" :aria-label="ui('closePanel')" @click="cancelConfirm(); emit('close')">×</button>
        </div>
      </div>

      <div class="pp-body">
        <p v-if="!canImport" class="pp-hint pp-hint--warn" role="alert">{{ ui('proposalNoProject') }}</p>

        <div class="pp-import">
          <label class="pp-file" data-testid="proposal-import">
            <input
              ref="fileInput"
              class="pp-file-input"
              type="file"
              accept=".json,application/json"
              data-testid="proposal-file"
              :disabled="busy"
              @change="onFile"
            />
            <span class="pp-file-btn">{{ ui('proposalPickFile') }}</span>
          </label>
          <span class="pp-import-title">{{ ui('proposalImport') }}</span>
          <span v-if="fileName" class="pp-file-name" :title="fileName">{{ fileName }}</span>
          <span class="pp-spacer" />
          <button v-if="fileName || proposal || parseError || problems.length" type="button" class="pp-ghost" :disabled="busy" @click="clearProposal">{{ ui('proposalClear') }}</button>
        </div>

        <p v-if="readError" class="pp-error" role="alert">{{ readError }}</p>

        <div v-if="parseError || problems.length" class="pp-problems" data-testid="proposal-problems" role="alert">
          <p v-if="parseError" class="pp-problems-title">{{ uiFormat('proposalParseError', { message: parseError }) }}</p>
          <template v-else>
            <p class="pp-problems-title">{{ uiFormat('proposalProblemTitle', { count: problems.length }) }}</p>
            <ul class="pp-problem-list">
              <li v-for="(problem, index) in problems" :key="index">{{ formatProposalProblem(problem) }}</li>
            </ul>
          </template>
        </div>

        <p v-if="!proposal && !parseError && !problems.length && !readError" class="pp-intro">{{ ui('proposalEmpty') }}</p>

        <template v-if="proposal">
          <div v-if="summary" class="pp-summary" data-testid="proposal-summary">
            <p class="pp-summary-main">
              {{ uiFormat('proposalSummary', { actions: summary.actions, low: summary.low, medium: summary.medium, high: summary.high }) }}
            </p>
            <p v-if="summary.deleteBlocks > 0" class="pp-summary-extra">{{ uiFormat('proposalDeleteCount', { count: summary.deleteBlocks }) }}</p>
            <p v-if="summary.files.length > 0" class="pp-summary-extra">{{ uiFormat('proposalFilesCount', { count: summary.files.length }) }}</p>
          </div>

          <div v-if="unsupported.length" class="pp-unsupported" data-testid="proposal-unsupported" role="note">
            <p class="pp-unsupported-title">{{ ui('proposalUnsupportedTitle') }}</p>
            <ul class="pp-unsupported-list">
              <li v-for="item in unsupported" :key="item.index" class="pp-unsupported-item">
                <span>{{ unsupportedReason(item.index) }}</span>
                <code v-if="targetOf(item.index)">{{ targetOf(item.index) }}</code>
              </li>
            </ul>
          </div>

          <ul class="pp-actions">
            <li v-for="(action, index) in actions" :key="index" class="pp-action" :class="{ 'pp-action--off': rowDisabled(index) }">
              <label class="pp-row">
                <input
                  class="pp-check"
                  type="checkbox"
                  data-testid="proposal-checkbox"
                  :data-index="index"
                  :checked="selected.includes(index)"
                  :disabled="rowDisabled(index)"
                  @change="toggle(index)"
                />
                <span class="pp-badge" :class="`pp-badge--${dangerOf(action)}`">{{ dangerLabel(action) }}</span>
                <span class="pp-kind">{{ ui(ACTION_LABEL_KEYS[action.kind]) }}</span>
                <span class="pp-target" :title="targetOf(index)">{{ targetOf(index) }}</span>
                <span v-if="isUnsupported(index)" class="pp-row-note">{{ unsupportedReason(index) }}</span>
                <span v-if="failDetail(index)" class="pp-fail">{{ failDetail(index) }}</span>
              </label>
            </li>
          </ul>

          <div class="pp-select">
            <button type="button" class="pp-ghost" :disabled="busy || appliedOnce" @click="selectAll">{{ ui('proposalSelectAll') }}</button>
            <button type="button" class="pp-ghost" :disabled="busy || appliedOnce" @click="clearSelection">{{ ui('proposalClearSelection') }}</button>
            <span class="pp-selected">{{ uiFormat('proposalSelected', { count: selected.length, total: actions.length }) }}</span>
          </div>

          <div class="pp-apply-row">
            <span v-if="message" class="pp-hint pp-hint--warn" role="alert">{{ message }}</span>
            <span class="pp-spacer" />
            <button type="button" class="pp-primary" data-testid="proposal-apply" :disabled="busy || appliedOnce" @click="requestApply">{{ ui('proposalApply') }}</button>
          </div>
        </template>

        <div v-if="attemptBlocked || outcome" class="pp-result" data-testid="proposal-result" role="status">
          <p v-if="attemptBlocked">{{ ui('proposalBlocked') }}</p>
          <template v-else-if="outcome">
            <template v-if="outcome.result.status === 'applied'">
              <p class="pp-result-main">{{ uiFormat('proposalApplied', { applied: appliedCount, skipped: skippedCount }) }}</p>
              <p>{{ ui('proposalAppliedDetail') }}</p>
              <p v-if="!outcome.auditWritten" class="pp-warn">{{ ui('proposalAuditLost') }}</p>
            </template>
            <p v-else-if="outcome.result.status === 'refused'">{{ ui('proposalRefused') }}</p>
            <template v-else>
              <p v-if="outcome.result.rolledBack">{{ uiFormat('proposalAborted', { index: failedIndex }) }}</p>
              <p v-else>{{ ui('proposalAbortNoRollback') }}</p>
            </template>
            <p v-if="undone" class="pp-ok">{{ ui('proposalUndone') }}</p>
            <p v-else-if="undoError" class="pp-error">{{ ui('proposalUndoFailed') }}</p>
            <button v-if="canUndo" type="button" class="pp-ghost pp-undo" data-testid="proposal-undo" :disabled="busy" @click="undo">{{ ui('proposalUndo') }}</button>
          </template>
        </div>
      </div>
    </div>

    <div v-if="confirmOpen" class="pp-confirm-overlay" @click.self="cancelConfirm">
      <div class="pp-confirm" data-testid="proposal-confirm" role="dialog" aria-modal="true" :aria-label="ui('proposalConfirmTitle')">
        <p class="pp-confirm-title">{{ ui('proposalConfirmTitle') }}</p>
        <p class="pp-confirm-body">{{ ui('proposalConfirmBody') }}</p>
        <ul class="pp-confirm-list">
          <li v-for="item in confirmItems" :key="item.index">{{ item.text }}</li>
        </ul>
        <div class="pp-confirm-foot">
          <button type="button" class="pp-ghost" :disabled="busy" @click="cancelConfirm">{{ ui('proposalCancel') }}</button>
          <button type="button" class="pp-primary" data-testid="proposal-confirm-ok" :disabled="busy" @click="confirmApply">{{ ui('proposalConfirmOk') }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * D-3 提案卡片（表现层）。解析、校验、不支持判定、落地与撤销全在
 * `services/ai-helper/copilot/session`，这里不复制判据；默认全不勾（提案是建议，不是待执行
 * 队列），高危动作在调 `applySelection` 之前先确认，`doubleConfirmed` 只带被勾选的高危下标。
 */
import { computed, ref } from 'vue';
import type * as Blockly from 'blockly/core';

import { ui, uiFormat } from '@/composables/locale';
import {
  CONTRACT_CATALOG, createAuditDbPort, createSnapshotPort, dangerOf, formatProposalProblem,
  type Action, type ActionKind, type ActionProposal, type Digest, type ProposalProblem,
  type ProposalScope, type ProposalSummary,
} from '@/services/ai-helper/action';
import { createBlocklyCanvas, listExistingBlocks } from '@/services/ai-helper/copilot/canvas';
import {
  actionTarget, applySelection, highRiskIndexes, readProposal, replaceBlockCount, undoApplied,
  unsupportedActions, type ApplyDeps, type ApplyOutcome,
} from '@/services/ai-helper/copilot/session';

const props = defineProps<{
  visible: boolean;
  docked: boolean;
  workspace: Blockly.WorkspaceSvg | null;
  scope: ProposalScope | null;
  /** 生成并运行当前画布；未注入 = 本会话不支持 editor.run。 */
  runWorkspace?: () => boolean | Promise<boolean>;
  /** 画布被整份载入后不会发 Blockly change 事件（载入时事件是关的），统计与脏标记要显式刷新。 */
  workspaceChanged?: () => void;
  notify?: (message: string, tone?: 'info' | 'error') => void;
}>();

const emit = defineEmits<{ close: [] }>();
/** 审计库的创建是幂等的，但只该发生一次：模块级单例与浏览器会话同寿。 */
const auditPort = createAuditDbPort(globalThis.indexedDB);
const digest: Digest = async (text) => {
  const buffer = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buffer)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
};

const ACTION_LABEL_KEYS: Record<ActionKind, string> = {
  'workspace.insertBlock': 'actionInsertBlock',
  'workspace.connect': 'actionConnect',
  'workspace.setField': 'actionSetField',
  'workspace.deleteBlock': 'actionDeleteBlock',
  'workspace.replace': 'actionReplace',
  'editor.run': 'actionRun',
  'file.write': 'actionWriteFile',
};
const DANGER_LABEL_KEYS: Record<'low' | 'medium' | 'high', string> = {
  low: 'dangerLow',
  medium: 'dangerMedium',
  high: 'dangerHigh',
};
const fileInput = ref<HTMLInputElement | null>(null);
const fileName = ref('');
const proposal = ref<ActionProposal | null>(null);
const summary = ref<ProposalSummary | null>(null);
const problems = ref<ProposalProblem[]>([]);
const parseError = ref('');
const readError = ref('');
const selected = ref<number[]>([]);
const busy = ref(false);
const message = ref('');
const outcome = ref<ApplyOutcome | null>(null);
const attemptBlocked = ref(false);
const appliedOnce = ref(false);
const undone = ref(false);
const undoError = ref(false);
const confirmOpen = ref(false);
const pendingSelection = ref<number[]>([]);
/** 连续选文件时只认最后一次读取的结果（`file.text()` 是异步的）。 */
let importSeq = 0;
const nowIso = (): string => new Date().toISOString();
const canImport = computed(() => Boolean(props.workspace && props.scope));
const actions = computed<readonly Action[]>(() => proposal.value?.actions ?? []);
const unsupported = computed(() => {
  const current = proposal.value;
  return current ? unsupportedActions(current, supportFacts()) : [];
});
const unsupportedSet = computed(() => new Set(unsupported.value.map((item) => item.index)));
/** 本会话的端口能力是固定事实：界面禁用与落地层拒绝引用同一份。 */
function supportFacts(): { run: boolean; fileWrite: boolean } {
  return { run: Boolean(props.runWorkspace), fileWrite: false };
}

const isUnsupported = (index: number): boolean => unsupportedSet.value.has(index);

function unsupportedReason(index: number): string {
  const item = unsupported.value.find((entry) => entry.index === index);
  if (!item) return '';
  return item.kind === 'editor.run' ? ui('proposalUnsupportedRun') : ui('proposalUnsupportedWrite');
}

function dangerLabel(action: Action): string {
  return ui(DANGER_LABEL_KEYS[dangerOf(action)]);
}

function targetOf(index: number): string {
  const action = proposal.value?.actions[index];
  if (!action) return '';
  // 替换的目标是块数：`actionTarget` 给数据串（"1 blocks"），界面这列要单位随语言走。
  if (action.kind === 'workspace.replace') {
    return uiFormat('proposalBlockCount', { count: replaceBlockCount(action.state) });
  }
  return actionTarget(action);
}

function rowDisabled(index: number): boolean {
  return busy.value || appliedOnce.value || isUnsupported(index);
}

function toggle(index: number): void {
  if (rowDisabled(index)) return;
  const at = selected.value.indexOf(index);
  if (at >= 0) selected.value.splice(at, 1);
  else selected.value.push(index);
}

function selectAll(): void {
  if (!proposal.value || busy.value || appliedOnce.value) return;
  selected.value = proposal.value.actions.map((_, index) => index).filter((index) => !isUnsupported(index));
}

function clearSelection(): void {
  if (busy.value || appliedOnce.value) return;
  selected.value = [];
}

function countStatus(status: 'applied' | 'skipped'): number {
  return outcome.value?.result.actions.filter((action) => action.status === status).length ?? 0;
}

const appliedCount = computed(() => countStatus('applied'));
const skippedCount = computed(() => countStatus('skipped'));
const failedIndex = computed(() => {
  const failed = outcome.value?.result.actions.find((action) => action.status === 'failed');
  return (failed?.index ?? 0) + 1;
});
/** `aborted` 且回滚失败时，快照是唯一可重试的基线，撤销按钮必须留着。 */
const canUndo = computed(() => {
  const result = outcome.value?.result;
  if (!result || result.snapshot === null || undone.value) return false;
  return result.status === 'applied' || (result.status === 'aborted' && !result.rolledBack);
});

function failDetail(index: number): string {
  const entry = outcome.value?.result.actions.find((action) => action.index === index);
  if (!entry || entry.status !== 'failed' || !entry.detail) return '';
  return uiFormat('proposalFailDetail', { index: index + 1, detail: entry.detail });
}

const confirmItems = computed(() => {
  const current = proposal.value;
  if (!current) return [];
  return pendingSelection.value
    .filter((index) => dangerOf(current.actions[index]) === 'high')
    .map((index) => ({ index, text: confirmText(current.actions[index]) }));
});

function confirmText(action: Action): string {
  if (action.kind === 'workspace.replace') {
    return uiFormat('proposalConfirmReplace', { count: replaceBlockCount(action.state) });
  }
  if (action.kind === 'editor.run') return ui('proposalConfirmRun');
  if (action.kind === 'file.write') return uiFormat('proposalConfirmWrite', { path: action.path });
  return actionTarget(action);
}

function notifyUser(text: string, tone: 'info' | 'error' = 'info'): void {
  props.notify?.(text, tone);
}

function buildDeps(workspace: Blockly.Workspace): ApplyDeps {
  const canvas = createBlocklyCanvas(workspace);
  const runHandle = props.runWorkspace;
  const runPort = runHandle ? { run: () => runHandle() } : { run: () => false };
  return {
    ports: { canvas, run: runPort, files: { write: () => false } },
    snapshot: createSnapshotPort(canvas, nowIso),
    audit: auditPort,
    digest,
    support: supportFacts(),
    now: nowIso,
  };
}

function requestApply(): void {
  const current = proposal.value;
  if (!current || busy.value || appliedOnce.value) return;
  message.value = '';
  const selection = [...selected.value].sort((left, right) => left - right);
  if (!selection.length) {
    message.value = ui('proposalNoSelection');
    return;
  }
  const high = new Set(highRiskIndexes(current));
  if (selection.some((index) => high.has(index))) {
    pendingSelection.value = selection;
    confirmOpen.value = true;
    return;
  }
  void applyNow(selection, []);
}

function confirmApply(): void {
  if (busy.value) return;
  const current = proposal.value;
  const selection = [...pendingSelection.value];
  confirmOpen.value = false;
  pendingSelection.value = [];
  if (!current || !selection.length) return;
  const high = new Set(highRiskIndexes(current));
  void applyNow(selection, selection.filter((index) => high.has(index)));
}

function cancelConfirm(): void {
  confirmOpen.value = false;
  pendingSelection.value = [];
}

function onEscape(): void {
  if (confirmOpen.value) {
    cancelConfirm();
    return;
  }
  emit('close');
}

async function applyNow(selection: number[], doubleConfirmed: number[]): Promise<void> {
  const current = proposal.value;
  const workspace = props.workspace;
  if (!current || busy.value) return;
  if (!workspace) {
    message.value = ui('proposalNoProject');
    return;
  }
  busy.value = true;
  message.value = '';
  outcome.value = null;
  attemptBlocked.value = false;
  undone.value = false;
  undoError.value = false;
  try {
    const attempt = await applySelection(current, selection, doubleConfirmed, buildDeps(workspace));
    if (attempt.status === 'blocked') {
      attemptBlocked.value = true;
      notifyUser(ui('proposalBlocked'), 'error');
      return;
    }
    outcome.value = attempt.outcome;
    props.workspaceChanged?.();
    const status = attempt.outcome.result.status;
    if (status === 'applied') {
      selected.value = [];
      appliedOnce.value = true;
      notifyUser(uiFormat('proposalApplied', { applied: appliedCount.value, skipped: skippedCount.value }));
      return;
    }
    if (status === 'refused') {
      notifyUser(ui('proposalRefused'), 'error');
      return;
    }
    notifyUser(
      attempt.outcome.result.rolledBack
        ? uiFormat('proposalAborted', { index: failedIndex.value })
        : ui('proposalAbortNoRollback'),
      'error',
    );
  } finally {
    busy.value = false;
  }
}

async function undo(): Promise<void> {
  const result = outcome.value?.result;
  const workspace = props.workspace;
  if (!result || !workspace || busy.value) return;
  busy.value = true;
  const restored = undoApplied(result, createSnapshotPort(createBlocklyCanvas(workspace), nowIso));
  busy.value = false;
  if (restored) {
    props.workspaceChanged?.();
    undone.value = true;
    undoError.value = false;
    notifyUser(ui('proposalUndone'));
    return;
  }
  undoError.value = true;
  notifyUser(ui('proposalUndoFailed'), 'error');
}

function resetImported(): void {
  proposal.value = null;
  summary.value = null;
  problems.value = [];
  parseError.value = '';
  readError.value = '';
  selected.value = [];
  outcome.value = null;
  attemptBlocked.value = false;
  appliedOnce.value = false;
  undone.value = false;
  undoError.value = false;
  message.value = '';
  confirmOpen.value = false;
  pendingSelection.value = [];
}

async function onFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const seq = ++importSeq;
  resetImported();
  fileName.value = file.name;
  const workspace = props.workspace;
  const scope = props.scope;
  if (!workspace || !scope) {
    fileName.value = '';
    input.value = '';
    return;
  }
  let text: string;
  try {
    text = await file.text();
  } catch (error) {
    if (seq === importSeq) readError.value = error instanceof Error ? error.message : String(error);
    input.value = '';
    return;
  }
  if (seq !== importSeq) return;
  const read = readProposal(text, {
    scope,
    catalog: CONTRACT_CATALOG,
    existingBlocks: listExistingBlocks(workspace),
  });
  if (!read.ok) {
    parseError.value = read.parseError ?? '';
    problems.value = [...read.problems];
  } else {
    proposal.value = read.proposal;
    summary.value = read.summary;
  }
  input.value = '';
}

function clearProposal(): void {
  if (busy.value) return;
  importSeq += 1;
  resetImported();
  fileName.value = '';
  if (fileInput.value) fileInput.value.value = '';
}
</script>

<style scoped src="./proposal-panel.css"></style>
