/**
 * 代码 → 工作区面板的派生视图（B 线 B1 / C 线 C3）。
 *
 * 面板本身只负责输入、动作与模板；「这次结果该怎么解释」全是纯派生：
 *   - 这次走的是哪条路径（模板 / Python AST / C 子集），各自的失败原因与有损提示不同；
 *   - 诊断的显示标签（`unresolved`/`unsupported` 与 `semantic-drift` 是两件事）；
 *   - 文件扩展名给出的语言提示（`.c/.h/...` → C 路）。
 *
 * 单拉一个组合函数是为了守住「单文件 ≤500 行」——面板模板与样式已经占了大头，
 * 这些派生量跟着模板走会让文件越界；它们也不依赖任何面板内部状态，输入只有
 * `result` 与 `fileName` 两个引用。
 */

import { computed } from 'vue';
import type { Ref } from 'vue';

import { ui } from '@/composables/locale';
import { collectMissingBlockSignals } from '@/services/ai-helper/missing-block-signals';
import type { MissingBlockSignal } from '@/services/ai-helper/missing-block-signals';
import { countStateBlocks } from '@/services/ai-helper/reverse';
import type { DriftCase } from '@/services/ai-helper/reverse';
import type { ReverseCodeResult, ReverseInputLanguage } from '@/services/ai-helper/reverse';

/** 一次最多列多少条诊断：再多也不适合在浮层里读，总数在标题里给。 */
export const MAX_DIAGNOSTICS = 20;

/**
 * 文件名的扩展名只做一件事：把 C/C++ 明确指给 C 路。
 *
 * 内容判别（`detectInputLanguage`）看的是文本痕迹，粘一段只有函数体的 C 片段时可能
 * 认不出来；扩展名是用户已经给出的确定信息，两者互补。Python/JS 仍交给内容判别——
 * 扩展名会把 `.h` 说成 C，也可能把没有 `def` 的 Python 片段说成别的东西。
 */
const C_EXTENSIONS = new Set(['c', 'h', 'cc', 'cpp', 'cxx', 'hpp', 'hh']);

export function useCodeToWorkspaceView(
  result: Ref<ReverseCodeResult | null>,
  fileName: Ref<string>,
) {
  /** 要报的是「载入后画布上有多少块」，所以数嵌套，不数根节点（与状态栏口径一致）。 */
  const blockTotal = computed(() => (result.value ? countStateBlocks(result.value.state) : 0));
  const shownDiagnostics = computed(
    () => result.value?.state.diagnostics.slice(0, MAX_DIAGNOSTICS) ?? [],
  );
  /**
   * 判成 JavaScript 时，`reverseCode` 会短路成「零块 + 一条 unsupported 诊断」。
   * 模板的 `v-if` 链在这个分支只渲染整句说明、不渲染诊断列表（逐条列只会让用户以为
   * 代码写错）；那条诊断本身在 A2 起也带可读 text/detail，供脚本与导出消费。
   */
  const unsupportedLanguage = computed(() => result.value?.language === 'javascript');
  /**
   * 外来代码：`reverseCode` 识别到函数却拼不出块时给 `foreignDefs`（而不是逐行诊断）。
   * 只列前 8 个名字——清单是「让你确认我们看到了哪些函数」，不是逐行报告。
   */
  const foreignDefs = computed(() => result.value?.stats.foreignDefs ?? []);
  /**
   * 这次结果由语法树（AST）路径产出：模板路径认的是生成器写出来的形态，AST 路径认的是
   * Python 语法结构。两条路的面板说明不同——AST 只能还原结构，类型标签与字段取值都可能缺。
   */
  const astPath = computed(() => result.value?.path === 'ast');
  const astStats = computed(() => result.value?.astStats ?? null);
  /** 语法树也没走通时的原因（语法错误、运行时没加载起来）：照原样显示，不吞。 */
  const astError = computed(() => result.value?.astError ?? '');
  /**
   * C 路径（C 线 C3）：C/C++ 源码走子集解析器，不是模板也不是 Python 语法树。
   * 它的诊断带 C 行号，也有自己的失败原因（语法超出子集时连 AST 都拿不到）。
   */
  const cPath = computed(() => result.value?.path === 'c');
  const cError = computed(() => result.value?.cError ?? '');
  /**
   * 「没能完整还原」的条数：只数非漂移诊断。
   *
   * `semantic-drift` 是「块已经搭出来了、只是语义与原文不同」，下面的逐条标签另有一档
   * （`codeToWorkspaceDrift`）；把它算进「没能完整还原（指针、结构体、展开不了的宏等）」
   * 会让用户去找一条根本没搭出来的语句。两条路径共用这一份计数。
   */
  const incompleteCount = computed(() =>
    (result.value?.state.diagnostics ?? []).filter((diag) => diag.reason !== 'semantic-drift').length,
  );
  /** C 路径的未还原条数（不含语义漂移）。 */
  const cIncomplete = computed(() => (cPath.value ? incompleteCount.value : 0));
  /** 有没有翻不出来的节点：有就必须在面板上明说「语义没还原」，不能只列在诊断里。 */
  const astIncomplete = computed(() => (astPath.value ? incompleteCount.value : 0));
  /**
   * 标签分两档：`semantic-drift` 是「块已经出来了、只是语义与原文不同」，与「未识别」
   * 不是一回事——混成同一句会让用户去找一块根本没搭出来的语句。
   */
  function diagnosticLabel(diagnostic: { reason?: string }): string {
    return ui(
      diagnostic.reason === 'semantic-drift' ? 'codeToWorkspaceDrift' : 'codeToWorkspaceUnresolved',
    );
  }
  const foreignNames = computed(() => {
    const names = foreignDefs.value;
    return `${names.slice(0, 8).join('、')}${names.length > 8 ? ' …' : ''}`;
  });

  function languageFromFileName(): ReverseInputLanguage | undefined {
    const ext = /\.([a-z0-9]+)$/i.exec(fileName.value.trim())?.[1]?.toLowerCase();
    return ext && C_EXTENSIONS.has(ext) ? 'c' : undefined;
  }

  /**
   * 本次解析留下的缺口，只喂给「让模型解释」。
   *
   * 不用会话级 `missingBlockSignals`：那是跨文件累加的徽标数据源，用它会把别的文件的
   * 缺口也送去解释（并按条计费）。判据仍是同一个 `collectMissingBlockSignals`。
   */
  const gapSignals = computed<MissingBlockSignal[]>(() =>
    result.value
      ? collectMissingBlockSignals(fileName.value.trim() || ui('missingBlockSourcePasted'), result.value.state.diagnostics)
      : [],
  );

  /**
   * 本次解析留下的**语义漂移**（块已生成、但块模型的语义与原文不同）。
   *
   * 与 `gapSignals` 分开取出、分开送解释，理由与 `MISSING_BLOCK_SIGNAL_REASONS` 排除
   * `semantic-drift` 同一条：漂移不是缺块——把它算进缺块计数会让徽标与导出报告都说错话。
   * 但它恰恰是用户最容易上当的一类（块搭出来了、看着对、结果不同），所以单独解释。
   */
  const driftCases = computed<DriftCase[]>(() =>
    (result.value?.state.diagnostics ?? [])
      .filter((diagnostic) => diagnostic.reason === 'semantic-drift')
      .map((diagnostic) => ({
        text: diagnostic.text,
        detail: diagnostic.detail?.trim() || diagnostic.text,
        ...(diagnostic.line !== undefined ? { line: diagnostic.line } : {}),
      })),
  );

  return {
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
  };
}
