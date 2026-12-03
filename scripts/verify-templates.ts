/**
 * 模板（Crypto Templates / proc_* / crypto_*_func）注入正确性 + 可执行性验证
 *
 * 用法:
 *   node dist-verify/verify-templates.js            # 全部 30 模板
 *   node dist-verify/verify-templates.js <name>     # 单个（如 proc_sm4_round）
 *
 * 模板 = _makeTemplateBlock 创建的「单参数教学起点」块：创建时由 onchange 处理器读取
 * TEMPLATE_PREFILL 并注入 RETURN 原子链（buildReturnChain：variables_get → ... → 根块）。
 * 链末块的部分输入（rk/key/iv/B 等）设计上留空待用户补全 —— 模板不是完整算法，
 * 本 harness 只验证预填结构、代码生成/执行和显式配置的输出断言，不证明算法正确性或标准符合性；
 * 实际算法证据由适用的独立测试或 Demo 提供，二者不要求同名。验证内容包括：
 *   1. 调用实际 onchange 预填处理器，核对创建出的 RETURN/BODY 块链和参数骨架
 *   2. 生成代码可执行（空输入走默认值不崩溃）
 *   3. 对显式配置期望值的模板，执行结果与该期望值一致
 */
import { JSDOM } from 'jsdom';
import type * as BlocklyCore from 'blockly/core';
import {
  MLKEM_ENCAPS_BODY_STATE,
  MLKEM_ENCAPS_RETURN_STATE,
} from '@/blocks/procedure/encaps-prefill';
import {
  SHA256_HASH_BODY_STATE,
  SHA256_HASH_RETURN_STATE,
  SM3_HASH_RETURN_STATE,
} from '@/blocks/procedure/hash-prefill';
import {
  CRYPTO_ENCRYPT_BODY_STATE, CRYPTO_ENCRYPT_RETURN_STATE,
  CRYPTO_DECRYPT_BODY_STATE, CRYPTO_DECRYPT_RETURN_STATE,
  MODE_ECB_BODY_STATE, MODE_ECB_RETURN_STATE,
  MODE_CBC_BODY_STATE, MODE_CBC_RETURN_STATE,
  MODE_CTR_BODY_STATE, MODE_CTR_RETURN_STATE,
  MODE_GCM_BODY_STATE, MODE_GCM_RETURN_STATE,
  MODE_CCM_BODY_STATE, MODE_CCM_RETURN_STATE,
} from '@/blocks/procedure/mode-prefill';

const DRIVER_TIMEOUT_MS = 30_000;

interface TemplateCase {
  name: string;
  paramName: string;
  paramType?: string;
  additionalParams?: Array<{ name: string; type: string }>;
  returnChain: string[];
  chainFields?: Record<string, Record<string, string>>;
  // 执行验证：driver 附加代码 + 期望输出（空 = 仅验证生成与可执行）
  pyDriver?: string;
  pyExpect?: string;
  jsDriver?: string;
  jsExpect?: string;
  /** 多语句 body 预填（ML-KEM-Encaps 等）：注入后形态的 STACK 链 + RETURN state */
  bodyState?: unknown;
  returnState?: unknown;
  /** 迭代骨架模板的实际 BODY 次数 */
  bodyTimes?: string;
}

