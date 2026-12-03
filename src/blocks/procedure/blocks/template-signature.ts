/**
 * 模板的接口签名：域类型 → 契约 check 名，以及每个模板的返回类型。
 *
 * 为什么单独一张表：
 *   - `TemplateInfo`（`shared.ts`）只登记参数名与**域类型**（`bytes`/`int_list`/`seed`…），
 *     没有返回类型字段；
 *   - 模板块是定义块：`BODY` 语句输入、`RETURN` 值输入都是 `setCheck(null)`，没有类型化插槽。
 *
 * 所以「输入 Bytes / 输出 Bytes」这类筛选，对模板只能按**函数签名**判，不能按插槽端口判。
 *
 * `TEMPLATE_RETURNS` 的每一项都从 `TEMPLATE_PREFILL` 的返回表达式推出（根块在
 * `BLOCK-IO-CONTRACT.json` 里的 `outputCheck`），或从「返回参数本身」推出，逐项注明依据。
 * 新增模板必须同时补这里，`tests/unit/template-signature.test.ts` 会核对键集与注册表一致。
 */

/** 域类型 → 契约 check 名。`null` = 语义未定，宁可不参与过滤，也不猜。 */
export const DOMAIN_TO_CHECK: Record<string, string | null> = {
  bytes: 'Bytes',
  int: 'Number',
  int_list: 'IntList',
  // 与 `src/services/ai-helper/typecheck.ts` 的 `PARAM_TYPE_MAP` 同口径：
  // `poly` / `seed` / `key` / `message` 没有对应的 setCheck 标签，只能记 unknown。
  // 这里同样不映射——宁可不参与过滤，也不把「种子」「消息」一律当成 Bytes。
  // `template-signature.test.ts` 会核对两张表一致，改一处不改另一处会红。
  poly: null,
  seed: null,
  key: null,
  message: null,
};

/** 模板 → 返回的 check 名（来源见每项注释）。 */
export const TEMPLATE_RETURNS: Record<string, string[]> = {
  // 根块 hash_sha256_pad / hash_state_to_bytes
  crypto_hash_func: ['Bytes'],
  proc_sha256_hash: ['Bytes'],
  // 根块 hash_sm3_compress：返回状态字数组，不是字节串
  proc_sm3_hash: ['IntList'],
  // 根块 aes_add_round_key / sm4_round_func：返回状态字数组
  proc_aes_round: ['IntList'],
  proc_aes_last_round: ['IntList'],
  proc_sm4_round: ['IntList'],
  // 占位实现：RETURN 直接取参数变量（`key`），未做密钥扩展
  proc_aes_key_schedule: ['Bytes'],
  proc_sm4_key_schedule: ['Bytes'],
  // 根块 hash_hmac
  proc_hmac_sha256: ['Bytes'],
  proc_sm3_hmac: ['Bytes'],
  // 占位实现：RETURN 取参数变量（`password` / `ikm`）
  proc_pbkdf2: ['Bytes'],
  proc_hkdf: ['Bytes'],
  // 占位实现：RETURN 取参数变量（`iv`）
  proc_md_iterate: ['IntList'],
  // 根块 sponge_squeeze
  proc_sponge_duplex: ['Bytes'],
  // KeyGen 模板当前只预填到 `pq_ntt(CBD(seed))`，是一个片段，返回类型未定。
  proc_mlkem_keygen: [],
  // Encaps 的 `ret` 由 `pq_byte_concat(c, K)` 赋值（ML-KEM-Encaps 演示同一链条），返回 Bytes。
  proc_mlkem_encaps: ['Bytes'],
  // 根块 zuc_keystream
  proc_zuc_keystream: ['IntList'],
  // 四族分组模式：函数体用 data_bytes_concat 累积到 acc
  proc_mode_ecb: ['Bytes'],
  proc_mode_cbc: ['Bytes'],
  proc_mode_ctr: ['Bytes'],
  proc_mode_gcm: ['Bytes'],
  // CCM 的 RETURN 是 `data_bytes_concat(out, tag)`（Demo 同一链条），返回 Bytes。
  proc_mode_ccm: ['Bytes'],
  // 其余 NTT / 采样 / 向量模板：根块都是 pq_* 多项式算子，契约 outputCheck 为 IntList
  proc_ntt_vec: ['IntList'],
  proc_pq_cbd: ['IntList'],
  proc_pq_sample: ['IntList'],
  proc_pq_vec_add: ['IntList'],
  proc_pq_vec_sub: ['IntList'],
  proc_pq_mat_mul: ['IntList'],
  // 通用加解密函数：函数体用 data_bytes_concat 累积到 acc
  crypto_encrypt_func: ['Bytes'],
  crypto_decrypt_func: ['Bytes'],
};

export interface TemplateParameter {
  name: string;
  /** 域类型名（`bytes`/`int_list`/`seed`…），来自 `TemplateInfo`。 */
  type: string;
}

export interface TemplateSignature {
  inputs: Array<{ name: string; check: string[] }>;
  /** 返回的 check 名；多返回值按出现顺序摊平。 */
  outputCheck: string[];
}

/**
 * 由注册表信息与返回表拼出签名。任一参数域类型没有映射、或该模板没有返回声明时返回 `null`
 * ——不参与结构化过滤，而不是猜一个类型。
 */
export function templateSignature(
  type: string,
  parameters: TemplateParameter[],
): TemplateSignature | null {
  const checks: string[] = [];
  for (const parameter of parameters) {
    const check = DOMAIN_TO_CHECK[parameter.type];
    if (!check) return null;
    checks.push(check);
  }
  const returns = TEMPLATE_RETURNS[type];
  if (!returns) return null;
  return {
    inputs: parameters.map((parameter, index) => ({ name: parameter.name, check: [checks[index]] })),
    outputCheck: [...returns],
  };
}