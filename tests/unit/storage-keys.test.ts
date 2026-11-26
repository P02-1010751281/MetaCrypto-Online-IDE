/**
 * 存储键改名的兼容契约。
 *
 * 旧键里是用户已经存下来的数据（上次打开的项目、模型配置、签核记录）。改名后如果
 * 只认新键，这些数据会静默消失——用户看到的不是「升级了一次」，而是「设置没了」。
 *
 * 这里守三条：
 *   1. 新键为空时回退读旧键，旧数据不丢；
 *   2. 写只写新键，并清掉旧键，避免旧值和新值分叉；
 *   3. 删新旧一起删，否则「清除」之后旧值会在下次读取时复活。
 */
import { describe, expect, it } from 'vitest';

import {
  LAST_PROJECT,
  MODEL_PERSIST,
  MODEL_PRICING,
  MODEL_SESSION,
  SIGNOFF_BOOK,
  SIGNOFF_OPERATOR,
  readKey,
  removeKey,
  writeKey,
  type KeyValueStore,
  type StorageKey,
} from '@/constants/storage-keys';

function memoryStore(seed: Record<string, string> = {}): KeyValueStore & { dump(): Record<string, string> } {
  const map = new Map<string, string>(Object.entries(seed));
  return {
    getItem: (key) => (map.has(key) ? map.get(key)! : null),
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries(map),
  };
}

const ALL_KEYS: Array<[string, StorageKey]> = [
  ['LAST_PROJECT', LAST_PROJECT],
  ['MODEL_SESSION', MODEL_SESSION],
  ['MODEL_PERSIST', MODEL_PERSIST],
  ['MODEL_PRICING', MODEL_PRICING],
  ['SIGNOFF_BOOK', SIGNOFF_BOOK],
  ['SIGNOFF_OPERATOR', SIGNOFF_OPERATOR],
];

describe('storage-keys 改名的兼容契约', () => {
  it('每组键都有新名与旧名，且新名不再用旧品牌前缀', () => {
    for (const [name, keys] of ALL_KEYS) {
      expect(keys.key, `${name}.key`).toBeTruthy();
      expect(keys.legacyKey, `${name}.legacyKey`).toBeTruthy();
      expect(keys.key.startsWith('metacrypto'), `${name}.key 应以 metacrypto 开头`).toBe(true);
      expect(keys.legacyKey!.startsWith('ciphercat'), `${name}.legacyKey 应保留旧名前缀`).toBe(true);
      expect(keys.key).not.toBe(keys.legacyKey);
    }
  });

  it('新键为空时回退读旧键', () => {
    const store = memoryStore({ [LAST_PROJECT.legacyKey!]: '42' });
    expect(readKey(store, LAST_PROJECT)).toBe('42');
  });

  it('新键有值时优先用新键，不再看旧键', () => {
    const store = memoryStore({ [LAST_PROJECT.key]: '7', [LAST_PROJECT.legacyKey!]: '42' });
    expect(readKey(store, LAST_PROJECT)).toBe('7');
  });

  it('新旧都没有时返回 null（空串按「没有」处理）', () => {
    expect(readKey(memoryStore(), LAST_PROJECT)).toBeNull();
    expect(readKey(memoryStore({ [LAST_PROJECT.key]: '' }), LAST_PROJECT)).toBeNull();
    expect(readKey(memoryStore({ [LAST_PROJECT.legacyKey!]: '' }), LAST_PROJECT)).toBeNull();
  });

  it('写入只落新键，并清掉旧键', () => {
    const store = memoryStore({ [SIGNOFF_BOOK.legacyKey!]: 'old' });
    writeKey(store, SIGNOFF_BOOK, 'new');
    expect(store.dump()).toEqual({ [SIGNOFF_BOOK.key]: 'new' });
  });

  it('删除时新旧键一起清，旧值不会在下次读取时复活', () => {
    const store = memoryStore({
      [MODEL_PRICING.key]: 'new',
      [MODEL_PRICING.legacyKey!]: 'old',
    });
    removeKey(store, MODEL_PRICING);
    expect(store.dump()).toEqual({});
    expect(readKey(store, MODEL_PRICING)).toBeNull();
  });
});
