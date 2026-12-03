# 标准符合性对象清单

核对日期：2026-10-05

本清单固定全量符合性准备的对象边界，并记录它们目前能追溯到的实现区域和规范适用类别。它不是测试通过报告，也不表示任何对象已通过标准认证。

正式认证的产品边界和适用路径另见[正式认证可行性与产品边界](./PRODUCT-CERTIFICATION-FEASIBILITY.md)。

## 清点口径

| 对象 | 数量 | 权威身份来源 | 当前测试入口 |
|---|---:|---|---|
| 唯一自定义 Blockly 块（活动清单） | 288 | [`ALL_BLOCK_TYPES`](../../src/blocks/index.ts) 及各块族导出 | `npm run verify:demos`、`npm run verify:templates`、Vitest |
| 已废弃/兼容注册身份 | 12 | [`COMPAT_BLOCK_TYPES`](../../src/blocks/index.ts) | `npm run verify:templates`（登记一致性）；详见下方兼容身份章节 |
| Procedure 模板注册身份 | 30 | [`TEMPLATE_REGISTRY`](../../src/blocks/procedure/blocks/shared.ts) | `scripts/verify-templates.ts` |
| 与基础块同名的模板身份 | 3 | `crypto_encrypt_func`、`crypto_decrypt_func`、`crypto_hash_func` | 模板注入与生成测试；计数时不重复加入唯一块数 |
| Demo 工作区 | 68 | [`demos/tests.json`](../../demos/tests.json) 的键与 `demos/**/*.json` 文件 | `scripts/verify-demos.mjs`；每项登记 Python、JavaScript 用例 |

因此当前对象总数为 **288 个活动块 + 12 个已登记的兼容身份 + 30 个模板身份 + 68 个 Demo**。兼容身份里 `ctrl_assign` 是左值兼容块，`hkdf`、`sha3_hash`、`cmac_mac`、`gcm_encrypt`、`ccm_encrypt`、`ccm_decrypt`、`xts_encrypt` 与四个 `mode_*` 是已降格为过程的复合块；这些身份都仍注册、仍能加载旧工作区，但不计活动块。模板身份是单独的产品对象，即使其中 3 项与基础块同名，也要分别核对其模板参数/预填行为。`verify:demos` 检查工作区文件与测试登记一致并执行双语言用例；它本身不判定测试期望值是否来自完整官方测试集。

按身份去重的口径：288 个活动块与 30 个模板身份有 3 项重合（`crypto_encrypt_func`、`crypto_decrypt_func`、`crypto_hash_func`），合并去重后共 **315 个** 类型；`npm run verify:templates` 会重算该数字并核对本行说明。

## 工具箱类目口径

运行时工具箱有 17 个可见类目，来自 [`src/utils/toolbox-config.ts`](../../src/utils/toolbox-config.ts) 的 17 个 `kind: 'category'` 定义（2026-11-18 以运行时类目结构复核）。类目里的积木只有两个来源，按来源分三类：

- **自带积木**：`blockly/blocks` 提供、且本项目未覆盖的类型（`logic_*`、`math_*`、`lists_*`、`text_*`、`controls_*`）。判据看实现来源，不看类型名前缀：`procedures_defreturn`、`procedures_defnoreturn`、`procedures_callreturn`、`procedures_callnoreturn` 沿用 Blockly 类型名，但实现已被 [`src/blocks/procedure/`](../../src/blocks/procedure/) 覆盖，因此不算自带积木。
- **项目块**：本项目在 `src/blocks/` 注册的自定义类型（`ctrl_*`、`arr_*`、`lgc_*`、`data_*`、`seed_*` 及各密码算法、模板块族）。
- **动态类目**：由 `custom` flyout 生成、没有静态 `contents` 清单的类目，按 flyout 提供者归属——`VARIABLE` 是 Blockly 自带变量类目，`SBOX`、`CRYPTO_PROCEDURE`、`CRYPTO_TEMPLATES` 由本项目生成。

| 判定 | 类目数 | 类目 |
|---|---:|---|
| 纯自带积木（含动态变量类目） | 2 | 基础变量（Blockly `VARIABLE` 动态类目）、基础数学（10 个 `math_*`） |
| 自带与项目块混用 | 3 | 控制流编排（11 个 `logic_*`/`controls_*` + `ctrl_iterate`、`ctrl_range`、`ctrl_abort`）、数组空间（11 个 `lists_*` + `arr_append`、`arr_partition_to_array`）、数据处理与转换（11 个 `text_*` + 9 个 `data_*` 与 `seed_bytes`、`seed_hex`、`cipher_key_from_seed`） |
| 全部为项目块 | 12 | 位运算单元、逻辑运算单元、非线性运算单元（S-box，动态）、哈希与填充单元、对称密码、数论与密钥推导单元、椭圆曲线运算单元、序列密码、后量子基础块、后量子高级块、函数（Functions，动态，内容为覆盖实现的原生 procedure 块）、加密模板（动态） |

合计 2 + 3 + 12 = 17。静态清单里列出的自带积木共 **43** 个（11 + 10 + 11 + 11）；基础变量类目的 `variables_get`/`variables_set` 由 Blockly 动态生成，不计入 43。

**口径结论**：含自带积木的类目是 **5 个**（计数口径 = 纯自带 2 + 混用 3）。README 以前写「17 个工具箱类目，其中 4 个是 Blockly 原生类目」，这个数字在两种读法下都站不住：只数「静态列出自带积木的类目」得 4 个（控制流编排、基础数学、数组空间、数据处理与转换），但这四个并不包含同一句点名的「变量」；按「含自带积木的类目」数则是 5 个，且原来点名的四项漏掉了数据处理与转换里的 11 个 `text_*` 自带积木。README 因此改为按「纯自带 / 混用 / 项目块」三类分述；MetaCrypto Online IDE 的 README 类目表另保留「5 个类目含自带积木」这一合计（合计口径即本节 2 + 3），metacrypt_server 的 README 类目表按目录组织、不列该合计。

本口径由 [`toolbox-category-taxonomy.test.ts`](../../tests/unit/toolbox-category-taxonomy.test.ts) 机器校验：类目总数、三类计数、各混用类目的自带/项目积木数量与项目块名单、43 个自带积木的类型清单，以及 `procedures_*` 覆盖实现不计入自带积木。

### 两级分区

17 个类目在运行时分成两段，由 [`applyToolboxSections`](../../src/utils/workspace/core.ts) 在工具箱 DOM 里插两个装饰性标题（`aria-hidden`，不参与键盘焦点）：

| 分区 | 标题（中 / 英） | 类目 |
|---|---|---|
| 上区 | 算法积木 / Blocks | 控制流编排 … 后量子高级块，共 15 个类目 |
| 下区 | 函数与过程 / Function / Procedure | 函数（`CRYPTO_PROCEDURE`）、加密模板（`CRYPTO_TEMPLATES`），共 2 个类目 |

标题用类目下标定位（`getFunctionGroupStartIndex()`），Blockly 在切换语言或重建类目时会整段重渲染工具箱，因此由 `MutationObserver` 按「标题是否在正确位置且文案最新」的幂等判据重插；`toolbox-sections.test.ts` 覆盖插入位置、幂等、重渲染修复与 `aria-hidden`。

