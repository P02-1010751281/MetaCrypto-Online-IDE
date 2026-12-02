export * from './ctrl';
export * from './data';
export * from './array';
export * from './list-bridge';
export * from './logic';
export * from './bitwise';
export * from './int16';
export * from './int32';
export * from './int64';
export * from './sbox';
export * from './hash';
export * from './sha512';
export * from './sha1';
export * from './numtheory';
export * from './ecc';
export * from './zuc';
export * from './cmac';
export * from './ccm';
export * from './xts';
export * from './x25519';
export * from './ascon';
export * from './hkdf';
export * from './pbkdf2';
export * from './gcm';
export * from './post-quantum';
export * from './procedure';
export * from './symmetric';
export * from './remaining';
export * from './eddsa';
export * from './ecdsa';
export * from './sm2sig';
export * from './sm2enc';
export * from './ecdh';
export * from './drbg';
export * from './argon2';
export * from './gmdrbg';
export * from './mldsa';
export * from './sm9';
export * from './rsa';
export * from './falcon';

import { CTRL_BLOCK_TYPES, CTRL_COMPAT_BLOCK_TYPES, type CtrlBlockType } from './ctrl';
import { DATA_BLOCK_TYPES, type DataBlockType } from './data';
import { ARRAY_BLOCK_TYPES, type ArrayBlockType } from './array';
import { LOGIC_BLOCK_TYPES, type LogicBlockType } from './logic';
import { BIT_BLOCK_TYPES, type BitBlockType } from './bitwise';
import { INT16_BLOCK_TYPES, type Int16BlockType } from './int16';
import { INT32_BLOCK_TYPES, type Int32BlockType } from './int32';
import { INT64_BLOCK_TYPES, type Int64BlockType } from './int64';
import { ALL_SBOX_BLOCK_TYPES, type AllSBoxBlockType } from './sbox';
import {
  ALL_BLOCK_TYPES as HASH_BLOCK_TYPES,
  type HashBlockType,
} from './hash';
import { SHA512_BLOCK_TYPES, type Sha512BlockType } from './sha512';
import { SHA1_BLOCK_TYPES, type Sha1BlockType } from './sha1';
import { NT_BLOCK_TYPES, type NtBlockType } from './numtheory';
import { ECC_BLOCK_TYPES, type EccBlockType } from './ecc';
import { ZUC_BLOCK_TYPES, type ZucBlockType } from './zuc';
import { CMAC_BLOCK_TYPES, type CmacBlockType } from './cmac';
import { CCM_BLOCK_TYPES, type CcmBlockType } from './ccm';
import { XTS_BLOCK_TYPES, type XtsBlockType } from './xts';
import { X25519_BLOCK_TYPES, type X25519BlockType } from './x25519';
import { ASCON_BLOCK_TYPES, type AsconBlockType } from './ascon';
import { HKDF_BLOCK_TYPES, type HkdfBlockType } from './hkdf';
import { PBKDF2_BLOCK_TYPES, type Pbkdf2BlockType } from './pbkdf2';
import { GCM_BLOCK_TYPES, type GcmBlockType } from './gcm';
import { PQ_BLOCK_TYPES, type PostQuantumBlockType } from './post-quantum';
import {
  PROCEDURE_BLOCK_TYPES,
  type ProcedureBlockType,
} from './procedure';
import {
  SYMMETRIC_BLOCK_TYPES,
  type SymmetricBlockType,
} from './symmetric';
import {
  REMAINING_BLOCK_TYPES,
  type RemainingBlockType,
} from './remaining';
import { EDDSA_BLOCK_TYPES, type EddsaBlockType } from './eddsa';
import { ECDSA_BLOCK_TYPES, type EcdsaBlockType } from './ecdsa';
import { SM2SIG_BLOCK_TYPES, type Sm2SigBlockType } from './sm2sig';
import { SM2ENC_BLOCK_TYPES, type Sm2EncBlockType } from './sm2enc';
import { ECDH_BLOCK_TYPES, type EcdhBlockType } from './ecdh';
import { DRBG_BLOCK_TYPES, type DrbgBlockType } from './drbg';
import { ARGON2_BLOCK_TYPES, type Argon2BlockType } from './argon2';
import { GMDRBG_BLOCK_TYPES, type GmDrbgBlockType } from './gmdrbg';
import { MLDSA_BLOCK_TYPES, MLDSA_PRIMITIVE_BLOCK_TYPES, type MldsaBlockType } from './mldsa';
import { SM9_BLOCK_TYPES, type Sm9BlockType } from './sm9';
import {
  RSA_BLOCK_TYPES,
  MILLER_RABIN_BLOCK_TYPES,
  type RsaBlockType,
  type MillerRabinBlockType,
} from './rsa';
import { FALCON_BLOCK_TYPES, type FalconBlockType } from './falcon';
import { DEPRECATED_BLOCK_TYPES, isDeprecatedBlock } from './deprecated';

