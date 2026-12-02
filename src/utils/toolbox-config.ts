import 'blockly/blocks';
import * as Blockly from 'blockly/core';

import { type CtrlBlockType } from '@/blocks/ctrl';
import { type DataBlockType } from '@/blocks/data';
import { type ArrayBlockType } from '@/blocks/array';
import { type LogicBlockType } from '@/blocks/logic';
import { BIT_BLOCK_TYPES } from '@/blocks/bitwise';
import { INT16_BLOCK_TYPES } from '@/blocks/int16';
import { INT32_BLOCK_TYPES } from '@/blocks/int32';
import { INT64_BLOCK_TYPES } from '@/blocks/int64';
import { ALL_BLOCK_TYPES as HASH_BLOCK_TYPES } from '@/blocks/hash';
import { SHA512_BLOCK_TYPES } from '@/blocks/sha512';
import { SHA1_BLOCK_TYPES } from '@/blocks/sha1';
import { NT_BLOCK_TYPES } from '@/blocks/numtheory';
import { ECC_BLOCK_TYPES } from '@/blocks/ecc';
import { ZUC_BLOCK_TYPES } from '@/blocks/zuc';
import {
  PQ_BASIC_BLOCK_TYPES,
  PQ_ADVANCED_BLOCK_TYPES,
} from '@/blocks/post-quantum';
import { getSboxCategoryKey } from '@/blocks/sbox/category';
import { SYMMETRIC_BLOCK_TYPES } from '@/blocks/symmetric';
import { CMAC_BLOCK_TYPES } from '@/blocks/cmac';
import { CCM_BLOCK_TYPES } from '@/blocks/ccm';
import { XTS_BLOCK_TYPES } from '@/blocks/xts';
import { X25519_BLOCK_TYPES } from '@/blocks/x25519';
import { ASCON_BLOCK_TYPES } from '@/blocks/ascon';
import { HKDF_BLOCK_TYPES } from '@/blocks/hkdf';
import { PBKDF2_BLOCK_TYPES } from '@/blocks/pbkdf2';
import { GCM_BLOCK_TYPES } from '@/blocks/gcm';
import { EDDSA_BLOCK_TYPES } from '@/blocks/eddsa';
import { ECDSA_BLOCK_TYPES } from '@/blocks/ecdsa';
import { SM2SIG_BLOCK_TYPES } from '@/blocks/sm2sig';
import { SM2ENC_BLOCK_TYPES } from '@/blocks/sm2enc';
import { ECDH_BLOCK_TYPES } from '@/blocks/ecdh';
import { DRBG_BLOCK_TYPES } from '@/blocks/drbg';
import { ARGON2_BLOCK_TYPES } from '@/blocks/argon2';
import { GMDRBG_BLOCK_TYPES } from '@/blocks/gmdrbg';
import { MLDSA_BLOCK_TYPES, MLDSA_PRIMITIVE_BLOCK_TYPES } from '@/blocks/mldsa';
import { FALCON_BLOCK_TYPES } from '@/blocks/falcon';
import { SM9_BLOCK_TYPES } from '@/blocks/sm9';
import { RSA_ALL_BLOCK_TYPES } from '@/blocks/rsa';
import { isDeprecatedBlock } from '@/blocks/deprecated';

type ToolboxBlockEntry = { kind?: string; type?: string };

/**
 * 从静态类目清单里剔除已降格为过程的复合块。
 *
 * 这些块仍然注册（旧工作区要能打开、生成器要能出码），只是不再出现在工具箱里；
 * 登记表与替代组合在 `src/blocks/deprecated.ts`，`tests/unit/deprecated-blocks.test.ts`
 * 钉住「工具箱不列、注册仍在、替代演示只用基元」三条。
 */
function pruneDeprecated<T>(toolbox: T): T {
  const contents = (toolbox as { contents?: Array<{ contents?: ToolboxBlockEntry[] }> }).contents;
  for (const category of contents ?? []) {
    if (!Array.isArray(category.contents)) continue;
    category.contents = category.contents.filter(
      (item) => !(item.kind === 'block' && typeof item.type === 'string' && isDeprecatedBlock(item.type)),
    );
  }
  return toolbox;
}

