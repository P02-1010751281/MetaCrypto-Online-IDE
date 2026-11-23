/**
 * 块类型目录：把 `docs/blocks/BLOCK-IO-CONTRACT.json` 适配成校验层要的 `BlockCatalog`。
 *
 * 单一真值仍是契约文件（`../contract` 直接 import，不在 src/ 下留第二份副本）。本文件只做
 * 形状转换，并把 8 个 Blockly 原生块标记为 `native: true`——它们没有契约条目，端口不可证。
 *
 * 原生块清单与 `scripts/check-block-contract.mjs` 的 `NATIVE_BLOCK_TYPES` 同源；那边改了这里
 * 也要改，否则门禁与提案校验会对「哪些块没有契约」给出两套答案。
 */

import { CONTRACT } from '../contract';
import type { Contract } from '../contract';
import type { BlockCatalog, CatalogEntry, CatalogField, CatalogInput } from './schema';

/** 与 `scripts/check-block-contract.mjs` 的 `NATIVE_BLOCK_TYPES` 保持同一份清单。 */
export const NATIVE_BLOCK_TYPES = [
  'procedures_defreturn',
  'procedures_defnoreturn',
  'procedures_callreturn',
  'procedures_callnoreturn',
  'procedures_ifreturn',
  'math_number',
  'variables_get',
  'variables_set',
] as const;

const NATIVE_SET: ReadonlySet<string> = new Set(NATIVE_BLOCK_TYPES);

const EMPTY_ENTRY: CatalogEntry = {
  inputs: [],
  fields: [],
  outputCheck: null,
  hasNextStatement: false,
  hasPreviousStatement: false,
  native: true,
};

/** 契约字段的原始形状（`contract.ts` 只声明了 `name`，其余按 unknown 读）。 */
interface RawContractField {
  name?: unknown;
  options?: unknown;
}

interface RawContractInput {
  name?: unknown;
  type?: unknown;
  check?: unknown;
}

interface RawContractEntry {
  inputs?: unknown;
  fields?: unknown;
  outputCheck?: unknown;
  hasNextStatement?: unknown;
  hasPreviousStatement?: unknown;
}

function toCheck(raw: unknown): readonly string[] | null {
  if (!Array.isArray(raw)) return null;
  const labels = raw.filter((item): item is string => typeof item === 'string');
  return labels.length ? labels : null;
}

function toInputs(raw: unknown): CatalogInput[] {
  if (!Array.isArray(raw)) return [];
  const inputs: CatalogInput[] = [];
  for (const item of raw as RawContractInput[]) {
    if (!item || typeof item !== 'object') continue;
    if (typeof item.name !== 'string') continue;
    // 无名输入（契约里语句槽常是空名）留在列表里没有定位价值，跳过；语句槽是否存在的问题
    // 由 `type === 5` 的条目本身记录，校验层只关心可按名字定位的值输入。
    if (!item.name) continue;
    const type = typeof item.type === 'number' ? item.type : 0;
    inputs.push({ name: item.name, type, check: toCheck(item.check) });
  }
  return inputs;
}

function toFields(raw: unknown): CatalogField[] {
  if (!Array.isArray(raw)) return [];
  const fields: CatalogField[] = [];
  for (const item of raw as RawContractField[]) {
    if (!item || typeof item !== 'object') continue;
    if (typeof item.name !== 'string' || !item.name) continue;
    const options = Array.isArray(item.options)
      ? item.options
          .filter((pair): pair is [unknown, unknown] => Array.isArray(pair) && pair.length === 2)
          .map((pair) => ({ label: String(pair[0]), value: String(pair[1]) }))
      : undefined;
    fields.push(options && options.length ? { name: item.name, options } : { name: item.name });
  }
  return fields;
}

function toEntry(raw: RawContractEntry | undefined): CatalogEntry | null {
  if (!raw) return null;
  return {
    inputs: toInputs(raw.inputs),
    fields: toFields(raw.fields),
    outputCheck: toCheck(raw.outputCheck),
    // 只认显式 true：旧契约副本没有这两个字段时按「不可证」处理（fail-closed），
    // 而不是把「字段缺失」当成「能接」。
    hasNextStatement: raw.hasNextStatement === true,
    hasPreviousStatement: raw.hasPreviousStatement === true,
    native: false,
  };
}

/** 用给定契约构造目录。传自己的契约副本即可做变异实验（例如删掉一个块看拒绝是否成立）。 */
export function contractCatalog(contract: Contract = CONTRACT): BlockCatalog {
  const cache = new Map<string, CatalogEntry | null>();
  const types = new Set<string>(Object.keys(contract));

  const entry = (blockType: string): CatalogEntry | null => {
    if (NATIVE_SET.has(blockType)) return EMPTY_ENTRY;
    if (cache.has(blockType)) return cache.get(blockType) ?? null;
    const built = toEntry((contract as Record<string, RawContractEntry | undefined>)[blockType]);
    cache.set(blockType, built);
    return built;
  };

  return {
    has: (blockType) => types.has(blockType) || NATIVE_SET.has(blockType),
    entry,
    types: () => [...types, ...NATIVE_BLOCK_TYPES].sort(),
  };
}

/** 产品侧默认目录：245 个契约块 + 8 个原生块。 */
export const CONTRACT_CATALOG: BlockCatalog = contractCatalog();
