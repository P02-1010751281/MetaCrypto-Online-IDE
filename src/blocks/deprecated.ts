/**
 * 已降格为过程（procedure）的复合块登记表。
 *
 * 块层只保留不可约基元；能由基元搭出的组合下沉到 procedure（演示工作区里的
 * `procedures_defreturn` 组合）。被下沉的块**不删除**，因为已保存的工作区、
 * 历史演示与生成器都按 ID 引用它；它只是不再出现在工具箱里，并在提示里指向
 * 替代组合。登记表是唯一事实源：工具箱过滤与单测都读它。
 *
 * 新增一条登记时必须同时给出来源基元与一份「只用基元搭出同样结果」的演示，
 * 演示由 `npm run verify:demos` 用官方向量核对（见 REPLACEMENT_DEMO）。
 */
export interface DeprecatedBlock {
  /** 替代组合的基元链，按调用顺序书写（人类可读，中文）。 */
  readonly replacement: string;
  /** 只用基元搭出同样结果的演示工作区（仓库相对路径）。 */
  readonly demo: string;
  /** 降格依据：标准里该组合由哪些步骤构成。 */
  readonly basis: string;
}

export const DEPRECATED_BLOCKS: Readonly<Record<string, DeprecatedBlock>> = {
  hkdf: {
    replacement: 'hkdf_extract → hkdf_expand',
    demo: 'demos/procedures/HKDF-SHA256.json',
    basis: 'RFC 5869 §2：HKDF = HKDF-Extract 再 HKDF-Expand',
  },
  mode_ecb_encrypt: {
    replacement: 'data_bytes_increment → data_bytes_pad → data_bytes_slice → aes_encrypt_block → data_bytes_concat',
    demo: 'demos/procedures/Mode-ECB.json',
    basis: 'SP 800-38A §6.1：密文按 16 字节分组独立加密（零填充补齐末块）',
  },
  mode_ecb_decrypt: {
    replacement: 'data_bytes_slice → aes_decrypt_block → data_bytes_concat',
    demo: 'demos/procedures/Mode-ECB.json',
    basis: 'SP 800-38A §6.1：逐分组独立解密，只接受完整分组',
  },
  mode_cbc_encrypt: {
    replacement: 'data_bytes_pad → data_bytes_slice → data_bytes_xor → aes_encrypt_block → data_bytes_concat',
    demo: 'demos/procedures/Mode-CBC.json',
    basis: 'SP 800-38A §6.2：C_i = E_K(P_i ⊕ C_{i-1})，C_0 取 IV',
  },
  mode_ctr_encrypt: {
    replacement: 'data_bytes_slice → aes_encrypt_block → data_bytes_xor → data_bytes_increment → data_bytes_concat',
    demo: 'demos/procedures/Mode-CTR.json',
    basis: 'SP 800-38A §6.5：密钥流 = E_K(T_j)，计数器逐块 +1（128 位大端），末块按剩余长度截断',
  },
  ccm_decrypt: {
    replacement:
      'data_byte_length → data_bytes_slice → ccm_ctr → ccm_cbc_mac → ccm_counter_block → aes_encrypt_block → data_int_list_to_bytes → data_bytes_xor → data_bytes_equal → logic_negate → controls_if → ctrl_abort',
    demo: 'demos/procedures/CCM-Encrypt.json',
    basis:
      'SP 800-38C §6.2：拆出 C 与随文标签 → P = CTR_K(C) → X = CBC-MAC_K(B0‖A‖P) → T′ = MSB_T(X ⊕ S0) → 与标签比较，不符即中止（失败路径用 ctrl_abort 表达）',
  },
  ccm_encrypt: {
    replacement:
      'ccm_cbc_mac → ccm_ctr → ccm_counter_block → data_int_list_to_bytes → aes_encrypt_block → data_bytes_xor → data_bytes_slice → data_bytes_concat',
    demo: 'demos/procedures/CCM-Encrypt.json',
    basis:
      'SP 800-38C §6.1 步骤 1–8：B0（flags 含 tagLen）→ X = CBC-MAC_K(B0‖A‖P) → C = CTR_K(P) → S0 = E_K(A_0) → T = MSB_t(X ⊕ S0) → 返回 C‖T；tagLen 由值输入给出，因此一张图覆盖 t=4/6/8',
  },
  // 替代演示由 scripts/build-demo-xts.py 生成；`npm run demo:xts:check` 要求仓库文件与生成结果逐字节相同。
  xts_encrypt: {
    replacement:
      'data_byte_length → data_block_count → data_bytes_slice → data_bytes_xor → data_bytes_concat → data_bytes_to_int_list → data_int_list_to_bytes → aes_encrypt_block → xts_tweak_mul → ctrl_iterate → controls_if → data_bytes_equal → ctrl_abort',
    demo: 'demos/procedures/XTS-Encrypt.json',
    basis:
      'SP 800-38E（IEEE 1619）：校验 key 32 字节且两半不同、tweak 16 字节、数据单元 16 B–16 MiB，不符即中止 → T = E_K2(tweak) → C_i = E_K1(P_i ⊕ T) ⊕ T 且 T ← T·α → 末尾部分块按密文窃取处理：先加密 P_{m-1} 得到 CC，C_m 取 CC 的前 tail 字节，再把 P_m 与 CC 的剩余字节拼成整块、用推进后的 T 加密得到 C_{m-1}',
  },
  gcm_encrypt: {
    replacement:
      'aes_encrypt_block → data_bytes_to_int_list → gcm_j0 → gcm_inc32 → gcm_gctr → gcm_ghash → data_int_list_to_bytes → data_bytes_concat',
    demo: 'demos/procedures/GCM-Encrypt.json',
    basis:
      'SP 800-38D §7.1：H = E_K(0¹²⁸) → J0（96 位 IV 直拼 0³¹‖1，否则 GHASH_H({}, IV)）→ C = GCTR_K(inc32(J0), P) → S = GHASH_H(A, C) → T = S ⊕ E_K(J0) → 返回 C‖T（Tlen=128）',
  },
  cmac_mac: {
    replacement:
      'data_block_count → logic_compare → controls_if → cmac_subkeys → data_bytes_slice → cmac_last_mask → ctrl_iterate → data_bytes_xor → aes_encrypt_block',
    demo: 'demos/procedures/CMAC-AES.json',
    basis:
      'SP 800-38B §6.2：n = ⌈len(M)/16⌉（空消息取 1）→ 子密钥 K1‖K2 → 末块掩码（整块 ⊕K1 / 补 10^j 后 ⊕K2）→ 前 n−1 块逐块 X = E_K(X ⊕ M_i) → T = E_K(X ⊕ M_last)',
  },
  sha3_hash: {
    replacement: 'keccak_state_init → sponge_pad → sponge_absorb → sponge_squeeze',
    demo: 'demos/procedures/SHA3-Hash.json',
    basis: 'FIPS 202 §4/§6：pad10*1(0x06) 后吸收再挤压，rate 由摘要长度决定',
  },
};

/** 已降格的块类型集合（只在工具箱里隐藏，注册与生成器保留）。 */
export const DEPRECATED_BLOCK_TYPES: ReadonlySet<string> = new Set(Object.keys(DEPRECATED_BLOCKS));

export function isDeprecatedBlock(type: string): boolean {
  return Object.prototype.hasOwnProperty.call(DEPRECATED_BLOCKS, type);
}
