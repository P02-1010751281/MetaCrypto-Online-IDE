export * from './sha256';
export * from './digest';
export * from './sha3';
export * from './sm3';
export * from './shake';
export * from './blake2b';
export * from './hashbased';
export * from './fors';
export * from './adrs';
export * from './wots';
export * from './slh-xmss';

import { SHA256_BLOCK_TYPES, type Sha256BlockType } from './sha256';
import { DIGEST_BLOCK_TYPES, type DigestBlockType } from './digest';
import { SHA3_BLOCK_TYPES, type Sha3BlockType } from './sha3';
import { SM3_BLOCK_TYPES, type Sm3BlockType } from './sm3';
import { SHAKE_BLOCK_TYPES, type ShakeBlockType } from './shake';
import { BLAKE2B_BLOCK_TYPES, type Blake2bBlockType } from './blake2b';
import {
  HASHBASED_BLOCK_TYPES,
  type HashBasedBlockType,
} from './hashbased';
import { FORS_BLOCK_TYPES, type ForsBlockType } from './fors';
import { ADRS_BLOCK_TYPES, type AdrsBlockType } from './adrs';
import { WOTS_BLOCK_TYPES, type WotsBlockType } from './wots';
import { SLH_XMSS_BLOCK_TYPES, type SlhXmssBlockType } from './slh-xmss';

export const ALL_BLOCK_TYPES = [
  ...SHA256_BLOCK_TYPES,
  ...DIGEST_BLOCK_TYPES,
  ...SM3_BLOCK_TYPES,
  ...SHA3_BLOCK_TYPES,
  ...SHAKE_BLOCK_TYPES,
  ...BLAKE2B_BLOCK_TYPES,
  ...HASHBASED_BLOCK_TYPES,
  ...FORS_BLOCK_TYPES,
  ...ADRS_BLOCK_TYPES,
  ...WOTS_BLOCK_TYPES,
  ...SLH_XMSS_BLOCK_TYPES,
] as const;

export type HashBlockType =
  | Sha256BlockType
  | DigestBlockType
  | Sha3BlockType
  | Sm3BlockType
  | ShakeBlockType
  | Blake2bBlockType
  | HashBasedBlockType
  | ForsBlockType
  | AdrsBlockType
  | WotsBlockType
  | SlhXmssBlockType;