已降格为过程的复合块（`hkdf`、`sha3_hash`、`cmac_mac`、`gcm_encrypt`、`ccm_encrypt`、`ccm_decrypt`、`xts_encrypt` 与四个 `mode_*`）仍注册但不列入任何类目，替代链与等效演示见 [`docs/blocks/INDEX.md`](../blocks/INDEX.md#块层分层与组合下沉) 与 [`src/blocks/deprecated.ts`](../../src/blocks/deprecated.ts)。

## 兼容与已废弃注册身份

下表列出**不进入 288 项活动清单**、但代码中仍然注册的 Blockly 身份。它们仅为加载存量工作区而保留，不出现在工具箱，也不作为可认证或可独立测试的算法构件；每项必须同时具备 Blockly 定义与 JS/Python 生成器，否则应从仓库删除。门禁 `npm run verify:templates` 会枚举全部已注册类型：既不在 288 项活动清单、也不在本表的类型将直接导致失败，防止出现未登记的“影子身份”。

| 身份 | 关系/适用范围 |
|---|---|
| `ctrl_assign` | 已废弃赋值块；`src/blocks/ctrl/deprecated.ts` 保留定义，JS/Python 生成器保留以支持 `migration.ts` 对复杂左值的重建（见 `src/utils/migration.ts` 的 `ctrl_assign` 分支）；不进入 `ALL_BLOCK_TYPES`，不在工具箱出现，无独立规范依据 |
| `hkdf` | 已降格为过程的复合块；RFC 5869 §2 的 HKDF 由 `hkdf_extract → hkdf_expand` 两个基元组合，等效演示 `demos/procedures/HKDF-SHA256.json`，登记见 `src/blocks/deprecated.ts`；不在工具箱出现 |
| `mode_ecb_encrypt` | 已降格为过程的复合块；SP 800-38A §6.1 的逐分组加密由 `data_bytes_pad → data_bytes_slice → aes_encrypt_block → data_bytes_concat` 组合，演示 `demos/procedures/Mode-ECB.json`；不在工具箱出现 |
| `mode_ecb_decrypt` | 已降格为过程的复合块；逐分组解密由 `data_bytes_slice → aes_decrypt_block → data_bytes_concat` 组合，演示 `demos/procedures/Mode-ECB.json`；不在工具箱出现 |
| `mode_cbc_encrypt` | 已降格为过程的复合块；SP 800-38A §6.2 的链式加密由 `data_bytes_xor → aes_encrypt_block → data_bytes_concat` 逐块推进，演示 `demos/procedures/Mode-CBC.json`；不在工具箱出现 |
| `mode_ctr_encrypt` | 已降格为过程的复合块；SP 800-38A §6.5 的计数器模式由 `aes_encrypt_block → data_bytes_xor → data_bytes_increment` 逐块推进，演示 `demos/procedures/Mode-CTR.json`；不在工具箱出现 |
| `ccm_decrypt` | 已降格为过程的复合块；SP 800-38C §6.2 的解密由 `data_byte_length → data_bytes_slice → ccm_ctr → ccm_cbc_mac → ccm_counter_block → aes_encrypt_block → data_int_list_to_bytes → data_bytes_xor → data_bytes_equal → logic_negate → controls_if → ctrl_abort` 组合（拆 C‖T、重算标签、不符即中止），等效演示 `demos/procedures/CCM-Encrypt.json`，登记见 `src/blocks/deprecated.ts`；不在工具箱出现 |
| `ccm_encrypt` | 已降格为过程的复合块；SP 800-38C §6.1 的 CCM 加密由 `ccm_cbc_mac → ccm_ctr → ccm_counter_block → data_int_list_to_bytes → aes_encrypt_block → data_bytes_xor → data_bytes_slice → data_bytes_concat` 组合（tagLen 由值输入给出），等效演示 `demos/procedures/CCM-Encrypt.json` 用同一张图覆盖 t=4/6/8，登记见 `src/blocks/deprecated.ts`；不在工具箱出现 |
| `gcm_encrypt` | 已降格为过程的复合块；SP 800-38D §7.1 的 GCM 由 `aes_encrypt_block → data_bytes_to_int_list → gcm_j0 → gcm_inc32 → gcm_gctr → gcm_ghash → data_int_list_to_bytes → data_bytes_concat` 组合（Tlen=128），等效演示 `demos/procedures/GCM-Encrypt.json`，登记见 `src/blocks/deprecated.ts`；不在工具箱出现 |
| `cmac_mac` | 已降格为过程的复合块；SP 800-38B §6.2 的 CMAC 由 `data_block_count → logic_compare → controls_if → cmac_subkeys → data_bytes_slice → cmac_last_mask → ctrl_iterate → data_bytes_xor → aes_encrypt_block` 组合（空消息取 n=1 的分支用 `controls_if`），等效演示 `demos/procedures/CMAC-AES.json`，登记见 `src/blocks/deprecated.ts`；不在工具箱出现 |
| `xts_encrypt` | 已降格为过程的复合块；SP 800-38E / IEEE 1619 的 XTS 由 `data_byte_length` / `data_block_count`（校验长度与块数）→ `data_bytes_slice` → `aes_encrypt_block`（T = E_K2(tweak)）→ `ctrl_iterate` 内 `data_bytes_xor` / `aes_encrypt_block` / `data_bytes_concat`，并用 `xts_tweak_mul`（配 `data_bytes_to_int_list` / `data_int_list_to_bytes` 显式转换）推进 tweak → `controls_if` 分支做密文窃取，非法 key/tweak/数据单元由 `data_bytes_equal` + `controls_if` 直接跳到 `ctrl_abort` 中止（相等即拒绝条件，不需要 `logic_negate`），等效演示 `demos/procedures/XTS-Encrypt.json`，登记见 `src/blocks/deprecated.ts`；不在工具箱出现 |
| `sha3_hash` | 已降格为过程的复合块；FIPS 202 §4/§6 的 SHA3 由 `keccak_state_init → sponge_pad → sponge_absorb → sponge_squeeze` 组合，rate 由摘要长度决定，等效演示 `demos/procedures/SHA3-Hash.json`；不在工具箱出现 |

`288` 的准确含义是“当前 `ALL_BLOCK_TYPES` 活动身份数”；加上 12 个兼容身份后，项目实际注册的自定义 Blockly 类型为 300 个。

## Blockly 块清单与适用类别

下表逐项列出当前 `ALL_BLOCK_TYPES` 中的 288 个唯一块类型。类别表示应采用的验证边界：规范算法端点按算法测试；标准内部原语按其规范语义、接口契约和父算法关系测试；通用构件测试接口与组合语义；研究数学块不冒称为标准化算法。规范目录和当前聚合映射见[标准覆盖矩阵](./COVERAGE.md)。矩阵列出资产不等于对应块已获得逐块测试证据。

每个块的实际端口、字段、连接类型由 `src/blocks/` 中相应类型的 `Blockly.Blocks[type].init` 定义；Python 与 JavaScript 语义分别由 `src/generators/python/`、`src/generators/javascript/` 的同类型生成器定义。为让“输入输出契约”本身可机器复核，仓库从**真实 Blockly 块**生成 [`BLOCK-IO-CONTRACT.json`](../blocks/BLOCK-IO-CONTRACT.json)（288 个活动块的端口名/输入类型/连接检查/输出检查/字段签名），`npm run verify:all` 每次重算并与该文件逐字节比对——代码里的签名一改而契约未同步就会直接失败；有意变更后用 `npm run block-io:write` 重新生成并复核差异。下表保留精确类型 ID，不复制一份可能漂移的 I/O 规格。

仍待逐项完成的是**规范语义级**比对：确认每个块的签名与其规范条款要求的接口/参数域一致（例如标准规定某参数为固定长度字节串，块是否以该类型/约束表达），而不仅是“有端口、有双语言生成器”。该工作按「已核对的逐块测试证据」逐行推进，当前状态见每行的“未由这些测试证明”列；门禁已强制每行的“规范语义范围”**要么给出标准族依据（FIPS/SP 800/GB\/T/GM\/T/RFC/ISO\/IEC/IEEE），要么明确标注为通用/教学/研究/项目构件（无独立规范依据）**，两者皆无即失败（已用负向测试验证）。

端点级的“测试来源 + 参数范围 + 缺口”汇总见自动生成的 [`ENDPOINT-MATRIX.md`](../demos/ENDPOINT-MATRIX.md)：它由本文件的 Demo↔块映射表与 `demos/evidence.json` 生成，`npm run verify:all` 逐字节比对（`npm run endpoint-matrix:write` 重新生成），因此不存在手写漂移。

| 注册组 | 适用类别及规范边界 | 当前块类型（活动清单；族清单里已降格的复合块见上表兼容身份） |
|---|---|---|
| `CTRL_BLOCK_TYPES` | 通用控制流；无独立密码标准算法身份 | `ctrl_iterate` · `ctrl_range` · `ctrl_abort` |
| `DATA_BLOCK_TYPES` | 通用数据转换、长度、值与种子材料接口；按父算法测试，不单独认证 | `data_convert_to_int` · `data_convert_bits_to_bytes` · `data_convert_bytes_to_bits` · `data_bytes_to_int_list` · `data_int_list_to_bytes` · `data_int_list_to_words32` · `data_bytes_xor` · `data_bytes_concat` · `data_bytes_slice` · `data_bytes_pad` · `data_bytes_increment` · `data_bytes_equal` · `data_block_count` · `data_bit_length` · `data_byte_length` · `cipher_key_from_seed` · `seed_bytes` · `seed_hex` · `data_value` · `data_int_list` |
| `ARRAY_BLOCK_TYPES` | 通用数组操作；无独立密码标准算法身份 | `arr_append` · `arr_partition_to_array` · `arr_slice` |
| `LOGIC_BLOCK_TYPES` | 通用逻辑构件；无独立密码标准算法身份 | `lgc_compound` · `lgc_not` · `lgc_operation` |
| `BIT_BLOCK_TYPES` | 位运算辅助原语；按其用于的父算法条款与双语言契约验证 | `bit_expr_infix` · `bit_operation` · `bit_rotate_left` · `bit_rotate_left_op` · `bit_rotate_right` · `bit_rotate_right_op` · `bit_not32` · `bit_byte_substitute` |
| `INT16_BLOCK_TYPES` | 16 位整数传值与字节序列构件：值域 `[0, 2^16)`，在块模型里是 `Number`（与 32 位族同一口径，不参与 64 位族的连接检查），加宽到 64 位仍经 `u64_from_u32`；字节加载/存储只做无符号方向；无独立密码算法标准身份 | `u16_load` · `u16_store` |
| `INT32_BLOCK_TYPES` | 32 位整数传值与字节序列构件：值域 `[0, 2^32)`，在块模型里是 `Number`（不参与 64 位族的连接检查），加宽经 `u64_from_u32`、取低 32 位经 `u32_from_u64`；字节加载/存储只做无符号方向；无独立密码算法标准身份 | `u32_load` · `u32_store` |
| `INT64_BLOCK_TYPES` | 64 位整数传值与字节序列构件：位宽与有无符号参与连接检查，32↔64 只走显式转换块；字节加载/存储只做无符号方向；无独立密码算法标准身份 | `u64_number` · `i64_number` · `u64_operation` · `i64_operation` · `u64_not` · `i64_not` · `u64_compare` · `i64_compare` · `u64_from_u32` · `u32_from_u64` · `i64_from_i32` · `i32_from_i64` · `u64_from_i64` · `i64_from_u64` · `u64_load` · `u64_store` |
| `ALL_SBOX_BLOCK_TYPES` | 参数化查表构件；AES、SM4、ZUC 预置须分别对准其标准参数，通用自定义表不是独立标准算法 | `sbox` · `sbox_sub` · `sbox_variables_get` · `sbox_variables_set` |
| `HASH_BLOCK_TYPES` — SHA-2 | FIPS 180-4 算法阶段/端点；`hash_sha256_schedule` 是 §6.2.2 步骤 1（消息调度），`hash_sha256_compress_w` 是步骤 2–4（给定已展开调度） | `hash_sha256_pad` · `hash_sha256_pad_text` · `hash_sha256_pad_hex` · `hash_sha256_compress` · `hash_sha256_schedule` · `hash_sha256_compress_w` · `hash_sha224_hash` |
| `BLAKE2B_BLOCK_TYPES` | RFC 7693 BLAKE2b：unkeyed/keyed、1–64 字节输出；RFC 7693 附录 A、官方 `blake2b-kat.txt`/`blake2-kat.json` 与 CPython `hashlib.blake2b` 三方核对 | `blake2b` |
| `HASH_BLOCK_TYPES` — SM3 | GB/T 32905 算法阶段；HMAC 另见 HMAC 组 | `hash_sm3_pad` · `hash_sm3_pad_text` · `hash_sm3_pad_hex` · `hash_sm3_compress` |
| `HASH_BLOCK_TYPES` — SHA-3 / SHAKE | FIPS 202 置换、海绵和哈希/XOF 构造；`pq_prf` 的 ML-KEM `PRFη` 归入 FIPS 203 §4.1（式 4.3） | `keccak_state_init` · `keccak_f` · `sponge_pad` · `hash_sha3_pad_text` · `hash_sha3_pad_hex` · `sponge_absorb` · `sponge_squeeze` · `pq_xof` · `pq_prf` |
| `HASH_BLOCK_TYPES` — 哈希树 / SLH-DSA | FIPS 205 内部结构与端点；仅对参数集和接口实际支持范围作声明 | `slh_sign`（§10.2 SLH-DSA.Sign 端点，SHAKE 参数集，按 ACVP sigGen 向量核对） · `slh_xmss_root`（§7.2 XMSS 树根，SHAKE 变体，按 ACVP keyGen 向量核对） · `slh_msg_randomness`（§10.1/§11.1 消息随机数 R，按 ACVP sigGen 向量核对） · `hash_chain` · `merkle_leaf` · `merkle_node` · `merkle_root` · `merkle_auth_path` · `fors_leaf_index` · `slh_addr` · `fors_root` · `fors_sign` · `fors_verify` · `fors_pk_from_sk` · `slh_adrs_full` · `wots_checksum` |
| `HASH_BLOCK_TYPES` — 摘要装配 | FIPS 180-4 §6 步骤 5–6 与 §7；状态字→摘要字节、按变体取左起 t bit，不承担哈希与 IV 选择 | `hash_state_to_bytes` · `hash_truncate` |
| `SHA1_BLOCK_TYPES` | FIPS 180-4 §6.1；SHA-1 只作为标准构件存在，不用于任何安全用途 | `hash_sha1_schedule` · `hash_sha1_compress_w` · `hash_sha1_hash` |
| `SHA512_BLOCK_TYPES` | FIPS 180-4 SHA-224/256/384/512 阶段和端点；`hash_sha512_schedule` 是 §6.4.2 步骤 1，`hash_sha512_compress_w` 是步骤 2–4，`hash_sha512_hash` 的 SIZE 下拉选 224/256/384/512 四档变体 | `hash_sha512_pad` · `hash_sha512_compress` · `hash_sha512_schedule` · `hash_sha512_compress_w` · `hash_sha512_hash` |
| `NT_BLOCK_TYPES` — 格密码原语 | FIPS 203 ML-KEM、FIPS 204 ML-DSA 的标准内部原语；按参数集、模数和调用关系核验 | `pq_ntt` · `pq_intt` · `pq_ntt_mul` · `pq_poly_add` · `pq_poly_sub` |
| `NT_BLOCK_TYPES` — 通用 NTT 蝶形辅助 | 单步 CT/GS 数学辅助操作；模数选项与标准算法相关，但该块不是完整标准变换或认证声明 | `pq_ntt_butterfly` |
| `NT_BLOCK_TYPES` — 二元/有限域与 Goppa 研究原语 | 代数/编码数学构件；当前按研究和性质测试处理，不视作获标准认证的 McEliece 实现 | `gf2m_mul` · `gf2m_add` · `gf2m_inv` · `gf2_poly_mul` · `gf2_poly_div` · `gf2_poly_mod` · `gf2_poly_gcd` · `bin_mat_mul` · `bin_mat_inv` · `ham_weight` · `ham_dist` · `goppa_gen_poly` · `syndrome_calc` · `berlekamp_massey` · `gauss_elim` · `gf2m_poly_add` · `gf2m_poly_mul` · `gf2m_poly_mod` · `gf2m_poly_xgcd` · `gf2m_poly_eval` · `goppa_decode` |
| `NT_BLOCK_TYPES` — 其他研究/通用数学 | 无单独密码标准算法身份；可作父算法数学辅助，但须验证数学定义、输入域、边界和组合性质 | `nt_field_add` · `nt_mod_inverse` · `mv_quad_eval` · `comb` · `vec_dot` · `poly_scale` · `lll_reduce` · `gauss_pmf` · `pq_poly_mul` · `pq_mat_vec_mul` |
| `ECC_BLOCK_TYPES` | 曲线运算是 ECDSA、ECDH、SM2 等端点的前置原语；须按所选曲线及父算法规范验证 | `ecc_load_curve_params` · `ecc_load_point` · `ecc_point_double` · `ecc_add` · `ecc_multiply` |
| `ZUC_BLOCK_TYPES` | GB/T 33133 / 对应 EEA3、EIA3 算法条款；内部步骤与端点分开核验 | `zuc_s0` · `zuc_s1` · `zuc_l1` · `zuc_l2` · `zuc_f` · `zuc_keystream` · `zuc_eia3` |
| `CMAC_BLOCK_TYPES` | SP 800-38B；子密钥、最后块掩码与端点分别核验，同时核验实际支持的 AES/SM4 变体，不从一个变体外推另一个 | `cmac_double` · `cmac_subkeys` · `cmac_last_mask` |
| `CCM_BLOCK_TYPES` | SP 800-38C 参数、编码和 AEAD 行为；B0、计数器块与 CBC-MAC 逐项核验，解密方向按 §6.2 校验标签 | `ccm_b0` · `ccm_counter_block` · `ccm_cbc_mac` · `ccm_ctr` · `ccm_aad_len_prefix` |
| `XTS_BLOCK_TYPES` | SP 800-38E / IEEE 1619 约定的 XTS 行为及输入限制；tweak 推进单独核验，端点 `xts_encrypt` 已降格为过程 | `xts_tweak_mul` |
| `X25519_BLOCK_TYPES` | RFC 7748 X25519 函数 | `x25519` |
| `ASCON_BLOCK_TYPES` | SP 800-232 Ascon-AEAD128、Hash256、XOF128、CXOF128 各端点分别核验；`ascon_permute` 是这些端点共用的 Ascon-p 置换（12/8 轮），单独核验 | `ascon_encrypt` · `ascon_decrypt` · `ascon_hash256` · `ascon_xof128` · `ascon_cxof128` · `ascon_permute` |
| `HKDF_BLOCK_TYPES` | RFC 5869 HKDF；Extract 与 Expand 分别核验，所用 HMAC/hash 是独立前置项 | `hkdf_extract` · `hkdf_expand` |
| `PBKDF2_BLOCK_TYPES` | RFC 8018 §5.2 单块函数 F 与整条 DK 分别核验；PRF 变体分别核实 | `pbkdf2_f` · `pbkdf2` |
| `GCM_BLOCK_TYPES` | SP 800-38D GCM；Algorithm 1–3 与 inc32、J0 派生逐项核验，端点与底层分组密码及 CTR/GHASH 的关系一并核验 | `gcm_gf128_mul` · `gcm_ghash` · `gcm_gctr` · `gcm_inc32` · `gcm_j0` |
| `PQ_BLOCK_TYPES` | FIPS 203/204 编码、压缩、采样与字节操作内部原语；接口契约与父算法向量须可追溯 | `pq_bytes_to_bits` · `pq_bits_to_bytes` · `pq_byte_encode` · `pq_byte_decode` · `pq_compress` · `pq_decompress` · `pq_byte_concat` · `pq_bytes_slice` · `pq_seed_with_nonce` · `pq_rej_sample` · `pq_sample_ntt` · `pq_sample_poly_cbd` |
| `PROCEDURE_BLOCK_TYPES` | `crypto_return` 是通用返回构件；`primitive_def` 是后端随机性测评的固定入口；另 3 项是模板注册身份，详见下节 | `crypto_return` · `primitive_def` · `crypto_encrypt_func` · `crypto_decrypt_func` · `crypto_hash_func` |
| `SYMMETRIC_BLOCK_TYPES` — AES | FIPS 197 轮函数组件；块级测试及 AES 端到端测试不可互相替代 | `aes_sub_bytes` · `aes_shift_rows` · `aes_mix_columns` · `aes_add_round_key` |
| `AES_WHOLE_BLOCK_TYPES` — AES 整块基元 | FIPS 197 §5.1 Algorithm 1、§5.2 Algorithm 2、§5.3 Algorithm 3 的整块形式；与轮函数组件分工不同——轮级测试不能替代整块向量，反之亦然 | `aes_key_expand` · `aes_encrypt_block` · `aes_decrypt_block` |
| `SYMMETRIC_BLOCK_TYPES` — SM4 | GB/T 32907 轮函数组件；参数与轮序依规范核验 | `sm4_sbox` · `sm4_round_func` · `sm4_linear_transform` |
| `SM4_WHOLE_BLOCK_TYPES` — SM4 整块基元 | GB/T 32907-2016 §5.3 密钥扩展与整块加密；向量为 A.1 示例、全零输入固定回归与 A.1 迭代链第 2 步 | `sm4_key_expand` · `sm4_encrypt_block` |
| `SYMMETRIC_BLOCK_TYPES` — 填充/模式 | RFC 2315、SP 800-38A 与 GB/T 17964 适用范围；当前模式后端算法映射仍需逐项确认 | `pad_pkcs7` · `pad_zero` |
| `REMAINING_BLOCK_TYPES` — 数值与编码 | 通用算术/进制/字节编码构件；按接口、边界及父算法使用验证 | `nt_mod` · `nt_mod_pow` · `nt_div_rem` · `bn_add` · `bn_sub` · `bn_mul` · `bn_div` · `base64_encode` · `base64_decode` · `hex_to_bytes` · `bytes_to_hex` · `endian_swap` |
| `REMAINING_BLOCK_TYPES` — HMAC | FIPS 198-1、GB/T 15852 及调用的 SHA-256/SM3 前置算法；散列变体分别核验 | `hash_hmac` |
| `EDDSA_BLOCK_TYPES` | RFC 8032 EdDSA 变体 | `eddsa_sign` · `eddsa_verify` |
| `ECDSA_BLOCK_TYPES` | FIPS 186-5 ECDSA 变体与曲线参数；当前端点固定为 P-256/SHA-256，签名使用 RFC 6979 确定性 `k` | `ecdsa_sign` · `ecdsa_verify` · `ecdsa_k_rfc6979` |
| `SM2SIG_BLOCK_TYPES` | GB/T 32918 签名/验签流程 | `sm2_sign` · `sm2_verify` |
| `SM2ENC_BLOCK_TYPES` | GB/T 32918.4 加密/解密流程与 §5.4.3 SM3-KDF 分别核验 | `sm2_kdf` · `sm2_encrypt` · `sm2_decrypt` · `sm2_key_exchange` |
| `ECDH_BLOCK_TYPES` | RFC 5903 的指定曲线测试不能外推到所有曲线/协议 | `ecdh_shared_secret` |
| `DRBG_BLOCK_TYPES` | SP 800-90A §10.1.2 HMAC-SHA-256 教学子集；更新函数与生成端点分别核验；本仓库没有 SP 800-90B 熵源证据或 SP 800-90C 构造证据 | `drbg_update` · `drbg_generate` |
| `ARGON2_BLOCK_TYPES` | RFC 9106 Argon2 参数集 | `argon2_g` · `argon2_hash` |
| `GMDRBG_BLOCK_TYPES` | 借鉴 HMAC_DRBG 结构的确定性 SM3-HMAC 教学示例；不声明符合 GM/T 0103/0105 或 SP 800-90A，也不代表熵源质量 | `gm_rng` |
| `MLDSA_BLOCK_TYPES` | FIPS 204 ML-DSA 签名/验签端点及参数集 | `mldsa_sign` · `mldsa_verify` |
| `MLDSA_PRIMITIVE_BLOCK_TYPES` | FIPS 204 ML-DSA 内部算法原语；按数学语义及父算法组合验证 | `pq_power2round` · `pq_decompose` · `pq_make_hint` · `pq_use_hint` · `pq_sample_in_ball` |
| `SM9_BLOCK_TYPES` | GB/T 38635 中实际实现的密钥与签名端点；其他功能不得由签名样例外推 | `sm9_master_key` · `sm9_user_key` · `sm9_sign` · `sm9_verify` |
| `RSA_BLOCK_TYPES` | `rsa_encrypt/decrypt/sign/verify` 是 RFC 8017 方案的教学实现；`rsa_sign/verify` 另有 FIPS 186-5 约束。`rsa_keygen` 是项目自定义教学辅助，不属于 RFC 8017，且未实现/验证 FIPS 186-5 附录 A.1/B.3 要求；任何互操作测试都不是认证证据 | `rsa_mgf1` · `rsa_emsa_pkcs1_v15_encode` · `rsa_keygen` · `rsa_encrypt` · `rsa_decrypt` · `rsa_sign` · `rsa_verify` |
| `MILLER_RABIN_BLOCK_TYPES` | FIPS 186-5 参照的素性测试基元：确定性固定素基底（2…37 的前 N 个）、N 为 32 位 limb 数组；它是 `rsa_keygen` 的上游基元，不表示完整素性判定流程、FIPS 186-5 密钥生成或认证 | `miller_rabin` |
| `FALCON_BLOCK_TYPES` | Falcon 提交版规格 v1.2 的规范单元（另外含 §3.5 的 FFT/invFFT 与五个不对应规范条目的基础设施块：随机流三块、任意精度整数多项式两块）：Algorithm 3 `HashToPoint`（SHAKE-256 拒绝采样到 Zq[x]，§3.7 的大端位序）、Algorithm 12 `BaseSampler`（RCDT 计数采样）、Algorithm 13 `ApproxExp` / Algorithm 14 `BerExp`（定点指数近似与拒绝判定）、Algorithm 15 `SamplerZ`、Algorithm 16 `Verify`（HashToPoint + Decompress + negacyclic 乘法 + 范数界）、Algorithm 1/2 `splitfft`/`mergefft`（FFT 域拆分与合并）、Algorithm 8/9 `LDL⋆`/`ﬀLDL⋆`（LDL 分解与 Falcon 树）（σ′ 限定在 `[1.277833697, 1.8205]`，随机字节流作为显式输入按原文顺序消费；原文 Table 3.2 的 16 组向量在 JavaScript 与 Python 两侧逐条通过）、Algorithm 6 `NTRUSolve`（域范数递归到 Z、扩展欧几里得求 `u·f − v·g = gcd`，底层 `gcd ≠ 1` 按原文 abort，系数全程任意精度）、Algorithm 7 `Reduce`（`k` 的循环规约；`exact` 用精确有理数求逆、`fast` 用浮点 `k` 并以 RNS + NTT 完成 `k·f`/`k·g`）、Algorithm 4 `Keygen` 的第 1、2–4、9–10 行（`falcon_keygen` 出 `[f, g, F, G, h]`、`falcon_gram` 出 `[G00, G10, G11]`；第 5–7 行复用 `falcon_ffldl` 与 `falcon_ffsampling`）、Algorithm 17 `Compress` 与 Algorithm 18 `Decompress`（§3.11.2–§3.11.3 的位串编码及其逆运算，含固定位长、拒绝负零、拒绝尾部非零三条唯一性检查）。该规格不是 FIPS 206 定稿 | `falcon_splitfft` · `falcon_mergefft` · `falcon_hash_to_point` · `falcon_ldl` · `falcon_ffldl` · `falcon_base_sampler` · `falcon_approx_exp` · `falcon_ber_exp` · `falcon_samplerz` · `falcon_verify` · `falcon_compress` · `falcon_decompress` · `falcon_reduce` · `falcon_ntrusolve` · `falcon_fft` · `falcon_invfft` · `falcon_stream_new` · `falcon_samplerz_stream` · `falcon_stream_position` · `falcon_bigpoly_from_intlist` · `falcon_bigpoly_to_intlist` · `falcon_ntrugen` · `falcon_ffsampling` · `falcon_keygen` · `falcon_gram` · `falcon_sign` |

### 跨语言 `Bytes` 输出容器

Blockly 输出检查为 `Bytes` 的运行结果约定为 JavaScript `Uint8Array`、Python `bytes`。`verify-demo.ts --exec` 会为 Demo 工作区中声明为 `Bytes` 的块加运行时断言；只有实际执行到的块输出会被检查。单独运行 `npm run verify:demos` 会先构建校验器，避免复用过期的 `dist-verify`。目前 68 个 Demo 均通过该门禁；它验证的是输出容器与登记的回归结果，不是完整官方测试集或认证证据。

本轮修正的公开块出口包括 RSA 密钥生成/加密/解密/签名，ECDSA、EdDSA、SM2 签名与 SM2 解密，SM9 主密钥/用户密钥/签名，X25519、ML-DSA 签名，HMAC-DRBG、GM RNG、HKDF、PBKDF2，Ascon 加密/解密/哈希/XOF/CXOF，Argon2，ECB/CBC/CTR 模式，AES-GCM/CCM/XTS，以及 AES/SM4-CMAC。包装只在公开 Blockly 表达式边界完成；SM9 内部输入校验同时接受其公开块产生的 `Uint8Array`。[`symmetric-bytes-output-contract.test.ts`](../../tests/unit/symmetric-bytes-output-contract.test.ts)、[`pq-bytes-output-contract.test.ts`](../../tests/unit/pq-bytes-output-contract.test.ts)、[`hmac-block-contract.test.ts`](../../tests/unit/hmac-block-contract.test.ts) 与 Demo 门禁分别记录有限实测范围；未被这些测试或 Demo 实际执行覆盖的块不能据此推定容器契约已验证。

2026-10-05 增加哈希族公开输出容器回归：[`hash-bytes-output-contract.test.ts`](../../tests/unit/hash-bytes-output-contract.test.ts) 通过 Blockly 双语言生成并执行 16 个 SHA-224/256、SM3、SHA-3/SHAKE、SHA-512/384 填充、摘要、XOF/PRF 与 squeeze 输出，断言 JavaScript 为 `Uint8Array`、Python 为 `bytes`。该测试固定样例只核对输出容器，不替代各算法的向量与边界测试。

2026-10-06 补齐公钥 Procedure 输出容器断言：[`public-key-bytes-output-contract.test.ts`](../../tests/unit/public-key-bytes-output-contract.test.ts) 使用已登记 Demo 输入，执行实际生成的 JS/Python Procedure，覆盖 ECDSA、EdDSA、SM2 签名/解密、SM9 签名、ML-DSA 签名及 RSA 密钥生成/加密/解密/签名共 10 个端点；[`sm9-keygen-range.test.ts`](../../tests/unit/sm9-keygen-range.test.ts) 同时核对 `sm9_master_key`、`sm9_user_key` 的原生输出容器。加上既有 X25519 容器测试，逐项静态清点按块类型去重共 68 种 `TYPE_BYTES` 块定义：59 种有专门运行时容器断言，另 9 种由已注册 Demo 的 Procedure 执行路径覆盖。逐项映射见下表；未连接或未由 Demo driver 调用的块不计为覆盖。[`verify-demo.ts`](../../scripts/verify-demo.ts) 将断言包装在 Blockly 生成表达式上；[`demos/tests.json`](../../demos/tests.json) 登记的 driver 调用 Procedure 时，实际执行到的 Bytes 输出才触发断言。以上只表示容器类型证据，不等于对应算法正确性或标准符合性。`seed_bytes` 是运行时变量直通，断言使用满足契约的注入 bytes 输入，不宣称该块会把不符合类型的任意输入自动转换。

| Demo | 覆盖的 Bytes 输出块 | driver 调用的 Procedure |
|---|---|---|
| [`ARGON2.json`](../../demos/procedures/ARGON2.json) | `argon2_hash` | `Argon2_Hash` |
| [`ASCON.json`](../../demos/procedures/ASCON.json) | `ascon_encrypt` | `Ascon_Encrypt` |
| [`ASCON-Extended.json`](../../demos/procedures/ASCON-Extended.json) | `ascon_cxof128` · `ascon_decrypt` · `ascon_hash256` · `ascon_xof128` | `Ascon_CXOF128_ABC` · `Ascon_Decrypt_Empty` · `Ascon_Hash256_Empty` · `Ascon_XOF128_Empty` |
| [`FORS-Sign.json`](../../demos/procedures/FORS-Sign.json) | `fors_pk_from_sk` · `fors_sign` | `FORS_PkFromSk` · `FORS_Sign` |
| [`PQC-Gaps.json`](../../demos/procedures/PQC-Gaps.json) | `slh_adrs_full` | `ADRS_TREE` · `ADRS_ROOTS` |

## Procedure 模板身份

模板注册和 `ALL_BLOCK_TYPES` 是两套身份：模板含函数名、参数类型、分类及拖出预填行为。下表 30 项必须逐项核验。参数/类别的权威值来自 `TEMPLATE_REGISTRY`，预填定义来自同文件的 `TEMPLATE_PREFILL`；验证用例目前另列于 `scripts/verify-templates.ts`。

| 模板身份 | 关系/适用范围 |
|---|---|
| `crypto_encrypt_func` | 与基础块同名；SP 800-38A §6.1 的 ECB 原子组合模板（参数 `message`、`key`）：逐块 `aes_encrypt_block`，空/非整块由 `ctrl_abort` 中止，不代做填充；不再引用退役的 `mode_ecb_encrypt`。模板断言用 FIPS 197 附录 C.1 已知答案 + 15 字节密钥负例 |
| `crypto_decrypt_func` | 与基础块同名；SP 800-38A §6.1 的 ECB 解密原子组合模板（参数 `ciphertext`、`key`）：逐块 `aes_decrypt_block`，输入约束同加密模板；不再引用退役的 `mode_ecb_decrypt`。模板断言用 C.1 密文解回明文 |
| `crypto_hash_func` | 与基础块同名；函数模板预填 SHA-256 padding，不含完整压缩/摘要路径；不是完整哈希实现，也无独立算法身份 |
| `proc_aes_round` | FIPS 197 AES 轮函数教学模板 |
| `proc_aes_last_round` | FIPS 197 AES 末轮教学模板 |
| `proc_aes_key_schedule` | 仅 10 次空循环并返回输入 key；不计算 FIPS 197 轮密钥 |
| `proc_sm4_round` | GB/T 32907 SM4 轮函数教学模板 |
| `proc_sm4_key_schedule` | 仅 32 次空循环并返回输入 key；不计算 GB/T 32907 轮密钥 |
| `proc_sha256_hash` | 预填 SHA-256 原子组合：pad → 分块计数 → IV(`WORDS32`) → 逐块 {schedule → compress} → `hash_state_to_bytes`，与 `procedures/SHA256-Hash.json` 同构；模板检查用 FIPS 180-4 附录 A.1 的 `abc` 摘要做已知答案断言 |
| `proc_sm3_hash` | 预填 `hash_sm3_compress(V=IV, W=hash_sm3_pad(msg))`（压缩块内部完成扩展与 64 轮），与 `procedures/SM3-Hash.json` 同构；模板检查用 GB/T 32905-2016 附录 A.1 的 `abc` 摘要做已知答案断言 |
| `proc_hmac_sha256` | HMAC-SHA-256 起始链；key 接入、消息输入留空，模板检查不验证 MAC |
| `proc_sm3_hmac` | SM3-HMAC 起始链；key 接入、消息输入留空，模板检查不验证 MAC |
| `proc_pbkdf2` | 仅 1000 次空循环；未实现 RFC 8018 的 PRF/派生计算 |
| `proc_hkdf` | 仅两次空循环占位；未实现 RFC 5869 Extract/Expand 计算 |
| `proc_md_iterate` | 通用教学迭代骨架；无独立算法身份 |
| `proc_sponge_duplex` | 只预填 `sponge_squeeze` 且输出长度留空；不是 duplex 构造或完整哈希端点 |
| `proc_mlkem_keygen` | 仅预填 `NTT(CBD(seed))` 内部步骤片段；不是 FIPS 203 完整 KeyGen，模板检查仅验证结构/可执行性 |
| `proc_mlkem_encaps` | 固定 ML-KEM-512 的 Encaps 结构模板；模板自身仅做结构与零输入冒烟检查，不是已知答案验证；`procedures/ML-KEM-Encaps.json` Demo 使用独立固定向量断言，不等同于模板检查 |
| `proc_zuc_keystream` | 仅 key 接入；IV 和输出长度留空，模板检查不验证 GB/T 33133 密钥流结果 |
| `proc_mode_ecb` | SP 800-38A §6.1 原子组合模板（参数 `data`、`key`）：逐块 `aes_encrypt_block`。§5.2 要求明文位数为分组长度 b 的正整数倍；填充属正文 scope 外（Appendix A 仅 informative），本模板选择**不填充**：空/非整块由 `ctrl_abort` 中止，填充由调用方用 `pad_pkcs7` / `pad_zero` 显式完成（`data_bytes_slice` 越界会静默截尾，所以守卫不能省）。本模板采用「不填充、非整块失败」口径；若改用零填充，必须标注为项目格式化扩展（不可逆、需另传原长），且不得称为标准模式语义。断言为 F.1.1 四块向量 + 非整块负例的差分回归 |
| `proc_mode_cbc` | SP 800-38A §6.2 原子组合模板（参数 `data`、`key`、`iv`）：`C_i = CIPH_K(P_i ⊕ C_{i-1})`，链初值取 IV；输入约束与填充口径同 ECB（不填充、非整块中止）。IV 须不可预测（§6.2），模板不校验随机性。填充口径同 ECB（不填充、非整块失败；零填充属项目扩展）。断言为 F.2.1 四块向量的差分回归，不证明 IV 使用策略 |
| `proc_mode_ctr` | SP 800-38A §6.5 原子组合模板（参数 `data`、`key`、`nonce`）：`O_j = CIPH_K(T_j)`，计数器按输入宽度整宽递增（16 B nonce 即 Appendix B.1 的 m=128），末块按剩余字节截断。整宽递增是本模板选择的一种计数器方案（Appendix B.1 允许只递增 m≤b 位）。模板不校验 nonce 唯一性——同 key 下计数器块唯一、不回绕是调用方责任，模板不声称自动满足。断言为选定向量（F.5.1 四块 + 5 字节末块）的双生成器差分回归，不是标准符合性证明 |
| `proc_mode_gcm` | SP 800-38D §7.1 Algorithm 4 原子组合模板（参数 `key`、`iv`、`aad`、`msg`）：`H → J0 → GCTR → GHASH → C‖T`。`gcm_ghash` 块内部完成分组补零与 64-bit 长度编码；`gcm_j0` 对 96-bit IV 直拼 `0^31‖1`、其它字节长度走 GHASH 派生（§7.1 规则，非可选）。tag 固定 128 bit——标准允许 t∈{128,120,112,104,96,64,32}，本项目只实现了 128。IV/计数器块唯一性（§8.2）由调用方负责。断言覆盖 GCM 规范 Test Case 4（96-bit IV）与 Test Case 5（8 B IV，走 J0 的 GHASH 派生分支），均含 20 B AAD、60 B 非整块明文；两者仍是选定向量的双生成器差分回归，不证明任意 IV 长度或 tag 族的全路径 |
| `proc_mode_ccm` | SP 800-38C §6.1 原子组合模板（参数 `key`、`nonce`、`aad`、`msg`、`tagLen`）：`ccm_cbc_mac`（B0 在块内按 nonce/msgLen/aadLen/tagLen 构造）→ 掩码 `S0 = CIPH_K(A_0)` → `ccm_ctr` → `C‖T`，与 `procedures/CCM-Encrypt.json` 的 `CCM_Encrypt` 主过程同构（B0/AAD 前缀等辅助过程不预填）。`tagLen` 是参数而不是常量：附录 C 的 Example 1/2/3 标签分别是 4/6/8 字节。nonce 长度（7–13 字节）与 `tagLen∈{4,6,…,16}` 的合法范围由调用方保证，模板不做校验；断言为附录 C Example 1/2/3 的 Py/JS 双语言差分回归，期望值先经 pycryptodome 独立复算（[`ccm-sp800-38c-vectors.py`](../../scripts/ccm-sp800-38c-vectors.py)）再与附录对齐，不证明其它 nonce/tagLen 组合 |
| `proc_ntt_vec` | ML-KEM/ML-DSA 数学内部步骤教学模板 |
| `proc_pq_cbd` | 后量子采样教学模板；按父标准参数核验 |
| `proc_pq_sample` | 后量子采样教学模板；按父标准参数核验 |
| `proc_pq_vec_add` | 格密码向量运算教学模板；按父标准参数核验 |
| `proc_pq_vec_sub` | 格密码向量运算教学模板；按父标准参数核验 |
| `proc_pq_mat_mul` | 通用标量矩阵向量教学模板；不是 ML-KEM/ML-DSA 多项式环运算，不映射为标准模板 |
| **模板合计：30** | 其中 3 个与基础块同名，27 个模板专有身份。此清单数目与测试用例身份必须由后续门禁保持一致。 |

## Demo 身份与关系

Demo 身份以 [`demos/tests.json`](../../demos/tests.json) 的 68 个键为准，每个键都对应一个实际 JSON 工作区，并登记 `py`、`js` 两套驱动和期望输出。工作区 JSON 是“Demo 使用了哪些块”的事实来源；[`demos/README.md`](../../demos/README.md) 给出其标准向量、固定输入回归、性质断言或结构展示分组。不得只因某块出现在工作区中，就把 Demo 计作该块的规范语义覆盖。

当前 68 个登记身份（路径相对于 `demos/`）：

```text
procedures/SM4-Sbox.json
procedures/SM3-Hash.json
procedures/SM2-PointMul.json
procedures/SM2-Sign.json
procedures/ML-KEM-Encaps.json
procedures/CMAC-AES.json
procedures/CCM-Encrypt.json
procedures/XTS-Encrypt.json
procedures/X25519.json
procedures/ASCON.json
procedures/ASCON-Extended.json
procedures/HKDF-SHA256.json
procedures/PBKDF2-SHA256.json
procedures/PBKDF2-SM3.json
procedures/GCM-Encrypt.json
procedures/DRBG.json
procedures/EDDSA.json
procedures/EEA3.json
procedures/EIA3.json
procedures/ECDSA.json
procedures/ARGON2.json
procedures/GM-RNG.json
procedures/ML-DSA-Sign.json
procedures/Falcon-SamplerZ.json
procedures/Falcon-1024-Verify.json
procedures/Falcon-FullChain.json
procedures/SM9-Sign.json
procedures/RSA-Encrypt.json
procedures/RSA-Sign.json
procedures/SM2-Encrypt.json
procedures/ECDH.json
procedures/SHA224-Hash.json
procedures/SHA384-Hash.json
procedures/SHA512-Hash.json
procedures/SHA3-Hash.json
procedures/AES-Round.json
procedures/AES-LastRound.json
Procedure-AES-Round.json
procedures/SM4-Round.json
Procedure-SM4-Round.json
procedures/HMAC-SHA256.json
procedures/SHA256-Hash.json
procedures/PBKDF2.json
procedures/Mode-ECB.json
procedures/Mode-CBC.json
procedures/Mode-CTR.json
AES-Atomic-Round.json
SM4-Atomic-Round.json
SHA256-Atomic-Hash.json
ML-KEM-Atomic.json
procedures/ML-DSA-Primitives.json
procedures/Hash-Based-Structures.json
procedures/Code-Based-Math.json
procedures/Multivariate-Math.json
procedures/Wrap-Up-Math.json
procedures/Research-Math.json
procedures/FORS-Sign.json
procedures/GF2m-Poly.json
procedures/Goppa-Decode.json
procedures/PQC-Gaps.json
procedures/Tree-Index.json
procedures/ML-DSA-NTT.json
procedures/SM2-KeyExchange.json
procedures/AES-Whole.json
procedures/SM4-Whole.json
procedures/Ascon-Permute.json
procedures/Miller-Rabin.json
procedures/Blake2b.json
```

以下关系由 2026-09-29 的工作区 JSON 核对得出，只列本项目自定义块，不列 Blockly 原生控制/变量/类型块。它说明 Demo 的静态组成，不代表该用例对列出的每个块都建立独立断言。

| Demo | 工作区中的自定义块 |
|---|---|
| `procedures/SM4-Sbox.json` | `sm4_sbox` |
| `procedures/SM3-Hash.json` | `data_value` · `hash_sm3_compress` · `hash_sm3_pad` |
| `procedures/SM2-PointMul.json` | `ecc_load_curve_params` · `ecc_load_point` · `ecc_multiply` |
| `procedures/SM2-Sign.json` | `data_value` · `sm2_sign` |
| `procedures/ML-KEM-Encaps.json` | `data_value` · `keccak_state_init` · `pq_byte_concat` · `pq_byte_decode` · `pq_byte_encode` · `pq_bytes_slice` · `pq_compress` · `pq_decompress` · `pq_intt` · `pq_ntt` · `pq_ntt_mul` · `pq_poly_add` · `pq_prf` · `pq_sample_ntt` · `pq_sample_poly_cbd` · `pq_seed_with_nonce` · `sponge_absorb` · `sponge_pad` · `sponge_squeeze` |
| `procedures/CCM-Encrypt.json` | `aes_encrypt_block` · `ccm_aad_len_prefix` · `ccm_b0` · `ccm_cbc_mac` · `ccm_counter_block` · `ccm_ctr` · `ctrl_abort` · `data_byte_length` · `data_bytes_concat` · `data_bytes_equal` · `data_bytes_slice` · `data_bytes_xor` · `data_int_list_to_bytes` · `data_value` · `pad_zero` · `pq_byte_concat` |
| `procedures/CMAC-AES.json` | `aes_encrypt_block` · `cmac_last_mask` · `cmac_subkeys` · `ctrl_iterate` · `data_block_count` · `data_bytes_slice` · `data_bytes_xor` · `data_value` |
| `procedures/XTS-Encrypt.json` | `aes_encrypt_block` · `ctrl_abort` · `ctrl_iterate` · `data_block_count` · `data_byte_length` · `data_bytes_concat` · `data_bytes_equal` · `data_bytes_slice` · `data_bytes_to_int_list` · `data_bytes_xor` · `data_int_list_to_bytes` · `data_value` · `xts_tweak_mul` |
| `procedures/X25519.json` | `data_value` · `x25519` |
| `procedures/ASCON.json` | `ascon_encrypt` · `data_value` |
| `procedures/ASCON-Extended.json` | `ascon_cxof128` · `ascon_decrypt` · `ascon_hash256` · `ascon_xof128` · `data_value` |
| `procedures/HKDF-SHA256.json` | `data_value` · `hkdf_expand` · `hkdf_extract` |
| `procedures/PBKDF2-SHA256.json` | `data_value` · `pbkdf2` |
| `procedures/PBKDF2-SM3.json` | `data_value` · `pbkdf2` |
| `procedures/GCM-Encrypt.json` | `aes_encrypt_block` · `data_bytes_concat` · `data_bytes_to_int_list` · `data_int_list_to_bytes` · `data_value` · `gcm_gctr` · `gcm_ghash` · `gcm_inc32` · `gcm_j0` |
| `procedures/DRBG.json` | `data_value` · `drbg_generate` |
| `procedures/EDDSA.json` | `data_value` · `eddsa_sign` · `eddsa_verify` |
| `procedures/EEA3.json` | `data_value` · `zuc_keystream` |
| `procedures/EIA3.json` | `data_value` · `zuc_eia3` |
| `procedures/ECDSA.json` | `data_value` · `ecdsa_sign` · `ecdsa_verify` |
| `procedures/ARGON2.json` | `argon2_hash` · `data_value` |
| `procedures/GM-RNG.json` | `data_value` · `gm_rng` |
| `procedures/ML-DSA-Sign.json` | `data_value` · `mldsa_sign` · `mldsa_verify` |
| `procedures/SM9-Sign.json` | `data_value` · `sm9_master_key` · `sm9_sign` · `sm9_user_key` |
| `procedures/RSA-Encrypt.json` | `data_value` · `rsa_decrypt` · `rsa_encrypt` · `rsa_keygen` |
| `procedures/RSA-Sign.json` | `data_value` · `rsa_sign` · `rsa_verify` |
| `procedures/SM2-Encrypt.json` | `data_value` · `sm2_decrypt` · `sm2_encrypt` |
| `procedures/ECDH.json` | `data_value` · `ecdh_shared_secret` |
| `procedures/SHA224-Hash.json` | `hash_sha224_hash` |
| `procedures/SHA384-Hash.json` | `hash_sha512_hash` |
| `procedures/SHA512-Hash.json` | `hash_sha512_hash` |
| `procedures/SHA3-Hash.json` | `data_value` · `keccak_state_init` · `sponge_absorb` · `sponge_pad` · `sponge_squeeze` |
| `procedures/AES-Round.json` | `aes_add_round_key` · `aes_mix_columns` · `aes_shift_rows` · `aes_sub_bytes` |
| `procedures/AES-LastRound.json` | `aes_add_round_key` · `aes_shift_rows` · `aes_sub_bytes` |
| `Procedure-AES-Round.json` | `aes_add_round_key` · `aes_mix_columns` · `aes_shift_rows` · `aes_sub_bytes` |
| `procedures/SM4-Round.json` | `sm4_round_func` |
| `Procedure-SM4-Round.json` | `sm4_round_func` |
| `procedures/HMAC-SHA256.json` | `hash_hmac` |
| `procedures/SHA256-Hash.json` | `ctrl_iterate` · `data_block_count` · `data_bytes_slice` · `data_int_list_to_words32` · `data_value` · `hash_sha256_compress_w` · `hash_sha256_pad` · `hash_sha256_schedule` · `hash_state_to_bytes` |
| `procedures/PBKDF2.json` | `data_value` · `pbkdf2` |
| `procedures/Mode-ECB.json` | `aes_decrypt_block` · `aes_encrypt_block` · `ctrl_iterate` · `data_block_count` · `data_bytes_concat` · `data_bytes_pad` · `data_bytes_slice` · `data_value` |
| `procedures/Mode-CBC.json` | `aes_encrypt_block` · `ctrl_iterate` · `data_block_count` · `data_bytes_concat` · `data_bytes_pad` · `data_bytes_slice` · `data_bytes_xor` · `data_value` |
| `procedures/Mode-CTR.json` | `aes_encrypt_block` · `ctrl_iterate` · `data_block_count` · `data_byte_length` · `data_bytes_concat` · `data_bytes_increment` · `data_bytes_slice` · `data_bytes_xor` · `data_value` |
| `AES-Atomic-Round.json` | `aes_add_round_key` · `aes_mix_columns` · `aes_shift_rows` · `aes_sub_bytes` · `data_value` |
| `SM4-Atomic-Round.json` | `data_value` · `sm4_round_func` |
| `SHA256-Atomic-Hash.json` | `data_value` · `hash_sha256_compress` · `hash_sha256_pad` |
| `ML-KEM-Atomic.json` | `data_value` · `pq_mat_vec_mul` · `pq_ntt` · `pq_sample_ntt` · `pq_sample_poly_cbd` |
| `procedures/ML-DSA-Primitives.json` | `pq_decompose` · `pq_make_hint` · `pq_power2round` · `pq_sample_in_ball` · `pq_use_hint` |
| `procedures/Hash-Based-Structures.json` | `hash_chain` · `merkle_leaf` · `merkle_node` · `merkle_root` · `slh_addr` |
| `procedures/Code-Based-Math.json` | `bin_mat_inv` · `bin_mat_mul` · `gf2_poly_div` · `gf2_poly_gcd` · `gf2_poly_mod` · `gf2_poly_mul` · `ham_dist` · `ham_weight` |
| `procedures/Multivariate-Math.json` | `comb` · `gauss_elim` · `gf2m_add` · `gf2m_inv` · `gf2m_mul` · `mv_quad_eval` |
| `procedures/Wrap-Up-Math.json` | `fors_root` · `goppa_gen_poly` · `poly_scale` · `syndrome_calc` · `vec_dot` |
| `procedures/Research-Math.json` | `berlekamp_massey` · `gauss_pmf` · `lll_reduce` |
| `procedures/FORS-Sign.json` | `fors_pk_from_sk` · `fors_sign` · `fors_verify` |
| `procedures/GF2m-Poly.json` | `gf2m_poly_add` · `gf2m_poly_eval` · `gf2m_poly_mod` · `gf2m_poly_mul` · `gf2m_poly_xgcd` · `goppa_gen_poly` |
| `procedures/Goppa-Decode.json` | `arr_slice` · `gf2m_poly_add` · `gf2m_poly_eval` · `gf2m_poly_mod` · `gf2m_poly_mul` · `gf2m_poly_xgcd` · `goppa_decode` · `goppa_gen_poly` |
| `procedures/PQC-Gaps.json` | `nt_mod_pow` · `pq_poly_mul` · `pq_rej_sample` · `slh_adrs_full` · `wots_checksum` |
| `procedures/Tree-Index.json` | `fors_leaf_index` · `merkle_auth_path` · `merkle_node` · `merkle_root` · `slh_addr` |
| `procedures/ML-DSA-NTT.json` | `pq_intt` · `pq_ntt` · `pq_ntt_mul` |
| `procedures/SM2-KeyExchange.json` | `sm2_key_exchange` |
| `procedures/Falcon-SamplerZ.json` | `data_value` · `falcon_samplerz` |
| `procedures/Falcon-1024-Verify.json` | `data_value` · `falcon_verify` |
| `procedures/Falcon-FullChain.json` | `data_value` · `falcon_ffldl` · `falcon_gram` · `falcon_keygen` · `falcon_sign` · `falcon_stream_new` · `falcon_verify` · `pq_xof` |
| `procedures/AES-Whole.json` | `aes_decrypt_block` · `aes_encrypt_block` · `aes_key_expand` |
| `procedures/SM4-Whole.json` | `sm4_encrypt_block` · `sm4_key_expand` |
| `procedures/Ascon-Permute.json` | `ascon_permute` |
| `procedures/Miller-Rabin.json` | `miller_rabin` |
| `procedures/Blake2b.json` | `blake2b` |

`RSA-Encrypt.json` 的密钥来自教学用 `rsa_keygen`。该 Demo 验证所选输入下的教学流程/互操作，不构成 FIPS 186-5 密钥生成、密钥管理或算法认证证据。

## 当前映射边界与待补证据

- [标准覆盖矩阵](./COVERAGE.md) 当前是标准目录维度的聚合映射。块名称存在缩写、参数化家族和跨标准复用，矩阵中“列出块/Demo”不能自动解释为完整、逐项且参数集准确的适用性证明。
- 68 个 Demo 的证据类别与依据登记在 [`demos/evidence.json`](../../demos/evidence.json)：`official-vector`（35，期望值来自标准附录/示例/TC/官方 ACVP 用例，且必须给出条款或用例定位）、`property`（12，正文断言代数或结构性质）、`fixed-regression`（15，项目固定输入输出，明确非官方向量；ML-KEM Encaps 的 Demo 属于此类，其官方 ACVP 核对在单测中单独进行）、`cross-implementation`（6，与独立实现交叉：PBKDF2 的 SHA-256 变体、SHA3-256、BLAKE2b（CPython `hashlib`）、XTS 的 64 字节整块与 16/17/31/47 字节数据单元（`cryptography` 的 XTS 模式），以及 Falcon-1024 验签对照 `algorand/falcon` 参考实现）。`npm run verify:all` 会核对台账与登记 Demo 完全一致、类别受控、类别计数与本文一致，并要求 `official-vector` 条目同时标注标准来源、条款/示例定位与参数集/变体。台账记录的是“声明的证据基础”：散列族、HMAC、HKDF、PBKDF2、AES 模式与 P-256 ECDH 的期望值已用独立实现复算确认；参数集写明到实际覆盖范围（如 CCM 为 AES-128 的 Example 1-3 参数、GCM 为 96-bit IV 的 TC2/TC13、RSA 为项目教学用的 512-bit 模数而**不是**可用密钥长度）。XTS 因 IEEE 1619-2007 为付费且未随仓库分发、无离线可核来源，登记为 `cross-implementation` 而非 `official-vector`（期望值仍来自项目固定回归，但已由 `cryptography` 的 XTS 模式逐条复算一致）；SHA3-256 的 `abc` 示例值改记为 `cross-implementation`（FIPS 202 正文不含附录向量）。
- **独立复算证据（2026-10-08 新增）**：[`demo-vector-crosscheck.test.ts`](../../tests/unit/demo-vector-crosscheck.test.ts) 用 Python 标准库与 `cryptography` 独立实现重算 14 组**已登记期望值**（含 `official-vector` 与 `cross-implementation` 两类，不等同于“官方向量”）并与 `demos/tests.json` 逐字节比较——SP 800-38C Example 1/2/3、SP 800-38D TC2 与 TC13、SHA-256/384/512、SHA3-256、HMAC-SHA256（RFC 4231 TC1）、HKDF-SHA256（RFC 5869 A.1）、PBKDF2-HMAC-SHA-256、RFC 5903 §8.1 P-256 ECDH 两方向——当前全部一致；环境缺少 `cryptography` 时整组跳过，不记为通过。
- **本轮纠正的过度声称**：GCM 相关文档与**用户可见工具提示**原称“官方向量 SP 800-38D TC2/TC3/TC16 + pycryptodome 交叉验证通过”。逐组复算后确认：当时 Demo 只覆盖 **TC2 与 TC13**（空 AAD、64 字节明文），**TC3 未覆盖**；2026-12-01 已修正用例编号并在同一 Demo 补上 TC3 行（零 key/IV、16 字节零明文、16 字节 AAD），「项目自选变体、非标准 TC」的说法一并删除，且仓库任何位置都不存在 pycryptodome 依赖或调用。同一轮还清掉了同类残留：CMAC、CCM 的 README 也写了不存在的 pycryptodome 交叉（分别改为 SP 800-38B 向量测试与独立复算）；ECDH 原先无证据的“cryptography 交叉”已由上述独立复算真正兑现；XTS 与 RSA 没有可兑现的证据，当时分别改为“向量来源 + Demo 回归”和 `fixed-regression`（并写明仓库内无第三方交叉复算）；XTS 部分已在后续轮次兑现——`cryptography` 的 XTS 模式复算 5 条登记向量并在 16–1024 字节 18 种长度上做生成代码差分，台账类别因此升为 `cross-implementation`，RSA 仍在 `fixed-regression`。涉及文件：`demos/README.md`（中英）、`COVERAGE.md`（中英）、`docs/blocks/symmetric.md`、`docs/blocks/ecc-sbox.md`（中英）、`docs/standards/rfc5903-ecdh/*`、`docs/standards/sp800-38b-cmac/README.md`、`docs/standards/sp800-38c-ccm/README.md`、`docs/standards/rfc8017-pkcs1/README.md`，以及 GCM/ECDH 块与生成器注释和两者的工具提示。
- `verify-templates.ts` 将 30 个测试身份与模板注册表作集合核对，并对每个模板调用实际 `onchange` 预填处理器，核对实际 RETURN 表达式链、BODY/RETURN 块集合、循环次数；对同一 handler 二次调用后比较完整 Blockly 序列化状态，确保工作区状态不变。ML-KEM 封装模板另用独立于生产状态配置的期望值，核对 28 条 BODY 赋值的顺序、变量名、每条语句的表达式根块类型及 `return ret`。检查在真实 Blockly 块/连接上运行，仅将 SVG 初始化/绘制方法替换为空操作；它没有逐一断言 ML-KEM 每个表达式内部的所有嵌套连接，也不等于鼠标拖放 UI 验收或完整算法符合性证明。
- **同类问题全仓排查（2026-10-08）**：按“声明了却无仓库证据”的口径，对 `src/`、`docs/`、`demos/` 中所有“官方向量 / 交叉验证 / 全 PASS / 已验证”类表述逐条核对证据。结论：绝大多数声明有对应 Demo 或单测背书（CMAC 的 SP 800-38B 向量、CCM 附录 C、X25519 RFC 7748、HKDF RFC 5869、ECDSA RFC 6979、EdDSA RFC 8032、SM2/SM9 国标附录、ZUC 表 A.1 等）。另修掉四处不一致：`procedure/blocks.ts` 与 `encaps-prefill.ts` 仍把 ML-KEM Encaps 链称为“FIPS 203 官方向量”（该 Demo 实际已登记为项目固定回归、来源 ID 未登记）；`generators/javascript/sm2sig/blocks.ts` 引用了已失效的 `/tmp/vectors/sm2_sig.json`；FIPS 204 双语言搭建指南把 ML-DSA 样例称为“ACVP 官方向量”并声称“OpenSSL 独立验签核对”，而仓库既无向量 ID 也无 OpenSSL 脚本。以上均按实际证据改写。同时把“记录来源”升级为“可重复验证”：PBKDF2-HMAC-SM3 参考值现由 `kdf-parameter-contract.test.ts` 现场用 Python hashlib/OpenSSL SM3 复算；GM-RNG 的 SM3-HMAC 参考值明确标注为开发期由 OpenSSL 派生、仓库内不重新推导（DRBG 多步构造，不能简化为单次 HMAC）。
- `demos/tests.json` 对两种语言登记回归输出，但不是标准来源台账。标准向量必须补标准版本/条款、官方数据来源、测试子集或全集状态；性质/固定输入用例必须按自身类别标记。
- 通用控制、数据、数组、逻辑和研究数学构件不应被强行归入密码算法认证；它们仍需明确 I/O 契约、边界测试及被父算法使用时的语义。
- 当前分组只建立对象和适用性底线。未逐项完成条款、接口和可判定测试的对象仍是缺口；后续 ITEM-2 至 ITEM-7 负责建立来源与测试证据、补齐门禁和修正文档声明。

- **证据台账门禁（2026-10-08 增补）**：除“与登记 Demo 完全一致、类别受控、计数与本文一致、官方向量须有标准来源 + 条款定位 + 参数集”外，`npm run verify:templates` 现还要求每个 `official-vector` 条目的来源能对应到 `standards-manifest.json` 中已跟踪的标准目录（规范化前缀匹配）；未跟踪来源（如不存在的标准编号）会被直接拒绝，负向测试已确认有效。SHA-2 系列的定位同时由错误的“FIPS 180-4 附录 B”（实为参考文献）更正为“NIST SHA-2 示例页（FIPS 180-4 A.2 引用）”。

### 官方数据与正式验证路径

ITEM-2 要求“不能离线分发官方数据时，记录正式验证系统路径”。本节按下表记录各类算法的官方向量获取方式与正式验证入口；**仓库内不代发官方数据**，本表也不表示任何验证已完成。

| 算法族 | 官方向量/数据的来源形式 | 正式验证路径（需另行授权与费用） | 仓库当前状态 |
|---|---|---|---|
| AES、SHA-2/SHA-3/SHAKE、HMAC、DRBG、ECDSA、RSA | NIST CAVP 公开矢量文件（The Secure Hash Algorithm Validation System、AESAVS、HMACVS、DRBGVS、ECDSAVS 等）与 ACVP 测试会议输出 | NIST CAVP/ACVTS：算法实现由授权实验室或自行部署 ACVTS 客户端向 NIST 提交；`COVERAGE.md` 已登记该入口 | 仅使用少量公开示例值/附录值并逐项标注；**未**运行 CAVP/ACVTS 会话 |
| ML-KEM、ML-DSA、SLH-DSA | FIPS 203/204/205 正文与附录；官方参数化测试数据经 NIST ACVP 的 PQC 测试定义分发 | NIST ACVTS（PQC 算法）——注意 FIPS 203/204/205 本身不含附录测试向量，官方测试数据以 ACVP 形式发布 | ML-KEM Encaps 的官方 ACVP 用例（internalProjection tgId=1，tcId 1–3）在单测中驱动同一实现核对，Demo 本身登记为固定回归；ML-DSA-44 签名的 Demo 登记为官方 ACVP 用例（tgId=1 的 tcId 5、8，共 2 例），仅覆盖所列参数与用例；相关内部原语按性质/契约测试，SLH-DSA 无官方向量 |
| Ascon | SP 800-232 正文与 NIST 随后发布的官方测试数据 | NIST CAVP/ACVTS 对应算法页（若已开放） | Demo 为固定样例；明确不是完整 1,089 项 AEAD KAT |
| SM2 / SM3 / SM4 / ZUC / SM9 | GB/T 32918、GB/T 32905、GB/T 32907、GB/T 33133、GB/T 38635 正文附录示例值 | 商用密码检测认证：依《商用密码产品认证目录》与认证规则，由具备资质的检测/认证机构实施（路线见 `PRODUCT-CERTIFICATION-FEASIBILITY.md`） | 已核对的附录值（SM2 附录 A、SM3 A.1、SM4 附录 A、ZUC 表 A.1/B 示例）逐项标注；**未**提交检测 |
| GM/T 0091 KDF、GM/T 0103 RNG | GM/T 标准正文；随机性统计另依 GM/T 0005 | 同上（商用密码检测认证）；随机性结论须来自 `metacrypt_server` 后端测评报告 | 前端只做确定性回归；**不**作熵源质量或随机性判定 |
| Argon2、HKDF、PBKDF2、X25519、EdDSA、ECDH | RFC 9106/5869/8018/7748/8032/5903 附录示例值 | 无独立验证计划；作为产品密码模块的一部分随 FIPS 140-3/CMVP 或商用密码认证评估 | 已用附录值回归，其中 HKDF/ECDH/PBKDF2 另有独立实现复算 |

任何“已通过官方验证/认证”的结论都必须来自上表右侧的正式路径，仓库内测试、Demo、独立复算与门禁均不能替代。

### 尚未出现在 Demo 工作区的块

静态比对 68 个工作区后，有 **125 个**注册块没有出现在任一 Demo 中。该结果只表示“没有 Demo 直接引用”，不能据此断言没有其他测试；后续须逐项查找单元/模板测试，或新增最小接口、边界、性质测试。当前集合如下：

```text
argon2_g
arr_append
arr_partition_to_array
base64_decode
base64_encode
bit_byte_substitute
bit_expr_infix
bit_not32
bit_operation
bit_rotate_left
bit_rotate_left_op
bit_rotate_right
bit_rotate_right_op
bn_add
bn_div
bn_mul
bn_sub
bytes_to_hex
cipher_key_from_seed
cmac_double
crypto_decrypt_func
crypto_encrypt_func
crypto_hash_func
crypto_return
ctrl_range
data_bit_length
data_convert_bits_to_bytes
data_convert_bytes_to_bits
data_convert_to_int
data_int_list
drbg_update
ecc_add
ecc_point_double
ecdsa_k_rfc6979
endian_swap
falcon_approx_exp
falcon_base_sampler
falcon_ber_exp
falcon_bigpoly_from_intlist
falcon_bigpoly_to_intlist
falcon_compress
falcon_decompress
falcon_ffsampling
falcon_fft
falcon_hash_to_point
falcon_invfft
falcon_ldl
falcon_mergefft
falcon_ntrugen
falcon_ntrusolve
falcon_reduce
falcon_samplerz_stream
falcon_splitfft
falcon_stream_position
gcm_gf128_mul
hash_sha1_compress_w
hash_sha1_hash
hash_sha1_schedule
hash_sha256_pad_hex
hash_sha256_pad_text
hash_sha3_pad_hex
hash_sha3_pad_text
hash_sha512_compress
hash_sha512_compress_w
hash_sha512_pad
hash_sha512_schedule
hash_sm3_pad_hex
hash_sm3_pad_text
hash_truncate
hex_to_bytes
i32_from_i64
i64_compare
i64_from_i32
i64_from_u64
i64_not
i64_number
i64_operation
keccak_f
lgc_compound
lgc_not
lgc_operation
nt_div_rem
nt_field_add
nt_mod
nt_mod_inverse
pad_pkcs7
pbkdf2_f
pq_bits_to_bytes
pq_bytes_to_bits
pq_ntt_butterfly
pq_poly_sub
primitive_def
rsa_emsa_pkcs1_v15_encode
rsa_mgf1
sbox
sbox_sub
sbox_variables_get
sbox_variables_set
seed_bytes
seed_hex
slh_msg_randomness
slh_sign
slh_xmss_root
sm2_kdf
sm2_verify
sm4_linear_transform
sm9_verify
u16_load
u16_store
u32_from_u64
u32_load
u32_store
u64_compare
u64_from_i64
u64_from_u32
u64_load
u64_not
u64_number
u64_operation
u64_store
zuc_f
zuc_l1
zuc_l2
zuc_s0
zuc_s1
```

### 既无 Demo 也无单测字面量命中的块

在上述无 Demo 直接引用的块中，进一步要求 `tests/unit/**/*.ts` 以字符串字面量引用块类型；当前全部命中，两者都没有的共 **0 个**：

```text
```

`crypto_encrypt_func`、`crypto_decrypt_func`、`crypto_hash_func` 曾是仅有的三项缺口（只由 `scripts/verify-templates.ts` 做结构/可执行性冒烟，冒烟不调用模板函数体，因此不构成算法级证据）。现由 `tests/unit/crypto-template-defaults.test.ts` 提供块级可判定断言：

- 加/解密模板预填的是原子组合（`aes_encrypt_block` / `aes_decrypt_block` + 循环 + 守卫），断言里显式检查不再出现退役复合块；
- 密钥长度不符（15 字节）时，JavaScript 与 Python 生成代码都必须显式失败（`AES key must contain exactly 16 bytes`），而不是静默按错误密钥运算；
- 使用 FIPS 197 附录 C.1 的 key 与明文/密文时，`crypto_encrypt_func` / `crypto_decrypt_func` 的结果分别等于该附录的密文与明文已知答案；
- `crypto_hash_func` 对 `"abc"` 的输出满足 FIPS 180-4 §5.1.1 的填充结构：`0x80` 终止符 + 一个 512 位分组的零填充 + 64 位大端比特长度，且两种语言字节一致。

边界：该文件只覆盖上述三条路径，不代表完整 AES 或 SHA-256 实现符合性，也不替代各算法自身的向量测试。`npm run verify:templates` 每次重算“无 Demo 引用”与“既无 Demo 也无单测字面量命中”两个集合并核对本章节的清单与计数；任何新增的无证据块都会直接导致门禁失败，必须补测试或在此登记理由。

控制流/逻辑、S-box、数论与 `crypto_return` 测试均通过真实 Blockly 双语言生成执行；无 Demo 状态单独保留。

`sm2_verify` 和 `sm9_verify` 均未出现在对应的 Demo 工作区中，但这不表示缺少块测试：[`sm2-verification.test.ts`](../../tests/unit/sm2-verification.test.ts) 与 [`sm9-verification.test.ts`](../../tests/unit/sm9-verification.test.ts) 分别从真实 Blockly 工作区生成并执行双语言验签代码。`demos/tests.json` 的驱动直接调用验签函数，与 Demo 工作区包含验签块是两种不同关系，不能混为一谈。

### 已核对的逐块测试证据

下表记录当前已逐项核对的部分标准端点和原语；它只描述仓库内测试证据，不表示已覆盖官方完整测试集或取得正式验证。

| 块类型 | 规范语义范围 | 当前可复核测试证据 | 未由这些测试证明 |
|---|---|---|---|
| `arr_partition_to_array` | 通用等分数组构件；`BYTES` 输出等长非空字节片，`WORDS32` 按大端字节组装无符号 32-bit 字 | [`array-partition.test.ts`](../../tests/unit/array-partition.test.ts) 通过真实 Blockly 块执行双语言代码，覆盖两种模式、迁移保存/加载、字节/字列表与整数编码输入、边界拒绝和单次求值 | 仅证明列明的分割契约，不属于独立密码标准算法，也不证明调用方算法符合性 |
| `arr_slice` | 通用数组切片构件；安全整数起始索引（负值按末尾相对索引处理）；非负安全整数长度表示元素个数，数组边界处截断 | [`array-slice-contract.test.ts`](../../tests/unit/array-slice-contract.test.ts) 通过真实 Blockly 块生成并执行双语言代码，覆盖常规/尾端截断、负索引取足长度、起点越过数组头部、整数值浮点索引、输入只求值一次，并拒绝小数索引、负长度及超范围 start/length | 无独立密码标准算法身份；不证明父算法符合性 |
| `arr_append` | 通用数组追加构件；元素域沿用 `IntList` 的数值语义，无独立密码标准依据 | [`ctrl-range-append-contract.test.ts`](../../tests/unit/ctrl-range-append-contract.test.ts) 通过真实 Blockly 块生成并执行双语言代码：逐字核对 `LIST.append(VALUE)` / `LIST.push(VALUE);`、空输入兜底，并断言追加后原列表内容变化（原地修改）且该块无输出连接 | 只证明该语句块的接口与双语言行为；不证明父算法的列表语义、元素范围或并发修改 |
| `ctrl_abort` | 通用控制流构件；中止当前过程并抛错（JS `throw new Error` / Python `raise ValueError`），无独立密码标准依据 | 同一 [`bytes-equal-abort.test.ts`](../../tests/unit/bytes-equal-abort.test.ts) 核对生成文本、运行期确实抛错（两语言）、消息引号转义与语句连接 | 只证明该语句块的生成与运行期行为；不证明任何认证流程的完整性，也不作常时性保证 |
| `ctrl_range` | 通用控制流构件；逐字对应 Python `range(FROM, TO)` 的半开区间（TO 独占、FROM ≥ TO 时不执行），无独立密码标准依据 | 同一 [`ctrl-range-append-contract.test.ts`](../../tests/unit/ctrl-range-append-contract.test.ts) 通过真实 Blockly 块生成并执行双语言代码：空循环体补 `pass`/注释、FROM/TO 作为值输入接变量时生成 `range(n, m)`、运行期断言 TO 独占与 FROM ≥ TO 零次迭代 | 只证明该循环语句的接口与区间语义；不证明 `controls_for` 的行为等价、FROM/TO 表达式只求值一次或父算法符合性 |
| `data_value` | 通用原始表达式输入块；不定义密码算法或跨语言语法转换 | [`generator-contracts.test.ts`](../../tests/unit/generator-contracts.test.ts) 通过真实 Blockly 块连接到输出语句，执行数字、数组和带引号文本表达式，核对 JS/Python 行为 | 仅核对列出的相同语法输入；不会解析或保证任意语言表达式可移植 |
| `data_convert_to_int` | 通用数据转换；字节序列按无符号大端、十六进制字符串按严格 Hex、数值向零截断；结果限定 JS 安全整数范围 | 同一 [`generator-contracts.test.ts`](../../tests/unit/generator-contracts.test.ts) 由真实 Blockly 生成执行两种语言，核对 Hex/符号/字节/数值输入及非法 Hex、越界值拒绝 | 不是密码标准原语；不替代任意精度整数或特定算法的编码规则 |
| `data_convert_bits_to_bytes` / `data_convert_bytes_to_bits` | 通用位串与字节转换；位串仅含 0/1，末组左侧补零；输出位串每字节固定 8 位，字节值须为 0..255 整数值 | 同一 [`generator-contracts.test.ts`](../../tests/unit/generator-contracts.test.ts) 由真实 Blockly 双语言执行，覆盖前导零、非整字节位串、非法字符/赋值目标、文档列出的有效容器、负数/越界/分数/布尔伪字节及不支持容器的明确拒绝；`bytes → bits` 源表达式只求值一次 | 通用编码构件，不代表任一父算法实现符合标准；转换格式由父算法规范决定 |
| `data_bytes_to_int_list` | 通用显式转换：`Bytes` → `IntList`，逐元素要求 0..255 的整数、顺序不变；非字节容器、越界、分数与布尔一律拒绝，不做截断 | [`data-bytes-to-int-list.test.ts`](../../tests/unit/data-bytes-to-int-list.test.ts) 由真实 Blockly 双语言执行 Uint8Array / ArrayBuffer / Python bytes，并核对字符串、越界、分数、布尔输入以及端口类型（Bytes→IntList） | 只证明这一条显式转换的容器与元素校验；不替代父算法对字节序或字段编码的规范要求 |
| `data_int_list_to_bytes` | 通用显式转换：`IntList` → `Bytes`，逐元素要求 0..255 的整数、顺序不变；它不是 FIPS 203 `ByteEncode_d`（固定 256 系数、d 位打包），也不是 `hash_state_to_bytes`（32/64 位状态字串接）——两者签名同为 IntList→Bytes，取值域都不是逐字节 | [`data-int-list-to-bytes-and-xor.test.ts`](../../tests/unit/data-int-list-to-bytes-and-xor.test.ts) 由真实 Blockly 双语言执行 `[0,1,255]`、空列表与往返，并核对越界/分数/布尔/非列表容器及端口类型（IntList→Bytes） | 只证明这一条逐字节转换的容器与元素校验；不替代父算法对字段长度或字节序的规范要求 |
| `data_int_list_to_words32` | 通用显式转换：`IntList` → `Words32`，把 8 个整数约到 mod 2^32 的规范代表元（负值按补码回绕）；长度不等于 8 时双语言都在运行期报错，不补零也不截断。它是 SHA-256 状态槽位的唯一生产者——`hash_sha256_compress` 的 `V` 只接受 `Words32`，而任一输出 `IntList` 的块（如 `data_int_list`、`data_bytes_to_int_list`）都能产出 8 个整数，且都输出 `IntList` 并允许负数 | [`data-int-list-to-words32.test.ts`](../../tests/unit/data-int-list-to-words32.test.ts) 由真实 Blockly 双语言执行 `[-1,-2,…]`、`2^32−1` 边界与超过 2^32 的值，并核对 7/9 个元素被拒、端口类型（IntList→Words32）以及 IntList 不能直连 `V` | 只证明这一条约减与长度校验；不证明父算法的 Merkle–Damgård 链式正确性，也不作常时性保证 |
| `data_bytes_xor` | 通用字节运算：两段等长 `Bytes` 逐字节异或，结果等长；长度不等或元素越界报错，不补零、不截断；不含 CMAC 最后块 `10^j` 填充，也不含 CCM 标签截断 | 同一测试双语言核对 `[1,2,3]⊕[1,1,3]`、`[0,255]⊕[255,255]`、Python `bytes` 输入、长度不等与越界拒绝、端口类型（Bytes&Bytes→Bytes） | 只证明等长逐字节异或本身；不证明父算法的掩码/截断语义，也不作常时性保证 |
| `data_bytes_concat` | 通用字节串拼接：`Bytes‖Bytes`，结果长度等于两段之和，空串为单位元；元素越界报错，不静默丢弃 | [`data-bytes-support-primitives.test.ts`](../../tests/unit/data-bytes-support-primitives.test.ts) 双语言核对拼接顺序、0/255 边界、两向空串单位元、元素越界与非字节序列拒绝、端口类型（Bytes&Bytes→Bytes） | 只证明拼接构件本身；不证明调用方算法符合性，也不替代 `arr_append` 的元素追加语义 |
| `data_bytes_slice` | 通用字节串子串：从 START 起取 LENGTH 字节，越界按剩余长度截断、起点越界得空串；START/LENGTH 须为非负整数，无负索引 | 同一测试双语言核对中间子串、尾端截断、起点越界、零长度、负起点/负长度/分数长度拒绝与端口类型（Bytes&Number&Number→Bytes） | 只证明子串构件本身；不证明父算法的分块边界约定 |
| `data_bytes_pad` | 通用右补零：补 `0x00` 到 SIZE 字节，等长原样返回；超长报错不截断；不含 `10^j` 填充 | 同一测试双语言核对不足补齐、等长原样、空串补齐、超长拒绝、负 size 拒绝与端口类型（Bytes&Number→Bytes） | 只证明零填充本身；不证明 CMAC 的 `10^j` 填充或任何模式的末块规则 |
| `data_bytes_equal` | 通用字节串比较构件；长度相同且逐字节相同为 true，**长度不等返回 false 而不报错**，元素越界或非字节序列报错；无独立密码标准依据 | [`bytes-equal-abort.test.ts`](../../tests/unit/bytes-equal-abort.test.ts) 通过真实 Blockly 块双语言执行相等/不等/长度不等/空串四类对照与越界拒绝，并核对端口类型（Bytes&Bytes→Boolean） | 只证明比较构件本身；不证明调用方端点的认证结论，也不作常时性保证 |
| `data_bytes_increment` | 通用大端加一（SP 800-38A §6.5 的 128 位计数器推进；进位贯穿全串，溢出回绕）；与只动最右 32 位的 `gcm_inc32` 不是同一约定 | 同一测试双语言核对无进位、单字节进位、全串 0xFF 回绕、空输入拒绝与端口类型（Bytes→Bytes） | 只证明大端加一本身；不证明任何计数器模式的分组推进规则或密码强度 |
| `data_block_count` | 通用分组块数 ⌈字节长度/SIZE⌉（SP 800-38B §6.2 的 n、SP 800-38D §7.1 的 m 同一取整口径）；SIZE 须为正整数，空输入得 0 | 同一测试双语言核对整除、不整除向上取整、空输入、size=0 与分数 size 拒绝、端口类型（Bytes&Number→Number） | 只证明取整与拒绝路径；不证明任何具体模式的分块/末块处理 |
| `pq_bytes_to_bits` | FIPS 203 Algorithm 4 [BytesToBits](./fips203-ML-KEM/04-BytesToBits.md)：每个字节按最低有效位优先展开为 8 个 bit | [`pq-bit-encoding.test.ts`](../../tests/unit/pq-bit-encoding.test.ts) 通过真实 Blockly 生成执行 JS/Python，核对 `[1,128,165]` 的位序、空输入及整数值浮点，并拒绝越界/分数/非有限值/布尔和不可迭代输入 | 原语级向量与契约测试；不证明 ML-KEM 完整算法、全部官方测试数据或正式验证 |
| `pq_bits_to_bytes` | FIPS 203 Algorithm 3 [BitsToBytes](./fips203-ML-KEM/03-BitsToBytes.md)：bit 长度须为 8 的倍数且每项属于 `{0,1}`；按每字节最低有效位优先组装 | 同一 [`pq-bit-encoding.test.ts`](../../tests/unit/pq-bit-encoding.test.ts) 通过真实 Blockly 生成执行 JS/Python，核对 `11010001 → 139`、`[1,128,165]` 位串往返、空输入及整数值浮点，并拒绝长度不整字节、非法 bit 值、非有限值/布尔和不可迭代输入；核对 JS `Uint8Array` 与 Python `bytes` 结果 | 原语级向量与契约测试；不证明 ML-KEM 完整算法、全部官方测试数据或正式验证 |
| `data_int_list` | 项目通用数据构造块：单元格扁平存储，`shape` 仅用于表格视图与 `prod(shape) == 单元格数` 自洽校验；秩不进类型系统，生成代码恒为一维整数列表 | [`data-int-list.test.ts`](../../tests/unit/data-int-list.test.ts) 覆盖 1/2/3 秩形状、「3×3×3 只填 26 个值」的反例、非法形状告警、形状上限、序列化往返与双语言生成结果；[`grid-editor.test.ts`](../../tests/unit/grid-editor.test.ts) 覆盖末行越界格不可编辑与非法值回显；[`grid-harness`](../../experiments/ai-helper-2026-11-14/grid-harness/index.html) 在真实 Chromium 中量到 4/27/100/14671 格的弹窗单元格数、定位与 3 秩切片翻页 | 只证明构造、形状校验与弹窗排版；不证明所填数据符合任何标准参数域，也未覆盖深色主题下 CSS 变量取值与 IE/旧内核 |
| `data_bit_length` / `data_byte_length` | 项目通用度量：文本按 UTF-8，字节/数组按字节或元素计，数值按固定 32-bit/4-byte 约定，布尔及其他类型为 0 | 同一 [`generator-contracts.test.ts`](../../tests/unit/generator-contracts.test.ts) 由真实 Blockly 双语言执行 UTF-8 文本、字节序列及 32-bit 数值案例 | 项目接口约定，不是密码标准定义；未列出的对象类型返回 0 |
| `rsa_mgf1` | RFC 8017 附录 B.2.1 MGF1（SHA-256） | [`rsa-ccm-encoding-primitives.test.ts`](../../tests/unit/rsa-ccm-encoding-primitives.test.ts) 对 len=0/1/32/33/48/100 与测试内用 Python `hashlib` 独立重写的 MGF1 比对，双语言各执行 | 只覆盖 SHA-256 与这些长度；不覆盖其它 Hash、OAEP/PSS 组合或密钥长度上限 |
| `rsa_emsa_pkcs1_v15_encode` | RFC 8017 §9.2 EMSA-PKCS1-v1_5（SHA-256） | [`rsa-ccm-encoding-primitives.test.ts`](../../tests/unit/rsa-ccm-encoding-primitives.test.ts) 对 emLen=62/128/256 与独立 Python 重写实现比对，并拒绝过小 emLen | 只覆盖 SHA-256 DigestInfo 与三个 emLen；不含模幂、签名或 PSS |
| `ccm_aad_len_prefix` | SP 800-38C §A.2.2 AAD 长度编码 | [`rsa-ccm-encoding-primitives.test.ts`](../../tests/unit/rsa-ccm-encoding-primitives.test.ts) 双语言核对 0/8/0xFEFF/0xFF00/0x01020304 五个边界与超界拒绝 | 只覆盖该编码函数；不覆盖 CCM 全流程或其它 Tlen/Nlen |
| `drbg_update` | SP 800-90A Rev.1 §10.1.2.2 HMAC_DRBG Update（K、V 状态更新） | [`drbg-update-contract.test.ts`](../../tests/unit/drbg-update-contract.test.ts) 双语言执行一次 Update，并与测试内按标准独立重写的 Python 参考实现比对；含空 provided 分支与 64 字节状态校验 | 只覆盖 SHA-256 实例与单次 Update；不覆盖完整 DRBG 生命周期、熵源或 CAVP 向量集 |
| `drbg_generate` | SP 800-90A Rev.1 §10.1.2 HMAC-SHA-256 教学子集；标准规定请求不超过 Table 2 的 `2^19` bit 并按左端请求位返回；项目 API 以 MSB-first 字节数组承载位串，未请求的末字节低位清零 | [`drbg-block-contract.test.ts`](../../tests/unit/drbg-block-contract.test.ts) 通过真实 Blockly 块双语言执行，覆盖 0-bit 空输出、1/8/9/16-bit 左端截取与项目字节编码、负数/小数/超上限拒绝；并核对 NIST CAVS 14.3 HMAC_DRBG SHA-256、无重播种配置下 COUNT=0 的一次选定返回值；上限依据[标准原文表 2](./sp800-90a-drbg/00-Standard-Source.md#L2123) | 该单条 CAVS 向量不代表完整向量集或算法验证；未覆盖实例化熵要求、状态/重播种计数、additional input 生命周期、预测抗性、SP 800-90B 熵源证据及 SP 800-90C 构造证据；不构成模块认证 |
| `gm_rng` | 借鉴 HMAC_DRBG 结构的确定性 SM3-HMAC 教学示例；固定输入可复现，长度范围是项目定义的 `0..65536` 字节；不声明符合 GM/T 0103/0105 或 SP 800-90A | [`gmdrbg-contract.test.ts`](../../tests/unit/gmdrbg-contract.test.ts) 通过真实 Blockly 双语言执行 Demo 样例，对照独立 Node.js/OpenSSL SM3-HMAC 结果，并检查长度边界与 `Uint8Array` / `bytes` 输出 | 固定样例不是 GM/T、GB/T 或 NIST 官方向量；不证明完整 DRBG 符合性、熵源质量、健康检测、故障响应或认证 |
| `hkdf` | RFC 5869 §2；项目实现 HMAC-SHA-256，`L` 为字节数，范围 `0..255×32 = 8160` | [`kdf-parameter-contract.test.ts`](../../tests/unit/kdf-parameter-contract.test.ts) 通过真实 Blockly 双语言执行 RFC 5869 附录 A.1 向量，核对零长度、255 块上限、整数值浮点输入、负/普通分数/布尔/超界长度双语言拒绝及 JS `Uint8Array` / Python `bytes` 类型；另有 Python-only `fractions.Fraction` 长度拒绝测试 | 仅 HMAC-SHA-256 示例与参数边界；不覆盖完整 RFC 向量、其他 Hash 实例或正式算法验证 |
| `pbkdf2` | RFC 8018 §5.2；当前 SHA-256 与 SM3-HMAC 变体的 `hLen` 均为 32 字节；项目将 `c` 限于 JS 安全整数，`dkLen` 为正整数且不超过 `(2^32−1)×hLen` | [`kdf-parameter-contract.test.ts`](../../tests/unit/kdf-parameter-contract.test.ts) 通过真实 Blockly 双语言执行 RFC 7914 §11 SHA-256 向量（含 33 字节尾块截断），双语言核对整数值浮点及 `c`/`dkLen` 的非正、普通分数、布尔和上界拒绝；另有 Python-only `fractions.Fraction` 对迭代数和 `dkLen` 的拒绝测试，并核对 JS `Uint8Array` / Python `bytes`。SM3-HMAC 另以固定输入对照 OpenSSL 3 结果 | OpenSSL 对照值不是 GM/T 官方测试向量；未执行 137 GB 上限输出、完整 ACVP/CAVP 会话或口令存储策略。SP 800-132 建议迭代次数至少 1,000 不应误写为算法输入的规范性最小值 |
| `sm2_kdf` | GB/T 32918.4 §5.4.3 SM3-KDF | [`sm2-kdf-contract.test.ts`](../../tests/unit/sm2-kdf-contract.test.ts) 对 klen=128/256/264/512 与测试内用 Python `hashlib` 的 SM3（OpenSSL 提供）独立重写的 KDF 比对；另核对非整字节截断掩码与 klen 边界拒绝，双语言各执行 | 只覆盖该 KDF 函数与这些 klen；不覆盖 SM2 加解密全流程、共享秘密来源或曲线参数 |
| `ecdsa_k_rfc6979` | RFC 6979 §3.2 确定性 k（P-256 + SHA-256） | [`ecdsa-k-rfc6979-contract.test.ts`](../../tests/unit/ecdsa-k-rfc6979-contract.test.ts) 双语言执行 A.2.5 的 message="sample" 向量（k = `a6e3c57d…`），消息哈希由 Node `crypto` 独立计算；并拒绝非 32 字节哈希 | 只覆盖 P-256/SHA-256 与该向量；不覆盖其它曲线、其它哈希或 r/s 生成与验证 |
| `ecdsa_sign` / `ecdsa_verify` | FIPS 186-5 §6.4；项目固定 P-256/SHA-256，以 RFC 6979 方法确定性派生 `k`；私钥标量限定 `[1,n−1]`；验签对编码长度、`r/s` 范围及公钥曲线点作拒绝检查 | [`ecdsa-input-contract.test.ts`](../../tests/unit/ecdsa-input-contract.test.ts) 通过真实 Blockly 双语言执行非法私钥、签名长度/标量及公钥点负例；[`public-key-bytes-output-contract.test.ts`](../../tests/unit/public-key-bytes-output-contract.test.ts) 执行 Demo Procedure 并核对签名输出容器；`procedures/ECDSA.json` Demo 门禁另核对 RFC 6979 A.2.5 向量 | 确定性签名遇到最终零 `r/s` 时按 FIPS §6.4.1 失败；RFC 6979 候选重试针对无效 `k` 或 `r=0`，不应用来概括 `s=0` 处理。有限向量/边界测试，不是完整 FIPS 186-5/CAVP 验证；不提供常数时间、密钥管理、证书/身份绑定或认证结论 |
| `x25519` | RFC 7748 §5：32 字节标量与 `u` 坐标，按规范 clamp/屏蔽最高位并在素域计算；低阶点结果可为全零 | [`x25519-contract.test.ts`](../../tests/unit/x25519-contract.test.ts) 真实 Blockly 双语言执行 RFC §5.2 V1，核对 `u=0/1` 低阶输入全零、31 字节/非字节值拒绝及 JavaScript `Uint8Array` / Python `bytes` 输出 | 仅覆盖列明向量与边界，不是完整 RFC 测试集或第三方验证；当前实现有依赖私钥位的分支及高层整数运算，不提供常数时间保证；本块不实现协议层全零共享密钥检查或密钥派生 |
| `seed_bytes` / `seed_hex` / `cipher_key_from_seed` | 教学/运行时接口：暴露注入种子及其 Hex；`seed_bytes` 直通运行时 `data`（调用环境须提供对应语言的 bytes 容器）；`cipher_key_from_seed` 取前 16 字节拆成 4 个大端无符号 word，不是 KDF | 同一 [`generator-contracts.test.ts`](../../tests/unit/generator-contracts.test.ts) 通过真实 Blockly 双语言输出并核对 `seed_bytes` 的 JS `Uint8Array` / Python `bytes`、Hex、word 结果和不足 16 字节拒绝 | 不证明熵源质量、种子生命周期或密码学安全密钥派生；不属于独立标准算法 |
| `base64_encode` / `base64_decode` | RFC 4648 §4 Base64；编码器输出标准字母表、必需填充与零 pad bits。解码拒绝非字母表字符/空白及缺失或错误填充；RFC 4648 §3.5 允许解码器选择是否拒绝非零 pad bits，本实现不额外拒绝 | [`generator-contracts.test.ts`](../../tests/unit/generator-contracts.test.ts) 以 RFC 4648 §10 七组向量（空串、`f` 到 `foobar`）通过真实 Blockly 生成并执行 JS/Python 编码与解码；另覆盖非法字母、空白及填充拒绝，并锁定 `Zh==` 宽松策略及解码结果为 JS `Uint8Array` / Python `bytes` | 仅覆盖 RFC 示例向量与列明的解析边界；不等于完整互操作测试集或第三方验证 |
| `nt_mod` | 通用正模数取余；两个操作数都是 JS 安全整数，`n > 0`，结果位于 `[0,n)` | [`generator-contracts.test.ts`](../../tests/unit/generator-contracts.test.ts) 真实 Blockly 双语言执行，覆盖负被除数、接近安全整数上限的精确结果，并拒绝超安全整数、小数及非正模数 | 不支持任意精度输入；不证明依赖该操作的父算法符合性 |
| `nt_div_rem` | 向下取整的 `divmod(a,d)`，两种生成语言均返回 `[quotient,remainder]` 列表，Blockly 输出类型为 `IntList`；操作数为安全整数且 `d ≠ 0`；通用整数构件，无独立密码标准依据| [`generator-contracts.test.ts`](../../tests/unit/generator-contracts.test.ts) 从真实 Blockly 执行双语言，检查原生返回容器、正/正、负/正、正/负及负/负四种符号组合、接近安全整数边界的商余数，并拒绝越界、小数和除零 | 仅证明该数值契约；不代表密码标准原语 |
| `bn_add` / `bn_sub` / `bn_mul` / `bn_div` | 低位在前的无符号 32-bit limb 列表；每 limb 在 `0..2^32−1`，空列表表示零，结果零规范化为 `[0]`；通用大整数构件，无独立密码标准依据| 同一测试真实 Blockly 双语言执行四种运算，覆盖进位/借位、跨 limb 的多 limb 乘法进位；除法覆盖双 limb 除数、产生非零余数的输入及被除数小于除数的输入，测试核对商、不直接断言余数；另测空列表零、Python tuple/非列表/非法 limb 拒绝、无符号下溢，以及空列表和 `[0]` 除数拒绝 | 非任意精度密码模块接口；不证明 RSA 或其他父算法符合性 |
| `miller_rabin` | FIPS 186-5 参照的素性测试基元（确定性固定基底 2…37 的前 rounds 个）；不是该标准的完整素性判定流程 | [`miller-rabin-block-contract.test.ts`](../../tests/unit/miller-rabin-block-contract.test.ts) 双语核对 2^61−1、2^127−1、7919 为素数，2047/561/1105/2^93−1 为合数，3215031751 在 rounds=4 与 rounds=5 下翻转；并拒绝 rounds 越界与越界 limb | 固定基底非概率版；不证明 FIPS 186-5 的试除与按位长定轮数流程，也不构成密码学安全素性判定 |
| `pq_byte_encode` | FIPS 203 Algorithm 5；将 256 个系数按 `d` 位、小端 bit 顺序打包为 `32d` 字节 | [`pq-bit-encoding.test.ts`](../../tests/unit/pq-bit-encoding.test.ts) 以真实 Blockly 执行 JS/Python，对所有开放的 `d` 值与逐位参考结果比较、核对固定前缀及往返；检查最高合法系数、`d=12` 的 `3329` 拒绝、错误长度/容器/系数拒绝，以及整数值浮点的跨语言一致性 | 积木仅开放项目使用的 `d∈{1,4,5,10,11,12}`，未开放抽象算法的全部 `1..12`；不代表完整 ML-KEM 向量或认证 |
| `pq_byte_decode` | FIPS 203 Algorithm 6；按 `d` 位解包 256 个系数，`d=12` 时对 `q=3329` 取模 | 同一测试核对所有开放 `d` 值的双语言结果、原生返回容器、往返、12-bit 全 1 输入归约为 `4095 mod 3329 = 766`，并拒绝错误长度和容器 | 积木仅开放项目使用的 `d∈{1,4,5,10,11,12}`，未开放抽象算法的全部 `1..12`；不代表完整 ML-KEM 向量或认证 |
| `pq_poly_sub` | q=3329/8380417 下两个 256 项安全整数系数列表的逐项模减；先分别约简系数再相减；FIPS 203/204 多项式环运算（逐项模减）| [`generator-contracts.test.ts`](../../tests/unit/generator-contracts.test.ts) 通过真实 Blockly JS/Python 执行，覆盖安全整数上界附近的精确模结果、整数值浮点归一、布尔/分数/超界值拒绝及既有长度/普通输入回归 | 算术契约/性质回归，不是独立官方测试向量；不证明多项式环乘法或父算法完整符合性 |
| `pq_poly_add` | q=3329/8380417 下两个 256 项安全整数系数列表的逐项模加；先分别约简系数再相加；FIPS 203/204 多项式环运算（逐项模加）| [`generator-contracts.test.ts`](../../tests/unit/generator-contracts.test.ts) 通过真实 Blockly JS/Python 执行，覆盖安全整数上界附近的精确模结果、整数值浮点归一、布尔/分数/超界值拒绝及既有负系数/长度回归 | 算术契约/性质回归，不是独立官方测试向量；不证明多项式环乘法或父算法完整符合性 |
| `pq_poly_mul` | 通用安全整数系数卷积；可选逐系数模约简，不对 `X^256+1` 取商；不是 ML-KEM/ML-DSA 的 `R_q = Z_q[X]/(X^256+1)` 乘法 | [`generator-contracts.test.ts`](../../tests/unit/generator-contracts.test.ts) 真实 Blockly 双语言执行核对线性卷积、q=3329 负系数归一和大安全整数模乘、无模数输出上界/溢出拒绝、整数值浮点归一、分数/布尔/越界拒绝、空零多项式，以及 `X^255×X` 不作环约简 | 通用 `Z[X]` / `Z_q[X]` 教学算术，不列入 ML-KEM/ML-DSA 覆盖，不作为 FIPS 203/204 符合性证据 |
| `pq_ntt` | q=3329 的 ML-KEM NTT、q=8380417 的 ML-DSA NTT；q=12289 为项目教学分支；输入安全整数系数在入口先归一到 `[0,q)` | 同一测试以真实 Blockly 双语言执行 q=3329 脉冲输入固定输出，覆盖三种 q 的 256 项 NTT/INTT 往返性质；新增 `MAX_SAFE_INTEGER` 输入与其规范剩余代表的等价性，以及布尔、分数、超安全整数拒绝，并拒绝不支持的次数/长度；`ML-DSA-NTT` Procedure Demo 另做往返与乘法性质检查 | 脉冲/往返/Procedure 性质不是官方完整测试向量集；q=12289 非标准算法；不表示 FIPS 203/204 全算法符合或认证 |
| `pq_intt` | q=3329 的 ML-KEM INTT、q=8380417 的 ML-DSA INTT；q=12289 为项目教学分支；输入安全整数系数在入口先归一到 `[0,q)` | 同一测试通过双语言 256 项往返性质，新增 `MAX_SAFE_INTEGER` 输入与其规范剩余代表的等价性，以及布尔、分数、超安全整数拒绝；并拒绝不支持次数/长度；`ML-DSA-NTT` Procedure Demo 检查生成后的往返性质 | 未覆盖完整官方向量集；q=12289 非标准算法；不表示 FIPS 203/204 全算法符合或认证 |
| `pq_ntt_mul` | NTT 域逐项乘法（q=8380417）与 ML-KEM half-NTT 基乘（q=3329）；256 安全整数系数输入，入口按 q 归一；FIPS 203/204 NTT 域逐项乘法| Blockly 双语言测试核对 q=8380417 全 1×全 2 固定结果、q=3329/8380417 安全整数代表与规范剩余类等价、整数值浮点输入、布尔/分数/超安全整数拒绝及两种 q 下长度约束；ML-DSA-NTT/ML-KEM Encaps Demo 另触发对应 Procedure 路径 | 这些固定输入/边界断言与 Demo 结果不是完整官方测试向量集；未据此证明两个父算法完整符合性或认证 |
| `pq_mat_vec_mul` | 标量模矩阵向量教学辅助：扁平行优先 k×k 标量矩阵与 k 维标量向量；不是 FIPS 203/204 在多项式环 R_q 上的矩阵向量原语 | [`generator-contracts.test.ts`](../../tests/unit/generator-contracts.test.ts) 真实 Blockly 双语言测试核对 2×2 示例、负数模归一化、整数值浮点数归一、布尔/分数/超安全整数拒绝及错误矩阵尺寸；`ML-KEM-Atomic.json` 的两种生成语言也从工作区变量断言块输出 `[5,11]` | 非标准原语，不纳入 ML-KEM/ML-DSA 符合性证据；仅为通用算术教学构件 |
| `pq_ntt_butterfly` | 通用单步 CT/GS 蝶形，返回 `[out0,out1]`；只接受规范整数剩余，支持 q=3329/8380417/12289 | 同一测试真实 Blockly 双语言执行两种公式及三个 q 的固定结果，并拒绝非规范操作数；q=12289 仅为教学分支 | 不证明完整 NTT/INTT、NTT 域乘法、FIPS 203 Algorithm 9/10、FIPS 204 Algorithm 41/42 或官方完整测试集 |
| `bit_operation` / `bit_expr_infix` | 通用位运算与中缀表达式构件；不具备独立密码算法标准身份 | 同一测试从真实 Blockly 工作区生成并执行 JS/Python；`bit_operation` 覆盖 AND/OR/XOR、左右移位和左右循环移位，以及分数、非有限数、安全整数边界和 32-bit 移位计数；`bit_expr_infix` 覆盖 XOR/AND/OR、相等为真/假、输出类型变化及分数/非有限数输入；`=` 的 U64 输入口另由 [`bitwise-u64-compare.test.ts`](../../tests/unit/bitwise-u64-compare.test.ts) 双语言执行核对 U64 与 Number 字面量（含 >2^53 与 2^64−1）、U64 与 U64、接 `controls_if` 的端到端、序列化往返，以及 XOR/AND/OR、`bit_operation`、`bit_not32` 接 U64 的连接拒绝 | 只证明列明的通用数值契约与 `=` 分支的 64 位无符号比较口径；U64 输入口只开在布尔结果分支，Number 侧按 32 位无符号零扩展，经无类型变量槽传入 U64 不做静态判定；不证明算法级使用正确性或密码算法符合性 |
| `bit_not32` | 按 JavaScript 32-bit 规则执行按位取反，并返回无符号 32-bit 数值；通用位运算构件，无独立密码标准依据| 同一测试真实 Blockly 双语言执行，覆盖 `-1 → 0`、`1.5 → 0xFFFFFFFE` 及非有限输入按 0 转换后的结果 | 有限固定输入回归；不证明算法级使用正确性或密码算法符合性 |
| `bit_rotate_left` | 将输入按字段 `bit` 在 0–31 位范围内循环左移并写入输出变量；通用位运算构件，无独立密码标准依据| 同一测试真实 Blockly 双语言执行 `305419896.9` 按 32-bit 规则转换为 `0x12345678` 后左移 8 位的固定结果、0/31 位边界和非有限输入 | 有限固定输入回归；不证明算法级使用正确性或密码算法符合性 |
| `bit_rotate_right` | 将输入按字段 `bit` 在 0–31 位范围内循环右移并写入输出变量；通用位运算构件，无独立密码标准依据| 同一测试真实 Blockly 双语言执行 `305419896.9` 按 32-bit 规则转换为 `0x12345678` 后右移 8 位的固定结果及 0/31 位边界 | 有限固定输入回归；不证明算法级使用正确性或密码算法符合性 |
| `u64_number` / `i64_number` / `u64_operation` / `i64_operation` / `u64_not` / `i64_not` | 64 位整数值构件：无符号值落在 `[0,2^64)`、有符号值按二补数回读；算术与位运算按 64 位回绕，移位计数按 64 取模，有符号右移是算术右移、除法向零截断；字面量按十进制或 `0x` 十六进制原文进块；通用整数构件，无独立密码标准依据 | [`int64-value-blocks.test.ts`](../../tests/unit/int64-value-blocks.test.ts) 从真实 Blockly 工作区生成并执行 JS/Python：`0x123456789abc >> 32 = 4660`（32 位族会算成 32 位移位）、`0xFFFFFFFFFFFFFFFF + 1 = 0`、`~0 = 2^64−1`、`int64_t -8 >> 1 = -4`、`-7 / 2 = -3`、`-7 % 2 = -1`、`INT64_MAX + 1 = -2^63`，并与 gcc 16.2.1 对同一组表达式的输出逐值相同 | 只证明列出的数值契约与 64 位回绕口径；不证明算法级使用正确性、越界移位（C 里是 UB，这里按 64 取模建模）或密码算法符合性 |
| `u64_compare` / `i64_compare` | 64 位比较：无符号按 `[0,2^64)` 序、有符号按二补数数值序；通用整数构件，无独立密码标准依据 | 同一测试生成双语言代码执行，核对 `0xFFFFFFFFFFFFFFFF < 1` 为假而无符号序、`-1 < 1` 为真 | 只证明两个序的方向；不证明父算法中的分支语义 |
| `u64_from_u32` / `u32_from_u64` / `i64_from_i32` / `i32_from_i64` / `u64_from_i64` / `i64_from_u64` | 显式宽度转换：零扩展、符号扩展、低 32 位截断与位型重解释；32 位与 64 位之间没有隐式通道；通用整数构件，无独立密码标准依据 | 同一测试核对 `(uint64_t)(uint32_t)2^64−1 = 4294967295`、`(uint64_t)0x100000001 = 1`、`(int32_t)2^64−1 = -1`、`(uint64_t)-1 = 2^64−1`、`(int64_t)2^64−1 = -1`，以及把 Number 直接接进 64 位槽位时连接检查返回拒绝 | 只证明列出的转换方向与连接检查；不证明其它宽度组合或父子算法链 |
| `u64_load` / `u64_store` | 64 位字节序列的加载/存储：把 `bytes[offset..offset+7]` 按字节序组成 64 位无符号整数，或把 64 位值按字节序拆成 8 字节原位写回；`offset` 为 `Number` 表达式、`bytes` 为 `IntList`、`VALUE` 为 `U64`；读/写超出列表长度不建模；通用整数与字节构件，无独立密码标准依据 | [`int64-io-blocks.test.ts`](../../tests/unit/int64-io-blocks.test.ts) 从真实 Blockly 工作区生成并执行 JS/Python：BE/LE 各一例、`offset ≠ 0`、值 `0` 与 `2^64−1`、与 `u64_from_u32` / `i64_from_u64` 组合、序列化往返后字段与连接仍成立，并核对 `Number` 接不进 `VALUE`、`U64` 接不进 `OFFSET` | 只证明列出的字节布局与连接检查；不证明越界、非字节元素或父算法中的字节序用法 |
| `u16_load` / `u16_store` | 16 位字节序加载/存储：把 `bytes[offset..offset+1]` 按字节序组成 16 位无符号整数，或把 16 位值按字节序拆成 2 字节原位写回；`offset` 与 `VALUE` 都是 `Number`、`bytes` 为 `IntList`；读/写超出列表长度不建模；通用整数与字节构件，无独立密码标准依据 | [`int16-io-blocks.test.ts`](../../tests/unit/int16-io-blocks.test.ts) 与 [`ai-helper-reverse-c-byte16.test.ts`](../../tests/unit/ai-helper-reverse-c-byte16.test.ts)：真实 Blockly 工作区生成并执行 JS/Python，BE/LE 各一例、`offset ≠ 0`、值 `0` / `2^16−1` / `−1`、写回后再读、JSON 往返；C 路把 2 次循环与 2 条摊平赋值（含 `p[off + k]`）认成这两块并核 gcc 读数 | 只证明列出的字节布局与连接检查；不证明越界、非字节元素、8 位加载或父算法中的字节序用法 |
| `u32_load` / `u32_store` | 32 位字节序加载/存储：把 `bytes[offset..offset+3]` 按字节序组成 32 位无符号整数，或把 32 位值按字节序拆成 4 字节原位写回；`offset` 与 `VALUE` 都是 `Number`、`bytes` 为 `IntList`；读/写超出列表长度不建模；通用整数与字节构件，无独立密码标准依据 | [`int32-io-blocks.test.ts`](../../tests/unit/int32-io-blocks.test.ts) 与 [`ai-helper-reverse-c-byte32.test.ts`](../../tests/unit/ai-helper-reverse-c-byte32.test.ts)：真实 Blockly 工作区生成并执行 JS/Python，BE/LE 各一例、`offset ≠ 0`、值 `0` 与 `2^32−1`、写回后再读、JSON 往返；C 路把 4 次循环与 4 条摊平赋值（含 `p[off + k]`）认成这两块并核 gcc 读数 | 只证明列出的字节布局与连接检查；不证明越界、非字节元素、8 位加载或父算法中的字节序用法 |
| `bit_rotate_left_op` / `bit_rotate_right_op` | 32-bit 左/右循环移位后组合 XOR、AND、OR 或 ADD；通用位运算构件，无独立密码标准依据| 同一测试通过真实 Blockly 双语言执行，对两个方向逐一核对四个组合选项，并覆盖 0/31 位移边界 | 仅证明列出的 32-bit 操作契约，不构成完整密码算法向量或认证 |
| `hex_to_bytes` | 严格偶数长度 Hex 字符串转字节；接受大小写十六进制字母；通用编码构件，无独立密码标准依据| [`generator-contracts.test.ts`](../../tests/unit/generator-contracts.test.ts) 真实 Blockly 双语言核对混合大小写、空字符串、JS `Uint8Array` / Python `bytes` 输出，并拒绝奇数长度、前缀、空白和非 Hex 字符 | 通用编码构件；不证明父算法的字节布局、协议编码或标准符合性 |
| `bytes_to_hex` | 字节序列转小写 Hex 字符串；通用编码构件，无独立密码标准依据| 同一测试真实 Blockly 双语言核对空输入 `→ ""` 与 `[00, 0a, ff] → "000aff"` | 固定样例覆盖空值和代表性字节；不声称覆盖所有序列或容器类型 |
| `endian_swap` | 返回输入元素顺序反转的副本；通用编码构件，无独立密码标准依据| 同一测试真实 Blockly 双语言核对 `[1,2,3,4] → [4,3,2,1]`，并检查 JavaScript 输入未被修改 | 单一示例；不证明协议端序或父算法编码正确 |
| `crypto_return` | Procedure 中的通用返回语句，不是密码算法 | [`procedure-generator.test.ts`](../../tests/unit/procedure-generator.test.ts) 将真实 Blockly 返回块接入过程体，执行 JS/Python 并核对返回值 | 不证明其调用的密码算法或模板正确性 |
| `primitive_def` | 后端随机性测评入口：固定生成 `def primitive(n_bytes, seed)` 并返回 bytes；无独立密码算法标准身份 | 同一 [`procedure-generator.test.ts`](../../tests/unit/procedure-generator.test.ts) 创建真实 `primitive_def` 块，核对双语言函数名/参数/返回容器契约，并执行 JavaScript 默认返回 | 只证明生成入口契约，不证明被测算法正确性、随机性或标准符合性 |
| `mldsa_sign` / `mldsa_verify` | FIPS 204 ML-DSA-44 高层签名/验签；其余 ML-DSA 参数集未列为项目实现 | `docs/standards/fips204-ML-DSA/vectors/ACVP-ML-DSA-internalProjection.json` 内的 ML-DSA-44 确定性用例（hashAlg=none、空 context）tgId=1 的 tcId 5、8（共 2 例）随仓库登记，`demos/tests.json` 对 JS/Python 执行并逐字节比对官方 signature；仓库内没有 OpenSSL 或第三方交叉验签脚本 | 非 ACVP 完整会话或完整向量覆盖，未覆盖拒绝路径。2026-10-02 NIST ACVP ML-DSA Internet-Draft 指出用例数依注册能力组合变化；sigGen AFT 至少 15 项/组合，内部确定性接口还需拒绝路径及多次拒绝测试。该 Internet-Draft 是工作草案，不是 FIPS 204 正文或认证结果 |
| `ecc_load_curve_params` / `ecc_load_point` / `ecc_add` / `ecc_point_double` / `ecc_multiply` | FIPS 186-5 §6 所用素域短 Weierstrass 点群运算原语；参数块只接收 `a,b,p`；O 编码为 `{infinity:true}`，标量限定为非负整数 | [`ecc-point-operations.test.ts`](../../tests/unit/ecc-point-operations.test.ts) 的 13 项真实 Blockly 双语言执行测试核对曲线非奇异性和点范围/曲线方程检查、异点相加、倍点、O 单位元、逆点、`y=0`、标量 `0/1/2/3/19`、负/分数/布尔标量拒绝、继承无穷远标记和坐标拒绝、Python `dict` 子类拒绝、非布尔标记及不存在的模逆拒绝 | 这些是性质/边界回归而非 FIPS 官方向量；调用方须提供素数 `p`，运行时不测试 `p` 的素数性，也未验证 `G,n`、点阶或子群成员资格、完整官方测试集、常数时间或正式算法/模块验证 |
| `ctrl_iterate` / `lgc_operation` / `lgc_compound` / `lgc_not` | 通用控制流与 32-bit 逻辑构件，不具备独立密码算法标准身份 | [`control-logic-block-contract.test.ts`](../../tests/unit/control-logic-block-contract.test.ts) 通过真实 Blockly 工作区执行双语言代码，核对 1/5 次迭代、XOR/OR/AND、9 种复合运算及 32-bit NOT | 测试证明列出的构件契约，不证明任一完整密码算法或标准认证 |
| `bit_byte_substitute` | 通用单字节查表替换；索引为 `0..255`，选中输出须为整数值字节 | [`sbox-block-contract.test.ts`](../../tests/unit/sbox-block-contract.test.ts) 通过真实 Blockly 双语言执行，覆盖 AES `00→63`、`FF→16`、整数值浮点输入/输出、布尔/分数/越界拒绝、短表和选中非字节输出拒绝 | 仅检查实际选中的输出表项；不是完整父算法测试 |
| `sbox` / `sbox_variables_get` / `sbox_variables_set` | S-box 数据表生成及工作区变量读写；具体算法语义由所用表和父算法决定；参数化查表构件，无独立标准算法身份| [`sbox-block-contract.test.ts`](../../tests/unit/sbox-block-contract.test.ts) 通过真实 Blockly 的 setter/getter/table/substitution 链路逐项核验 AES、SM4 预置表，并保留 AES 一维/二维固定结果 `00112233→638293C3`；另由 `zuc-primitives.test.ts` 核验 ZUC S0/S1 预置表 | 只证明内置表来源及所列块契约；自定义表不因此成为标准参数，且不代表完整父算法符合性 |
| `sbox_sub` | 通用 32-bit 替换；输入为 `0..2^32−1` 整数值，按大端字节顺序处理；展平表至少含 256 项，前 256 项为 `0..255` 整数值 | 同一 [`sbox-block-contract.test.ts`](../../tests/unit/sbox-block-contract.test.ts) 真实 Blockly 双语言对 AES、SM4 表逐项比对标准原文，并对 256 个重复字节输入逐一核对替换输出；另覆盖整数值浮点、非法输入、短表和布尔/分数/越界表项拒绝 | 不证明完整 AES/SM4 父算法符合性或正式算法/模块验证；ZUC 专用块单测不等同于此块调用 ZUC 预置表 |
| `zuc_s0` / `zuc_s1` | GB/T 33133.1-2016 §5.4 与附录 A.1/A.2；分别按 8-bit 输入查完整 S0/S1 表。测试预期读取原文提取层[表 A.1/A.2](./gbt33133-ZUC/00-Standard-Source.md#L1325-L1408)，并已目视核对标准 PDF 物理第 10–11 页（印刷页 6–7） | [`zuc-primitives.test.ts`](../../tests/unit/zuc-primitives.test.ts) 通过真实 Blockly 生成并执行 JS/Python，对 S0、S1 各自 0–255 的全部 256 个输入逐项比对原文，并确认 `SBOX_PRESETS` 对应数组与来源一致；另拒绝负数、256、分数、NaN、Infinity | 逐项测试证明表查找映射，不覆盖完整密钥流/EEA3/EIA3 端点的全部官方测试集、运行环境或正式算法验证 |
| `zuc_l1` / `zuc_l2` | GB/T 33133.1-2016 §5.4 的 32-bit 循环移位 XOR 线性变换 | 同一 [`zuc-primitives.test.ts`](../../tests/unit/zuc-primitives.test.ts) 双语言核验 L1(1)、L1(0x80000001)、L2(1)、L2(0x80000001) 固定结果，拒绝负数、超 32-bit、分数、NaN、Infinity，并检查输入单次求值 | 只覆盖有限固定输入，不是穷举证明、完整 ZUC 算法向量或正式验证 |
| `zuc_f` | GB/T 33133.1-2016 §5.4 非线性函数；本 Blockly 原子块只返回字 `W`，不持久化下一轮 `R1/R2` | 同一 [`zuc-primitives.test.ts`](../../tests/unit/zuc-primitives.test.ts) 双语言核验 `W=(X0⊕R1)+R2 mod 2^32` 的固定算术案例，并拒绝五个输入中的非法字值；ZUC 完整密钥流另以附录 C 的 C1/C2/C3 向量在同文件测试 | 单一 F 用例不覆盖 S/L 组合和状态更新全流程；不替代完整密钥流、EEA3/EIA3 测试或正式验证 |
| `nt_field_add` / `nt_mod_inverse` | 通用模运算构件；输入限安全整数；域的素数条件由调用方保证 | [`number-theory-block-contract.test.ts`](../../tests/unit/number-theory-block-contract.test.ts) 通过真实 Blockly 双语言执行，覆盖负剩余加/减/乘、接近安全整数上限的精确乘法、`±3 mod 11` 模逆及接续普通数值运算、整数值浮点、非互素/非正模数、小数、布尔和超安全整数拒绝 | 不检查模数素性；模逆输入不支持任意精度；不代表完整 RSA、有限域算法或标准符合性 |
| `keccak_f` | FIPS 202 §3.3；项目支持 `KECCAK-f[200/400/800/1600]`（18/20/22/24 轮），状态均为 25 个 `w` 位 lane；SHA-3/SHAKE 构造仍固定使用 `[1600,24]` | [`keccak-block-contract.test.ts`](../../tests/unit/keccak-block-contract.test.ts) 从真实 Blockly 块生成并运行 JavaScript/Python；四种宽度均比对 XKCP 全零状态向量，并拒绝错误 lane 数/越界 lane | 任意 `KECCAK-p[b,nr]`、25/50/100 位宽度、完整官方测试集或模块/产品正式验证 |
| `keccak_state_init` | FIPS 202 §4 海绵构造的初始 `b` 位零状态；项目默认状态为 25 个 64-bit lane | 同一 [`keccak-block-contract.test.ts`](../../tests/unit/keccak-block-contract.test.ts) 通过真实 Blockly 块执行 JavaScript/Python，断言恰好 25 个零 lane | 仅验证初始状态表示，不覆盖完整 Sponge 构造的全部输入长度或正式算法验证 |
| `hash_sha256_pad` / `hash_sha256_pad_text` / `hash_sha256_pad_hex` | FIPS 180-4 §5.1；显式字节、严格 UTF-8 文本和严格 Hex 入口；raw 块兼容接受严格 UTF-8 文本 | [`sha256-padding-contract.test.ts`](../../tests/unit/sha256-padding-contract.test.ts) 从实际 Blockly 块执行双语言代码，覆盖 0/1/55/56/63/64/119/120 字节边界、`abc` 填充块、文本代理项及非文本类型拒绝、非法 Hex 和非法字节拒绝 | 完整 NIST 测试向量集、所有消息长度区间和正式算法验证 |
| `hash_sm3_pad` / `hash_sm3_pad_text` / `hash_sm3_pad_hex` | GB/T 32905-2016 §5.2；显式字节、严格 UTF-8 文本和严格 Hex 入口；raw 块兼容接受严格 UTF-8 文本，长度字段是 64-bit 大端 | [`sha256-padding-contract.test.ts`](../../tests/unit/sha256-padding-contract.test.ts) 从实际 Blockly 块执行 JavaScript/Python，覆盖 `abc` 填充、`2^32` bit 长度字段、跨 workspace helper 注册、孤立代理项拒绝、严格 Hex 和非法字节拒绝 | 完整 SM3 官方测试向量、所有消息长度、流式接口或正式算法验证；UTF-8/Hex 契约不是标准新增要求 |
| `hash_sha3_pad_text` / `hash_sha3_pad_hex` / `sponge_pad` | FIPS 202 §5.1 `pad10*1`；SHA-3/SHAKE suffix 由算法路径决定；项目文本、Hex 与字节输入均有显式契约 | 同一 [`sha256-padding-contract.test.ts`](../../tests/unit/sha256-padding-contract.test.ts) 从真实 Blockly 块执行双语言代码，核对 SHA-3 文本/Hex 输出、严格输入拒绝，以及五种受支持 rate 与两种 suffix 组合在 `rate−1`、`rate`、`rate+1` 字节边界上的通用填充行为；这些组合回归不表示所有组合都是标准 SHA-3/SHAKE 参数集 | FIPS 202 完整官方向量集、任意位长/非字节对齐输入、一般消息长度及正式算法验证；项目输入校验不是新增标准要求 |
| `hash_state_to_bytes` | FIPS 180-4 §6 步骤 5–6：状态字按大端串成摘要字节；字宽 32/64 bit，字数由输入列表决定（SHA-1 为 5 个 32-bit 字，SHA-224/256 为 8 个 32-bit 字，SHA-384/512 为 8 个 64-bit 字） | [`digest-blocks-contract.test.ts`](../../tests/unit/digest-blocks-contract.test.ts) 从真实 Blockly 块执行 JS/Python，核对 32/64 位大端拼接、空状态与越界字拒绝；[`sha1-block-contract.test.ts`](../../tests/unit/sha1-block-contract.test.ts) 另核验 SHA-1 的 5 字状态 | 只证明拼接与范围校验；不证明上层哈希、IV 选择、其它运行环境或正式算法验证 |
| `hash_truncate` | FIPS 180-4 §7：取摘要左起 t bit（t = 224/256/384/512，按字节对齐）；输入短于 t bit 时拒绝 | 同一 [`digest-blocks-contract.test.ts`](../../tests/unit/digest-blocks-contract.test.ts) 以 SHA-512/224 的变体 IV 走 `pad → schedule → compress_w → state_to_bytes → truncate`，与一次性摘要逐字一致（CAVP SHA512_224 ShortMsg 单分组用例），并核验空输入拒绝与 256-bit 截断 | 只覆盖单分组与所列变体；不覆盖多分组、任意 t 或正式算法验证 |
| `hash_sha1_schedule` | FIPS 180-4 §6.1.2 步骤 1：512-bit 分组的 16 个大端 32-bit 字与 `ROTL^1(W[t-3]⊕W[t-8]⊕W[t-14]⊕W[t-16])` 递推，输出 W[0..79] | [`sha1-block-contract.test.ts`](../../tests/unit/sha1-block-contract.test.ts) 用真实 Blockly 块连接 `Schedule → CompressW → StateToBytes`，对 CAVP SHA1 ShortMsg + LongMsg 的单分组用例与一次性摘要逐字比对，并拒绝 63 字节分组 | 只覆盖单分组；不覆盖多分组、位级消息或正式算法验证；SHA-1 不用于安全用途 |
| `hash_sha1_compress_w` | FIPS 180-4 §6.1.2 步骤 2–4：5 个 32-bit 状态字、80 轮与 f/K 分段，输入为已展开的 80 字调度 | 同一 [`sha1-block-contract.test.ts`](../../tests/unit/sha1-block-contract.test.ts) 的拆分路径 JS/Python 均得到 SHA-1 的 5 个状态字，并拒绝 4 字状态与空调度 | 只覆盖单分组与固定调度；不覆盖任意中间状态、多分组或正式算法验证 |
| `hash_sha1_hash` | FIPS 180-4 §5.1.1、§5.3.1、§6.1.3：填充、IV 与一次性 20 字节摘要 | 同一 [`sha1-block-contract.test.ts`](../../tests/unit/sha1-block-contract.test.ts) 跑 CAVP SHA1ShortMsg + SHA1LongMsg 全量用例，双语言逐条比对，并拒绝非文本/字节与越界字节 | 不覆盖 Monte Carlo 与位导向官方文件、其它运行环境或 CAVP/产品认证；SHA-1 不用于安全用途 |
| `hash_sha256_compress` | FIPS 180-4 §6.2.2；Blockly 插槽 `W` 为兼容旧工作区保留，实际接收一个原始 64-byte 消息分组并在内部扩展调度 | [`sha256-block-contract.test.ts`](../../tests/unit/sha256-block-contract.test.ts) 通过真实 Blockly 块执行 JS/Python，核对 SHA-256("abc") 单块结果、状态/字节范围、非法值、稀疏数组、整数值浮点输入与无符号输出 | 完整官方测试向量集、长消息端点、其它实现/运行环境及 CAVP/产品认证 |
| `hash_sha256_schedule` | FIPS 180-4 §6.2.2 步骤 1（Prepare the message schedule Wt）：512-bit 分组的 16 个大端 32-bit 字与 σ0/σ1 递推 | [`sha256-block-contract.test.ts`](../../tests/unit/sha256-block-contract.test.ts) 用真实 Blockly 块连接 `Schedule → CompressW`，与整块压缩路径逐字比对 SHA-256("abc") 单块结果，JS/Python 均一致 | 只覆盖单分组；不覆盖多分组、位级消息、其它实现或正式算法验证 |
| `hash_sha256_compress_w` | FIPS 180-4 §6.2.2 步骤 2–4（初始化 a..h、64 轮、加回 H(i)）；输入为已展开的 64 字调度 | 同一测试的 `Schedule → CompressW` 路径，JS/Python 都得到 SHA-256("abc") 的 8 个摘要字 | 只覆盖单分组与固定调度；不覆盖任意中间状态、多分组或正式算法验证 |
| `hash_sha224_hash` | FIPS 180-4 §5.3.2、§6.3；RFC 3874 §3.1 Test Vector #1 | [`sha256-block-contract.test.ts`](../../tests/unit/sha256-block-contract.test.ts) 通过真实 Blockly 高层块生成并运行 JS/Python，核对 `abc` → `23097d223405d8228642a477bda255b32aadbce4bda0b3f7e36c9da7` | 只覆盖一个 24-bit 消息已知答案；不替代 SHAVS 全量测试、其它长度/运行环境或 CAVP/产品验证 |
| `hash_sha512_pad` | FIPS 180-4 §5.1；1024-bit 分组、128-bit 大端消息长度字段 | [`sha512-block-contract.test.ts`](../../tests/unit/sha512-block-contract.test.ts) 从真实 Blockly 块执行双语言代码，核对 `abc` 固定填充块、0/111/112/127/128/239/240-byte 长度边界、`0x80` 标记和 128-bit 长度字段 | 完整 SHAVS 测试向量集、位级消息、超出当前可驻留内存范围的长度及正式算法验证 |
| `hash_sha512_compress` | FIPS 180-4 §6.4；8 个 64-bit 初始状态字、单个 1024-bit 分组、内部扩展 80-word 消息调度并执行压缩 | 同一 [`sha512-block-contract.test.ts`](../../tests/unit/sha512-block-contract.test.ts) 以实际 Pad→Compress Blockly 连接，从 SHA-512 IV 得到固定 `abc` 摘要状态，JS/Python 均比对 | 完整 SHAVS 测试向量集、任意中间状态/多分组流程、其它运行环境及正式算法验证 |
| `hash_sha512_schedule` | FIPS 180-4 §6.4.2 步骤 1：1024-bit 分组的 16 个大端 64-bit 字与 σ 递推，输出 W[0..79] | [`sha512-block-contract.test.ts`](../../tests/unit/sha512-block-contract.test.ts) 用真实 Blockly 块连接 `Schedule → CompressW`，与整块压缩路径逐字比对 SHA-512("abc") 的结果 | 只覆盖单分组；不覆盖多分组、位级消息或正式算法验证 |
| `hash_sha512_compress_w` | FIPS 180-4 §6.4.2 步骤 2–4：给定已展开的 80 字调度做初始化、80 轮与加回 | 同一测试的 `Schedule → CompressW` 路径，JS（BigInt）/Python 均得到 8 个 64-bit 状态字 | 只覆盖单分组与固定调度；不覆盖任意中间状态、多分组或正式算法验证 |
| `hash_sha512_hash` | FIPS 180-4 §6.4/§6.5/§6.6/§6.7：SHA-512、SHA-384、SHA-512/224、SHA-512/256 共用 64-bit 核，IV 分别取 §5.3.5、§5.3.4 与 §5.3.6，输出按 t 截断到 224/256/384/512 bit | [`sha2-cavp-official-vectors.test.ts`](../../tests/unit/sha2-cavp-official-vectors.test.ts) 跑 CAVP SHA512_224/SHA512_256/SHA384/SHA512 的 ShortMsg + LongMsg 全量用例（四档尺寸、双语言逐条比对）；`procedures/SHA512-Hash.json`、`SHA384-Hash.json` 另由 Demo 双语言驱动执行 | Monte Carlo 与位导向官方文件、空/多分组自造矩阵、其它运行环境及 CAVP/产品认证 |
| `hash_hmac` | FIPS 198-1 HMAC；SHA-256 使用批准底层哈希，SM3-HMAC 标为项目扩展，不冒称 NIST 批准选项 | [`hmac-block-contract.test.ts`](../../tests/unit/hmac-block-contract.test.ts) 通过真实 Blockly 块双语执行：RFC 4231 SHA-256 case 1/6、Node/OpenSSL SM3 交叉结果、非法字节与孤立代理项拒绝、合法 Unicode 一致性、公开输出为 JS `Uint8Array` / Python `bytes` 及同步组合；HMAC Demo 59 项回归中的对应工作区也通过 | 完整官方 HMAC 测试集、完整 GB/T/GM/T 符合性、密钥擦除/常量时间、CAVP 或产品认证 |
| `sha3_hash` | FIPS 202 §6.1 SHA3-224/256/384/512；项目提供四档 SIZE 封装，置换为 KECCAK-f[1600] | [`sha3-block-contract.test.ts`](../../tests/unit/sha3-block-contract.test.ts) 从真实 Blockly 块生成并运行双语言代码，核对 `abc` 和各自 `rate−1` 字节输入的四档固定结果，并与 Node 原生 SHA-3 交叉核验 | 空消息、一般多块消息、更多边界、完整 NIST 官方测试集或算法/模块正式验证 |
| `blake2b` | BLAKE2b 一次性哈希的参数块（digest length 1–64 与 keyed 模式）；本项目把 salt/personalization 固定为零，只覆盖这两个字段（标准原文未随仓库分发，标准目录尚未登记） | [`blake2b-block-contract.test.ts`](../../tests/unit/blake2b-block-contract.test.ts) 双语执行 RFC 7693 附录 A 的 `"abc"`、官方 KAT 的 keyed 首条与 32 字节截断输出；空消息与截断值另用 CPython `hashlib.blake2b` 复核；拒绝 outLen 越界与 65 字节密钥 | 只覆盖 digest_length/key_length 两项参数；salt、personalization、并行与树模式未实现 |
| `sponge_squeeze` | FIPS 202 §4 的输出步骤；项目接口限定于 KECCAK-f[1600] 和可选速率，输出长度须为非负安全整数值 | [`sponge-squeeze-contract.test.ts`](../../tests/unit/sponge-squeeze-contract.test.ts) 从真实 Blockly 块生成并执行双语言代码，检查 lane 字节序、整数值浮点长度接受，以及负数/小数长度拒绝 | 所有 rate、跨置换多块输出、完整官方测试集及模块验证 |
| `pq_xof` | FIPS 202 §6.2 SHAKE128/256；项目输出长度单位为字节，JS 使用项目 Keccak-f[1600]，Python 使用 `hashlib` | [`shake-block-contract.test.ts`](../../tests/unit/shake-block-contract.test.ts) 从真实 Blockly 块生成并运行双语言代码；固定 `rate−1` 输出，并于 2026-10-03 增补空输入、3-byte 输入、整 rate 与 `rate+1` 输入，以及输出 17/32/`rate+1`/`2·rate+5` bytes 的边界回归；与 Node 原生 SHAKE 和 Python `hashlib` 对照 | 完整 NIST 官方测试集、其它运行环境或算法/模块正式验证 |
| `pq_prf` | FIPS 203 §4.1 式 (4.3) `PRFη(s,b)=SHAKE256(s‖b,8·64·η)`；项目 nonce 为单字节，长度字段按字节计；SHAKE128 选项是非标准扩展 | 同一 [`shake-block-contract.test.ts`](../../tests/unit/shake-block-contract.test.ts) 执行生成块，核验两种 SHAKE 模式下 `rate−1` 拼接、nonce `0..255` 边界和输出长度契约；参考输出由 Python `hashlib` 固定，不是官方向量 | FIPS 203 全算法测试、全部 η 参数集及官方 ACVP/CAVP 测试数据或算法验证 |
| `cmac_mac`（AES-128） | [RFC 4493 §4](https://datatracker.ietf.org/doc/html/rfc4493#section-4) AES-CMAC；也与 NIST SP 800-38B 的 CMAC 语义对应 | [`cmac-block-contract.test.ts`](../../tests/unit/cmac-block-contract.test.ts) 通过真实 Blockly 块在 JS/Python 执行 RFC 4493 空消息、16/40/64-byte 消息四个向量，并拒绝 15/17-byte 密钥；[`symmetric-bytes-output-contract.test.ts`](../../tests/unit/symmetric-bytes-output-contract.test.ts) 另核验 AES/SM4 选项的 JS `Uint8Array` / Python `bytes` 输出容器 | 仅验证 AES-128 这些向量和密钥长度及两种选项的容器类型；未覆盖完整 SP 800-38B 向量集、截断标签接口、SM4-CMAC 的 GB/T 专用向量、其它运行环境或正式算法/模块验证 |
| `sm4_linear_transform` | GB/T 32907-2016 轮函数式（3）的线性变换 `L`；详见[标准拆分页](./gbt32907-SM4/02-RoundFunction.md) | [`sm4-linear-transform.test.ts`](../../tests/unit/sm4-linear-transform.test.ts) 通过真实 Blockly 块执行 JS/Python，核验 `L(0x00000001)=0x01040405` | 仅一个固定输入，不覆盖全部输入域、完整 SM4 轮函数/密钥扩展向量或正式验证 |
| `pad_pkcs7` | RFC 2315 §10.3：填充块长须为 1–255 bytes，填充值编码长度；整块输入仍追加完整填充块 | [`symmetric-padding-mode-contract.test.ts`](../../tests/unit/symmetric-padding-mode-contract.test.ts) 真实 Blockly 双语测试覆盖 0/1/15/16/17-byte 输入、JS `Uint8Array` / Python `bytes` 输出及 0、负数、非整数、256 的拒绝 | 完整 RFC/实现测试集、对所有块长及超大输入的资源行为 |
| `pad_zero` | SP 800-38C §A.2 一类「补到分组整数倍」的零填充（项目扩展，不声称由 PKCS#7 或单一通用标准规定）；已对齐时不追加整块，不可从结果恢复原文长度 | 同一测试通过真实 Blockly 双语核验 0/1/15/16/17 字节输入（16 字节保持不变）、JS `Uint8Array` / Python `bytes` 输出，并拒绝非正/非整数块长 | 零填充不可从结果唯一恢复原文长度；未定义通用反填充算法，也不应将其当作标准认证证据 |
| `mode_ecb_decrypt` | SP 800-38A §6.1 AES-ECB 解密；输入必须为完整 16-byte 密文块，输出保留块内字节，不移除填充 | 同一测试用 FIPS 197 Appendix C.1 AES-128 逆变换向量在 JS/Python 核验明文，并拒绝 1/15/17-byte 非整块密文；同时修复 JS typed-array `concat` 未扁平化导致的错误输出。另见下方跨切面的公开输出容器断言 | 未覆盖完整 CAVP/ECB 向量集、其它 AES key 长度、填充移除/认证解密（ECB 本身不提供认证） |
| `sm2_verify` | GB/T 32918.2-2016 §7.1；公钥检查依 GB/T 32918.1-2016 §6.2.1，详见[SM2 签名条目](./gbt32918-SM2/03-Signature.md) | [`sm2-verification.test.ts`](../../tests/unit/sm2-verification.test.ts) 中的验签块双语端到端用例覆盖附录 A 向量、`r/s` 边界、`r+s=n`、身份/消息篡改及非规范公钥坐标；同文件的 helper 级测试检查公钥域外/离曲线输入和子群拒绝分支。子群分支通过替换阶参数触发，未构造真实非平凡余因子点 | 完整官方测试集、额外曲线/运行环境、密钥生命周期及正式算法验证 |
| `sm9_master_key` | GB/T 38635.2-2020 §6.1：计算签名主公钥 `Ppub=[ks]P2`；见[原文定位](./gbt38635-SM9/00-Standard-Source.md#L2032)及[参数条目](./gbt38635-SM9/02-H1-H2-and-Parameters.md) | [`sm9-keygen-range.test.ts`](../../tests/unit/sm9-keygen-range.test.ts) 双语言检查输出长度、`ks` 边界和精确 `Uint8Array` / `bytes` 容器；[`demos/tests.json`](../../demos/tests.json) 的 SM9 附录 A 驱动还覆盖其在签名流程中的组合使用 | 独立主公钥已知答案集、完整系统参数生成/发布流程 |
| `sm9_user_key` | GB/T 38635.2-2020 §6.1：按签名用途 HID `0x01` 和身份提取关系生成 `deA`；见[原文定位](./gbt38635-SM9/00-Standard-Source.md#L2032)及[参数条目](./gbt38635-SM9/02-H1-H2-and-Parameters.md) | [`sm9-keygen-range.test.ts`](../../tests/unit/sm9-keygen-range.test.ts) 检查密钥标量、身份字节、边界及精确 `Uint8Array` / `bytes` 容器；[`sm9-block-contract.test.ts`](../../tests/unit/sm9-block-contract.test.ts) 检查块与双语言 HID 契约；[`demos/tests.json`](../../demos/tests.json) 的附录 A 驱动覆盖签名流程中的组合使用 | 完整 KGC 密钥管理、密钥发放与撤销流程 |
| `sm9_sign` | GB/T 38635.2-2020 §6.2，并按 GB/T 38635.1-2020 检查曲线点及域元素 | [`sm9-randomness.test.ts`](../../tests/unit/sm9-randomness.test.ts) 双语言执行生成块，覆盖附录 A 向量、随机/指定标量、非规范/离曲线 `DS` 与 `Ppub`，以及 `Ppub` 非子群点和 `l=0` 故障注入分支；[`public-key-bytes-output-contract.test.ts`](../../tests/unit/public-key-bytes-output-contract.test.ts) 核对 Demo Procedure 签名输出容器 | 完整官方负例集合、独立熵源质量及正式算法验证 |
| `sm9_verify` | GB/T 38635.2-2020 §6.4，并按 GB/T 38635.1-2020 检查点编码、曲线与子群 | [`sm9-verification.test.ts`](../../tests/unit/sm9-verification.test.ts) 双语言执行生成块，覆盖附录 A 向量、篡改消息/身份/散列、非法长度与字节、非规范/离曲线输入及 `Ppub` 非子群点；`sm9-block-contract.test.ts` 核对 HID 契约；[`sm9-randomness.test.ts`](../../tests/unit/sm9-randomness.test.ts) 通过实际生成的 SM9-Sign Blockly Procedure，核对附录 A 签名、`Ppub` 和 `ds` 已登记期望值，再将公开 `Bytes` 输出传入 Python 验签；另确认 `bytes`/`bytearray`/`tuple`/`list` 可用，非法容器/字节返回 `False` | 完整官方测试集、所有系统参数/密钥不一致情形及正式算法验证 |
| `argon2_g` | RFC 9106 §3.5 压缩函数 G | [`argon2-g-contract.test.ts`](../../tests/unit/argon2-g-contract.test.ts) 双语言对 1024 字节确定样本与测试内按 §3.5–§3.6 独立重写的 G 比对（含 X/Y 交换对称性与非 1024 字节拒绝） | 只覆盖单次压缩；不含内存填充、索引函数或 Tag 计算，且无官方 G 向量可比 |
| `argon2_hash` | RFC 9106 §3.1 Argon2 v1.3；RFC 9106 是 IRTF Informational RFC。`P/S/K/X≤2^32−1` bytes、`m≥8p`、Tag 至少 4 bytes；盐无 RFC 最小长度，推荐 16 bytes。项目只接受字节序列/UTF-8 文本，每项输入限 1 MiB，执行参数另限 `m≤65,536 KiB`、`t≤10`、`p≤16`、Tag `≤1,024 bytes`、`m×t≤65,536 KiB-pass` | [`generator-contracts.test.ts`](../../tests/unit/generator-contracts.test.ts) 通过真实 Blockly JS/Python 生成代码，拒绝 4 类超 1 MiB 输入、任意迭代器和非法字节值，核对 UTF-8 文本与空盐的双语一致，并覆盖参数边界；[`ARGON2.json`](../../demos/procedures/ARGON2.json) 回归执行 RFC 9106 §5.1–5.3 三种变体的最终 Tag 样例 | 项目输入/执行上限不是 RFC 限值，且不支持 RFC 推荐的 2 GiB/1-pass、64 MiB/3-pass 配置；Demo 只核对最终 Tag，不核对 pre-hash/中间块，不是完整测试集或生产口令哈希实现 |
| `gf2_poly_mul` | 通用 GF(2) 系数卷积，低位在前；无独立密码标准依据；空输入相乘返回 `[]` 表示零多项式 | [`generator-contracts.test.ts`](../../tests/unit/generator-contracts.test.ts) 通过真实 Blockly 生成并执行 JS/Python，覆盖左右空输入及非空已知结果 `[1,1]×[1,1,1]=[1,0,0,1]` | 只验证空输入约定和该卷积算例，不等同任何编码密码算法符合性 |
| `gf2m_poly_mul` | GF(2^8) 系数多项式卷积，底层域为项目选定的 AES 多项式表示；该 Goppa 教学构件无独立密码标准条款 | 同一 [`generator-contracts.test.ts`](../../tests/unit/generator-contracts.test.ts) 通过真实 Blockly 生成并执行 JS/Python，覆盖三种空输入、非空多项式卷积 `[1,2]×[3,4]=[3,2,8]` 及域乘 `0x57×0x83=0xC1` | 仅为基础代数算例；不构成 Classic McEliece 或其他代码密码符合性证据 |
| `sm4_sbox` | GB/T 32907 SM4 字节代换表查询；此表项本身不等于完整 SM4 轮函数或算法端点 | [`sbox-block-contract.test.ts`](../../tests/unit/sbox-block-contract.test.ts) 经真实 Blockly 块执行 JS/Python，逐项核对 0–255 全部 256 个 S-box 输出，并拒绝负数、256、分数和布尔输入 | 只验证表查询及输入域，不证明 `sm4_round_func`、密钥扩展、完整 SM4 标准向量或正式验证 |
| `aes_sub_bytes` · `aes_shift_rows` · `aes_mix_columns` · `aes_add_round_key` | FIPS 197 §5.1 的四个轮变换组件（SubBytes / ShiftRows / MixColumns / AddRoundKey）；按 16 字节状态原地修改 | `AES-Atomic-Round.json`（顺序调用四个原语）、`procedures/AES-Round.json`、`AES-LastRound.json`、`Procedure-AES-Round.json`；这些 Demo 在 [evidence.json](../../demos/evidence.json) 登记为 `fixed-regression`（固定值 `4807…c59f`，明确非官方附录向量） | 未逐组件对照 FIPS 197 附录 B/C 的中间状态；不证明完整 AES 加密、密钥扩展、分组模式或侧信道 |
| `aes_key_expand` | FIPS 197 §5.2 Algorithm 2（密钥扩展）；附录 A.1 公布该密钥的 w[0..43] | [`aes-whole-block-contract.test.ts`](../../tests/unit/aes-whole-block-contract.test.ts) 通过真实 Blockly 块在 JS/Python 展开 A.1 密钥，逐字节比对 176 字节轮密钥；另拒绝 15 字节密钥 | 只覆盖 AES-128；不覆盖 AES-192/256、其它输入或侧信道 |
| `aes_encrypt_block` / `aes_decrypt_block` | FIPS 197 §5.1 Algorithm 1 与 §5.3 Algorithm 3（整块加密/解密） | [`aes-whole-block-contract.test.ts`](../../tests/unit/aes-whole-block-contract.test.ts) 双语执行附录 B 与 C.1 的单分组向量（`3243f6a8…→3925841d…`、`00112233…→69c4e0d8…`）并解密回原文；拒绝非 16 字节状态/密钥 | 只覆盖 AES-128 的两个附录示例；不覆盖其它密钥/明文或侧信道 |
| `sm4_round_func` | GB/T 32907-2016 轮函数 F（含 S 盒与线性变换 L） | `SM4-Atomic-Round.json`、`procedures/SM4-Round.json` 与 `Procedure-SM4-Round.json` 回归该标准附录 A 首轮输出 `27fad345`（`official-vector`）；`sm4-linear-transform.test.ts` 单独覆盖其中的线性变换 | 只覆盖首轮向量与线性变换；不证明密钥扩展、完整 SM4 或轮数之外的行为 |
| `sm4_key_expand` | GB/T 32907-2016 §6.3 密钥扩展；附录 A.1 公布该密钥的 rk[0..31] | [`sm4-whole-block-contract.test.ts`](../../tests/unit/sm4-whole-block-contract.test.ts) 双语展开 A.1 密钥，逐字节比对 128 字节轮密钥 | 只覆盖 A.1 的单个主密钥；不覆盖其它主密钥 |
| `sm4_encrypt_block` | GB/T 32907-2016 §6.2 加密；附录 A.1 的明文/密钥/密文 | [`sm4-whole-block-contract.test.ts`](../../tests/unit/sm4-whole-block-contract.test.ts) 双语执行 A.1 单分组向量（密文 `681edf34…`），并拒绝非 16 字节状态/密钥 | 不覆盖 A.1 的 1,000,000 次迭代链、其它密钥或侧信道 |
| `mode_ecb_encrypt` / `mode_cbc_encrypt` / `mode_ctr_encrypt` | AES-128 的 ECB / CBC / CTR 模式路径，分别对应 FIPS 197 附录 C.1、SP 800-38A F.2.1、SP 800-38A F.5.1 | `procedures/Mode-ECB.json`、`Mode-CBC.json`、`Mode-CTR.json` 回归上述向量（`official-vector`，参数集 AES-128）；`crypto-template-defaults.test.ts` 在模板链上核对 ECB 缺 key 时显式失败与 C.1 加解密；`symmetric-bytes-output-contract.test.ts` 核对 `Uint8Array`/`bytes` 输出容器 | 只覆盖所列单块向量；不覆盖多块填充策略、其它 IV/nonce 长度、padding 标准或侧信道；CTR 未覆盖计数器溢出 |
| `gcm_encrypt` | SP 800-38D GCM（GHASH + GCTR），AES-128、96-bit IV | `procedures/GCM-Encrypt.json` 回归 TC2 与 TC13，并由 `demo-vector-crosscheck.test.ts` 用 `cryptography` 独立复算一致；`symmetric-bytes-output-contract.test.ts` 核对输出容器 | **TC3 未覆盖**；不覆盖其它 IV 长度、tag 长度族与 AD 处理全谱；Demo 第三条是项目自选变体而非标准 TC |
| `ccm_encrypt` · `ccm_decrypt` · `ccm_b0` · `ccm_aad_len_prefix` · `ccm_counter_block` · `ccm_cbc_mac` · `ccm_ctr` | SP 800-38C CCM（CBC-MAC + CTR）与附录 A 的 B0/AAD 长度编码/计数器块格式化，AES-128；tagLen 是值输入（§5.1 的 t，偶数 4–16），加密与解密都是基元过程；解密方向按 §6.2 重算标签并拒绝 INVALID | `procedures/CCM-Encrypt.json` 回归附录 C Example 1/2/3（tagLen 4/6/8），并由 `demo-vector-crosscheck.test.ts` 独立复算一致；同一工作区的五个原语过程按 Example 1 参数逐块核对 B0、AAD 长度前缀、计数器块、CBC-MAC 中间值与密文段；`CCM_Decrypt` 过程把 Example 1 的 密文‖标签 解回明文，并验证篡改标签被拒绝；`ccm-primitives-contract.test.ts` 另核验 tagLen 取值域（0/2/3/5/17 被拒绝）以及 `ccm_counter_block`/`ccm_ctr` 不再携带 tagLen，`migration.test.ts` 核验旧工作区字段→值输入迁移；输出容器由 `symmetric-bytes-output-contract.test.ts` 核对 | 只覆盖 Example 1-3 的参数组合与 Example 1 的原语中间值；解密只核对 §6.2 的验证结果与标签拒绝，不覆盖标签长度全集；不覆盖全部 nonce/tag 长度组合，B0 位域与计数器格式只由单测和该过程间接约束 |
| `xts_encrypt` · `xts_tweak_mul` | IEEE 1619-2007 / SP 800-38E XTS（AES-128，32 字节 key 拆成两个半钥、16 字节 tweak）与 GF(2^128) tweak 加倍 | `procedures/XTS-Encrypt.json` 为 `cross-implementation`：使用 IEEE 1619-2007 的经典向量（来源文档付费且未随仓库分发，不可离线核对），并覆盖 17/31/47 字节消息的密文窃取路径、拒绝两半相同的 key 与短于一个分组的消息；同一工作区的 `XTS_TWEAK_MUL` 过程核对最高位进位（T=0^120‖0x80 → 0x87‖0…0），`XTS_Encrypt` 过程已只用基元搭建整条流程（含密文窃取与拒绝路径），`deprecated-blocks.test.ts` 把该组合与 `xts_encrypt` 块在 64 字节与 47 字节两条向量上逐字节对拍；64 字节整块与 16/17/31/47 字节数据单元共 5 条输出另由 `cryptography` 的 XTS 模式独立复算一致（[`demo-vector-crosscheck.test.ts`](../../tests/unit/demo-vector-crosscheck.test.ts)），并在 16–1024 字节的 18 种长度 × 2 组 tweak 上与演示生成的 JS/Python 代码逐字节差分（[`xts-demo-differential.test.ts`](../../tests/unit/xts-demo-differential.test.ts)）；输出容器由 `symmetric-bytes-output-contract.test.ts` 核对 | 不登记为官方向量（IEEE 1619-2007 未随仓库分发）；`cryptography` 的复算与差分覆盖所列 5 条登记向量与 16–1024 字节的 18 种长度，仍受 `cryptography` 自身的实现假设约束，tweak 加倍只覆盖三种单测样例与一个进位情形的过程，不覆盖其它数据单元长度与侧信道 |
| `zuc_keystream` / `zuc_eia3` | GB/T 33133 ZUC 密钥流与 EIA3 MAC（EEA3 / EIA3 的构造基础） | `procedures/EEA3.json`（GB/T 33133.2 附录 A.1）与 `procedures/EIA3.json`（GB/T 33133.3-2021 附录 B 示例 1/2）登记为 `official-vector`；`zuc-primitives.test.ts` 另覆盖 S0/S1 全表与长度上限 | 不覆盖密钥流全长度范围、EIA3 全消息长度或 3GPP 完整测试集 |
| `ascon_encrypt` · `ascon_decrypt` · `ascon_hash256` · `ascon_xof128` · `ascon_cxof128` | SP 800-232 Ascon-AEAD128 / Hash256 / XOF128 / CXOF128 端点 | `procedures/ASCON.json` 与 `ASCON-Extended.json` 覆盖固定样例、空消息与错误标签/参数拒绝；`generator-resource-limits.test.ts` 覆盖 `ascon_xof128` 的资源边界 | 登记为 `fixed-regression`：不是完整 1,089 项 AEAD KAT，也不覆盖完整 Hash/XOF 套件与流式 API |
| `ascon_permute` | NIST SP 800-232 §3–§4 的 Ascon-p 置换（p^12 / p^8） | [`ascon-permute-contract.test.ts`](../../tests/unit/ascon-permute-contract.test.ts) 双语执行全零状态 p^12、p^8、序列状态 p^12 与两次 p^12 的复合值（项目固定回归，期望值由 §3 伪代码另行独立实现复算）；拒绝 1..12 之外的轮数与非 40 字节状态 | 无 NIST 独立置换向量（ACVP 只覆盖 AEAD/Hash/XOF），期望值是项目固定回归；不证明 AEAD 端点符合性 |
| `sponge_absorb` | FIPS 202 海绵吸收阶段（与 `sponge_squeeze`、`keccak_f` 组合） | `sponge-absorb-contract.test.ts` 通过真实 Blockly 双语言执行吸收阶段；`procedures/ML-KEM-Encaps.json` 在完整 Encaps 链中使用该块 | 只覆盖吸收阶段的接口与列明样例；不单独构成哈希/XOF 端点或 FIPS 202 全量测试 |
| `hash_sm3_compress` | GB/T 32905 SM3 压缩函数（与填充块组合成 `SM3_Hash`） | `procedures/SM3-Hash.json` 回归 SM3("abc") = `66c7f0f4…`（GB/T 32905-2016 A.1 官方值，另经独立实现复算）；`procedures/PBKDF2-SM3.json` 复用该压缩路径 | 只覆盖 512-bit 单块压缩与所列向量；不覆盖多块消息与长度编码全谱 |
| `slh_msg_randomness` | FIPS 205 §10.1 + §11.1（pure SLH-DSA 的消息随机数 R，SHAKE 变体） | [`slh-msg-randomness-acvp.test.ts`](../../tests/unit/slh-msg-randomness-acvp.test.ts) 用 ACVP SLH-DSA-sigGen 子集核对 SHAKE-128f/192f/256f 的 R（签名前 n 字节），双语言各 2 例；含 context 长度与 opt_rand 长度拒绝 | 只覆盖签名第一步与 M′ 上下文编码；不含 FORS、HT、完整签名或验证 |
| `slh_sign` | FIPS 205 §10.2 SLH-DSA.Sign（SHAKE 参数集、external、pure、确定性） | [`slh-sign-acvp.test.ts`](../../tests/unit/slh-sign-acvp.test.ts) 用 ACVP SLH-DSA-sigGen 子集核对 SHAKE-128f/192f/256f 的**完整签名串**（双语言各 1 例，逐字节），并拒绝短密钥与未知参数集 | 只覆盖 SHAKE 的 f 参数集、external 接口、pure 无预哈希、确定性签名；不含 SHA2 参数集、预哈希模式、验证路径或完整 ACVP 会话 |
| `slh_xmss_root` | FIPS 205 §7.2 Algorithm 9/10（XMSS 树根，SHAKE 变体） | [`slh-xmss-root-acvp.test.ts`](../../tests/unit/slh-xmss-root-acvp.test.ts) 用 NIST ACVP SLH-DSA-keyGen 官方向量（`docs/standards/fips205-SLH-DSA/vectors/`）核对 SHAKE-128f/192f/256f 的 PK.root，双语言各 2 例；含种子长度与树高越界拒绝 | 只覆盖顶层树根与 SHAKE 的 f 参数集；不含 FORS、签名/验签、SHA2 参数集或完整 ACVP 会话 |
| `hash_chain` · `merkle_leaf` · `merkle_node` · `merkle_root` · `merkle_auth_path` · `fors_leaf_index` · `slh_addr` | FIPS 205 的哈希链与 Merkle 树内部结构（`Chain`、叶/节点/根、认证路径、FORS 选叶、ADRS） | `procedures/Hash-Based-Structures.json` 断言 `Chain(x,0)=x`、链的半群性、4 叶树根手工组合与 ADRS 32 字节确定性；`Tree-Index.json` 断言 FORS 选叶分块与 leaf+auth 重建根等于全树根；`pq-bytes-output-contract.test.ts` 核对这些块的 `Uint8Array`/`bytes` 输出容器 | 结构性质与容器断言；**不是** FIPS 205 KAT，参数集与是否贴合标准分层仍待逐项核对 |
| `fors_sign` · `fors_verify` · `fors_pk_from_sk` · `fors_root` · `wots_checksum` · `slh_adrs_full` | FIPS 205 的 FORS 签名/验签/公钥派生、根计算，WOTS 校验和与完整 ADRS 域分隔 | `procedures/FORS-Sign.json`、`Wrap-Up-Math.json`、`PQC-Gaps.json` 断言项目内部往返、确定性、篡改检测、FORS 确定性与 `wots_checksum` 单调性；`generator-contracts.test.ts` 覆盖部分块的接口契约 | 明确为非标准兼容教学变体（`sig 640B / pk 32B`）：不是 FIPS 205 的 SLH-DSA 参数集，也不是 KAT 或符合性证据 |
| `pq_power2round` · `pq_decompose` · `pq_make_hint` · `pq_use_hint` · `pq_sample_in_ball` | FIPS 204 的 Power2Round / Decompose / MakeHint / UseHint / SampleInBall（ML-DSA-44：q=8380417、n=256、β=78、ω=80、τ=39） | `generator-contracts.test.ts` 用真实 Blockly 块核对每块的 tooltip 引用的 FIPS 204 算法编号（Alg 35/36/39/40/29）、拒绝非法输入域并断言合法种子输出 256 项；`procedures/ML-DSA-Primitives.json` 断言 `r1·2¹³+r0≡r`、`Use_Hint(Make_Hint)` 定理、`\|Dec_Low(r+z)\|<γ2−β` 与 InBall 恰 39 个 ±1 | 工具提示引用编号与输入域检查不是算法向量；Demo 只用一组项目选定系数，不覆盖其它参数集，也不构成 FIPS 204 KAT |
| `pq_sample_poly_cbd` · `pq_sample_ntt` | FIPS 203 采样原语（`SamplePolyCBD` 见 `fips203-ML-KEM/08-SamplePolyCBD.md`，`SampleNTT` 见同目录采样页） | `ML-KEM-Atomic.json` 断言 CBD 采样前四项与 NTT 冲激响应；`procedures/ML-KEM-Encaps.json` 在完整 Encaps 链中调用二者 | 登记为 `property`/固定回归：不覆盖采样分布统计、各 ML-KEM 参数集或官方 KAT |
| `pq_rej_sample` | FIPS 204 拒绝采样（Rej 边界） | `procedures/PQC-Gaps.json` 断言 Rej 边界排他性质 | 性质断言；不覆盖完整拒绝采样分布或 ML-DSA 端点 |
| `pq_byte_concat` · `pq_bytes_slice` · `pq_seed_with_nonce` | FIPS 203 字节拼接/切片与 `ρ‖nonce` 派生辅助 | `pq-bytes-output-contract.test.ts` 对三块核对 `Uint8Array`/`bytes` 输出容器；`procedures/ML-KEM-Encaps.json` 在完整链中使用 | 通用字节操作与派生辅助；不单独构成标准端点，也不证明 ML-KEM 算法符合性 |
| `pq_compress` · `pq_decompress` | FIPS 203 `Compress` / `Decompress`（d 位压缩） | `procedures/ML-KEM-Encaps.json` 在完整 Encaps 链中调用（`mu` 的解压路径） | 未单列向量断言；不覆盖各 d 值及与 ByteEncode/ByteDecode 的组合边界 |
| `gf2m_mul` · `gf2m_add` · `gf2m_inv` | GF(2^8) 域运算（项目选定的 AES 多项式表示）；Goppa/编码教学构件，无独立密码标准条款 | `generator-contracts.test.ts` 通过真实 Blockly 双语言执行，覆盖域乘 `0x57×0x83=0xC1`、零元/单位元与零逆拒绝 | 基础代数契约；不构成 Classic McEliece 或任何编码密码算法的符合性证据 |
| `gf2_poly_mul` · `gf2_poly_div` · `gf2_poly_mod` · `gf2_poly_gcd` | GF(2) 多项式卷积、除余与欧几里得（低位在前）；无独立密码标准条款 | 同一测试覆盖空输入约定、`[1,1]×[1,1,1]=[1,0,0,1]`、除余重建与 GCD 性质；`procedures/Code-Based-Math.json` 断言结合律、除余重建与欧几里得 | 只覆盖列明代数性质；不代表任何编码密码算法符合性 |
| `gf2m_poly_add` · `gf2m_poly_mul` · `gf2m_poly_mod` · `gf2m_poly_xgcd` · `gf2m_poly_eval` | GF(2^m) 多项式运算（项目选定 AES 多项式域） | 同一测试覆盖 GF(2^8) 卷积与域乘；`procedures/GF2m-Poly.json` 断言零元/交换/结合、`(a·b) mod b = 0`、Bezout 恒等式与根判定；`Goppa-Decode.json` 复用这些原语 | 教学代数构件；不构成 Goppa / McEliece 标准实现证据 |
| `bin_mat_mul` · `bin_mat_inv` | GF(2) 矩阵乘法与求逆；GF(2) 线性代数构件，无独立密码标准依据 | `procedures/Code-Based-Math.json` 断言 `A·A⁻¹=I` | 单一性质；不覆盖维度与奇异矩阵全谱，也不构成编码密码端点 |
| `ham_weight` · `ham_dist` | 汉明重量与汉明距离；通用度量构件，无独立密码标准依据 | `procedures/Code-Based-Math.json` 断言 `d = wt(x⊕y)` | 通用度量构件；不构成译码算法证据 |
| `goppa_gen_poly` · `syndrome_calc` · `goppa_decode` · `berlekamp_massey` | Goppa 码生成多项式、伴随式计算与译码相关教学构件 | `procedures/Goppa-Decode.json` 断言 `G=[176,92,1]`、根判定、逆元 `u·(z−α)≡1`、syndrome 已知值、无错/单错/双错往返与篡改不可纠；`Research-Math.json` 覆盖 Berlekamp–Massey 重放性质 | 明确为非标准兼容教学变体（见 [evidence.json](../../demos/evidence.json) 的 `property`/`fixed-regression`）；不是 McEliece 标准实现或认证证据 |
| `comb` · `gauss_elim` · `gauss_pmf` · `lll_reduce` · `mv_quad_eval` · `poly_scale` · `vec_dot` · `nt_mod_pow` | 通用/研究数学构件：组合数、高斯消元、离散高斯 PMF、LLL、二次型求值、多项式缩放、点积、模幂 | `Multivariate-Math.json`、`Research-Math.json`、`Wrap-Up-Math.json`、`PQC-Gaps.json` 分别断言线性方程组、二次式、组合数、GF(2⁸) 算例、LLL 行列式保持、PMF 对称归一、FORS 确定性与 `2^(q−1)≡1 (mod q)`；`nt_mod_pow` 另有 `generator-contracts.test.ts` 覆盖 | 项目固定回归与性质断言；无独立密码标准条款，`q=12289` 等为教学分支 |
| `ecdh_shared_secret` | RFC 5903 §8.1 P-256 ECDH（i→r 与 r→i 两方向） | `procedures/ECDH.json` 双语言回归两个方向；`demo-vector-crosscheck.test.ts` 用 `cryptography` 的 P-256 ECDH 独立复算一致 | 只覆盖该附录向量；不覆盖其它曲线、协议层全零共享密钥检查或侧信道 |
| `eddsa_sign` · `eddsa_verify` | RFC 8032 §7.1 Ed25519 签名与验签 | `procedures/EDDSA.json` 回归 TEST 1-3；`public-key-bytes-output-contract.test.ts` 核对签名输出的 `Bytes` 容器 | 只覆盖 Ed25519 的三组样例；不覆盖 Ed448、上下文相关变体或侧信道 |
| `falcon_samplerz` | Falcon 提交版规格 v1.2（非标准定稿）§3.5 Table 3.2 的 16 组 SamplerZ 已知答案向量 `(µ, σ′, randombytes, z)` | `procedures/Falcon-SamplerZ.json` 在 Python 与 JavaScript 两侧逐组断言（`npm run verify:demos`）；`node dist-verify/verify-demo.js demos/procedures/Falcon-SamplerZ.json --exec` 可直接复核 | 只覆盖这 16 组输入；不覆盖 σ′ 全域分布、采样分布的统计性质与完整签名流程，也不是 FIPS 206 定稿的合规证据 |
| `falcon_compress` | Falcon 提交版规格 v1.2（非标准定稿）§3.11.2 Algorithm 17：符号 1 位 + 低 7 位 + 一元高位的位串编码，超出 slen 返回 ⊥ | [`falcon-compress-contract.test.ts`](../../tests/unit/falcon-compress-contract.test.ts) 用真实 Blockly 块生成双语言代码执行：按原文规则手推位串（`[0]` → `000000001`、`[1,-1]` → `000000011100000011`、127/128 的一元进位）与实现逐位比对，并断言超长输入返回 ⊥ 而非截断 | 只证明该编码对上述输入的输出；不证明 Falcon 签名的整体编码格式（头部字节、nonce、填充），也不证明压缩后的范数界 |
| `falcon_decompress` | Falcon 提交版规格 v1.2（非标准定稿）§3.11.3 Algorithm 18：`Compress` 的逆运算，含固定位长、拒绝负零、拒绝尾部非零三条唯一性检查 | 同一 [`falcon-compress-contract.test.ts`](../../tests/unit/falcon-compress-contract.test.ts)：五组系数向量的往返 `Decompress(Compress(s)) = s` 在双语言各自成立且跨语言同值；三条唯一性检查各配一条阴性用例（容器字节数不符、`1 0000000 1`、尾部置 1），三次变异分别只红对应断言 | 只证明该逆运算与三条检查；不证明对恶意构造位串的完整拒绝面，也不证明签名验签流程 |
| `falcon_hash_to_point` | Falcon 提交版规格 v1.2（非标准定稿）§3.7 Algorithm 3：SHAKE-256 拒绝采样，16 位大端装配、`t < ⌊2^16/q⌋·q` 才收下 `t mod q` | [`falcon-hashtopoint-contract.test.ts`](../../tests/unit/falcon-hashtopoint-contract.test.ts) 用真实块生成双语言代码执行：五组参数的期望系数由 Python 标准库按原文规则独立算出后写死；跨语言同值覆盖 n=64/512；前缀一致性、值域、确定性、高拒绝率参数（q=40000）与非法参数各有用例；字节序/拒绝检查/SHAKE 速率三处变异分别红 4/3/4 条 | 原文没有 HashToPoint 的已知答案向量，故这不是标准 KAT；不证明常量时间，也不证明拒绝采样的分布统计性质 |
| `falcon_base_sampler` | Falcon 提交版规格 v1.2（非标准定稿）§3.9.3 Algorithm 12：72 位大端装配 + 原文 Table 3.1 的 RCDT 表做严格小于计数 | [`falcon-basesampler-contract.test.ts`](../../tests/unit/falcon-basesampler-contract.test.ts) 七例：期望值由独立 Python 参考实现算出后写死；另有 54 组「u = RCDT[i]、±1 → i/i+1/i」表边界输入钉死严格小于；比较方向/字节序/单表项三处变异分别红 2/4/1 条 | 原文无 BaseSampler 向量，故不是标准 KAT；不证明 `UniformBits(72)` 的字节序（原文未规定，本实现取大端） |
| `falcon_approx_exp` | Falcon 提交版规格 v1.2（非标准定稿）§3.9.3 Algorithm 13：定点计算 `⌊2^63·ccs·exp(−x)⌋`，输出 U64 | [`falcon-berexp-contract.test.ts`](../../tests/unit/falcon-berexp-contract.test.ts) 八组已知答案（独立 Python 参考实现算出后写死，双语言）；`>>63` 与单表项变异各红若干条 | 原文无 ApproxExp 向量，不是标准 KAT；与 `falcon_samplerz` 闭包内同名 helper 口径差一位（闭包把 ×2 折叠进 ccs） |
| `falcon_ber_exp` | Falcon 提交版规格 v1.2（非标准定稿）§3.9.3 Algorithm 14：逐字节比较 ApproxExp 结果与随机流，返回 0/1 | 同一测试文件的 13 组已知答案（独立参考实现算出后写死，含 s 封顶 63 与 ccs=0 回绕边界）；比较方向变异红 4 条 | 原文无 BerExp 向量，不是标准 KAT；不证明拒绝采样的统计分布 |
| `falcon_verify` | Falcon 提交版规格 v1.2（非标准定稿）§3.10.2 Algorithm 16：HashToPoint(r‖m) + Decompress(尾部) + 在 Zq[x]/(x^n+1) 里算 s1 = c − s2·h 并比较范数平方与 `⌊β²⌋` | [`falcon-verify-contract.test.ts`](../../tests/unit/falcon-verify-contract.test.ts) 八例：接受/拒绝各路径（bound 少 1、改消息、改公钥、签名过短、负零编码），以及一条把 bound 放大到 1e15 的对照，用来区分「⊥ 拒」与「范数超界拒」；四次变异分别红 1/1/1/1 条，其中 negacyclic 回绕取正（即普通卷积）会先红接受路径 | 只证明这些构造下的判定；不证明真实签名的接受率、不证明常量时间，也不覆盖 Keygen/Sign |
| `falcon_splitfft` | Falcon 提交版规格 v1.2（非标准定稿）§3.6 Algorithm 1：FFT 域上的拆分，输出前半 `FFT(f0)`、后半 `FFT(f1)` | [`falcon-fft-contract.test.ts`](../../tests/unit/falcon-fft-contract.test.ts)：往返恒等 + **原文核心恒等式**（与独立 Python 参考实现按 eq. 3.19/3.20 直接求值对比，n=4 最大差 2.22e-16、n=8 为 3.11e-15）；变异「1/(2ζ)→1/2」「f(−ζ)→f(ζ)」各红 2/3 条 | 跨语言是数值等价（≤8ε·scale，实测最坏 1.50ε·scale）而非逐位相等，原因是 libm 差异；原文无 splitfft 向量，不是标准 KAT |
| `falcon_mergefft` | Falcon 提交版规格 v1.2（非标准定稿）§3.6 Algorithm 2：`splitfft` 的逆运算，按 `f(ζ) ← f0(ζ′) + ζ·f1(ζ′)` 重建 | 同一测试文件的反向恒等式（`mergefft(splitfft(x)) == x` 与对参考实现的 `mergefft` 对照）；变异「`+ζ·f1`→`−ζ·f1`」红 2 条 | 同上：跨语言数值等价而非逐位相等；原文无 mergefft 向量 |
| `falcon_ldl` | Falcon 提交版规格 v1.2（非标准定稿）§3.8.3 Algorithm 8：`L10 = G10/G00`、`D11 = G11 − L10⊙L10⋆⊙G00` | [`falcon-ldl-contract.test.ts`](../../tests/unit/falcon-ldl-contract.test.ts)：`G = L·D·L⋆` 恒等式逐点残差 <1e-13、对独立 Python 参考实现 <1e-12；变异「漏虚部项」「L10⋆ 不共轭」各红 4 条 | 原文无 LDL⋆ 向量，不是标准 KAT；跨语言逐位相等（n=2…1024 实测 0 处位差） |
| `falcon_ffldl` | Falcon 提交版规格 v1.2（非标准定稿）§3.8.3 Algorithm 9：递归 LDL 分解建 Falcon 树，`T.value ← L10` | 同一测试文件：长度公式 `n·(2·log₂n+1)`、叶子数 n、节点数 n−1、对独立参考树 <1e-12；变异「ﬀLDL 递归左右写反」红 2 条（结构测试仍绿——左右对调不改长度，符合预期） | 原文无 ﬀLDL⋆ 向量，不是标准 KAT；与 `fft.ts` 的根路径不同，两块不能逐位组合 |
| `falcon_reduce` | Falcon 提交版规格 v1.2（非标准定稿）§3.8.2 Algorithm 7：`k = ⌊(Ff⋆+Gg⋆)/(ff⋆+gg⋆)⌉` 的循环规约；分母不是常数，`k` 用 Q[x] 扩展欧几里得求逆 + 精确有理数计算，不用浮点 | [`falcon-reduce-contract.test.ts`](../../tests/unit/falcon-reduce-contract.test.ts) 双语言执行，断言规约前后 `f·G − g·F` 逐系数完全不变、范数严格下降、1 轮收敛、固定点幂等、独立 Python 参考实现对拍、`10^40` 级系数跨语言逐位相等 | 只证明规约不变量与收敛性；精确有理数在 n=64 已超 240s（JS），**不证明**可支撑真实 Falcon-512 的 Keygen 规模 |
| `falcon_ntrusolve` | Falcon 提交版规格 v1.2（非标准定稿）§3.8.2 Algorithm 6：逐层取域范数把环次数减半到 `n=1`，扩展欧几里得解 `u·f − v·g = gcd` 后按 `F = F′(x²)g(−x)`、`G = G′(x²)f(−x)` 升维搬回，每层用 `Reduce`（fast）收小；底层 `gcd ≠ 1` 按原文 abort 抛错 | [`falcon-ntrusolve-contract.test.ts`](../../tests/unit/falcon-ntrusolve-contract.test.ts) 双语言断言式 (3.15) `f·G − g·F = q` 逐系数成立（n=2/4/8/16 与 512/1024），并核验 gcd≠1 与非 2 的幂两侧抛错 | 判据是恒等式本身，不依赖外部向量；只覆盖 Algorithm 6，上游 `NTRUGen`/`Keygen` 仍未实现，不能据此声称密钥生成可用 |
| `falcon_ntrugen` | Falcon 提交版规格 v1.2（非标准定稿）§3.8.2 Algorithm 5：式 (3.29) 的 `SamplerZ` 求和采样，三处 restart，输出 `[f \| g \| F \| G]` | [`falcon-ntrugen-contract.test.ts`](../../tests/unit/falcon-ntrugen-contract.test.ts) 双语言断言式 (3.15) 逐系数成立（n=2/4/512），独立 DFT 复核可逆性与 γ 界 | 无外部 KAT；`F`、`G` 走 fast Reduce（双精度），只保证满足 (3.15)；`Keygen` 的密钥材料行由 `falcon_keygen` 复用 |
| `falcon_ffsampling` | Falcon 提交版规格 v1.2（非标准定稿）§3.9.2 Algorithm 11：`ﬀLDL⋆` 树入口归一化叶子后递归采样，输出 `[z0 \| z1]` | [`falcon-ffsampling-contract.test.ts`](../../tests/unit/falcon-ffsampling-contract.test.ts) n=2 与测试侧独立重写的两步条件采样逐值对照（ℓ=0 与非零 ℓ），n=2/4 反变换验证整数多项式 | 无 KAT；`Sign`、`Keygen` 未实现，不能串成完整签名 |
| `falcon_keygen` | Falcon 提交版规格 v1.2（非标准定稿）§3.8.1 Algorithm 4 第 1、9、10 行：`NTRUGen` 后用扩展欧几里得求 `h = g·f⁻¹ mod q`，输出 `[f \| g \| F \| G \| h]` | [`falcon-keygen-contract.test.ts`](../../tests/unit/falcon-keygen-contract.test.ts) 双语言断言式 (3.15)（n=2/4/512）、`h·f ≡ g` 用独立负循环乘法复核、`h ∈ [0,q)`；n=512 下 `f`、`g`、`h` 跨语言逐位相同 | 无外部 KAT；`F`、`G` 走 fast Reduce 只保证满足 (3.15)；不产出规范私钥/公钥编码 |
| `falcon_gram` | Falcon 提交版规格 v1.2（非标准定稿）§3.8.1 Algorithm 4 第 2–4 行：`G = B̂×B̂⋆`，输出 `[G00 \| G10 \| G11]`；与 `falcon_ffldl` 串成树后 `∏ 叶子 = q^n`（`det(G) = q^{2n}`） | 同一测试文件：`G00/G10/G11` 与独立朴素 DFT 逐点对照（n=4）、跨语言 ≤1e-12、整链叶子几何均值 = q（n=4/8/512） | 系数超 2^53 抛错（要求先规约）；不覆盖 σ′ 越界时的重试策略 |
| `falcon_sign` | Falcon 提交版规格 v1.2（非标准定稿）§3.9.1 Algorithm 10：nonce → HashToPoint → t → ffSampling → `s=(t−z)B̂`；系数域核 `‖s‖² ≤ ⌊β²⌋`，Compress 失败换 nonce；输出头字节 + nonce + 压缩 s2 | [`falcon-sign-contract.test.ts`](../../tests/unit/falcon-sign-contract.test.ts) n=4 端到端：JS 与 Python 两侧签名都被 `falcon_verify` 接受、同流同签名、篡改后拒绝、`⌊β²⌋=0` 重试耗尽抛错、`slen%8≠0` 抛错 | 无外部 KAT；n=512 需叶子全部在 `[σmin, σmax]` 内才可签（`falcon_ffsampling` fail-closed） |
| `falcon_fft` | Falcon 提交版规格 v1.2（非标准定稿）§3.5 式 (3.18)/(3.19)：系数域 → FFT 域，按递归 `mergefft` 构造 | [`falcon-fft-forward-contract.test.ts`](../../tests/unit/falcon-fft-forward-contract.test.ts) 断言生成代码真的调用 `falconMergeFft`、与独立 `cmath.exp` 直接求和参考对拍（n=64 最坏 5.6e-13）、跨语言数值等价 ≤8ε·scale | 跨语言不是逐位相等（libm 三角函数有 1 ulp 差异）；不证明与 `ldl.ts` 半角递推路径可逐位组合 |
| `falcon_invfft` | Falcon 提交版规格 v1.2（非标准定稿）§3.5 的 `invFFT` 按递归 `splitfft` 构造，并逐系数就近取整（`⌊x+1/2⌋`，两语言同式） | 同上文件：整数向量往返（n=1…512）精确回到原向量、跨语言整数输出严格相等、非法输入两侧抛错 | 取整合并了 §3.5 逆变换与 §3.8.2 取整；对手填任意谱有损，块注释已写明 |
| `falcon_stream_new` | 无独立规范依据（基础设施块）：为 §3.9.2 `ffSampling` 的多次 `SamplerZ` 调用提供可顺序消费的随机流 | [`falcon-stream-contract.test.ts`](../../tests/unit/falcon-stream-contract.test.ts) 断言游标置 0、可变引用语义、非法字节与容器抛错 | 不对应规范条目；JSON 往返不保游标状态，是运行期对象 |
| `falcon_samplerz_stream` | 无独立规范依据（基础设施块）：Algorithm 15 的流版本，算法与 `falcon_samplerz` 逐行相同 | 同上文件：原文 Table 3.2 的 16 组向量逐条复现，并与既有 `falcon_samplerz` 结果**严格相等**；阴性对照证明 `Bytes` 连续两次同值而 `RandomStream` 连续两次不同值 | RCDT/COEF 表在 `stream.ts` 与 `blocks.ts` 各存一份（已验证逐项相同），靠 16 组向量与严格相等断言守卫同步，未见自动比对机制 |
| `falcon_stream_position` | 无独立规范依据（基础设施块）：报告已消费字节数，供证据与拼接对账 | 同上文件：连续采样的位置严格递增、每步增量与「尾部切片重放」的消耗量一致 | 仅暴露游标读数，不证明采样分布性质 |
| `falcon_bigpoly_from_intlist` | 无独立规范依据（基础设施块）：把安全整数列表显式提升为任意精度整数多项式 | [`falcon-bigpoly-contract.test.ts`](../../tests/unit/falcon-bigpoly-contract.test.ts) 断言往返一致、非安全整数（含 2^53 与 1.5）两侧抛错 | 不提供隐式提升口；证明范围仅限提升/降回的取值域 |
| `falcon_bigpoly_to_intlist` | 无独立规范依据（基础设施块）：降回安全整数列表，越界抛错 | 同上文件：`2n**60` 级系数在 JS 抛 `RangeError`、Python 抛 `OverflowError`，不静默截断或取模 | 只证明越界拒绝，不证明大系数算法的整体正确性（那由 `falcon_reduce` 的用例承担） |
| `sm2_sign` | GB/T 32918.2-2016 附录 A 示例 1（ZA/e/r/s） | `procedures/SM2-Sign.json` 回归该示例；`sm2-verification.test.ts` 与 `sm2-nonce.test.ts` 覆盖验签与随机数路径；`public-key-bytes-output-contract.test.ts` 核对签名容器 | 不覆盖其它 ID、曲线参数或完整标准测试集 |
| `sm2_encrypt` · `sm2_decrypt` | GB/T 32918.4-2016 附录 A 示例 2（输出 C1‖C3‖C2） | `procedures/SM2-Encrypt.json` 回归该示例；`public-key-bytes-output-contract.test.ts` 核对解密输出的 `Bytes` 容器 | 不覆盖其它参数集、密钥管理或侧信道 |
| `sm2_key_exchange` | GB/T 32918.3-2016 附录 A.2 示例 1（B 侧共享密钥） | `SM2-KeyExchange.json` 与 `sm2-key-exchange.test.ts` 覆盖该示例的单方向计算 | 未覆盖完整协议双方与密钥确认流程 |
| `rsa_keygen` · `rsa_encrypt` · `rsa_decrypt` · `rsa_sign` · `rsa_verify` | RFC 8017 PKCS#1 v1.5 加解密与 SHA-256 签名，外加项目自定义 `rsa_keygen`；教学参数为 512-bit 模数 | `procedures/RSA-Encrypt.json` 断言加解密往返（明文 `hello RSA`）、`RSA-Sign.json` 断言验签正/负例；`public-key-bytes-output-contract.test.ts` 与 `rsa-randomness.test.ts` 覆盖输出容器与随机性路径 | `rsa_keygen` 为项目自定义，不满足 FIPS 186-5 密钥生成要求；512-bit 模数不代表可用密钥长度；仓库内无第三方实现的交叉复算 |
| `crypto_encrypt_func` / `crypto_decrypt_func` | 函数模板预填 AES-128-ECB 加解密链，key 输入留空；链本身对应 FIPS 197 的 ECB 用法，但该块不是通用加密实现 | [`crypto-template-defaults.test.ts`](../../tests/unit/crypto-template-defaults.test.ts) 在 headless Blockly 中触发真实 `onchange` 预填、生成并执行 JS/Python：缺 16 字节 key 时两种语言都必须抛 `AES-128 key must be 16 bytes`；补入 FIPS 197 附录 C.1 的 key 后分别得到该附录密文与明文 | 只覆盖预填链与 C.1 单组向量；不证明任意密钥/长度、分组模式组合、侧信道或完整 AES 符合性，也不代表通用封装语义 |
| `crypto_hash_func` | 函数模板预填 `hash_sha256_pad(message)`；只输出填充结果，不含压缩与摘要路径；函数模板身份，无独立算法身份| 同一 [`crypto-template-defaults.test.ts`](../../tests/unit/crypto-template-defaults.test.ts) 双语言执行 `"abc"`，核对输出为 64 字节且满足 FIPS 180-4 §5.1.1 结构（`0x80` 终止符 + 512 位分组零填充 + 64 位大端比特长度），JS 与 Python 字节一致 | 只验证填充片段；不证明 SHA-256 摘要、多块填充或多长度输入，也不构成完整哈希实现证据 |

SM2 验签定向回归最近一次为 1 个文件、13 项通过；SM9 四块定向回归最近一次为 4 个文件、61 项通过。逐块条款到测试来源的全量台账、标准版本/勘误盘点及其它对象仍在 ITEM-1/ITEM-2 中继续核对。

| `gcm_gf128_mul` | SP 800-38D Algorithm 1（GF(2¹²⁸) 块乘法） | [`gcm-primitives-contract.test.ts`](../../tests/unit/gcm-primitives-contract.test.ts) 通过真实 Blockly 块在 JS/Python 执行 Test Case 3 派生乘法值 `5e2ec746…`，并核对两语言一致 | 只覆盖单块乘法与该派生向量；不覆盖多块 GHASH 全谱或其他域约定 |
| `gcm_ghash` | SP 800-38D Algorithm 2（GHASH_H(A, C)） | [`gcm-primitives-contract.test.ts`](../../tests/unit/gcm-primitives-contract.test.ts) 双语言执行单块 GHASH，并与 Test Case 3 标签推导值 `f38cbb1a…` 比对 | 单块输入；不覆盖 AAD/密文长度组合全谱、标签截断或认证流程 |
| `gcm_gctr` | SP 800-38D Algorithm 3（GCTR_K(ICB, X)） | [`gcm-primitives-contract.test.ts`](../../tests/unit/gcm-primitives-contract.test.ts) 双语言以 ICB = J0+1 复现 Test Case 3 密文块 `0388dace…`，且拒绝非 16 字节密钥 | 一个分组的 AES-128 路径；不覆盖其它密钥长度、调用上限或完整数据集 |
| `gcm_inc32` | SP 800-38D §6.2（inc32） | [`gcm-primitives-contract.test.ts`](../../tests/unit/gcm-primitives-contract.test.ts) 双语言核对低位回绕 `ffffffff→00000000` 与高位 96 位不变 | 仅两个输入的契约检查，不是标准向量集 |
| `gcm_j0` | SP 800-38D §7.1 Step 1（J0 派生） | [`gcm-primitives-contract.test.ts`](../../tests/unit/gcm-primitives-contract.test.ts) 双语言核对 96 位 IV → `iv‖0³¹‖1`；非 96 位分支与同工作区 GHASH 结果比对一致 | 非 96 位分支是一致性检查而非官方向量；不覆盖超长 IV 资源边界 |
| `hkdf_extract` | RFC 5869 §2.2（HKDF-Extract） | [`hkdf-primitives-contract.test.ts`](../../tests/unit/hkdf-primitives-contract.test.ts) 双语言执行附录 A.1 的 PRK `07770936…` | 只覆盖 HMAC-SHA-256 实例与空 salt 零兜底分支；不覆盖其他 Hash 或空 IKM 全谱 |
| `ccm_b0` | SP 800-38C §A.2 首块 B0；tagLen 为值输入（§5.1 的 t） | [`ccm-primitives-contract.test.ts`](../../tests/unit/ccm-primitives-contract.test.ts) 双语言核对附录 C.1 公布的 B 首块 `4f101112 13141516 00000000 00000004`，并拒绝非偶数或 4–16 之外的 tagLen | 一个参数组合；不覆盖 AAD 长度编码分支（≥0xFF00）或其它 Nlen |
| `ccm_counter_block` | SP 800-38C §A.3 计数器块 A_i | [`ccm-primitives-contract.test.ts`](../../tests/unit/ccm-primitives-contract.test.ts) 双语言核对 C.1 公布的 Ctr0 `07101112 13141516 00000000 00000000` 与 Ctr1 末位加一 | 两个计数器值；不覆盖计数器回绕或超长数据单元 |
| `ccm_cbc_mac` | SP 800-38C §A.2 CBC-MAC | [`ccm-primitives-contract.test.ts`](../../tests/unit/ccm-primitives-contract.test.ts) 双语言一致性与 16 字节输出；该 helper 是附录 C.1–C.3 官方向量所走的同一条路径（由 ccm_encrypt 用例覆盖）；[`demos/procedures/CCM-Encrypt.json`](../../demos/procedures/CCM-Encrypt.json) 的 `CCM_CBC_MAC` 过程按 C.1 参数核对链中间值 `6084341b…` | 标准未公布 CBC-MAC 中间值，本行不能替代 CCM 端点官方向量或完整符合性 |
| `ccm_ctr` | SP 800-38C §A.3 计数器模式 | [`ccm-primitives-contract.test.ts`](../../tests/unit/ccm-primitives-contract.test.ts) 双语言复现 C.1 公布密文段 `7162015b` | 单块明文、单一 Tlen/Nlen；不覆盖多块或部分块 |
| `ccm_decrypt` | SP 800-38C §6.2 decryption-verification：Clen ≤ Tlen 返回 INVALID，CTR 解出 P 后对 (N, A, P) 重算标签并比对 | [`ccm-decrypt-contract.test.ts`](../../tests/unit/ccm-decrypt-contract.test.ts) 通过真实 Blockly 块双语言执行附录 C.1 Example 1 与 C.2 Example 2（6 字节标签、L=7），核对明文恢复、篡改标签/篡改 AAD/Clen≤Tlen 三类拒绝；[`demos/procedures/CCM-Encrypt.json`](../../demos/procedures/CCM-Encrypt.json) 的 `CCM_Decrypt` 过程另行回归 | 只覆盖两个附录示例与列明的三类拒绝；不覆盖全部 nonce/tag 长度组合、计数器回绕，抛出错误只保证调用方拿不到明文，不构成常量时间或认证安全的证明 |
| `cmac_double` | SP 800-38B §6.1 子密钥加倍 | [`cmac-xts-primitives-contract.test.ts`](../../tests/unit/cmac-xts-primitives-contract.test.ts) 双语言执行 RFC 4493 §4 的 L→K1→K2 | 单次加倍链；不覆盖其它密钥或 SM4 分支 |
| `cmac_subkeys` | SP 800-38B §6.1 子密钥生成（AES-128） | [`cmac-xts-primitives-contract.test.ts`](../../tests/unit/cmac-xts-primitives-contract.test.ts) 双语言复现 RFC 4493 §4 的 K1‖K2；[`demos/procedures/CMAC-AES.json`](../../demos/procedures/CMAC-AES.json) 的 `CMAC_SUBKEYS` 过程由 `verify:demos` 双语言执行同一 K1‖K2 | 仅 AES-128；SM4-CMAC 子密钥不在本块范围 |
| `cmac_last_mask` | SP 800-38B §6.2 步骤 2–4：整块 ⊕ K1；空消息/不完整块补 10^j 后 ⊕ K2 | [`cmac-block-contract.test.ts`](../../tests/unit/cmac-block-contract.test.ts) 通过真实 Blockly 块双语执行 RFC 4493 §4 的 K1/K2：空、16（整块）、15、8 字节四组掩码值，并用 AES-ECB 组合复现空消息与 16 字节消息的官方标签；另拒绝超过 16 字节的最后块与非 16 字节子密钥 | 只覆盖 AES-128 分组与列出的输入；不证明 Tlen 截断、SM4 路径或完整 SP 800-38B 测试集 |
| `xts_tweak_mul` | SP 800-38E / IEEE 1619 tweak ×α | [`cmac-xts-primitives-contract.test.ts`](../../tests/unit/cmac-xts-primitives-contract.test.ts) 双语言核对 0、低位 1 与最高位进位（0x87 约化）三个手算样例 | 三个样例的接口契约；不覆盖多块 tweak 序列或 XTS 端点到其它向量 |
| `pbkdf2_f` | RFC 8018 §5.2 单块函数 F | [`pbkdf2-f-contract.test.ts`](../../tests/unit/pbkdf2-f-contract.test.ts) 双语言执行 RFC 7914 §11 向量的首块（c=1），并以 Python `hashlib.pbkdf2_hmac` 独立复算 c=4096、i=1 的结果 | 仅 HMAC-SHA256 与两档迭代数；不覆盖 SM3 变体、其它 i 或整条 DK 组合 |
| `hkdf_expand` | RFC 5869 §2.3（HKDF-Expand） | [`hkdf-primitives-contract.test.ts`](../../tests/unit/hkdf-primitives-contract.test.ts) 双语言执行附录 A.1 的 OKM（L=42），并核对与 Extract 组合后的完整 HKDF 值、拒绝 L>8160 | 单实例、单 info 长度；不覆盖其它 Hash、任意 info 长度或正式算法验证 |

**证据入口覆盖盘点（自动核对）**：**288 个**活动块全部在本表有逐块证据行；其中部分块的直接证据仍来自其登记 Demo 而非独立单测，本轮为 8 个整块/置换基元补了独立契约测试（`aes_key_expand`、`aes_encrypt_block`、`aes_decrypt_block`、`sm4_key_expand`、`sm4_encrypt_block`、`ascon_permute`、`miller_rabin`、`blake2b`）；既无逐块证据行、也不被任何登记 Demo 执行的块为 **0 个**。`npm run verify:all` 会用同一口径重算并拒绝出现“零证据块”；该口径只证明“存在可追溯的证据入口”，不证明该证据已达到完整标准测试集，也不改变各行的“未由这些测试证明”边界。

### 跨切面的运行时输出类型检查

[`symmetric-bytes-output-contract.test.ts`](../../tests/unit/symmetric-bytes-output-contract.test.ts) 通过 Blockly 生成并执行双语言代码，检查 `mode_ecb_encrypt`、`mode_ecb_decrypt`、`mode_cbc_encrypt`、`mode_ctr_encrypt`、`gcm_encrypt`、`ccm_encrypt`、`xts_encrypt` 和 AES/SM4 `cmac_mac` 的公开结果分别为 JavaScript `Uint8Array`、Python `bytes`。[`pq-bytes-output-contract.test.ts`](../../tests/unit/pq-bytes-output-contract.test.ts) 对 `pq_byte_concat`、`pq_bytes_slice`、`pq_seed_with_nonce`、`hash_chain`、`merkle_leaf`、`merkle_node`、`merkle_root`、`merkle_auth_path`、`slh_addr`、`fors_root` 做相同的容器类型核验。[`hash-bytes-output-contract.test.ts`](../../tests/unit/hash-bytes-output-contract.test.ts) 对 16 个哈希族公开输出块作相同的容器类型核验；[`kdf-parameter-contract.test.ts`](../../tests/unit/kdf-parameter-contract.test.ts) 另核验 HKDF/PBKDF2 输出容器及列明的向量、参数边界。[`public-key-bytes-output-contract.test.ts`](../../tests/unit/public-key-bytes-output-contract.test.ts) 执行 ECDSA、EdDSA、SM2 签名/解密、SM9 签名、ML-DSA 签名及 RSA 密钥生成/加密/解密/签名的 Demo Procedure，并核对 SM9 主密钥/用户密钥由 [`sm9-keygen-range.test.ts`](../../tests/unit/sm9-keygen-range.test.ts) 直接检查。以上交叉检查只证明所列 `TYPE_BYTES` 出口的运行时容器映射，不增加密码算法向量或标准符合性证据；当前余下 2 个仅 Demo 路径覆盖的 Bytes 块（`ascon_decrypt`、`sm9_master_key`）见上表。

## 维护规则

新增/删除块、模板或 Demo 时，同步检查：注册身份、生成语言、适用类别、规范/无直接规范依据的说明、输入输出契约、测试依据和结果。注册总数改变不是单独的覆盖证明；门禁需在 ITEM-7 中将实际注册集合与本清单进行机器校验。

工具箱类目的「自带积木 / 项目块」归属见「工具箱类目口径」一节，由 [`toolbox-category-taxonomy.test.ts`](../../tests/unit/toolbox-category-taxonomy.test.ts) 守住；增删类目，或往含自带积木的类目加分块时，同步该节与两版 README 的类目表述。