/**
 * 全部已注册的自定义块身份（含已降格为过程的复合块）。
 *
 * 族清单保持完整，降格只改「是不是活动块身份」，不改注册与生成器：块定义与双语言生成器
 * 都还在，已保存的工作区照旧能加载。活动清单 `ALL_BLOCK_TYPES` 在这里剔除已降格身份，
 * 因此契约、字段模板、逐块文档覆盖等按「活动块」计数的派生物不会再把它们算进去。
 */
const REGISTERED_BLOCK_TYPES = [
  ...CTRL_BLOCK_TYPES,
  ...DATA_BLOCK_TYPES,
  ...ARRAY_BLOCK_TYPES,
  ...LOGIC_BLOCK_TYPES,
  ...BIT_BLOCK_TYPES,
  ...INT16_BLOCK_TYPES,
  ...INT32_BLOCK_TYPES,
  ...INT64_BLOCK_TYPES,
  ...ALL_SBOX_BLOCK_TYPES,
  ...HASH_BLOCK_TYPES,
  ...SHA512_BLOCK_TYPES,
  ...SHA1_BLOCK_TYPES,
  ...NT_BLOCK_TYPES,
  ...ECC_BLOCK_TYPES,
  ...ZUC_BLOCK_TYPES,
  ...CMAC_BLOCK_TYPES,
  ...CCM_BLOCK_TYPES,
  ...XTS_BLOCK_TYPES,
  ...X25519_BLOCK_TYPES,
  ...ASCON_BLOCK_TYPES,
  ...HKDF_BLOCK_TYPES,
  ...PBKDF2_BLOCK_TYPES,
  ...GCM_BLOCK_TYPES,
  ...PQ_BLOCK_TYPES,
  ...PROCEDURE_BLOCK_TYPES,
  ...SYMMETRIC_BLOCK_TYPES,
  ...REMAINING_BLOCK_TYPES,
  ...EDDSA_BLOCK_TYPES,
  ...ECDSA_BLOCK_TYPES,
  ...SM2SIG_BLOCK_TYPES,
  ...SM2ENC_BLOCK_TYPES,
  ...ECDH_BLOCK_TYPES,
  ...DRBG_BLOCK_TYPES,
  ...ARGON2_BLOCK_TYPES,
  ...GMDRBG_BLOCK_TYPES,
  ...MLDSA_BLOCK_TYPES,
  ...MLDSA_PRIMITIVE_BLOCK_TYPES,
  ...SM9_BLOCK_TYPES,
  ...RSA_BLOCK_TYPES,
  ...MILLER_RABIN_BLOCK_TYPES,
  ...FALCON_BLOCK_TYPES,
] as const;

/**
 * 兼容与已废弃注册身份：已注册、可加载，但不是活动块身份。
 *
 * - `ctrl_assign`：左值兼容块，只为 `migration.ts` 重建复杂左值而保留；
 * - `hkdf`、`sha3_hash`：已降格为过程的复合块，替代链与等效演示见 `deprecated.ts`。
 *
 * `npm run verify:templates` 用本清单与 `ALL_BLOCK_TYPES` 的并集判定「是否还有未登记的
 * 影子身份」；`docs/standards/CONFORMANCE-INVENTORY.md` 的兼容身份表与它逐项对齐。
 */
export const COMPAT_BLOCK_TYPES = [...CTRL_COMPAT_BLOCK_TYPES, ...DEPRECATED_BLOCK_TYPES] as const;

/** 活动块身份：块层只保留不可约基元，已降格的复合块不算活动块。 */
export const ALL_BLOCK_TYPES = REGISTERED_BLOCK_TYPES.filter((type) => !isDeprecatedBlock(type));

export type AllBlockType =
  | CtrlBlockType
  | DataBlockType
  | ArrayBlockType
  | LogicBlockType
  | BitBlockType
  | Int16BlockType
  | Int32BlockType
  | Int64BlockType
  | AllSBoxBlockType
  | HashBlockType
  | Sha512BlockType
  | Sha1BlockType
  | NtBlockType
  | EccBlockType
  | ZucBlockType
  | CmacBlockType
  | CcmBlockType
  | XtsBlockType
  | X25519BlockType
  | AsconBlockType
  | HkdfBlockType
  | Pbkdf2BlockType
  | GcmBlockType
  | PostQuantumBlockType
  | ProcedureBlockType
  | SymmetricBlockType
  | RemainingBlockType
  | EddsaBlockType
  | EcdsaBlockType
  | Sm2SigBlockType
  | Sm2EncBlockType
  | EcdhBlockType
  | DrbgBlockType
  | Argon2BlockType
  | GmDrbgBlockType
  | MldsaBlockType
  | Sm9BlockType
  | RsaBlockType
  | MillerRabinBlockType
  | FalconBlockType;