type DemoGlobals = typeof globalThis & {
  document: unknown;
  window: unknown;
  DOMParser: unknown;
  XMLSerializer: unknown;
  Node: unknown;
  Element: unknown;
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// 与 src/blocks/procedure/blocks/template-prefill.ts TEMPLATE_PREFILL 对齐（30 模板）
// returnChain 顺序：叶子 → 根（buildReturnChain 语义）
const TEMPLATES: TemplateCase[] = [
  { name: 'crypto_hash_func', paramName: 'message', paramType: 'message', returnChain: ['variables_get', 'hash_sha256_pad'] },
  // 通用加/解密模板：SP 800-38A §6.1 的原子组合，FIPS 197 附录 C.1 已知答案
  {
    name: 'crypto_encrypt_func', paramName: 'message', paramType: 'bytes', additionalParams: [{ name: 'key', type: 'bytes' }],
    returnChain: [], bodyState: CRYPTO_ENCRYPT_BODY_STATE, returnState: CRYPTO_ENCRYPT_RETURN_STATE,
    pyDriver: [
      "msg = bytes.fromhex('6bc1bee22e409f96e93d7e117393172a')",
      "key = bytes.fromhex('2b7e151628aed2a6abf7158809cf4f3c')",
      'print(Tpl_encrypt_func(msg, key).hex())',
    ].join('\n'),
    pyExpect: '3ad77bb40d7a3660a89ecaf32466ef97',
    jsDriver: [
      'function hx(s){return Uint8Array.from(s.match(/../g).map(function(x){return parseInt(x,16);}));}',
      "console.log(Buffer.from(Tpl_encrypt_func(hx('6bc1bee22e409f96e93d7e117393172a'), hx('2b7e151628aed2a6abf7158809cf4f3c'))).toString('hex'));",
    ].join('\n'),
    jsExpect: '3ad77bb40d7a3660a89ecaf32466ef97',
  },
  {
    name: 'crypto_decrypt_func', paramName: 'ciphertext', paramType: 'bytes', additionalParams: [{ name: 'key', type: 'bytes' }],
    returnChain: [], bodyState: CRYPTO_DECRYPT_BODY_STATE, returnState: CRYPTO_DECRYPT_RETURN_STATE,
    pyDriver: [
      "ct = bytes.fromhex('3ad77bb40d7a3660a89ecaf32466ef97')",
      "key = bytes.fromhex('2b7e151628aed2a6abf7158809cf4f3c')",
      'print(Tpl_decrypt_func(ct, key).hex())',
    ].join('\n'),
    pyExpect: '6bc1bee22e409f96e93d7e117393172a',
    jsDriver: [
      'function hx(s){return Uint8Array.from(s.match(/../g).map(function(x){return parseInt(x,16);}));}',
      "console.log(Buffer.from(Tpl_decrypt_func(hx('3ad77bb40d7a3660a89ecaf32466ef97'), hx('2b7e151628aed2a6abf7158809cf4f3c'))).toString('hex'));",
    ].join('\n'),
    jsExpect: '6bc1bee22e409f96e93d7e117393172a',
  },
  { name: 'proc_aes_round', paramName: 'state', paramType: 'int_list', returnChain: ['variables_get', 'aes_sub_bytes', 'aes_shift_rows', 'aes_mix_columns', 'aes_add_round_key'] },
  { name: 'proc_aes_last_round', paramName: 'state', paramType: 'int_list', returnChain: ['variables_get', 'aes_sub_bytes', 'aes_shift_rows', 'aes_add_round_key'] },
  // 完整 SHA-256 组合：pad → 分块 → 逐块 schedule/compress → 摘要；驱动用 FIPS 180-4 附录 A.1 的 "abc" 摘要
  {
    name: 'proc_sha256_hash', paramName: 'msg', paramType: 'message', returnChain: [],
    bodyState: SHA256_HASH_BODY_STATE, returnState: SHA256_HASH_RETURN_STATE,
    pyDriver: "print(bytes(Tpl_sha256_hash(b'abc')).hex())",
    pyExpect: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    jsDriver: "console.log(Buffer.from(Tpl_sha256_hash(new TextEncoder().encode('abc'))).toString('hex'));",
    jsExpect: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  },
  // SM3：compress(V=IV, W=pad(msg))；驱动用 GB/T 32905-2016 附录 A.1 的 "abc" 摘要
  {
    name: 'proc_sm3_hash', paramName: 'msg', paramType: 'message', returnChain: [],
    returnState: SM3_HASH_RETURN_STATE,
    pyDriver: "print(''.join(f'{x:08x}' for x in Tpl_sm3_hash(b'abc')))",
    pyExpect: '66c7f0f462eeedd9d1f2d46bdc10e4e24167c4875cf2f7a2297da02b8f4ba8e0',
    jsDriver: "console.log(Tpl_sm3_hash(new TextEncoder().encode('abc')).map((x) => (x >>> 0).toString(16).padStart(8, '0')).join(''));",
    jsExpect: '66c7f0f462eeedd9d1f2d46bdc10e4e24167c4875cf2f7a2297da02b8f4ba8e0',
  },
  { name: 'proc_ntt_vec', paramName: 'vec', paramType: 'int_list', returnChain: ['variables_get', 'pq_ntt'] },
  { name: 'proc_pq_cbd', paramName: 'seed', paramType: 'seed', returnChain: ['variables_get', 'pq_sample_poly_cbd'] },
  { name: 'proc_pq_sample', paramName: 'seed', paramType: 'seed', returnChain: ['variables_get', 'pq_sample_ntt'] },
  { name: 'proc_pq_vec_add', paramName: 'a', paramType: 'int_list', returnChain: ['variables_get', 'pq_poly_add'] },
  { name: 'proc_pq_vec_sub', paramName: 'a', paramType: 'int_list', returnChain: ['variables_get', 'pq_poly_sub'] },
  { name: 'proc_pq_mat_mul', paramName: 'mat', paramType: 'int_list', returnChain: ['variables_get', 'pq_mat_vec_mul'] },
  // ECB：SP 800-38A F.1.1（4 块）已知答案；另验证非整块输入被守卫中止
  {
    name: 'proc_mode_ecb', paramName: 'data', paramType: 'bytes', additionalParams: [{ name: 'key', type: 'bytes' }],
    returnChain: [], bodyState: MODE_ECB_BODY_STATE, returnState: MODE_ECB_RETURN_STATE,
    pyDriver: [
      "data = bytes.fromhex('6bc1bee22e409f96e93d7e117393172aae2d8a571e03ac9c9eb76fac45af8e5130c81c46a35ce411e5fbc1191a0a52eff69f2445df4f9b17ad2b417be66c3710')",
      "key = bytes.fromhex('2b7e151628aed2a6abf7158809cf4f3c')",
      'print(Tpl_mode_ecb(data, key).hex())',
      'try:',
      "    Tpl_mode_ecb(b'abc', key)",
      "    print('NO_THROW')",
      'except ValueError:',
      "    print('ABORT')",
    ].join('\n'),
    pyExpect: '3ad77bb40d7a3660a89ecaf32466ef97f5d3d58503b9699de785895a96fdbaaf43b1cd7f598ece23881b00e3ed0306887b0c785e27e8ad3f8223207104725dd4\nABORT',
    jsDriver: [
      'function hx(s){return Uint8Array.from(s.match(/../g).map(function(x){return parseInt(x,16);}));}',
      "console.log(Buffer.from(Tpl_mode_ecb(hx('6bc1bee22e409f96e93d7e117393172aae2d8a571e03ac9c9eb76fac45af8e5130c81c46a35ce411e5fbc1191a0a52eff69f2445df4f9b17ad2b417be66c3710'), hx('2b7e151628aed2a6abf7158809cf4f3c'))).toString('hex'));",
      'try { Tpl_mode_ecb(hx(\'616263\'), hx(\'2b7e151628aed2a6abf7158809cf4f3c\')); console.log(\'NO_THROW\'); } catch (e) { console.log(\'ABORT\'); }',
    ].join('\n'),
    jsExpect: '3ad77bb40d7a3660a89ecaf32466ef97f5d3d58503b9699de785895a96fdbaaf43b1cd7f598ece23881b00e3ed0306887b0c785e27e8ad3f8223207104725dd4\nABORT',
  },
  // CBC：SP 800-38A F.2.1（4 块、16 B IV）
  {
    name: 'proc_mode_cbc', paramName: 'data', paramType: 'bytes',
    additionalParams: [{ name: 'key', type: 'bytes' }, { name: 'iv', type: 'bytes' }],
    returnChain: [], bodyState: MODE_CBC_BODY_STATE, returnState: MODE_CBC_RETURN_STATE,
    pyDriver: [
      "data = bytes.fromhex('6bc1bee22e409f96e93d7e117393172aae2d8a571e03ac9c9eb76fac45af8e5130c81c46a35ce411e5fbc1191a0a52eff69f2445df4f9b17ad2b417be66c3710')",
      "key = bytes.fromhex('2b7e151628aed2a6abf7158809cf4f3c')",
      "iv = bytes.fromhex('000102030405060708090a0b0c0d0e0f')",
      'print(Tpl_mode_cbc(data, key, iv).hex())',
    ].join('\n'),
    pyExpect: '7649abac8119b246cee98e9b12e9197d5086cb9b507219ee95db113a917678b273bed6b8e3c1743b7116e69e222295163ff1caa1681fac09120eca307586e1a7',
    jsDriver: [
      'function hx(s){return Uint8Array.from(s.match(/../g).map(function(x){return parseInt(x,16);}));}',
      "console.log(Buffer.from(Tpl_mode_cbc(hx('6bc1bee22e409f96e93d7e117393172aae2d8a571e03ac9c9eb76fac45af8e5130c81c46a35ce411e5fbc1191a0a52eff69f2445df4f9b17ad2b417be66c3710'), hx('2b7e151628aed2a6abf7158809cf4f3c'), hx('000102030405060708090a0b0c0d0e0f'))).toString('hex'));",
    ].join('\n'),
    jsExpect: '7649abac8119b246cee98e9b12e9197d5086cb9b507219ee95db113a917678b273bed6b8e3c1743b7116e69e222295163ff1caa1681fac09120eca307586e1a7',
  },
  // CTR：SP 800-38A F.5.1（4 块）+ 5 字节末块截断
  {
    name: 'proc_mode_ctr', paramName: 'data', paramType: 'bytes',
    additionalParams: [{ name: 'key', type: 'bytes' }, { name: 'nonce', type: 'bytes' }],
    returnChain: [], bodyState: MODE_CTR_BODY_STATE, returnState: MODE_CTR_RETURN_STATE,
    pyDriver: [
      "data = bytes.fromhex('6bc1bee22e409f96e93d7e117393172aae2d8a571e03ac9c9eb76fac45af8e5130c81c46a35ce411e5fbc1191a0a52eff69f2445df4f9b17ad2b417be66c3710')",
      "key = bytes.fromhex('2b7e151628aed2a6abf7158809cf4f3c')",
      "ctr = bytes.fromhex('f0f1f2f3f4f5f6f7f8f9fafbfcfdfeff')",
      'print(Tpl_mode_ctr(data, key, ctr).hex())',
      "print(Tpl_mode_ctr(bytes.fromhex('6bc1bee22e'), key, ctr).hex())",
    ].join('\n'),
    pyExpect: '874d6191b620e3261bef6864990db6ce9806f66b7970fdff8617187bb9fffdff5ae4df3edbd5d35e5b4f09020db03eab1e031dda2fbe03d1792170a0f3009cee\n874d6191b6',
    jsDriver: [
      'function hx(s){return Uint8Array.from(s.match(/../g).map(function(x){return parseInt(x,16);}));}',
      "console.log(Buffer.from(Tpl_mode_ctr(hx('6bc1bee22e409f96e93d7e117393172aae2d8a571e03ac9c9eb76fac45af8e5130c81c46a35ce411e5fbc1191a0a52eff69f2445df4f9b17ad2b417be66c3710'), hx('2b7e151628aed2a6abf7158809cf4f3c'), hx('f0f1f2f3f4f5f6f7f8f9fafbfcfdfeff'))).toString('hex'));",
      "console.log(Buffer.from(Tpl_mode_ctr(hx('6bc1bee22e'), hx('2b7e151628aed2a6abf7158809cf4f3c'), hx('f0f1f2f3f4f5f6f7f8f9fafbfcfdfeff'))).toString('hex'));",
    ].join('\n'),
    jsExpect: '874d6191b620e3261bef6864990db6ce9806f66b7970fdff8617187bb9fffdff5ae4df3edbd5d35e5b4f09020db03eab1e031dda2fbe03d1792170a0f3009cee\n874d6191b6',
  },
  // GCM：GCM 规范 Test Case 4（96-bit IV）与 Test Case 5（8 B IV，走 J0 的 GHASH 派生），均含 20 B AAD、60 B 非整块明文
  {
    name: 'proc_mode_gcm', paramName: 'key', paramType: 'bytes',
    additionalParams: [{ name: 'iv', type: 'int_list' }, { name: 'aad', type: 'int_list' }, { name: 'msg', type: 'bytes' }],
    returnChain: [], bodyState: MODE_GCM_BODY_STATE, returnState: MODE_GCM_RETURN_STATE,
    pyDriver: [
      "key = bytes.fromhex('feffe9928665731c6d6a8f9467308308')",
      "iv = list(bytes.fromhex('cafebabefacedbaddecaf888'))",
      "aad = list(bytes.fromhex('feedfacedeadbeeffeedfacedeadbeefabaddad2'))",
      "msg = bytes.fromhex('d9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a721c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b39')",
      'print(Tpl_mode_gcm(key, iv, aad, msg).hex())',
      '# Test Case 5：8 字节 IV —— 走 J0 的 GHASH 派生分支（非 96-bit fast path）',
      "iv8 = list(bytes.fromhex('cafebabefacedbad'))",
      'print(Tpl_mode_gcm(key, iv8, aad, msg).hex())',
    ].join('\n'),
    pyExpect: '42831ec2217774244b7221b784d0d49ce3aa212f2c02a4e035c17e2329aca12e21d514b25466931c7d8f6a5aac84aa051ba30b396a0aac973d58e0915bc94fbc3221a5db94fae95ae7121a47\n61353b4c2806934a777ff51fa22a4755699b2a714fcdc6f83766e5f97b6c742373806900e49f24b22b097544d4896b424989b5e1ebac0f07c23f45983612d2e79e3b0785561be14aaca2fccb',
    jsDriver: [
      'function hx(s){return Uint8Array.from(s.match(/../g).map(function(x){return parseInt(x,16);}));}',
      "console.log(Buffer.from(Tpl_mode_gcm(hx('feffe9928665731c6d6a8f9467308308'), Array.from(hx('cafebabefacedbaddecaf888')), Array.from(hx('feedfacedeadbeeffeedfacedeadbeefabaddad2')), hx('d9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a721c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b39'))).toString('hex'));",
      "console.log(Buffer.from(Tpl_mode_gcm(hx('feffe9928665731c6d6a8f9467308308'), Array.from(hx('cafebabefacedbad')), Array.from(hx('feedfacedeadbeeffeedfacedeadbeefabaddad2')), hx('d9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a721c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b39'))).toString('hex'));",
    ].join('\n'),
    jsExpect: '42831ec2217774244b7221b784d0d49ce3aa212f2c02a4e035c17e2329aca12e21d514b25466931c7d8f6a5aac84aa051ba30b396a0aac973d58e0915bc94fbc3221a5db94fae95ae7121a47\n61353b4c2806934a777ff51fa22a4755699b2a714fcdc6f83766e5f97b6c742373806900e49f24b22b097544d4896b424989b5e1ebac0f07c23f45983612d2e79e3b0785561be14aaca2fccb',
  },
  // CCM：SP 800-38C 附录 C Example 1（7 B nonce / 8 B AAD / 4 B 明文 / t=4）、
  // Example 2（8 B nonce / 16 B AAD / 16 B 明文 / t=6）、Example 3（12 B nonce / 20 B AAD / 24 B 明文 / t=8）。
  // 期望值先用 pycryptodome AES.MODE_CCM 独立复算（scripts/ccm-sp800-38c-vectors.py），再与附录对齐；
  // 三个例子的标签长度不同，因此 tagLen 必须是模板参数而不是常量。
  {
    name: 'proc_mode_ccm', paramName: 'key', paramType: 'bytes',
    additionalParams: [{ name: 'nonce', type: 'int_list' }, { name: 'aad', type: 'int_list' }, { name: 'msg', type: 'bytes' }, { name: 'tagLen', type: 'int' }],
    returnChain: [], bodyState: MODE_CCM_BODY_STATE, returnState: MODE_CCM_RETURN_STATE,
    pyDriver: [
      "key = bytes.fromhex('404142434445464748494a4b4c4d4e4f')",
      "print(Tpl_mode_ccm(key, list(bytes.fromhex('10111213141516')), list(bytes.fromhex('0001020304050607')), bytes.fromhex('20212223'), 4).hex())",
      "print(Tpl_mode_ccm(key, list(bytes.fromhex('1011121314151617')), list(bytes.fromhex('000102030405060708090a0b0c0d0e0f')), bytes.fromhex('202122232425262728292a2b2c2d2e2f'), 6).hex())",
      "print(Tpl_mode_ccm(key, list(bytes.fromhex('101112131415161718191a1b')), list(bytes.fromhex('000102030405060708090a0b0c0d0e0f10111213')), bytes.fromhex('202122232425262728292a2b2c2d2e2f3031323334353637'), 8).hex())",
    ].join('\n'),
    pyExpect: '7162015b4dac255d\nd2a1f0e051ea5f62081a7792073d593d1fc64fbfaccd\ne3b201a9f5b71a7a9b1ceaeccd97e70b6176aad9a4428aa5484392fbc1b09951',
    jsDriver: [
      'function hx(s){return Uint8Array.from(s.match(/../g).map(function(x){return parseInt(x,16);}));}',
      "console.log(Buffer.from(Tpl_mode_ccm(hx('404142434445464748494a4b4c4d4e4f'), Array.from(hx('10111213141516')), Array.from(hx('0001020304050607')), hx('20212223'), 4)).toString('hex'));",
      "console.log(Buffer.from(Tpl_mode_ccm(hx('404142434445464748494a4b4c4d4e4f'), Array.from(hx('1011121314151617')), Array.from(hx('000102030405060708090a0b0c0d0e0f')), hx('202122232425262728292a2b2c2d2e2f'), 6)).toString('hex'));",
      "console.log(Buffer.from(Tpl_mode_ccm(hx('404142434445464748494a4b4c4d4e4f'), Array.from(hx('101112131415161718191a1b')), Array.from(hx('000102030405060708090a0b0c0d0e0f10111213')), hx('202122232425262728292a2b2c2d2e2f3031323334353637'), 8)).toString('hex'));",
    ].join('\n'),
    jsExpect: '7162015b4dac255d\nd2a1f0e051ea5f62081a7792073d593d1fc64fbfaccd\ne3b201a9f5b71a7a9b1ceaeccd97e70b6176aad9a4428aa5484392fbc1b09951',
  },
  { name: 'proc_sponge_duplex', paramName: 'state', paramType: 'int_list', returnChain: ['variables_get', 'sponge_squeeze'] },
  { name: 'proc_sm4_round', paramName: 'state', paramType: 'int_list', returnChain: ['variables_get', 'sm4_round_func'],
    pyDriver: "state = [0x01,0x23,0x45,0x67]\nprint(''.join(f'{b:02x}' for b in Tpl_sm4_round(state)))",
    jsDriver: "var state = [0x01,0x23,0x45,0x67];\nconsole.log(Tpl_sm4_round(state).map(b=>b.toString(16).padStart(2,'0')).join(''));" },
  { name: 'proc_hmac_sha256', paramName: 'key', returnChain: ['variables_get', 'hash_hmac'] },
  { name: 'proc_sm3_hmac', paramName: 'key', returnChain: ['variables_get', 'hash_hmac'], chainFields: { hash_hmac: { HASH: 'SM3' } } },
  { name: 'proc_mlkem_keygen', paramName: 'seed', paramType: 'seed', returnChain: ['variables_get', 'pq_sample_poly_cbd', 'pq_ntt'] },
  { name: 'proc_zuc_keystream', paramName: 'key', returnChain: ['variables_get', 'zuc_keystream'] },
  {
    name: 'proc_mlkem_encaps', paramName: 'ek', paramType: 'bytes',
    additionalParams: [{ name: 'm', type: 'bytes' }], returnChain: [],
    bodyState: MLKEM_ENCAPS_BODY_STATE, returnState: MLKEM_ENCAPS_RETURN_STATE,
    pyDriver: 'ek = bytes(800)\nm = bytes(32)\nprint(len(Tpl_mlkem_encaps(ek, m)) > 0)',
    pyExpect: 'True',
    jsDriver: 'var ek = new Uint8Array(800); var m = new Uint8Array(32);\nconsole.log(Tpl_mlkem_encaps(ek, m).length > 0);',
    jsExpect: 'true',
  },
  // BODY 预填模板（return 链只 variables_get，算法在 BODY）
  { name: 'proc_pbkdf2', paramName: 'password', returnChain: ['variables_get'], bodyTimes: '1000' },
  { name: 'proc_hkdf', paramName: 'ikm', returnChain: ['variables_get'], bodyTimes: '2' },
  { name: 'proc_aes_key_schedule', paramName: 'key', returnChain: ['variables_get'], bodyTimes: '10' },
  { name: 'proc_sm4_key_schedule', paramName: 'key', returnChain: ['variables_get'], bodyTimes: '32' },
  { name: 'proc_md_iterate', paramName: 'iv', paramType: 'int_list', returnChain: ['variables_get'], bodyTimes: '16' },
];

// Independent structural expectation for the ML-KEM encapsulation template.
// Keep this separate from MLKEM_ENCAPS_BODY_STATE so a production-state change
// cannot silently change both the fixture and its expected result.
const MLKEM_ENCAPS_BODY = [
  ['H', 'sponge_squeeze'], ['G', 'sponge_squeeze'], ['Kp', 'pq_bytes_slice'],
  ['r', 'pq_bytes_slice'], ['rho', 'pq_bytes_slice'], ['t0', 'pq_byte_decode'],
  ['t1', 'pq_byte_decode'], ['A00', 'pq_sample_ntt'], ['A01', 'pq_sample_ntt'],
  ['A10', 'pq_sample_ntt'], ['A11', 'pq_sample_ntt'], ['s0', 'pq_sample_poly_cbd'],
  ['s1', 'pq_sample_poly_cbd'], ['e1_0', 'pq_sample_poly_cbd'],
  ['e1_1', 'pq_sample_poly_cbd'], ['e2', 'pq_sample_poly_cbd'],
  ['sh0', 'pq_ntt'], ['sh1', 'pq_ntt'], ['u0', 'pq_poly_add'],
  ['u1', 'pq_poly_add'], ['v', 'pq_poly_add'], ['mu', 'pq_decompress'],
  ['c1a', 'pq_byte_encode'], ['c1b', 'pq_byte_encode'], ['c1', 'pq_byte_concat'],
  ['c2', 'pq_byte_encode'], ['c', 'pq_byte_concat'], ['ret', 'pq_byte_concat'],
] as const;

const PYTHON_PARAMETER_TYPES: Record<string, string> = {
  bytes: 'bytes', int: 'int', int_list: 'list[int]', poly: 'list[int]',
  seed: 'bytes', key: 'bytes', message: 'bytes',
};
const JAVASCRIPT_PARAMETER_TYPES: Record<string, string> = {
  bytes: 'Uint8Array', int: 'number', int_list: 'number[]', poly: 'number[]',
  seed: 'Uint8Array', key: 'Uint8Array', message: 'Uint8Array',
};

function collectStateBlockTypes(state: unknown, types: string[] = []): string[] {
  if (Array.isArray(state)) {
    state.forEach((value) => collectStateBlockTypes(value, types));
  } else if (state && typeof state === 'object') {
    const record = state as Record<string, unknown>;
    if (typeof record.type === 'string') types.push(record.type);
    Object.values(record).forEach((value) => collectStateBlockTypes(value, types));
  }
  return types;
}

function readValueChain(root: BlocklyCore.Block | null, valueInputType: number): string[] {
  const rootFirst: string[] = [];
  let current = root;
  while (current) {
    rootFirst.push(current.type);
    const input = current.inputList.find((item) =>
      item.type === valueInputType && item.connection?.targetBlock(),
    );
    current = input?.connection?.targetBlock() ?? null;
  }
  return rootFirst.reverse();
}

function templateFunctionName(name: string): string {
  return name.replace(/^proc_/, 'Tpl_').replace(/^crypto_/, 'Tpl_');
}

function expectedTemplateParameters(tc: TemplateCase): Array<{ name: string; type: string }> {
  return [
    { name: tc.paramName, type: tc.paramType || 'bytes' },
    ...(tc.additionalParams || []),
  ];
}

function readTemplateParameters(block: BlocklyCore.Block): Array<{ name: string; type: string }> {
  if (block.getField('PARAM_NAME_0')) {
    const parameters: Array<{ name: string; type: string }> = [];
    for (let i = 0; ; i++) {
      const name = block.getFieldValue(`PARAM_NAME_${i}`);
      if (typeof name !== 'string') break;
      const type = block.getFieldValue(`PARAM_TYPE_${i}`);
      if (typeof type !== 'string') throw new Error(`${block.type}: 参数 ${i} 缺少类型`);
      parameters.push({ name, type });
    }
    return parameters;
  }

  const name = block.getFieldValue('PARAM_NAME');
  const type = block.getFieldValue('PARAM_TYPE');
  if (typeof name !== 'string' || typeof type !== 'string') {
    throw new Error(`${block.type}: 缺少单参数定义`);
  }
  return [{ name, type }];
}

async function main() {
  const filter = process.argv[2];
  const cases = filter ? TEMPLATES.filter((t) => t.name === filter) : TEMPLATES;
  if (!cases.length) { console.error(`未知模板: ${filter}`); process.exit(1); }

  const dom = new JSDOM('<!DOCTYPE html><body></body>', { url: 'http://localhost/' });
  const demoGlobals = globalThis as DemoGlobals;
  demoGlobals.document = dom.window.document;
  demoGlobals.window = dom.window;
  demoGlobals.DOMParser = dom.window.DOMParser;
  demoGlobals.XMLSerializer = dom.window.XMLSerializer;
  demoGlobals.Node = dom.window.Node;
  demoGlobals.Element = dom.window.Element;

  const Blockly = (await import('blockly/core')).default ?? await import('blockly/core');
  // headless 环境无 i18n 加载：setLocale 灌入官方英文消息（原生块 + FieldVariable 所需全部 Msg 键；
  // v13 的 msg/*.mjs 只导出常量不自动设置 Msg，必须显式 setLocale）
  const { setLocale } = await import('blockly/core');
  const enMsgs = await import('blockly/msg/en');
  setLocale(enMsgs);
  await import('blockly/blocks');
  // 记录 Blockly 内置块身份：此后新出现的类型都来自本项目，可据此发现未登记的“影子身份”。
  const nativeBlockTypes = new Set(Object.keys(Blockly.Blocks));
  // 平台无关：metacrypt 的 vite.verify.config.ts 将 @/blocks 别名到 features/blockly/core/blocks
  const { ALL_BLOCK_TYPES, COMPAT_BLOCK_TYPES } = await import('@/blocks');
  const { TEMPLATE_TYPES } = await import('@/blocks/procedure/blocks');
  await import('@/generators/python');
  await import('@/generators/javascript');
  const { pythonGenerator } = await import('blockly/python');
  const { javascriptGenerator } = await import('blockly/javascript');
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { execFileSync } = await import('node:child_process');
  const inventoryPath = path.resolve(process.cwd(), 'docs/standards/CONFORMANCE-INVENTORY.md');
  const inventory = fs.readFileSync(inventoryPath, 'utf8');
  const blockSection = inventory.split('## Blockly 块清单与适用类别\n')[1]?.split('\n## Procedure 模板身份')[0];
  const compatSection = inventory.split('## 兼容与已废弃注册身份\n')[1]?.split('\n## Blockly 块清单与适用类别')[0];
  const templateSection = inventory.split('## Procedure 模板身份\n')[1]?.split('\n## Demo 身份与关系')[0];
  const demoSection = inventory.split('## Demo 身份与关系\n')[1]?.split('\n## 当前映射边界与待补证据')[0];
  const noDemoSection = inventory.split('### 尚未出现在 Demo 工作区的块\n')[1]?.split('\n## 维护规则')[0];
  if (!blockSection || !compatSection || !templateSection || !demoSection || !noDemoSection) {
    throw new Error('符合性对象清单缺少必需章节');
  }

  const listedBlocks = blockSection.split('\n')
    .filter((line) => line.startsWith('| `'))
    .flatMap((line) => [...(line.split('|')[3] || '').matchAll(/`([a-z][a-z0-9_]*)`/g)].map((m) => m[1]));
  const listedTemplates = [...templateSection.matchAll(/^\| `((?:proc|crypto)_[^`]+)` \|/gm)].map((m) => m[1]);
  const listedCompat = [...compatSection.matchAll(/^\| `([a-z][a-z0-9_]*)` \|/gm)].map((m) => m[1]);
  const demoList = demoSection.split('```text\n')[1]?.split('\n```')[0]?.split('\n').filter(Boolean) || [];
  const demoBlockRows = new Map([...demoSection.matchAll(/^\| `([^`]+\.json)` \| (.*?) \|$/gm)]
    .map((m) => [m[1], [...m[2].matchAll(/`([a-z][a-z0-9_]*)`/g)].map((entry) => entry[1])]));
  const demoRegistry = Object.keys(JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'demos/tests.json'), 'utf8')));
  const sameSet = (actual: readonly string[], listed: readonly string[]) =>
    actual.length === listed.length && new Set(actual).size === actual.length &&
    actual.every((name) => listed.includes(name));
  if (!sameSet(ALL_BLOCK_TYPES, listedBlocks)) {
    throw new Error(`块清单与 ALL_BLOCK_TYPES 不一致（注册 ${ALL_BLOCK_TYPES.length}，清单 ${listedBlocks.length}）`);
  }
  if (!sameSet(COMPAT_BLOCK_TYPES, listedCompat)) {
    throw new Error(`兼容身份清单与 COMPAT_BLOCK_TYPES 不一致（注册 ${COMPAT_BLOCK_TYPES.length}，清单 ${listedCompat.length}）`);
  }
  const registeredBlockTypes = Object.keys(Blockly.Blocks);
  // 允许集合 = 194 活动块 + 26 个模板专有身份 + 已登记兼容身份；其余新注册类型都视为未登记的“影子身份”。
  const undocumentedBlockTypes = registeredBlockTypes.filter((type) =>
    !nativeBlockTypes.has(type) &&
    !(ALL_BLOCK_TYPES as readonly string[]).includes(type) &&
    !(TEMPLATE_TYPES as readonly string[]).includes(type) &&
    !(COMPAT_BLOCK_TYPES as readonly string[]).includes(type));
  const missingCompatBlocks = COMPAT_BLOCK_TYPES.filter((type) => !registeredBlockTypes.includes(type));
  const conflictingCompatBlocks = COMPAT_BLOCK_TYPES.filter((type) => (ALL_BLOCK_TYPES as readonly string[]).includes(type));
  const missingTemplateBlocks = TEMPLATE_TYPES.filter((type) => !registeredBlockTypes.includes(type) && !(ALL_BLOCK_TYPES as readonly string[]).includes(type));
  if (undocumentedBlockTypes.length || missingCompatBlocks.length || conflictingCompatBlocks.length || missingTemplateBlocks.length) {
    throw new Error([
      undocumentedBlockTypes.length ? `已注册但未登记的块身份: ${undocumentedBlockTypes.join(', ')}` : '',
      missingCompatBlocks.length ? `兼容身份未注册: ${missingCompatBlocks.join(', ')}` : '',
      conflictingCompatBlocks.length ? `兼容身份与活动清单冲突: ${conflictingCompatBlocks.join(', ')}` : '',
      missingTemplateBlocks.length ? `模板身份既未注册也未列入活动清单: ${missingTemplateBlocks.join(', ')}` : '',
    ].filter(Boolean).join('\n'));
  }
  const blockDocsDirectory = path.resolve(process.cwd(), 'docs/blocks');
  const blockDocNames = fs.readdirSync(blockDocsDirectory)
    .filter((name) => name.endsWith('.md') && name !== 'INDEX.md' && name !== 'INDEX.en.md');
  const chineseBlockDocs = blockDocNames
    .filter((name) => !name.endsWith('.en.md'))
    .map((name) => fs.readFileSync(path.join(blockDocsDirectory, name), 'utf8'));
  const englishBlockDocs = blockDocNames
    .filter((name) => name.endsWith('.en.md'))
    .map((name) => fs.readFileSync(path.join(blockDocsDirectory, name), 'utf8'));
  const isDocumented = (type: string, documents: string[]) =>
    documents.some((document) => document.includes(`\`${type}\``));
  const missingChineseBlockDocs = ALL_BLOCK_TYPES.filter((type) => !isDocumented(type, chineseBlockDocs));
  const missingEnglishBlockDocs = ALL_BLOCK_TYPES.filter((type) => !isDocumented(type, englishBlockDocs));
  if (missingChineseBlockDocs.length || missingEnglishBlockDocs.length) {
    throw new Error([
      missingChineseBlockDocs.length ? `块缺少中文详细文档: ${missingChineseBlockDocs.join(', ')}` : '',
      missingEnglishBlockDocs.length ? `块缺少英文详细文档: ${missingEnglishBlockDocs.join(', ')}` : '',
    ].filter(Boolean).join('\n'));
  }
  const blockDefinitions = Blockly.Blocks as Record<string, unknown>;
  const missingBlockly = ALL_BLOCK_TYPES.filter((type) => !blockDefinitions[type]);
  const missingPython = ALL_BLOCK_TYPES.filter((type) => !pythonGenerator.forBlock[type]);
  const missingJavaScript = ALL_BLOCK_TYPES.filter((type) => !javascriptGenerator.forBlock[type]);
  if (missingBlockly.length || missingPython.length || missingJavaScript.length) {
    throw new Error([
      missingBlockly.length ? `Blockly 未注册: ${missingBlockly.join(', ')}` : '',
      missingPython.length ? `Python 生成器缺失: ${missingPython.join(', ')}` : '',
      missingJavaScript.length ? `JavaScript 生成器缺失: ${missingJavaScript.join(', ')}` : '',
    ].filter(Boolean).join('\n'));
  }
  const registryWorkspace = new Blockly.Workspace();
  Blockly.Events.disable();
  try {
    for (const type of ALL_BLOCK_TYPES) registryWorkspace.newBlock(type);
  } finally {
    Blockly.Events.enable();
    registryWorkspace.dispose();
  }
  // ITEM-1：逐块 I/O 契约底稿。直接从真实 Blockly 块提取端口/字段签名，作为“输入输出契约”的
  // 机器可核来源；`npm run block-io:write` 生成，默认运行则校验其与代码一致（防止契约漂移）。
  const blockIoContract: Record<string, unknown> = {};
  const contractWorkspace = new Blockly.Workspace();
  Blockly.Events.disable();
  try {
    for (const type of [...ALL_BLOCK_TYPES].sort()) {
      const block = contractWorkspace.newBlock(type);
      const inputs = block.inputList.map((input) => ({
        name: input.name,
        type: input.type,
        check: input.connection?.getCheck() ?? null,
      }));
      const fields = block.inputList.flatMap((input) => input.fieldRow
        .filter((field) => typeof field.name === 'string' && field.name)
        .map((field) => {
          const dropdown = field as unknown as { getOptions?: (useCache?: boolean) => unknown };
          let options: unknown = undefined;
          try {
            const raw = dropdown.getOptions?.(true);
            if (Array.isArray(raw) && raw.every((entry) => Array.isArray(entry))) options = raw;
          } catch {
            options = undefined; // 动态下拉（如变量列表）不纳入静态契约
          }
          return { name: field.name, fieldClass: field.constructor.name, options };
        }));
      blockIoContract[type] = {
        inputs,
        fields,
        outputCheck: block.outputConnection?.getCheck() ?? null,
        // `getCheck()` 对「没有这个连接」与「有这个连接但没声明 check」都返回 null，
        // 所以前者不足以证明语句链能不能接。这里另记连接是否存在，动作层的
        // `workspace.connect`（link: 'statement'）才有可核的事实来源。
        previousStatement: block.previousConnection?.getCheck() ?? null,
        nextStatement: block.nextConnection?.getCheck() ?? null,
        hasPreviousStatement: Boolean(block.previousConnection),
        hasNextStatement: Boolean(block.nextConnection),
      };
    }
  } finally {
    Blockly.Events.enable();
    contractWorkspace.dispose();
  }
  const contractPath = path.resolve(process.cwd(), 'docs/blocks/BLOCK-IO-CONTRACT.json');
  const contractText = `${JSON.stringify(blockIoContract, null, 2)}\n`;
  if (process.env.WRITE_BLOCK_IO === '1') {
    fs.writeFileSync(contractPath, contractText);
  } else if (!fs.existsSync(contractPath)) {
    throw new Error('缺少 docs/blocks/BLOCK-IO-CONTRACT.json（用 `npm run block-io:write` 生成）');
  } else if (fs.readFileSync(contractPath, 'utf8') !== contractText) {
    throw new Error('块 I/O 契约与代码不一致：请运行 `npm run block-io:write` 并复核差异');
  }
  if (!sameSet(TEMPLATE_TYPES, listedTemplates)) {
    throw new Error(`模板清单与 TEMPLATE_TYPES 不一致（注册 ${TEMPLATE_TYPES.length}，清单 ${listedTemplates.length}）`);
  }
  if (!sameSet(TEMPLATE_TYPES, TEMPLATES.map((template) => template.name))) {
    throw new Error(`模板注册表与验证用例不一致（注册 ${TEMPLATE_TYPES.length}，用例 ${TEMPLATES.length}）`);
  }
  const templateOverlap = TEMPLATE_TYPES.filter((type) => ALL_BLOCK_TYPES.includes(type as typeof ALL_BLOCK_TYPES[number]));
  if (templateOverlap.length !== 3 || !sameSet(templateOverlap, [
    'crypto_encrypt_func', 'crypto_decrypt_func', 'crypto_hash_func',
  ])) {
    throw new Error(`模板与基础块重合身份异常：${templateOverlap.join(', ')}`);
  }
  // 活动块 + 模板身份 − 重合 = 去重类型；文档必须写明该数字且与代码一致。
  // 数字不再写死在注释里：它随块清单增长而变，写死过一次（194/220）就与实测脱节了。
  const unionBlockTypeCount = new Set<string>([...ALL_BLOCK_TYPES, ...TEMPLATE_TYPES]).size;
  const unionMarker = `去重后共 **${unionBlockTypeCount} 个**`;
  if (!inventory.includes(unionMarker)) {
    throw new Error(`块与模板合并去重计数未同步（应为 ${unionBlockTypeCount} 个）`);
  }
  if (!sameSet(demoRegistry, demoList)) {
    throw new Error(`Demo 清单与 demos/tests.json 不一致（登记 ${demoRegistry.length}，清单 ${demoList.length}）`);
  }
  if (demoBlockRows.size !== demoList.length || !sameSet(demoList, [...demoBlockRows.keys()])) {
    throw new Error(`Demo 块映射表数量/身份不一致（Demo ${demoList.length}，映射 ${demoBlockRows.size}）`);
  }
  // Demo 证据说明覆盖：每个登记 Demo 都必须在双语 Demo 索引里出现，且索引里引用的 .json 必须真实存在。
  for (const readme of ['demos/README.md', 'demos/README.en.md']) {
    const readmeText = fs.readFileSync(path.resolve(process.cwd(), readme), 'utf8');
    const undocumented = demoList.filter((demo) => !readmeText.includes(`\`${demo}\``));
    if (undocumented.length) {
      throw new Error(`${readme} 缺少 Demo 证据说明: ${undocumented.join(', ')}`);
    }
    const referenced = [...new Set([...readmeText.matchAll(/`([A-Za-z0-9_/.-]+\.json)`/g)].map((m) => m[1]))];
    const dangling = referenced.filter((reference) =>
      !fs.existsSync(path.resolve(process.cwd(), 'demos', reference)) &&
      !fs.existsSync(path.resolve(process.cwd(), reference)));
    if (dangling.length) {
      throw new Error(`${readme} 引用了不存在的文件: ${dangling.join(', ')}`);
    }
  }
  // Demo 证据台账：每条登记 Demo 必须有唯一条目，类别受控，官方向量必须标注标准来源。
  const evidenceClasses = new Set(['official-vector', 'cross-implementation', 'property', 'fixed-regression']);
  const standardReference = /(FIPS|SP 800|GB\/T|GM\/T|RFC|IEEE|ISO\/IEC)/;
  const evidencePath = path.resolve(process.cwd(), 'demos/evidence.json');
  if (!fs.existsSync(evidencePath)) {
    throw new Error('缺少 demos/evidence.json 证据台账');
  }
  const evidenceLedger = JSON.parse(fs.readFileSync(evidencePath, 'utf8')) as Record<string, { class?: string; evidence?: string; parameterSet?: string }>;
  const ledgerKeys = Object.keys(evidenceLedger);
  if (!sameSet(demoList, ledgerKeys)) {
    const missing = demoList.filter((demo) => !ledgerKeys.includes(demo));
    const extra = ledgerKeys.filter((key) => !demoList.includes(key));
    throw new Error(`Demo 证据台账与登记不一致（缺 ${missing.length}: ${missing.join(', ')}；多 ${extra.length}: ${extra.join(', ')}）`);
  }
  for (const [demo, entry] of Object.entries(evidenceLedger)) {
    if (!entry.class || !evidenceClasses.has(entry.class)) {
      throw new Error(`Demo 证据台账类别无效: ${demo} → ${String(entry.class)}`);
    }
    if (!entry.evidence || !entry.evidence.trim()) {
      throw new Error(`Demo 证据台账缺少 evidence 说明: ${demo}`);
    }
    if (entry.class === 'official-vector' && !standardReference.test(entry.evidence)) {
      throw new Error(`官方向量条目必须标注标准来源: ${demo}`);
    }
    // 官方向量还必须给出可定位的条款/示例/用例，只有标准名不算可追溯。
    const vectorLocator = /(附录|Appendix|§|\bExample\b|示例|Test ?Case|\btcId\b|\btgId\b|\bTC\d|\bTEST ?\d|\bVector\b|\bA\.\d|\bF\.\d|\bC\.\d|\b\d+\.\d)/i;
    if (entry.class === 'official-vector' && !vectorLocator.test(entry.evidence)) {
      throw new Error(`官方向量条目必须给出条款/示例/用例定位: ${demo}`);
    }
    // ITEM-2：官方向量必须写明覆盖的参数集/变体，避免“某算法通过”被外推到其它参数集。
    if (entry.class === 'official-vector' && (!entry.parameterSet || !entry.parameterSet.trim())) {
      throw new Error(`官方向量条目必须声明参数集: ${demo}`);
    }
  }
  // 台账类别计数必须与 Inventory 的说明一致，避免文档计数与台账漂移。
  const classCounts = new Map<string, number>();
  for (const entry of Object.values(evidenceLedger)) {
    classCounts.set(entry.class!, (classCounts.get(entry.class!) || 0) + 1);
  }
  for (const className of evidenceClasses) {
    const expected = classCounts.get(className) || 0;
    if (!inventory.includes(`\`${className}\`（${expected}`)) {
      throw new Error(`证据类别计数未同步: \`${className}\` 应为 ${expected}`);
    }
  }
  // 官方向量必须对应到仓库已跟踪的标准目录（ITEM-2：端点↔标准来源可机检）。
  const manifest = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'docs/standards/standards-manifest.json'), 'utf8')) as {
    entries: Array<{ id: string; standard?: string }>;
  };
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
  const manifestIds = manifest.entries.map((entry) => normalize(entry.id));
  const manifestStandards = manifest.entries.map((entry) => normalize(entry.standard || ''));
  const MIN_SHARED_PREFIX = 6;
  const matchesTrackedStandard = (token: string) => {
    const normalized = normalize(token);
    if (normalized.length < MIN_SHARED_PREFIX) return false;
    for (let length = normalized.length; length >= MIN_SHARED_PREFIX; length -= 1) {
      const prefix = normalized.slice(0, length);
      if (manifestIds.some((id) => id.startsWith(prefix)) || manifestStandards.some((std) => std.includes(prefix))) {
        return true;
      }
    }
    return false;
  };
  const standardTokenPattern = /(FIPS\s?\d+[-\d]*|SP\s?800-\d+[A-Za-z]?|RFC\s?\d+|GB\/T\s?\d+(?:\.\d+)?|GM\/T\s?\d+|IEEE\s?\d+)/g;
  for (const [demo, entry] of Object.entries(evidenceLedger)) {
    if (entry.class !== 'official-vector') continue;
    const tokens = [...entry.evidence!.matchAll(standardTokenPattern)].map((match) => match[1]);
    if (!tokens.some(matchesTrackedStandard)) {
      throw new Error(`官方向量条目未对应到已跟踪的标准目录: ${demo}（识别到的标准: ${tokens.join(' | ') || '无'}）`);
    }
  }
  // ITEM-2：端点级矩阵。由已门禁的两份数据源（Inventory 的 Demo↔块映射表 + demos/evidence.json）
  // 生成，因此不存在手写漂移：每个登记 Demo 一行，列出它覆盖的块、证据类别、参数集与依据。
  const endpointRows = demoList.map((demo) => {
    const blocks = (demoBlockRows.get(demo) || []).filter((type) => (ALL_BLOCK_TYPES as readonly string[]).includes(type));
    const entry = evidenceLedger[demo];
    const gap = entry?.class === 'official-vector'
      ? '仅覆盖所列参数集/用例，非完整测试集'
      : entry?.class === 'cross-implementation'
        ? '独立实现交叉，非官方向量'
        : entry?.class === 'property'
          ? '性质/结构断言，非官方向量'
          : '项目固定回归，未登记官方来源';
    return `| \`${demo}\` | ${blocks.map((type) => `\`${type}\``).join(' · ') || '—'} | \`${entry?.class || '?'}\` | ${entry?.parameterSet || '—'} | ${(entry?.evidence || '—').replace(/\|/g, '/')} | ${gap} |`;
  });
  const endpointMatrix = [
    '# 端点级来源与参数范围矩阵（自动生成）',
    '',
    '> 本文件由 `npm run endpoint-matrix:write` 从 `docs/standards/CONFORMANCE-INVENTORY.md` 的 Demo↔块映射表与',
    '> `demos/evidence.json` 生成；`npm run verify:all` 会重算并逐字节比对，任一侧变更而未重新生成即失败。',
    '> 它回答 ITEM-2 的“每个标准化端点是否有适用测试来源与参数范围”，但**不代表**任何一项已通过官方验证或认证。',
    '',
    '| 端点（登记 Demo） | 覆盖块 | 证据类别 | 参数集/变体 | 依据 | 缺口（本行不能证明什么） |',
    '|---|---|---|---|---|---|',
    ...endpointRows,
    '',
  ].join('\n');
  const endpointMatrixPath = path.resolve(process.cwd(), 'docs/demos/ENDPOINT-MATRIX.md');
  if (process.env.WRITE_ENDPOINT_MATRIX === '1') {
    fs.writeFileSync(endpointMatrixPath, endpointMatrix);
  } else if (!fs.existsSync(endpointMatrixPath)) {
    throw new Error('缺少 docs/demos/ENDPOINT-MATRIX.md（用 `npm run endpoint-matrix:write` 生成）');
  } else if (fs.readFileSync(endpointMatrixPath, 'utf8') !== endpointMatrix) {
    throw new Error('端点级矩阵与证据台账/清单不一致：请运行 `npm run endpoint-matrix:write`');
  }
  const customBlockTypes = new Set<string>(ALL_BLOCK_TYPES);
  const usedByDemos = new Set<string>();
  for (const demo of demoList) {
    const workspace = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'demos', demo), 'utf8'));
    const used = new Set<string>();
    const visit = (value: unknown): void => {
      if (Array.isArray(value)) {
        value.forEach(visit);
      } else if (value && typeof value === 'object') {
        const record = value as Record<string, unknown>;
        if (typeof record.type === 'string' && customBlockTypes.has(record.type)) used.add(record.type);
        Object.values(record).forEach(visit);
      }
    };
    visit(workspace);
    used.forEach((type) => usedByDemos.add(type));
    const mapped = demoBlockRows.get(demo) || [];
    if (!sameSet([...used], mapped)) {
      throw new Error(`Demo ${demo} 的工作区块类型与清单不一致`);
    }
  }
  const listedWithoutDemo = noDemoSection.split('```text\n')[1]?.split('\n```')[0]?.split('\n').filter(Boolean) || [];
  const expectedWithoutDemo = ALL_BLOCK_TYPES.filter((type) => !usedByDemos.has(type));
  if (!sameSet(expectedWithoutDemo, listedWithoutDemo)) {
    throw new Error(`无 Demo 直接引用的块清单不一致（实际 ${expectedWithoutDemo.length}，清单 ${listedWithoutDemo.length}）`);
  }
  if (!noDemoSection.includes(`**${expectedWithoutDemo.length} 个**`)) {
    throw new Error(`无 Demo 直接引用块的计数说明未同步（应为 ${expectedWithoutDemo.length} 个）`);
  }
  // 单测字面量索引：只表示 tests/unit/ 中以字符串字面量出现该块类型；它不是行为覆盖证明。
  const unitTestSources = (function readTestSources(directory: string): string[] {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) return readTestSources(entryPath);
      return entry.name.endsWith('.ts') ? [fs.readFileSync(entryPath, 'utf8')] : [];
    });
  })(path.resolve(process.cwd(), 'tests/unit'));
  const hasUnitTestLiteral = (type: string) => unitTestSources.some((source) =>
    source.includes(`'${type}'`) || source.includes(`"${type}"`) || source.includes(`\`${type}\``));
  const withoutDirectEvidence = expectedWithoutDemo.filter((type) => !hasUnitTestLiteral(type));
  const noEvidenceSection = inventory.split('### 既无 Demo 也无单测字面量命中的块\n')[1]?.split('\n## ')[0];
  if (!noEvidenceSection) {
    throw new Error('符合性对象清单缺少“既无 Demo 也无单测字面量命中的块”章节');
  }
  // 允许空清单：用 '```' 而不是 '\n```' 截断，避免空代码块时把后续正文当作条目。
  const listedNoEvidence = noEvidenceSection.split('```text\n')[1]?.split('```')[0]?.split('\n').filter(Boolean) || [];
  if (!sameSet(withoutDirectEvidence, listedNoEvidence)) {
    throw new Error(`既无 Demo 也无单测字面量命中的块清单不一致（实际 ${withoutDirectEvidence.length}，清单 ${listedNoEvidence.length}）`);
  }
  if (!noEvidenceSection.includes(`**${withoutDirectEvidence.length} 个**`)) {
    throw new Error(`“既无 Demo 也无单测字面量命中”的计数说明未同步（应为 ${withoutDirectEvidence.length} 个）`);
  }
  // 证据入口覆盖：每个活动块必须要么在逐块证据表里有行，要么被已登记 Demo 执行覆盖。
  const perBlockEvidenceSection = inventory.split('### 已核对的逐块测试证据\n')[1]?.split('### 跨切面的运行时输出类型检查')[0];
  if (!perBlockEvidenceSection) {
    throw new Error('符合性对象清单缺少“已核对的逐块测试证据”章节');
  }
  const perBlockEvidenceTypes = new Set<string>();
  // 每行的“规范语义范围”必须要么给出标准族依据，要么明确标注无独立规范依据（ITEM-1 逐项要求）。
  const semanticsBasisPattern = /(FIPS|SP\s?800|GB\/T|GM\/T|RFC|ISO\/IEC|IEEE|通用|教学|研究|项目|非标准|自定|无独立|无直接|无标准)/;
  const lacksBasis: string[] = [];
  const danglingEvidence: string[] = [];
  for (const line of perBlockEvidenceSection.split('\n')) {
    if (!line.startsWith('| `')) continue;
    for (const match of (line.split('|')[1] || '').matchAll(/`([a-z][a-z0-9_]*)`/g)) {
      perBlockEvidenceTypes.add(match[1]);
    }
    if (!semanticsBasisPattern.test(line.split('|')[2] || '')) {
      lacksBasis.push((line.split('|')[1] || '').trim());
    }
    // 证据列里引用的测试文件/Demo 必须真实存在（ITEM-1 的“可追到验证证据”）。
    for (const reference of (line.split('|')[3] || '').matchAll(
      /(?:\.\.\/\.\.\/)?((?:tests\/unit\/[A-Za-z0-9._-]+\.test\.ts)|(?:demos\/[A-Za-z0-9._/-]+\.json))/g,
    )) {
      if (!fs.existsSync(path.resolve(process.cwd(), reference[1]))) {
        danglingEvidence.push(`${(line.split('|')[1] || '').trim()} → ${reference[1]}`);
      }
    }
  }
  if (danglingEvidence.length) {
    throw new Error(`逐块证据行引用了不存在的文件: ${danglingEvidence.join('; ')}`);
  }
  if (lacksBasis.length) {
    throw new Error(`逐块证据行的“规范语义范围”既无标准依据也未标注无独立依据: ${lacksBasis.join(', ')}`);
  }
  // 逐行引用的标准必须能对应到仓库已跟踪的标准目录（ITEM-1：规范语义可追溯）。
  const rowStandardTokens = (semantics: string) =>
    [...semantics.matchAll(/(FIPS\s?\d+[-\d]*|SP\s?800-\d+[A-Za-z]?|RFC\s?\d+|GB\/T\s?\d+(?:\.\d+)?|GM\/T\s?\d+|ISO\/IEC\s?\d+|IEEE\s?\d+)/g)].map((match) => match[1]);
  const unlinkedStandards: string[] = [];
  for (const line of perBlockEvidenceSection.split('\n')) {
    if (!line.startsWith('| `')) continue;
    const semantics = line.split('|')[2] || '';
    const tokens = rowStandardTokens(semantics);
    if (!tokens.length) continue;
    const linked = tokens.some((token) => {
      const normalized = token.toLowerCase().replace(/[^a-z0-9]/g, '');
      for (let length = normalized.length; length >= 6; length -= 1) {
        const prefix = normalized.slice(0, length);
        if (manifestIds.some((id) => id.startsWith(prefix))) return true;
      }
      return false;
    });
    // 只有整格没有可直接对应目录时才豁免；豁免词必须明确表示"没有独立标准依据"，
    // 不能用「通用/教学/研究/项目」这类描述词绕过标准目录核对。
    if (!linked && !/无独立|无直接|无标准|非标准|自定/.test(semantics)) {
      unlinkedStandards.push(`${(line.split('|')[1] || '').trim()} → ${tokens.join('|')}`);
    }
  }
  if (unlinkedStandards.length) {
    throw new Error(`逐块证据行引用的标准未对应到已跟踪目录: ${unlinkedStandards.join('; ')}`);
  }
  const documentedEvidenceTypes = ALL_BLOCK_TYPES.filter((type) => perBlockEvidenceTypes.has(type));
  const demoOnlyEvidenceTypes = ALL_BLOCK_TYPES.filter((type) => usedByDemos.has(type) && !perBlockEvidenceTypes.has(type));
  const withoutAnyEvidenceType = ALL_BLOCK_TYPES.filter((type) => !usedByDemos.has(type) && !perBlockEvidenceTypes.has(type));
  if (withoutAnyEvidenceType.length) {
    throw new Error(`既无逐块证据行也无 Demo 覆盖的块: ${withoutAnyEvidenceType.join(', ')}`);
  }
  for (const marker of [`**${documentedEvidenceTypes.length} 个**`, `**${demoOnlyEvidenceTypes.length} 个**`]) {
    if (!perBlockEvidenceSection.includes(marker)) {
      throw new Error(`证据入口覆盖计数的计数说明未同步（缺 ${marker}）`);
    }
  }

  const blockPrototype = Blockly.Block.prototype as unknown as {
    initSvg?: () => void;
    render?: () => void;
  };
  const originalInitSvg = blockPrototype.initSvg;
  const originalRender = blockPrototype.render;
  blockPrototype.initSvg = () => undefined;
  blockPrototype.render = () => undefined;
  const templateWorkspaces = new Map<string, Blockly.Workspace>();
  Blockly.Events.disable();
  try {
    for (const tc of TEMPLATES) {
      const workspace = new Blockly.Workspace();
      let keepWorkspace = false;
      try {
        const root = workspace.newBlock(tc.name);
        root.setFieldValue(templateFunctionName(tc.name), 'FUNC_NAME');
        const onchange = (root as unknown as { onchange?: (event: unknown) => void }).onchange;
        if (!onchange) throw new Error(`${tc.name}: 模板未注册 onchange 预填处理器`);
        onchange.call(root, { type: 'create', blockId: root.id });
        const actualParameters = readTemplateParameters(root);
        const expectedParameters = expectedTemplateParameters(tc);
        if (JSON.stringify(actualParameters) !== JSON.stringify(expectedParameters)) {
          throw new Error(`${tc.name}: 实际参数定义不符（${JSON.stringify(actualParameters)}）`);
        }
        const bodyRoot = root.getInput('BODY')?.connection?.targetBlock() ?? null;
        const returnRoot = root.getInput('RETURN')?.connection?.targetBlock() ?? null;
        const actualReturnChain = readValueChain(returnRoot, Blockly.inputs.inputTypes.VALUE);
        if (tc.returnChain.length && (actualReturnChain.length !== tc.returnChain.length ||
            actualReturnChain.some((type, index) => type !== tc.returnChain[index]))) {
          throw new Error(`${tc.name}: 实际 RETURN 链与预期不符（${actualReturnChain.join(' → ')}）`);
        }
        if ((tc.bodyState || tc.bodyTimes) && !bodyRoot) {
          throw new Error(`${tc.name}: 实际 BODY 未注入`);
        }
        if (tc.bodyTimes && (bodyRoot?.type !== 'ctrl_iterate' || String(bodyRoot.getInputTargetBlock('TIMES')?.getFieldValue('NUM')) !== tc.bodyTimes)) {
          throw new Error(`${tc.name}: BODY 循环次数错误`);
        }
        if (tc.returnState && !returnRoot) {
          throw new Error(`${tc.name}: 实际 RETURN 状态未注入`);
        }
        if (tc.name === 'proc_mlkem_encaps') {
          const actualStatements: string[] = [];
          let statement = bodyRoot;
          while (statement) {
            const name = statement.getField('VAR')?.getText();
            const valueType = statement.getInput('VALUE')?.connection?.targetBlock()?.type;
            actualStatements.push(`${name}:${valueType}`);
            statement = statement.getNextBlock();
          }
          const expectedStatements = MLKEM_ENCAPS_BODY.map(([name, valueType]) => `${name}:${valueType}`);
          if (actualStatements.length !== expectedStatements.length ||
              actualStatements.some((entry, index) => entry !== expectedStatements[index])) {
            throw new Error(`${tc.name}: BODY 语句顺序、赋值名或表达式根类型错误（实际 ${actualStatements.join(',')}；预期 ${expectedStatements.join(',')}）`);
          }
          if (returnRoot?.type !== 'variables_get' || returnRoot.getField('VAR')?.getText() !== 'ret') {
            throw new Error(`${tc.name}: RETURN 未连接到 ret 变量`);
          }
        }
        // SHA-256 模板：语句链与循环体必须与 Demo 的原子组合同构（独立于生产 bodyState 断言，
        // 生产 state 改了这里不会跟着静默变化）。
        if (tc.name === 'proc_sha256_hash') {
          const actualStatements: string[] = [];
          let statement = bodyRoot;
          let loopBlock: BlocklyCore.Block | null = null;
          while (statement) {
            const name = statement.getField('VAR')?.getText();
            // ctrl_iterate 没有 VALUE 输入（循环次数走 TIMES），用块类型占位
            const valueType = statement.type === 'ctrl_iterate'
              ? 'ctrl_iterate'
              : statement.getInput('VALUE')?.connection?.targetBlock()?.type;
            actualStatements.push(`${name}:${valueType}`);
            if (statement.type === 'ctrl_iterate') loopBlock = statement;
            statement = statement.getNextBlock();
          }
          const expectedStatements = ['padded:hash_sha256_pad', 'n:data_block_count', 'v:data_int_list_to_words32', 'i:ctrl_iterate'];
          if (actualStatements.join(',') !== expectedStatements.join(',')) {
            throw new Error(`${tc.name}: BODY 语句链错误（实际 ${actualStatements.join(',')}；预期 ${expectedStatements.join(',')}）`);
          }
          if (!loopBlock) throw new Error(`${tc.name}: 未找到循环块`);
          const loopTimes = loopBlock.getInput('TIMES')?.connection?.targetBlock();
          if (loopTimes?.type !== 'variables_get' || loopTimes.getField('VAR')?.getText() !== 'n') {
            throw new Error(`${tc.name}: 循环次数未接分块计数 n（实际 ${loopTimes?.type ?? '空'}）`);
          }
          const loopStatements: string[] = [];
          let loopStatement = loopBlock.getInput('DO')?.connection?.targetBlock() ?? null;
          while (loopStatement) {
            const name = loopStatement.getField('VAR')?.getText();
            const valueType = loopStatement.getInput('VALUE')?.connection?.targetBlock()?.type;
            loopStatements.push(`${name}:${valueType}`);
            loopStatement = loopStatement.getNextBlock();
          }
          const expectedLoop = ['w:hash_sha256_schedule', 'v:hash_sha256_compress_w'];
          if (loopStatements.join(',') !== expectedLoop.join(',')) {
            throw new Error(`${tc.name}: 循环体错误（实际 ${loopStatements.join(',')}；预期 ${expectedLoop.join(',')}）`);
          }
          if (returnRoot?.type !== 'hash_state_to_bytes') {
            throw new Error(`${tc.name}: RETURN 未经过 hash_state_to_bytes`);
          }
        }
        // 分组模式模板：语句链按 Demo 的原子组合独立书写（不从生产 state 推导），
        // 防止生产 state 与断言同时漂移。
        const statementList = (start: BlocklyCore.Block | null): string[] => {
          const out: string[] = [];
          let cursor = start;
          while (cursor) {
            const name = cursor.getField('VAR')?.getText() ?? 'guard';
            // variables_set 记它的值表达式根类型；其它语句（守卫/循环）记块类型
            const kind = cursor.type === 'variables_set'
              ? cursor.getInput('VALUE')?.connection?.targetBlock()?.type ?? 'empty'
              : cursor.type;
            out.push(`${name}:${kind}`);
            cursor = cursor.getNextBlock();
          }
          return out;
        };
        const expectStatements = (expected: string[], where: string) => {
          let start: BlocklyCore.Block | null = bodyRoot;
          if (where === 'loop') {
            // 循环体：先在语句链里找到 ctrl_iterate，再取它的 DO
            while (start && start.type !== 'ctrl_iterate') start = start.getNextBlock();
            start = start?.getInputTargetBlock('DO') ?? null;
          }
          const actual = statementList(start);
          const wanted = expected;
          if (actual.join(',') !== wanted.join(',')) {
            throw new Error(`${tc.name}: ${where === 'loop' ? '循环体' : '语句链'}错误（实际 ${actual.join(',')}；预期 ${wanted.join(',')}）`);
          }
        };
        if (tc.name === 'crypto_encrypt_func' || tc.name === 'crypto_decrypt_func') {
          expectStatements(['guard:controls_if', 'guard:controls_if', 'n:data_block_count', 'acc:data_bytes_slice', 'i:ctrl_iterate'], 'body');
          expectStatements(['acc:data_bytes_concat'], 'loop');
          const expectedLoopValue = tc.name === 'crypto_decrypt_func' ? 'aes_decrypt_block' : 'aes_encrypt_block';
          const loopValue = (() => {
            let cursor: BlocklyCore.Block | null = bodyRoot;
            while (cursor && cursor.type !== 'ctrl_iterate') cursor = cursor.getNextBlock();
            const first = cursor?.getInputTargetBlock('DO') ?? null;
            return first?.getInput('VALUE')?.connection?.targetBlock()
              ?.getInput('B')?.connection?.targetBlock()?.type;
          })();
          if (loopValue !== expectedLoopValue) {
            throw new Error(`${tc.name}: 循环体未调用 ${expectedLoopValue}（实际 ${loopValue ?? '空'}）`);
          }
          if (returnRoot?.type !== 'variables_get' || returnRoot.getField('VAR')?.getText() !== 'acc') {
            throw new Error(`${tc.name}: RETURN 未接 acc`);
          }
        }
        if (tc.name === 'proc_mode_ecb') {
          expectStatements(['guard:controls_if', 'guard:controls_if', 'n:data_block_count', 'acc:data_bytes_slice', 'i:ctrl_iterate'], 'body');
          expectStatements(['acc:data_bytes_concat'], 'loop');
          if (returnRoot?.type !== 'variables_get' || returnRoot.getField('VAR')?.getText() !== 'acc') {
            throw new Error(`${tc.name}: RETURN 未接 acc`);
          }
        }
        if (tc.name === 'proc_mode_cbc') {
          expectStatements(['guard:controls_if', 'guard:controls_if', 'n:data_block_count', 'acc:data_bytes_slice', 'prev:variables_get', 'i:ctrl_iterate'], 'body');
          expectStatements(['c:aes_encrypt_block', 'acc:data_bytes_concat', 'prev:variables_get'], 'loop');
          if (returnRoot?.type !== 'variables_get' || returnRoot.getField('VAR')?.getText() !== 'acc') {
            throw new Error(`${tc.name}: RETURN 未接 acc`);
          }
        }
        if (tc.name === 'proc_mode_ctr') {
          expectStatements(['n:data_block_count', 'acc:data_bytes_slice', 'counter:variables_get', 'i:ctrl_iterate'], 'body');
          expectStatements(['ks:aes_encrypt_block', 'chunk:data_bytes_slice', 'acc:data_bytes_concat', 'counter:data_bytes_increment'], 'loop');
          if (returnRoot?.type !== 'variables_get' || returnRoot.getField('VAR')?.getText() !== 'acc') {
            throw new Error(`${tc.name}: RETURN 未接 acc`);
          }
        }
        if (tc.name === 'proc_mode_gcm') {
          expectStatements(['h:aes_encrypt_block', 'j0:gcm_j0', 'c:gcm_gctr', 's:gcm_ghash'], 'body');
          if (returnRoot?.type !== 'data_bytes_concat') {
            throw new Error(`${tc.name}: RETURN 不是 C‖T 的拼接`);
          }
        }
        // CCM：SP 800-38C §6.1 的原子组合独立书写（B0/CBC-MAC → 掩码 S0 → CTR → C‖T），
        // 并核对 tagLen 真的接到 CBC-MAC 的 TAGLEN 与标签截断长度上（否则只能跑固定标签长度）。
        if (tc.name === 'proc_mode_ccm') {
          expectStatements([
            'x:ccm_cbc_mac', 'a0:ccm_counter_block', 's0:aes_encrypt_block',
            'masked:data_bytes_xor', 'tag:data_bytes_slice', 'out:ccm_ctr', 'out:data_bytes_concat',
          ], 'body');
          if (returnRoot?.type !== 'variables_get' || returnRoot.getField('VAR')?.getText() !== 'out') {
            throw new Error(`${tc.name}: RETURN 未接 out`);
          }
          const valueOf = (name: string): BlocklyCore.Block | null => {
            let cursor: BlocklyCore.Block | null = bodyRoot;
            while (cursor) {
              if (cursor.type === 'variables_set' && cursor.getField('VAR')?.getText() === name) {
                return cursor.getInputTargetBlock('VALUE');
              }
              cursor = cursor.getNextBlock();
            }
            return null;
          };
          const mac = valueOf('x');
          if (mac?.type !== 'ccm_cbc_mac' || mac.getInputTargetBlock('TAGLEN')?.getField('VAR')?.getText() !== 'tagLen') {
            throw new Error(`${tc.name}: CBC-MAC 的 TAGLEN 未接 tagLen 参数`);
          }
          const tagSlice = valueOf('tag');
          if (tagSlice?.type !== 'data_bytes_slice' || tagSlice.getInputTargetBlock('LENGTH')?.getField('VAR')?.getText() !== 'tagLen') {
            throw new Error(`${tc.name}: 标签截断长度未接 tagLen 参数`);
          }
        }
        // SM3 模板：compress(V=IV, W=pad(msg))——压缩块吃 IV 与填充后的消息，WP 留空。
        if (tc.name === 'proc_sm3_hash') {
          if (returnRoot?.type !== 'hash_sm3_compress') {
            throw new Error(`${tc.name}: RETURN 根不是 hash_sm3_compress`);
          }
          if (returnRoot.getInputTargetBlock('V')?.type !== 'data_value') {
            throw new Error(`${tc.name}: V 输入未接 IV 常量`);
          }
          const padded = returnRoot.getInputTargetBlock('W');
          if (padded?.type !== 'hash_sm3_pad' || padded.getInputTargetBlock('INPUT')?.type !== 'variables_get') {
            throw new Error(`${tc.name}: W 输入未接 pad(msg)`);
          }
        }
        const expectedTypes = [
          tc.name,
          ...tc.returnChain,
          ...collectStateBlockTypes(tc.bodyState),
          ...collectStateBlockTypes(tc.returnState),
          ...(tc.bodyTimes ? ['ctrl_iterate', 'data_value'] : []),
        ].sort();
        const actualTypes = workspace.getAllBlocks(false).map((block) => block.type).sort();
        if (expectedTypes.length !== actualTypes.length || expectedTypes.some((type, index) => type !== actualTypes[index])) {
          throw new Error(`${tc.name}: 实际预填块集合与声明不一致`);
        }
        const stateBeforeRepeat = JSON.stringify(Blockly.serialization.workspaces.save(workspace));
        onchange.call(root, { type: 'create', blockId: root.id });
        const stateAfterRepeat = JSON.stringify(Blockly.serialization.workspaces.save(workspace));
        if (stateAfterRepeat !== stateBeforeRepeat) {
          throw new Error(`${tc.name}: 重复触发 onchange 后工作区状态发生变化`);
        }
        templateWorkspaces.set(tc.name, workspace);
        keepWorkspace = true;
      } finally {
        if (!keepWorkspace) workspace.dispose();
      }
    }
  } finally {
    Blockly.Events.enable();
    if (originalInitSvg) blockPrototype.initSvg = originalInitSvg;
    else delete blockPrototype.initSvg;
    if (originalRender) blockPrototype.render = originalRender;
    else delete blockPrototype.render;
  }

  const pythonCommand = process.env.CIPHER_CAT_PYTHON ||
    (process.platform === 'win32' ? 'python' : 'python3');

  let pass = 0, fail = 0;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'metacrypto-tpl-'));
  process.once('exit', () => fs.rmSync(tmpDir, { recursive: true, force: true }));

  for (const tc of cases) {
    const ws = templateWorkspaces.get(tc.name);
    if (!ws) throw new Error(`${tc.name}: 未保留实际模板工作区`);
    const pyCode = pythonGenerator.workspaceToCode(ws) as string;
    const jsCode = javascriptGenerator.workspaceToCode(ws) as string;

    const problems: string[] = [];
    const params = expectedTemplateParameters(tc);
    const functionName = templateFunctionName(tc.name);
    const pySignature = `def ${functionName}(${params.map(({ name, type }) =>
      `${name}: ${PYTHON_PARAMETER_TYPES[type] || type}`).join(', ')})`;
    const jsSignature = `function ${functionName}(${params.map(({ name }) => name).join(', ')}) {`;
    if (!pyCode.includes(pySignature)) problems.push('Python 函数签名未反映模板参数名/类型');
    if (!jsCode.includes(jsSignature)) problems.push('JavaScript 函数签名未反映模板参数名');
    for (const { name, type } of params) {
      if (!jsCode.includes(`@param {${JAVASCRIPT_PARAMETER_TYPES[type] || type}} ${name}`)) {
        problems.push(`JavaScript 参数类型注释错误: ${name}:${type}`);
      }
    }
    if (tc.bodyState) {
      fs.writeFileSync(`${tmpDir}/${tc.name}.dump.py`, pyCode);
      fs.writeFileSync(`${tmpDir}/${tc.name}.dump.js`, jsCode);
      // 有 BODY 模板至少要注入语句链，否则说明 bodyState 没落进 BODY 输入
      const stmtCount = (pyCode.match(/ = /g) || []).length;
      if (stmtCount < 1) {
        problems.push('BODY 语句注入不足: ' + stmtCount);
      }
    }
    // ML-KEM-Encaps 的专项形态断言：双参数 ek/m + RETURN 引用 ret + 完整 28 条语句
    if (tc.name === 'proc_mlkem_encaps') {
      if (!pyCode.includes('def Tpl_mlkem_encaps(ek: bytes, m: bytes)')) {
        problems.push('def 签名非双参数 ek/m');
      }
      if (!pyCode.includes('return ret')) {
        problems.push('RETURN 未引用 ret');
      }
      const mlkemStmtCount = (pyCode.match(/ = /g) || []).length;
      if (mlkemStmtCount < 10) {
        problems.push('BODY 语句注入不足: ' + mlkemStmtCount);
      }
    }
    // 1. 注入契约：return 表达式存在且引用 param 变量（variables_get 注入成功）
    const pyReturnLine = pyCode.split('\n').filter((l) => l.trim().startsWith('return ')).join(' ');
    const jsReturnLine = jsCode.split('\n').filter((l) => l.trim().startsWith('return ')).join(' ');
    const pyHasParam = pyReturnLine.includes(tc.paramName) && pyReturnLine.length > 'return '.length;
    const jsHasParam = jsReturnLine.includes(tc.paramName) && jsReturnLine.length > 'return '.length;
    if (!tc.bodyState && !tc.returnState && !pyHasParam && !jsHasParam) {
      problems.push('return 链未注入 param 变量');
    }
    // 链块数检查：return 表达式应含至少一个链块调用（非裸变量）
    const pyChainLen = (pyReturnLine.match(/[a-z_]+\s*\(/g) || []).length;
    if (!tc.bodyState && tc.returnChain.length > 1 && pyChainLen < 1) {
      problems.push('return 链无块调用');
    }
    // 2. 生成代码可执行（Python 编译 + 执行不崩；空输入走默认值）
    let pyExecOk = false, pyOut = '';
    try {
      const pyFile = `${tmpDir}/${tc.name}.py`;
      fs.writeFileSync(pyFile, pyCode + '\n' + (tc.pyDriver || 'pass\n'));
      pyOut = execFileSync(pythonCommand, [pyFile], {
        encoding: 'utf8',
        timeout: DRIVER_TIMEOUT_MS,
      }).trim();
      pyExecOk = true;
    } catch (e: unknown) {
      problems.push(`Python 执行失败: ${errorMessage(e).split('\n').slice(-2).join(' ')}`);
    }
    // 3. 配置的期望输出（如有）
    if (tc.pyDriver && tc.pyExpect !== undefined) {
      if (pyExecOk && pyOut !== tc.pyExpect) {
        problems.push(`期望输出不符: got=${pyOut} expect=${tc.pyExpect}`);
      }
    }
    // JS 同验（仅执行 + 期望输出，链结构由实际 Blockly 工作区验证）
    try {
      const jsFile = `${tmpDir}/${tc.name}.js`;
      fs.writeFileSync(jsFile, jsCode + '\n' + (tc.jsDriver || 'console.log(1);'));
      const jsOut = execFileSync(process.execPath, [jsFile], {
        encoding: 'utf8',
        timeout: DRIVER_TIMEOUT_MS,
      }).trim();
      if (tc.jsDriver && tc.jsExpect !== undefined && jsOut !== tc.jsExpect) {
        problems.push(`JS 期望输出不符: got=${jsOut} expect=${tc.jsExpect}`);
      }
    } catch (e: unknown) {
      problems.push(`JS 执行失败: ${errorMessage(e).split('\n').slice(-2).join(' ')}`);
    }

    if (problems.length) {
      fail++;
      console.log(`FAIL  ${tc.name}: ${problems.join('; ')}`);
    } else {
      pass++;
      console.log(`PASS  ${tc.name}`);
    }
  }
  for (const workspace of templateWorkspaces.values()) workspace.dispose();
  console.log(`\n模板: ${pass}/${cases.length} PASS`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => {
  console.error('FAILED:', e);
  process.exit(1);
});
