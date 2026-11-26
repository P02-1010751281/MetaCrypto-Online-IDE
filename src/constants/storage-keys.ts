/**
 * 浏览器存储键的唯一来源。
 *
 * 键名带产品前缀，改名时旧键不会自动跟着变——旧键里是用户已经存下来的数据
 * （上次打开的项目、AI Helper 的模型配置与单价、标准签核记录）。因此每个键
 * 都配一个 legacy 名：**读**的时候新键优先、旧键兜底，**写**的时候只写新键。
 * 用户下次触发写入即完成迁移，不必写一次性迁移脚本。
 *
 * 只做「读旧键」而不做「启动时批量搬」，是因为这些数据都由用户操作触发读写；
 * 搬完还要删旧键反而增加一半失败路径（删一半、留一半）。
 */

/** 存储接口的最小面：`window.localStorage`、`sessionStorage` 与单测的内存实现都满足。 */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** 一组「新键 + 旧键」：旧键只用于读回退，永不写入。 */
export interface StorageKey {
  readonly key: string;
  readonly legacyKey?: string;
}

/** 上次打开的项目（开屏页据此直接进入编辑器）。 */
export const LAST_PROJECT: StorageKey = {
  key: 'metacrypto:last-project',
  legacyKey: 'ciphercat:last-project',
};

/** AI Helper 模型配置：会话档（关标签页即失）。 */
export const MODEL_SESSION: StorageKey = {
  key: 'metacrypto.ai-model.session',
  legacyKey: 'ciphercat.ai-model.session',
};

/** AI Helper 模型配置：持久档（用户显式勾「记住」才写）。 */
export const MODEL_PERSIST: StorageKey = {
  key: 'metacrypto.ai-model.persist',
  legacyKey: 'ciphercat.ai-model.persist',
};

/** AI Helper 模型单价（用于估算调用成本）。 */
export const MODEL_PRICING: StorageKey = {
  key: 'metacrypto.ai-model.pricing',
  legacyKey: 'ciphercat.ai-model.pricing',
};

/** 标准条款签核簿。 */
export const SIGNOFF_BOOK: StorageKey = {
  key: 'metacrypto:standards-signoff:v1',
  legacyKey: 'ciphercat:standards-signoff:v1',
};

/** 标准条款签核的操作人。 */
export const SIGNOFF_OPERATOR: StorageKey = {
  key: 'metacrypto:standards-signoff:operator',
  legacyKey: 'ciphercat:standards-signoff:operator',
};

/**
 * 读一组键：新键有值就用新键，否则回退到旧键。
 *
 * 旧键读到空串时按「没有」处理——空串不是有效值，继续往下找没有意义，
 * 但也不该让调用方把空串误当成一条配置。
 */
export function readKey(store: KeyValueStore, keys: StorageKey): string | null {
  const current = store.getItem(keys.key);
  if (current !== null && current !== '') return current;
  if (!keys.legacyKey) return null;
  const legacy = store.getItem(keys.legacyKey);
  return legacy !== null && legacy !== '' ? legacy : null;
}

/**
 * 写一组键：只写新键，并清掉同名旧键。
 *
 * 清旧键是必要的：若旧键留着而新键被清空（如「一键清除」），下次启动
 * `readKey` 会把旧值读回来，清除就等于没做。
 */
export function writeKey(store: KeyValueStore, keys: StorageKey, value: string): void {
  store.setItem(keys.key, value);
  if (keys.legacyKey) store.removeItem(keys.legacyKey);
}

/** 删除一组键：新旧一起删，否则旧值会在下次 `readKey` 时复活。 */
export function removeKey(store: KeyValueStore, keys: StorageKey): void {
  store.removeItem(keys.key);
  if (keys.legacyKey) store.removeItem(keys.legacyKey);
}
