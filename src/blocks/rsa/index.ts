export * from './blocks';
export * from './primality';
import { RSA_BLOCK_TYPES, type RsaBlockType } from './blocks';
import {
  MILLER_RABIN_BLOCK_TYPES,
  type MillerRabinBlockType,
} from './primality';

/**
 * RSA 类目在工具箱里的完整块集：算法级块 + 素性测试基元。
 * `rsa_keygen` 现在可以由 `miller_rabin` + `bn_*` 拼出，因此素性块与 RSA 块同组。
 */
export const RSA_ALL_BLOCK_TYPES = [
  ...RSA_BLOCK_TYPES,
  ...MILLER_RABIN_BLOCK_TYPES,
] as const;

export const RSA_BLOCK_TYPES_LIST = [...RSA_BLOCK_TYPES] as const;
export type RsaBlockTypeList = (typeof RSA_BLOCK_TYPES_LIST)[number];

export type { RsaBlockType, MillerRabinBlockType };