export function createToolboxConfig() {
  const msg = Blockly.Msg as Record<string, string>;

  const ctrlTypes: CtrlBlockType[] = ['ctrl_iterate', 'ctrl_range', 'ctrl_abort'];
  const arrTypes: ArrayBlockType[] = ['arr_append', 'arr_partition_to_array'];
  const dataTypes: DataBlockType[] = [
    'data_bit_length',
    'data_byte_length',
    'data_convert_to_int',
    'data_convert_bits_to_bytes',
    'data_convert_bytes_to_bits',
    'data_bytes_to_int_list',
    'data_int_list_to_bytes',
    'data_int_list_to_words32',
    'data_bytes_xor',
    'data_bytes_concat',
    'data_bytes_slice',
    'data_bytes_pad',
    'data_bytes_increment',
    'data_bytes_equal',
    'data_block_count',
    'data_value',
    'data_int_list',
    'seed_bytes',
    'seed_hex',
    'cipher_key_from_seed',
  ];
  const logicTypes: LogicBlockType[] = [
    'lgc_operation',
    'lgc_compound',
    'lgc_not',
  ];

  const ctrl = {
    kind: 'category',
    name: msg.CRYPTO_CATEGORY_CTRL || 'Control Flow',
    colour: '#5C81A6',
    contents: [
      { kind: 'block', type: 'logic_compare' },
      { kind: 'block', type: 'logic_operation' },
      { kind: 'block', type: 'logic_negate' },
      { kind: 'block', type: 'logic_boolean' },
      { kind: 'block', type: 'logic_ternary' },
      { kind: 'block', type: 'logic_null' },
      ...ctrlTypes.map((type) => ({ kind: 'block' as const, type })),
      { kind: 'block', type: 'controls_repeat_ext' },
      { kind: 'block', type: 'controls_whileUntil' },
      { kind: 'block', type: 'controls_for' },
      { kind: 'block', type: 'controls_forEach' },
      { kind: 'block', type: 'controls_flow_statements' },
    ],
  };

  const variable = {
    kind: 'category',
    name: msg.CRYPTO_CATEGORY_VARIABLE || 'Variables',
    colour: '#A65C81',
    custom: 'VARIABLE',
  };

  const math = {
    kind: 'category',
    name: msg.CRYPTO_CATEGORY_MATH || 'Math',
    colour: '#5C68A6',
    contents: [
      { kind: 'block', type: 'math_number' },
      { kind: 'block', type: 'math_arithmetic' },
      { kind: 'block', type: 'math_single' },
      { kind: 'block', type: 'math_trig' },
      { kind: 'block', type: 'math_constant' },
      { kind: 'block', type: 'math_modulo' },
      { kind: 'block', type: 'math_constrain' },
      { kind: 'block', type: 'math_round' },
      { kind: 'block', type: 'math_random_int' },
      { kind: 'block', type: 'math_random_float' },
    ],
  };

  const array = {
    kind: 'category',
    name: msg.CRYPTO_CATEGORY_ARRAY || 'Arrays',
    colour: '#745BA5',
    contents: [
      { kind: 'block', type: 'lists_create_with' },
      { kind: 'block', type: 'lists_create_empty' },
      { kind: 'block', type: 'lists_repeat' },
      { kind: 'block', type: 'lists_length' },
      { kind: 'block', type: 'lists_isEmpty' },
      { kind: 'block', type: 'lists_indexOf' },
      { kind: 'block', type: 'lists_getIndex' },
      { kind: 'block', type: 'lists_setIndex' },
      { kind: 'block', type: 'lists_getSublist' },
      { kind: 'block', type: 'lists_split' },
      { kind: 'block', type: 'lists_sort' },
      ...arrTypes.map((type) => ({ kind: 'block' as const, type })),
    ],
  };

  const data = {
    kind: 'category',
    name: msg.CRYPTO_CATEGORY_DATA || 'Data & Convert',
    colour: '#5BA58C',
    contents: [
      { kind: 'block', type: 'text' },
      { kind: 'block', type: 'text_join' },
      { kind: 'block', type: 'text_append' },
      { kind: 'block', type: 'text_length' },
      { kind: 'block', type: 'text_isEmpty' },
      { kind: 'block', type: 'text_indexOf' },
      { kind: 'block', type: 'text_charAt' },
      { kind: 'block', type: 'text_getSubstring' },
      { kind: 'block', type: 'text_changeCase' },
      { kind: 'block', type: 'text_trim' },
      { kind: 'block', type: 'text_print' },
      ...dataTypes.map((type) => ({ kind: 'block' as const, type })),
    ],
  };

  const bit = {
    kind: 'category',
    name: msg.CRYPTO_CATEGORY_BIT || 'Bitwise',
    colour: '#5CA65C',
    contents: [...BIT_BLOCK_TYPES, ...INT16_BLOCK_TYPES, ...INT32_BLOCK_TYPES, ...INT64_BLOCK_TYPES].map((type) => ({
      kind: 'block' as const,
      type,
    })),
  };

  const logicUnit = {
    kind: 'category',
    name: msg.CRYPTO_CATEGORY_LOGIC || 'Logic',
    colour: '#5CA6A6',
    contents: logicTypes.map((type) => ({ kind: 'block' as const, type })),
  };

  const sbox = {
    kind: 'category',
    name: msg.CRYPTO_CATEGORY_SBOX || 'S-box',
    colour: '#A65C5C',
    custom: getSboxCategoryKey(),
  };

  const hash = {
    kind: 'category',
    name: msg.CRYPTO_CATEGORY_HASH || 'Hash & Padding',
    colour: '#8E44AD',
    contents: [
      ...HASH_BLOCK_TYPES.map((type) => ({
        kind: 'block' as const,
        type,
      })),
      ...SHA512_BLOCK_TYPES.map((type) => ({ kind: 'block' as const, type })),
      ...SHA1_BLOCK_TYPES.map((type) => ({ kind: 'block' as const, type })),
      ...HKDF_BLOCK_TYPES.map((type) => ({
        kind: 'block' as const,
        type,
      })),
      ...PBKDF2_BLOCK_TYPES.map((type) => ({
        kind: 'block' as const,
        type,
      })),
      ...DRBG_BLOCK_TYPES.map((type) => ({ kind: 'block' as const, type })),
      ...ARGON2_BLOCK_TYPES.map((type) => ({ kind: 'block' as const, type })),
      ...GMDRBG_BLOCK_TYPES.map((type) => ({ kind: 'block' as const, type })),
    ],
  };

  const symmetric = {
    kind: 'category',
    name: msg.CRYPTO_CATEGORY_SYMMETRIC || 'Symmetric Cipher',
    colour: '#34A853',
    contents: [
      ...SYMMETRIC_BLOCK_TYPES.map((type) => ({
        kind: 'block' as const,
        type,
      })),
      ...CMAC_BLOCK_TYPES.map((type) => ({
        kind: 'block' as const,
        type,
      })),
      ...CCM_BLOCK_TYPES.map((type) => ({
        kind: 'block' as const,
        type,
      })),
      ...XTS_BLOCK_TYPES.map((type) => ({
        kind: 'block' as const,
        type,
      })),
      ...ASCON_BLOCK_TYPES.map((type) => ({
        kind: 'block' as const,
        type,
      })),
      ...GCM_BLOCK_TYPES.map((type) => ({
        kind: 'block' as const,
        type,
      })),
    ],
  };

  const numtheory = {
    kind: 'category',
    name: msg.CRYPTO_CATEGORY_NUMTHEORY || 'Number Theory',
    colour: '#D35400',
    contents: [
      ...NT_BLOCK_TYPES.map((type) => ({ kind: 'block' as const, type })),
      ...RSA_ALL_BLOCK_TYPES.map((type) => ({ kind: 'block' as const, type })),
    ],
  };

  const ecc = {
    kind: 'category',
    name: msg.CRYPTO_CATEGORY_ECC || 'Elliptic Curve',
    colour: '#16A085',
    contents: [
      ...ECC_BLOCK_TYPES.map((type) => ({ kind: 'block' as const, type })),
      ...X25519_BLOCK_TYPES.map((type) => ({ kind: 'block' as const, type })),
      ...EDDSA_BLOCK_TYPES.map((type) => ({ kind: 'block' as const, type })),
      ...ECDSA_BLOCK_TYPES.map((type) => ({ kind: 'block' as const, type })),
      ...SM2SIG_BLOCK_TYPES.map((type) => ({ kind: 'block' as const, type })),
      ...SM2ENC_BLOCK_TYPES.map((type) => ({ kind: 'block' as const, type })),
      ...ECDH_BLOCK_TYPES.map((type) => ({ kind: 'block' as const, type })),
      ...SM9_BLOCK_TYPES.map((type) => ({ kind: 'block' as const, type })),
    ],
  };

  const zuc = {
    kind: 'category',
    name: msg.CRYPTO_CATEGORY_ZUC || 'Stream Cipher',
    colour: '#8E44AD',
    contents: ZUC_BLOCK_TYPES.map((type) => ({ kind: 'block' as const, type })),
  };

  const postquantumBasic = {
    kind: 'category',
    name: msg.CRYPTO_CATEGORY_POSTQUANTUM_BASIC || 'Post-Quantum Basic',
    colour: '#5C5CA6',
    contents: PQ_BASIC_BLOCK_TYPES.map((type) => ({
      kind: 'block' as const,
      type,
    })),
  };

  const postquantumAdvanced = {
    kind: 'category',
    name: msg.CRYPTO_CATEGORY_POSTQUANTUM_ADVANCED || 'Post-Quantum Advanced',
    colour: '#7C5CA6',
    contents: [
      ...PQ_ADVANCED_BLOCK_TYPES.map((type) => ({
        kind: 'block' as const,
        type,
      })),
      ...MLDSA_BLOCK_TYPES.map((type) => ({ kind: 'block' as const, type })),
      ...MLDSA_PRIMITIVE_BLOCK_TYPES.map((type) => ({
        kind: 'block' as const,
        type,
      })),
      ...FALCON_BLOCK_TYPES.map((type) => ({
        kind: 'block' as const,
        type,
      })),
    ],
  };

  const procedureNative = {
    kind: 'category',
    name: (msg.CRYPTO_CATEGORY_PROCEDURE || 'Functions'),
    colour: '#A6745C',
    custom: 'CRYPTO_PROCEDURE',
  };

  const cryptoTemplates = {
    kind: 'category',
    name: (msg.CRYPTO_CATEGORY_CRYPTO_TEMPLATES || 'Crypto Templates'),
    colour: '#C67A4E',
    custom: 'CRYPTO_TEMPLATES',
  };

  return pruneDeprecated({
    kind: 'categoryToolbox' as const,
    contents: [
      ctrl, variable, math, array, data, bit, logicUnit, sbox, hash, symmetric,
      numtheory, ecc, zuc, postquantumBasic, postquantumAdvanced,
      procedureNative, cryptoTemplates,
    ],
  });
}

/**
 * 函数/过程组在工具箱里的起始下标：工具箱上部全部是块类目，从这一位起是函数与模板。
 *
 * 用下标而不是类目名，是因为类目名随语言包变（`Functions` / `函数`），而 inject 发生在
 * 语言包就绪之前；`tests/unit/toolbox-function-group.test.ts` 钉住「这一位之后只剩
 * 函数与模板」这条结构断言。
 */
export function getFunctionGroupStartIndex(): number {
  const contents = (createToolboxConfig() as { contents: Array<{ custom?: string }> }).contents;
  return contents.findIndex(
    (item) => item.custom === 'CRYPTO_PROCEDURE' || item.custom === 'CRYPTO_TEMPLATES',
  );
}
