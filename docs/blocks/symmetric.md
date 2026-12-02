# 对称密码块参考 (AES + SM4 + 模式 + 填充)

## 文档定位与证据入口

本页是[积木块总览](INDEX.md)的分类详情页。它说明对称密码块的输入输出、组合方式和当前工程边界，不以页面篇幅表示能力权重。

| 入口 | 内容 |
|------|------|
| 标准原文与结构化条目 | [FIPS 197 AES](../standards/fips197-AES/)、[GB/T 32907 SM4](../standards/gbt32907-SM4/)、[SP 800-38A](../standards/sp800-38a-modes/)、[标准覆盖矩阵](../standards/COVERAGE.md) |
| 实现 | 工具箱中的对应积木与代码生成器 |
| 示例工作区 | [Demo 指南](../guides/DEMO.md)、`demos/procedures/` 中的 AES/SM4/CCM/GCM/XTS/ASCON 工作区 |
| 边界 | 原子轮、模式和选定向量不等于所有参数集、拒绝路径或生产安全性；逐算法缺项以覆盖矩阵为准 |


## AES (FIPS 197)

| 块 | 层 | 连接 | 输入→输出 | 说明 |
|----|----|------|----------|------|
| `aes_sub_bytes` | 1 | value(→) | IntList→IntList | S-box替换16字节 |
| `aes_shift_rows` | 1 | value(→) | IntList→IntList | 行循环左移 |
| `aes_mix_columns` | 1 | value(→) | IntList→IntList | GF(2⁸)列混合 |
| `aes_add_round_key` | 1 | value(→) | IntList&IntList→IntList | ⊕轮密钥 |
| `aes_key_expand` | 1 | value(→) | Bytes→Bytes | 密钥扩展 §5.2 Algorithm 2：16 字节 key → 176 字节 w[0..43]；已核对 FIPS 197 附录 A.1 全部 44 个 w |
| `aes_encrypt_block` | 1 | value(→) | Bytes&Bytes→Bytes | 单分组加密 §5.1 Algorithm 1：16 字节状态 + 16 字节密钥 → 16 字节密文；已核对附录 B 示例 |
| `aes_decrypt_block` | 1 | value(→) | Bytes&Bytes→Bytes | 单分组解密 §5.3 Algorithm 3：16 字节密文 + 16 字节密钥 → 16 字节明文；与 `aes_encrypt_block` 对合 |

`aes_key_expand`/`aes_encrypt_block`/`aes_decrypt_block` 是**整块基元**：每个对应 FIPS 197 里的一个编号算法，内部不再拆成可由其他块组合替代的步骤。它们与上表的原子轮块分工不同——原子轮块用于逐轮教学，整块基元用于拼出分组模式、CMAC、XTS 等上层构造；因此 `mode_*` 不再需要内嵌整套 AES。三者都接受 16 字节字节串，长度或取值范围不符会报错。

## SM4 (GB/T 32907-2016)


| 块 | 层 | 连接 | 输入→输出 | 说明 |
|----|----|------|----------|------|
| `sm4_round_func` | 1 | value(→) | IntList&IntList&IntList&IntList&Number→IntList | 轮函数 F(X0,X1,X2,X3,rk) |
| `sm4_sbox` | 1 | value(→) | Number→Number | GB/T 32907-2016 字节 S 盒查表；输入限 0–255 整数 |
| `sm4_linear_transform` | 1 | value(→) | IntList→IntList | L(B)线性变换 |
| `sm4_key_expand` | 1 | value(→) | Bytes→Bytes | 密钥扩展：16 字节密钥 → 32 个轮密钥 rk[0..31] 共 128 字节（GB/T 32907-2016 §5.3）；已用 A.1 示例的 rk 首末字（`f12186f9`…`9124a012`）与手拼 32 轮复现密文核对 |
| `sm4_encrypt_block` | 1 | value(→) | Bytes&Bytes→Bytes | 单分组加密：16 字节状态 + 16 字节密钥 → 16 字节密文；已核对 GB/T 32907-2016 A.1 示例（`681edf34d206965e86b3e94f536e4246`）、全零输入的固定回归（另有 OpenSSL/gmssl 交叉核对）、以及 A.1 迭代链第 2 步 |

## 分组模式 (NIST SP 800-38A)

