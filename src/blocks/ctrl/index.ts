import './abort';
import './deprecated';
export * from './abort';
export * from './iterate';
export * from './range';

import { ABORT_BLOCK_TYPES, type AbortBlockType } from './abort';
import { ITERATE_BLOCK_TYPES, type IterateBlockType } from './iterate';
import { RANGE_BLOCK_TYPES, type RangeBlockType } from './range';

export const CTRL_BLOCK_TYPES = [...ABORT_BLOCK_TYPES, ...ITERATE_BLOCK_TYPES, ...RANGE_BLOCK_TYPES] as const;

/**
 * 已注册但刻意排除在 ALL_BLOCK_TYPES 之外的兼容身份。
 * 仅用于加载存量工作区（migration.ts 对复杂左值仍会重建 ctrl_assign），
 * 不出现在工具箱、不作为可认证或可独立测试的算法构件。
 * 清单门禁据此允许它们不被活动块清单（ALL_BLOCK_TYPES）收录，同时防止新的未登记身份混入。
 */
export const CTRL_COMPAT_BLOCK_TYPES = ['ctrl_assign'] as const;

export type CtrlBlockType = AbortBlockType | IterateBlockType | RangeBlockType;
