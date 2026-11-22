/**
 * 提案卡片的「重复导入」旁路：这份提案在本浏览器里应用过几次，最近一次是什么结果。
 *
 * 为什么单独一层：卡片本身已经贴着 R-FILE-01 的 500 行，而这段逻辑（算摘要 → 读审计 →
 * 投影成一句话）与渲染无关，放 `.vue` 里就只能靠浏览器验收。抽出来之后单测可以直接喂
 * 假的 `AuditDbPort` 与摘要函数，不必启动 Blockly。
 *
 * 三条边界：
 *
 * 1. **只提示、不阻断**：提案是建议，重复应用也可能是想要的（先撤销再应用、换一份工作区再试）。
 *    所以这里不返回任何「能不能应用」的结论，只给一段文案。
 * 2. **判据是摘要，不是文件名**：摘要按 `canonicalProposalJson` 重算，与审计写入时同一份规则；
 *    同一份提案改名、重新排版、由模型生成还是人工导入，都落在同一个摘要上。
 * 3. **历史是旁路**：读失败只记 `warn` 并清空提示。画布能不能改由落地层与人工确认决定，
 *    读不到历史不该变成一次拒绝。
 */
import { computed, ref, type ComputedRef, type Ref } from 'vue';

import { uiFormat } from '@/composables/locale';
import {
  canonicalProposalJson,
  type ActionProposal,
  type AuditDbPort,
  type Digest,
} from '@/services/ai-helper/action';
import { priorApplications, type PriorApplication } from '@/services/ai-helper/copilot/session';
import { auditOutcomeLabel, shortDateTime } from './proposal-text';

export interface ProposalHistory {
  /** 命中的历史应用，最新在前；空数组表示没记录过（导入时的常态）。 */
  readonly prior: Ref<readonly PriorApplication[]>;
  /** 一句话提示；没有历史时是空串。 */
  readonly repeatText: ComputedRef<string>;
  /** 查一次（异步，不阻塞调用方）。 */
  load(proposal: ActionProposal): void;
  /** 清空并让在途查询失效。 */
  reset(): void;
}

export function useProposalHistory(port: AuditDbPort, digest: Digest): ProposalHistory {
  const prior: Ref<readonly PriorApplication[]> = ref([]);
  // 连续导入时只认最后一次查询：摘要与 IndexedDB 读取都是异步的，先发的可能后到。
  let seq = 0;

  async function run(current: ActionProposal): Promise<void> {
    const ticket = ++seq;
    try {
      const proposalDigest = await digest(canonicalProposalJson(current));
      const records = await port.list();
      if (ticket !== seq) return;
      prior.value = priorApplications(records, proposalDigest);
    } catch (error) {
      console.warn('提案历史读取失败（不影响导入与落地）', error);
      if (ticket === seq) prior.value = [];
    }
  }

  const repeatText = computed(() => {
    const latest = prior.value[0];
    if (!latest) return '';
    // 次数与「最近一次」一起给：只说「应用过」的话，用户无从判断是哪一次、要不要看一眼审计。
    return uiFormat('proposalRepeat', {
      count: prior.value.length,
      at: shortDateTime(latest.at),
      outcome: auditOutcomeLabel(latest.outcome),
    });
  });

  return {
    prior,
    repeatText,
    load(proposal) {
      void run(proposal);
    },
    reset() {
      prior.value = [];
      seq += 1;
    },
  };
}
