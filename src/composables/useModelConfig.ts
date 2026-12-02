/**
 * 模型配置（BYOK）的**进程内单例**：A 线与 D 线共用同一份 base URL / 模型 id / key / 单价。
 *
 * 为什么必须共享而不是各自 `loadModelConfig()` 一份：
 *
 * 1. 助手面板是常驻挂载、只切显隐的。若每条线各持一份 ref，在 A 线保存后切回 D 线，
 *    D 线手里仍是挂载时的旧对象——「刚填完就说未配置」。
 * 2. 对象身份是「一次操作一次调用」的判据（见 `model/config.ts` 的 `sameModelConfig`）。
 *    两份状态各自 `save()` 会各自换引用，同一份配置在两个组件里被当成两次变更。
 *
 * 存储口径仍全部落在 `services/ai-helper/model/config.ts` 与 `.../pricing.ts`；
 * 这里只做「同源状态 + 落存储 + 保持引用」三件事，不解释配置，也不发请求。
 *
 * 实现上用模块级 ref（不是每次调用新建）：组件共享的是**同一个**响应式对象，
 * 任一处写入另一处立刻可见，这是本模块存在的理由。
 */

import { computed, ref, type ComputedRef, type Ref } from 'vue';

import {
  checkConfig,
  clearModelConfig,
  loadModelConfig,
  sameModelConfig,
  saveModelConfig,
  type ConfigIssue,
  type ModelConfig,
  type ModelConfigDraft,
  type StorageLike,
} from '@/services/ai-helper/model/config';
import { loadModelPricing, saveModelPricing, type ModelPricing } from '@/services/ai-helper/model/pricing';

/** 浏览器存储：取不到（SSR / 隐私模式）时落内存实现，面板照常可用但不跨刷新。 */
function memoryStorage(): { storage: StorageLike; clear: () => void } {
  const map = new Map<string, string>();
  return {
    storage: {
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => {
        map.set(key, value);
      },
      removeItem: (key) => {
        map.delete(key);
      },
    },
    clear: () => map.clear(),
  };
}

/**
 * 降级档的内存存储必须是**模块级**的：每次调用新建一个 Map 会让「保存」写进一个
 * 立刻被丢弃的对象，读回来永远是空——隐私模式下用户会看到「保存了但一直未配置」。
 */
const fallbackSession = memoryStorage();
const fallbackLocal = memoryStorage();

function browserStorages(): { session: StorageLike; local: StorageLike } {
  if (typeof window === 'undefined') return { session: fallbackSession.storage, local: fallbackLocal.storage };
  try {
    return { session: window.sessionStorage, local: window.localStorage };
  } catch {
    // 隐私模式/禁用存储：降级到内存，不抛给界面
    return { session: fallbackSession.storage, local: fallbackLocal.storage };
  }
}

/**
 * 模块级状态。懒初始化：模块导入时可能没有 window，读存储必须等到第一次使用。
 */
let config: Ref<ModelConfig | null> | null = null;
let remembered: Ref<boolean> | null = null;
let pricing: Ref<ModelPricing | null> | null = null;
let configured: ComputedRef<boolean> | null = null;

function ensureState(): void {
  if (config) return;
  const storages = browserStorages();
  const loaded = loadModelConfig(storages.session, storages.local);
  config = ref<ModelConfig | null>(loaded.config);
  remembered = ref(loaded.remembered);
  // 单价独立于 key 存储：不是密钥，没必要每开一个标签页重填。
  pricing = ref<ModelPricing | null>(loadModelPricing(storages.local));
  configured = computed(() => config?.value != null);
}

/**
 * 测试钩子：丢掉模块级状态，让下一次 `useModelConfig()` 重新读存储。
 *
 * 生产代码不调用它。没有这个钩子，同进程里跑多条用例时，第一条 `save()` 的结果
 * 会漏到下一条（单例的代价，必须显式可重置）。
 */
export function resetModelConfigStateForTests(): void {
  config = null;
  remembered = null;
  pricing = null;
  configured = null;
  fallbackSession.clear();
  fallbackLocal.clear();
}

export interface ModelConfigPort {
  readonly config: Ref<ModelConfig | null>;
  readonly remembered: Ref<boolean>;
  readonly pricing: Ref<ModelPricing | null>;
  readonly configured: ComputedRef<boolean>;
  save(
    draft: ModelConfigDraft,
    remember: boolean,
    nextPricing?: ModelPricing | null,
  ): { ok: boolean; issues: readonly ConfigIssue[] };
  clear(): void;
}

export function useModelConfig(): ModelConfigPort {
  ensureState();
  const currentConfig = config as Ref<ModelConfig | null>;
  const currentRemembered = remembered as Ref<boolean>;
  const currentPricing = pricing as Ref<ModelPricing | null>;
  const currentConfigured = configured as ComputedRef<boolean>;

  /**
   * 保存配置。第三个参数缺省 = 「这次没改单价」，沿用当前值——
   * 单独保存 key 的路径不该顺手把用户的价目清掉。
   */
  function save(
    draft: ModelConfigDraft,
    remember: boolean,
    nextPricing: ModelPricing | null = currentPricing.value,
  ): { ok: boolean; issues: readonly ConfigIssue[] } {
    const { check, config: normalized } = checkConfig(draft);
    if (!check.ok) return { ok: false, issues: check.issues };
    const storages = browserStorages();
    saveModelConfig({ config: normalized, remember }, storages.session, storages.local);
    saveModelPricing(nextPricing, storages.local);
    currentPricing.value = nextPricing;
    // 内容没变就保留原对象引用：界面按 `config` 身份触发调用，换引用等于白烧一次额度
    // （「只改记住」也会走到这里，见 config.ts 的 sameModelConfig）。
    const unchanged = sameModelConfig(currentConfig.value, normalized);
    currentConfig.value = unchanged ? currentConfig.value : normalized;
    currentRemembered.value = remember;
    return { ok: true, issues: [] };
  }

  function clear(): void {
    const storages = browserStorages();
    clearModelConfig(storages.session, storages.local);
    currentConfig.value = null;
    currentRemembered.value = false;
  }

  return {
    config: currentConfig,
    remembered: currentRemembered,
    pricing: currentPricing,
    configured: currentConfigured,
    save,
    clear,
  };
}