| 块 | 层 | 连接 | 输入→输出 | 说明 |
|----|----|------|----------|------|
| `mode_ecb_encrypt` | 2 | value(→) | Bytes&Bytes→Bytes | AES-ECB 加密（仅教学） |
| `mode_ecb_decrypt` | 2 | value(→) | Bytes&Bytes→Bytes | AES-ECB 解密；密文须为 16 字节整数倍；不移除填充 |
| `mode_cbc_encrypt` | 2 | value(→) | Bytes&Bytes&Bytes→Bytes | AES-CBC 加密(需IV) |
| `mode_ctr_encrypt` | 2 | value(→) | Bytes&Bytes&Bytes→Bytes | AES-CTR 加密(需nonce) |

> 上面四个 `mode_*` 已降格为过程：ID 仍注册、旧工作区照旧打开，但工具箱不再列出，也不再计入活动块清单。替代链与等效演示是 [`procedures/Mode-ECB.json`](../../demos/procedures/Mode-ECB.json)、[`Mode-CBC.json`](../../demos/procedures/Mode-CBC.json)、[`Mode-CTR.json`](../../demos/procedures/Mode-CTR.json)，用 `data_block_count` / `data_bytes_slice` / `data_bytes_increment` / `data_bytes_concat` 逐块搭出；总览见[积木块总览](./INDEX.md#块层分层与组合下沉)。

## 填充

| 块 | 层 | 连接 | 输入→输出 | 标准 |
|----|----|------|----------|------|
| `pad_pkcs7` | 1 | value(→) | Bytes&Number→Bytes | RFC 2315 §10.3；块长 1–255 字节 |
| `pad_zero` | 1 | value(→) | Bytes&Number→Bytes | 项目扩展；补零到 blockSize 的整数倍，已对齐不变 |

PKCS#7 块长必须是 1–255 的整数；输入已对齐时仍追加完整填充块。ECB 解密只处理完整密文块，结果中保留原有填充字节，不会自动反填充。零填充补 0x00 到 blockSize 的整数倍，输入已对齐时原样返回（与 CCM §A.2 的 Pad 同口径）；由于无法从尾部零字节判断原文长度，调用方必须另行保存原始长度。

## 分组 MAC (NIST SP 800-38B)

| 块 | 层 | 连接 | 输入→输出 | 说明 |
|----|----|------|----------|------|
| `cmac_mac` | 1 | value(→) | Bytes&Bytes→Bytes | CMAC(key, msg) → 16 字节认证标签；CIPHER 下拉 AES-128（官方向量）/ SM4（GB/T 15852 同类） |
| `cmac_last_mask` | 1 | value(→) | Bytes&Bytes&Bytes→Bytes | CMAC 最后块掩码 (§6.2 步骤 2–4)：整块 ⊕ K1；空/不完整块补 10^j 后 ⊕ K2 |

> `cmac_mac` 已降格为过程：ID 仍注册、旧工作区照旧打开，但工具箱不再列出，也不再计入活动块清单。替代链是 `data_block_count` → `logic_compare` / `controls_if`（空消息取 n=1）→ `cmac_subkeys` → `data_bytes_slice` → `cmac_last_mask` → `ctrl_iterate` → `data_bytes_xor` → `aes_encrypt_block`，等效演示 [`procedures/CMAC-AES.json`](../../demos/procedures/CMAC-AES.json) 用基元搭出 RFC 4493 §4 的同一组标签；总览见[积木块总览](./INDEX.md#块层分层与组合下沉)。

## 认证加密 CCM (NIST SP 800-38C)

| 块 | 层 | 连接 | 输入→输出 | 说明 |
|----|----|------|----------|------|
| `ccm_b0` | 1 | value(→) | IntList&Number&Number&Number→IntList | CCM 首块 B0 (SP 800-38C §A.2)：flags ‖ nonce ‖ 明文长度；tagLen 为**值输入**（§5.1 的 t，偶数 4–16），进入 flags |
| `ccm_counter_block` | 1 | value(→) | IntList&Number→IntList | CCM 计数器块 A_i (§A.3)：flags(=L−1) ‖ nonce ‖ i（L 字节大端）；不携带 tagLen（§A.3 的 flags 只有 L−1） |
| `ccm_cbc_mac` | 1 | value(→) | Bytes&IntList&IntList&Bytes&Number→Bytes | CCM CBC-MAC (§A.2)：对 B0‖长度编码 AAD‖明文（分段零填充）整串做 CBC-MAC，输出 16 字节；tagLen 为值输入（偶数 4–16） |
| `ccm_ctr` | 1 | value(→) | Bytes&IntList&Bytes→Bytes | CCM 计数器模式 (§A.3)：只输出密文，不含标签；不携带 tagLen |
| `cmac_double` | 1 | value(→) | IntList→IntList | CMAC 子密钥加倍 (SP 800-38B §6.1)：左移一位，最高位为 1 时异或 0x87 |
| `cmac_subkeys` | 1 | value(→) | Bytes→Bytes | CMAC 子密钥 K1‖K2 (§6.1, AES-128)：输出 32 字节 |
| `xts_tweak_mul` | 1 | value(→) | IntList→IntList | XTS tweak ×α (SP 800-38E / IEEE 1619)：小端左移一位，字节 15 进位时异或 0x87 进字节 0 |
| `ccm_aad_len_prefix` | 1 | value(→) | Number→IntList | CCM AAD 长度编码 (SP 800-38C §A.2.2)：< 0xFF00 用 2 字节大端，否则 0xFFFE ‖ 4 字节大端 |
| `ccm_encrypt` | — | value(→) | Bytes&IntList&IntList&Bytes→Bytes | 已降格为过程（见下方说明）；密钥/输入与非/明文不变，tagLen 由过程参数给出 |
| `ccm_decrypt` | 1 | value(→) | Bytes&IntList&IntList&Bytes→Bytes | CCM-Decrypt(key, nonce, aad, 密文‖标签, tagLen) → 明文；按 §6.2 先 CTR 解密再重算标签比对，不符即抛错、不返回明文；TAGLEN 下拉 4-16 字节；附录 C Example 1/2 与篡改拒绝双语言通过 |

> `ccm_decrypt` 已降格为过程：ID 仍注册、旧工作区照旧打开，但工具箱不再列出，也不再计入活动块清单。替代链是 `data_byte_length` → `data_bytes_slice`（拆 C 与随文标签）→ `ccm_ctr` → `ccm_cbc_mac` → `ccm_counter_block` → `aes_encrypt_block` → `data_int_list_to_bytes` → `data_bytes_xor` → `data_bytes_equal`（配 `logic_negate` / `controls_if`）→ `ctrl_abort`，等效演示 [`procedures/CCM-Encrypt.json`](../../demos/procedures/CCM-Encrypt.json) 成功路径回出明文 `20212223`、篡改标签回 `TAG-REJECTED`；总览见[积木块总览](./INDEX.md#块层分层与组合下沉)。

> `ccm_encrypt` 也已降格为过程：ID 仍注册、旧工作区照旧打开，但工具箱不再列出、不计活动块。CCM 原语的 `TAGLEN` 从下拉字段改成**值输入**（`ccm_b0`/`ccm_cbc_mac`；`ccm_counter_block`/`ccm_ctr` 的死参数直接删掉），因此同一张过程图就能覆盖 t=4/6/8——加密过程 `CCM_Encrypt(key, nonce, aad, msg, tagLen)` 与解密过程对称。等效演示 [`procedures/CCM-Encrypt.json`](../../demos/procedures/CCM-Encrypt.json) 在一张图上跑附录 C 的 Example 1/2/3；旧工作区里字段存着的 t 由 `src/utils/migration/` 搬到 `data_value` 值块，密文不变（`migration.test.ts` 与 `deprecated-blocks.test.ts` 双向核对）。

## 磁盘加密 XTS (NIST SP 800-38E)

| 块 | 层 | 连接 | 输入→输出 | 说明 |
|----|----|------|----------|------|
| `xts_encrypt` | 1 | value(→) | Bytes&IntList&Bytes→Bytes | XTS-Encrypt(key, tweak, data) → 密文；key 为两个不同的 AES-128 密钥（32 字节），tweak 为 16 字节；数据单元 16 字节至 16 MiB，支持末尾部分块 ciphertext stealing。期望值属项目固定回归（非官方向量）：IEEE 1619-2007 未随仓库分发；64 字节整块与 16/17/31/47 字节数据单元的输出已由 `cryptography` 的 XTS 模式独立复算一致，另在 16–1024 字节的 18 种长度上做生成代码差分 |

> `xts_encrypt` 已降格为过程：ID 仍注册、旧工作区照旧打开，但工具箱不再列出，也不再计入活动块清单。替代链是 `data_byte_length` / `data_block_count`（长度与块数）→ `data_bytes_slice` → `aes_encrypt_block`（T = E_K2(tweak)）→ `ctrl_iterate` 内 `data_bytes_xor` / `aes_encrypt_block` / `data_bytes_concat`，并由 `xts_tweak_mul` 经 `data_bytes_to_int_list` / `data_int_list_to_bytes` 推进 tweak → `controls_if` 分支做密文窃取；key/tweak/数据单元不合法时用 `data_bytes_equal` + `controls_if` 直接跳到 `ctrl_abort` 中止（相等本身就是拒绝条件，不需要 `logic_negate`）。等效演示 [`procedures/XTS-Encrypt.json`](../../demos/procedures/XTS-Encrypt.json) 用基元搭出整块与密文窃取两条路径并保留拒绝路径；总览见[积木块总览](./INDEX.md#块层分层与组合下沉)。

## 轻量认证加密 ASCON (NIST SP 800-232)

| 块 | 层 | 连接 | 输入→输出 | 说明 |
|----|----|------|----------|------|
| `ascon_encrypt` / `ascon_decrypt` | 1 | value(→) | Bytes&IntList&IntList&Bytes→Bytes | Ascon-AEAD128 加解密；解密验证 128 位标签，错误标签拒绝；当前 Demo 是少量固定回归，未运行完整 1,089 项 AEAD KAT |
| `ascon_hash256` / `ascon_xof128` / `ascon_cxof128` | 1 | value(→) | Bytes[&Bytes][&Number]→Bytes | SP 800-232 Hash256、XOF128、CXOF128；输出长度单位为字节，CXOF 定制字符串最多 256 字节；空消息与 `abc` 定制字符串扩展 Demo 双语言通过 |
| `ascon_permute` | 1 | value(→) | Bytes&Number→Bytes | Ascon-p 置换：40 字节状态（5×64 位 lane，小端）+ 轮数 1–12 → 40 字节；SP 800-232 的初始化用 12 轮、关联数据与数据处理用 8 轮。它只做置换，不是 AEAD；零状态 p^12 的固定回归为 `08b1ebcf…d8e645d04` |

## 认证加密 GCM (NIST SP 800-38D)

| 块 | 层 | 连接 | 输入→输出 | 说明 |
|----|----|------|----------|------|
| `gcm_gf128_mul` | 1 | value(→) | IntList&IntList→IntList | GF(2¹²⁸) 块乘法 (SP 800-38D Algorithm 1)：两个 16 字节块，右移约定 + 0xE1 约化；GHASH 的构件 |
| `gcm_ghash` | 1 | value(→) | IntList&IntList&IntList→IntList | GHASH_H(A, C) (Algorithm 2)：16 字节分块 + 64 位长度块的多项式哈希，输出 16 字节散列 |
| `gcm_gctr` | 1 | value(→) | Bytes&IntList&Bytes→Bytes | GCTR_K(ICB, X) (Algorithm 3)：AES-128 计数器模式，加解密同一函数，ICB 由调用方派生 |
| `gcm_inc32` | 1 | value(→) | IntList→IntList | inc32 (§6.2)：只对最右 32 位模 2³² 加一，高位不动 |
| `gcm_j0` | 1 | value(→) | IntList&IntList→IntList | J0 派生 (§7.1 Step 1)：96 位 IV 拼 0³¹‖1，其它长度用 GHASH_H({}, IV) |
| `gcm_encrypt` | 1 | value(→) | Bytes&IntList&IntList&Bytes→Bytes | GCM-Encrypt(key, iv, aad, msg) → 密文‖128 位标签；GHASH（GF(2^128)，R=0xE1‖0^120）+ GCTR；iv 12 字节时 J0 = iv‖0^31‖1 否则 GHASH 派生；已核对向量：GCM 规范 Test Case 2/13（编号源自 GCM 规范）与 NIST ACVP AES-GCM 官方用例（tagLen=128）；SP 800-38D 正文与附录不含用例表 |

> `gcm_encrypt` 已降格为过程：ID 仍注册、旧工作区照旧打开，但工具箱不再列出，也不再计入活动块清单。替代链是 `aes_encrypt_block` → `data_bytes_to_int_list` → `gcm_j0` → `gcm_inc32` → `gcm_gctr` → `gcm_ghash` → `data_int_list_to_bytes` → `data_bytes_concat`，等效演示 [`procedures/GCM-Encrypt.json`](../../demos/procedures/GCM-Encrypt.json) 用基元搭出 TC13/TC2/TC3 的同一组 密文‖标签；总览见[积木块总览](./INDEX.md#块层分层与组合下沉)。
