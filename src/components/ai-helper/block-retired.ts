import { DEPRECATED_BLOCKS, isDeprecatedBlock } from '@/blocks/deprecated';

/** 兼容块：同样只在工具箱外保留，但不在 DEPRECATED_BLOCKS 表里（见 src/blocks/ctrl/deprecated.ts）。 */
const COMPAT_RETIRED_TYPES = new Set(['ctrl_assign']);

export function isRetiredBlock(type: string): boolean {
  return isDeprecatedBlock(type) || COMPAT_RETIRED_TYPES.has(type);
}

/** 替代基元链；`ctrl_assign` 没有链，返回空串（其替代说明见 ui('blockSearchRetiredAssign')）。 */
export function retiredReplacementOf(type: string): string {
  return DEPRECATED_BLOCKS[type]?.replacement ?? '';
}
