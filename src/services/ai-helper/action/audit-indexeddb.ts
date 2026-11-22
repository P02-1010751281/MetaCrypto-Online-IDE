/**
 * 审计记录的 IndexedDB 持久化适配器。
 *
 * ## 为什么单独一个数据库，而不是在项目库上加一张表
 *
 * 项目库 `blockly-crypto-editor` 装的是用户的工作区，改它的版本号意味着每个老用户的库都要走一次
 * 迁移；审计是附加信息，不该让用户的项目数据跟着冒风险。单独开 `blockly-crypto-editor-ai-helper`
 * （版本 1、一张 `audit` 表）就没有升级窗口：第一次写入时建库，失败也只是审计缺失，不影响画布。
 *
 * ## 为什么记录里没有提案正文
 *
 * `AuditRecord` 由 `./audit` 构造，只有摘要与逐条结果。这里只负责存取，不做任何脱敏——因为
 * 敏感内容在构造那一步就已经不在了（见 `audit.ts` 的 `buildAuditRecord`）。
 *
 * 浏览器里用 `indexedDB`；Node 单测传一个假的 factory（本文件不读全局，全部靠注入）。
 */

import type { AuditPort, AuditRecord } from './ports';

const DB_NAME = 'blockly-crypto-editor-ai-helper';
const DB_VERSION = 1;
const STORE_NAME = 'audit';

/** 适配器比 `AuditPort` 多两个读接口：卡片列历史与验收脚本核对都需要。 */
export interface AuditDbPort extends AuditPort {
  list(): Promise<readonly AuditRecord[]>;
  clear(): Promise<void>;
}

function openDb(factory: IDBFactory, dbName: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(dbName, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
        store.createIndex('at', 'at', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('审计库打开失败'));
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('审计事务失败'));
    tx.onabort = () => reject(tx.error ?? new Error('审计事务被中止'));
  });
}

/** 创建适配器。`dbName` 只在验收脚本要隔离数据时才传。 */
export function createAuditDbPort(factory: IDBFactory, dbName = DB_NAME): AuditDbPort {
  let connection: Promise<IDBDatabase> | null = null;
  const db = (): Promise<IDBDatabase> => {
    if (!connection) connection = openDb(factory, dbName);
    return connection;
  };

  return {
    async append(record) {
      const database = await db();
      const tx = database.transaction(STORE_NAME, 'readwrite');
      // 去掉可能存在的 id：由 keyPath 自增分配，避免调用方塞一个撞库的键。
      const { ...payload } = record;
      tx.objectStore(STORE_NAME).add(payload);
      await done(tx);
    },

    async list() {
      const database = await db();
      const tx = database.transaction(STORE_NAME, 'readonly');
      const request = tx.objectStore(STORE_NAME).getAll();
      const rows = await new Promise<AuditRecord[]>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result as AuditRecord[]);
        request.onerror = () => reject(request.error ?? new Error('读取审计记录失败'));
      });
      // 最新的在前：ISO 时间串按字典序即按时间序，倒序即可，不依赖自增键。
      return rows.sort((left, right) => (left.at < right.at ? 1 : left.at > right.at ? -1 : 0));
    },

    async clear() {
      const database = await db();
      const tx = database.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      await done(tx);
    },
  };
}
