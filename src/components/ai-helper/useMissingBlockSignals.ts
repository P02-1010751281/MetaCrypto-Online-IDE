/**
 * 会话内的缺块信号（用户侧 AI Helper · B 线 · 面板徽标的数据源）
 *
 * 为什么是模块级单例而不是 props 链：徽标挂在活动条第 4 个入口（`EditorSidebar`），
 * 信号产生在 B 线面板里，两者不相邻；`App.vue` 已经贴着 500 行上限，再往上加状态
 * 会破「单文件 ≤ 500 行」的约定。这里的状态只在内存里活一次会话，不落 localStorage、
 * 不落 IndexedDB——关掉页面就没了，与「本次会话检出」的措辞一致。
 *
 * 生命周期：按**来源**覆盖。重解析同一个文件时，该文件旧的结果整批替换；解析后
 * 没有缺块信号的文件会把该来源清掉，不让计数残留上一轮的数字。
 */
import { computed, ref } from 'vue';

import { collectMissingBlockSignals } from '@/services/ai-helper/missing-block-signals';
import type { MissingBlockSignal } from '@/services/ai-helper/missing-block-signals';
import type { SerializeDiagnostic } from '@/services/ai-helper/reverse/serialize';

const byFile = new Map<string, MissingBlockSignal[]>();
const signals = ref<MissingBlockSignal[]>([]);

function publish(): void {
  signals.value = [...byFile.values()].flat();
}

/** 记下一次解析的结果（同一来源覆盖，不累加）。 */
export function noteMissingBlockSignals(file: string, diagnostics: readonly SerializeDiagnostic[]): void {
  const collected = collectMissingBlockSignals(file, diagnostics);
  if (collected.length) byFile.set(file, collected);
  else byFile.delete(file);
  publish();
}

/** 清空本次会话的信号（「重来一份」时用；不提供给普通用户的常驻按钮）。 */
export function clearMissingBlockSignals(): void {
  byFile.clear();
  publish();
}

export const missingBlockSignals = computed<MissingBlockSignal[]>(() => signals.value);
export const missingBlockSignalCount = computed<number>(() => signals.value.length);
