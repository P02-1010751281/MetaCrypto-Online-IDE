# 积木块总览与标准依据入口


**总块数**: 288 个唯一自定义块类型（29 个模板注册项，其中 3 个重叠；合并去重后 314 个类型）

本页是积木块文档的总览，不按篇幅表示能力权重。分类详情页使用统一的证据入口：标准原文与结构化条目说明规范内容，编辑器工具箱和代码生成说明实际可用的块，演示工作区说明可执行范围，覆盖矩阵和边界说明负责区分“已实现”“教学子集”和“尚未覆盖”。

## 阅读路径

```text
积木块总览（本页）
  → 分类详情（对称/散列/公钥/序列/后量子/数学与编码）
    → 标准原文与结构化条目
    → 源码、Demo 与测试
    → 覆盖矩阵与缺项边界
```

## 分类详情与统一证据入口

| 分类 | 详情页 | 标准/原文入口 | 实现与可执行入口 | 覆盖边界 |
|------|--------|---------------|------------------|----------|
| 分组密码、模式与 AEAD | [symmetric.md](symmetric.md) | FIPS 197、GB/T 32907、SP 800-38 系列 | 工具箱与 AES/SM4/模式工作区 | 原子轮、模式和选定向量；完整接口按算法/模式分别核对 |
| 哈希、XOF 与海绵 | [hash.md](hash.md) | FIPS 180-4、FIPS 202、GB/T 32905、FIPS 198-1 | 工具箱与 SHA/SM3/HMAC 工作区 | 哈希、XOF、HMAC 和部分后量子哈希构件；参数与封装逐项核对 |
| 经典公钥与椭圆曲线 | [ecc-sbox.md](ecc-sbox.md)、[numtheory.md](numtheory.md) | FIPS 186-5、RFC 5903/7748/8032、GB/T 32918/38635、RFC 8017 | 工具箱与签名/加密工作区 | 选定曲线、编码和协议链；不泛化为所有参数集 |
| 流密码 | [zuc.md](zuc.md) | GB/T 33133、3GPP EEA3/EIA3 相关依据 | 工具箱与 EEA3/EIA3 工作区 | ZUC 密钥流、EEA3 教学链和 EIA3 MAC 向量覆盖；不代表认证 |
| 后量子密码 | [post-quantum.md](post-quantum.md) | FIPS 203/204/205、McEliece/Goppa 参考 | 工具箱与 ML-KEM/ML-DSA/SLH-DSA/纠错码工作区 | 公共构件、选定算法链和教学原语；不宣称完整参数族或认证 |
| 数学、编码与通用构件 | [bitwise-logic.md](bitwise-logic.md)、[int16.md](int16.md)、[int32.md](int32.md)、[int64.md](int64.md)、[data-encoding.md](data-encoding.md)、[ecc-sbox.md](ecc-sbox.md)、[numtheory.md](numtheory.md) | 对应算法标准及 [覆盖矩阵](../standards/COVERAGE.md) | 工具箱与数学/编码工作区 | 为多类算法提供可组合构件，不单独等同于密码方案 |

## 证据入口的含义

| 证据层 | 入口 | 能证明什么 | 不能证明什么 |
|--------|------|------------|--------------|
| 规范证据 | 标准目录的原文、PDF 与结构化条目 | 标准定义、公式、伪代码、条款位置 | 项目实现已经完整或通过认证 |
| 实现证据 | 编辑器工具箱与本页分类详情 | 有哪些块、输入输出和代码生成 | 所有参数集、侧信道安全或正式认证 |
| 可执行证据 | 演示工作区及其登记的依据 | 样例输入、向量、性质和固定回归 | 生产安全性、完整标准覆盖或后端测评结论 |
| 平台后端测评报告 | 平台后端任务报告 | 样本、参数、检测结果和判定边界 | 前端页面、块存在或演示通过本身 |

分类详情页中的“证据入口”只用于导航和限定结论；最终标准定位以标准目录的 source、结构化条目和 PDF 为准，不能用项目实现反推标准原文。

## 图例

| 符号 | 含义 |
|------|------|
| **层** | 1-原子原语 / 2-便利组合 / 3-一键封装 |
| **连接形式** | `value(→)` 输出块 / `stmt(→→)` 语句块 |
| **类型** | 输入→输出 setCheck/setOutput 类型 |

## 标准映射

| 标准号 | 简称 | 文档目录 |
|--------|------|---------|
| FIPS 197 | FIPS 197 (AES) | `fips197-AES/` |
| FIPS 180-4 | FIPS 180-4 (SHA-2) | `fips180-4-SHA2/` |
| FIPS 202 | FIPS 202 (SHA-3) | `fips202-SHA3/` |
| FIPS 203 | FIPS 203 (ML-KEM) | `fips203-ML-KEM/` |
| FIPS 204 | FIPS 204 (ML-DSA) | `fips204-ML-DSA/` |
| FIPS 205 | FIPS 205 (SLH-DSA) | `fips205-SLH-DSA/` |
| McEliece | McEliece / Goppa 码 | `mceliece-goppa/` |
| RFC 8017 | RFC 8017 (PKCS#1 RSA) | `rfc8017-pkcs1/` |
| RFC 5903 | RFC 5903 (ECDH) | `rfc5903-ecdh/` |
| GB/T 32907-2016 | 信息安全技术 SM4 分组密码算法 | `gbt32907-SM4/` |
| GM/T 0002-2012 | SM4 分组密码算法（独立行业标准记录；本目录未收录原文） | — |
| GB/T 32905-2016 | 信息安全技术 SM3 密码杂凑算法 | `gbt32905-SM3/` |
| GM/T 0004-2012 | SM3 密码杂凑算法（独立行业标准记录；本目录未收录原文） | — |
| GB/T 33133 | GB/T 33133 (ZUC) | `gbt33133-ZUC/` |
| NIST SP 800-38 | SP 800-38 (分组模式) | — |
| RFC 5869 | RFC 5869 (HKDF) | — |
| NIST SP 800-38A | SP 800-38A (分组模式) | `sp800-38a-modes/` |
| NIST SP 800-38D | SP 800-38D (GCM) | `sp800-38d-gcm/` |
| FIPS 198-1 | FIPS 198-1 (HMAC) | `fips198-1-hmac/` |
| FIPS 186-5 | FIPS 186-5 数字签名标准（ECDSA、RSA 密钥生成与素性测试参照） | `fips186-5-ecdsa/` |
| NIST SP 800-132 | SP 800-132 (PBKDF2) | `sp800-132-pbkdf2/` |
| RFC 2315 | RFC 2315 (PKCS#7) | `rfc2315-pkcs7/` |
| RFC 4648 | RFC 4648 (Base64) | `rfc4648-base64/` |
| SP 800-90A | SP 800-90A (DRBG) | `sp800-90a-drbg/` |
| SEC 2 | SEC 2 (ECC) | — |

GB/T 与 GM/T 条目是不同标准记录。标准信息公共服务平台将这些条目列为“相近标准”，不代表标准号相同、相互替代或认证要求自动等同。本目录的 SM4/SM3 原文与结构化拆分分别依据 GB/T 32907-2016、GB/T 32905-2016；产品认证规则若引用 GM/T 0002 或 GM/T 0004，须单独核对适用版本与检测范围。参见官方记录：[GB/T 32907](https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=7803DE42D3BC5E80B0C3E5D8E873D56A)、[GM/T 0002](https://std.samr.gov.cn/hb/search/stdHBDetailed?id=8B1827F22B99BB19E05397BE0A0AB44A)、[GB/T 32905](https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=45B1A67F20F3BF339211C391E9278F5E)、[GM/T 0004](https://std.samr.gov.cn/hb/search/stdHBDetailed?id=8B1827F20133BB19E05397BE0A0AB44A)。

## 按能力家族（对应 17 个运行时工具箱类目）

| 能力家族 / 工具箱类目 | 代表范围 | 文档 |
|------|------|------|
| 控制流与 Blockly 内置块 | 迭代、变量、数学、数组（基础变量、基础数学为纯内置；控制流编排、数组空间为混用） | — |
| 数据处理与转换 | 字节/位/编码/种子/长度处理 | [data-encoding.md](data-encoding.md) |
| 位运算与 S-Box | 逻辑、移位、替换、32 / 64 位整数传值与字节加载/存储、算法预设 | [bitwise-logic.md](bitwise-logic.md)、[int16.md](int16.md)、[int32.md](int32.md)、[int64.md](int64.md)、[ecc-sbox.md](ecc-sbox.md) |
| 散列、XOF 与填充 | SHA-2、SHA-3、SHAKE、SM3、HMAC | [hash.md](hash.md) |
| 对称密码与分组模式 | AES、SM4、模式、MAC 与 AEAD | [symmetric.md](symmetric.md) |
| 公钥与椭圆曲线 | RSA、ECDH、ECDSA、EdDSA、SM2、SM9 | [ecc-sbox.md](ecc-sbox.md)、[numtheory.md](numtheory.md) |
| 序列密码 | ZUC 状态变换、密钥流、EEA3/EIA3 | [zuc.md](zuc.md) |
| 后量子密码 | ML-KEM/ML-DSA、SLH-DSA 与纠错码教学构件 | [post-quantum.md](post-quantum.md) |
| 数学、编码与函数模板 | NTT、有限域、多项式、通用编码及 29 个模板注册项 | [numtheory.md](numtheory.md)、[data-encoding.md](data-encoding.md) |

> 本表归纳能力家族，不逐一对应工具箱类别，也不提供可相加的小计；NTT 等共享原语会在多个算法族中复用。完整类型总数以 `ALL_BLOCK_TYPES` 的递归去重结果为准。

## 块层分层与组合下沉

块层按「能不能由已注册基元逐个接出」分三类，不按算法名分：

| 层次 | 判定 | 例子 |
|------|------|------|
| 不可约基元 | 标准里就是一个不可再分步骤，或实现依赖它才有意义 | `aes_encrypt_block`、`gcm_ghash`、`hmac_sha256`、`sha256_compress` |
| 可下沉复合块 | 标准里是若干已暴露步骤的串联，输入输出都能由基元接出来 | `hkdf` = `hkdf_extract` → `hkdf_expand`（RFC 5869 §2） |
| 过程组合（procedure） | 用户在工作区里用 `procedures_defreturn` 把基元串成函数，演示即其载体 | `demos/procedures/AES-Whole.json`、`demos/procedures/HKDF-SHA256.json` |

已降格的块**不删除**：ID 仍注册、生成器仍可用，已保存的工作区和历史演示照旧打开，只是不再出现在工具箱里；替代链与等效演示见下表。登记表在 `src/blocks/deprecated.ts`，是工具箱过滤与本页状态的唯一事实源。

| 已降格块 | 标准依据 | 替代基元链 | 状态 |
|------|------|------|------|
| `hkdf` | RFC 5869 §2（Extract 再 Expand） | `hkdf_extract` → `hkdf_expand` | 已下沉：工具箱不再列出；演示 `demos/procedures/HKDF-SHA256.json` 用基元搭出同一结果 |
| `mode_ecb_encrypt` | SP 800-38A §6.1（逐分组加密） | `data_bytes_pad` → `data_bytes_slice` → `aes_encrypt_block` → `data_bytes_concat` | 已下沉：工具箱不再列出；演示 `demos/procedures/Mode-ECB.json` 用基元搭出同一密文 |
| `mode_ecb_decrypt` | SP 800-38A §6.1（逐分组解密） | `data_bytes_slice` → `aes_decrypt_block` → `data_bytes_concat` | 已下沉：工具箱不再列出；演示 `demos/procedures/Mode-ECB.json` 用基元搭出同一明文 |
| `mode_cbc_encrypt` | SP 800-38A §6.2（C_i = E_K(P_i ⊕ C_{i-1})） | `data_bytes_slice` → `data_bytes_xor` → `aes_encrypt_block` → `data_bytes_concat` | 已下沉：工具箱不再列出；演示 `demos/procedures/Mode-CBC.json` 用基元搭出同一密文 |
| `mode_ctr_encrypt` | SP 800-38A §6.5（计器模式） | `aes_encrypt_block` → `data_bytes_xor` → `data_bytes_increment` | 已下沉：工具箱不再列出；演示 `demos/procedures/Mode-CTR.json` 用基元搭出同一密文 |
| `ccm_decrypt` | SP 800-38C §6.2（CTR 解密 + CBC-MAC 重算 + 标签比对） | `data_byte_length` → `data_bytes_slice` → `ccm_ctr` → `ccm_cbc_mac` → `ccm_counter_block` → `aes_encrypt_block` → `data_int_list_to_bytes` → `data_bytes_xor` → `data_bytes_equal` → `logic_negate`/`controls_if` → `ctrl_abort` | 已下沉：工具箱不再列出；演示 `demos/procedures/CCM-Encrypt.json` 成功路径回出明文、篡改标签回 `TAG-REJECTED` |
| `ccm_encrypt` | SP 800-38C §6.1（B0 → CBC-MAC → CTR → T = MSB_t(X ⊕ S0) → C‖T） | `ccm_cbc_mac` → `ccm_ctr` → `ccm_counter_block` → `data_int_list_to_bytes` → `aes_encrypt_block` → `data_bytes_xor` → `data_bytes_slice` → `data_bytes_concat`（tagLen 为值输入） | 已下沉：工具箱不再列出；演示 `demos/procedures/CCM-Encrypt.json` 用同一张图跑附录 C 的 t=4/6/8，由 `scripts/build-demo-ccm.py` 生成、`npm run demo:ccm:check` 校验 |
| `gcm_encrypt` | SP 800-38D §7.1（H → J0 → C = GCTR(inc32(J0), P) → S = GHASH(A, C) → T = S ⊕ E(J0) → C‖T） | `aes_encrypt_block` → `data_bytes_to_int_list` → `gcm_j0` → `gcm_inc32` → `gcm_gctr` → `gcm_ghash` → `data_int_list_to_bytes` → `data_bytes_concat` | 已下沉：工具箱不再列出；演示 `demos/procedures/GCM-Encrypt.json` 用基元搭出同一条 密文‖标签 |
| `cmac_mac` | SP 800-38B §6.2（子密钥 + 末块掩码 + CBC-MAC） | `cmac_subkeys` → `data_bytes_slice` → `cmac_last_mask` → `ctrl_iterate` → `data_bytes_xor` → `aes_encrypt_block`（空消息 n=1 的分支用 `controls_if`） | 已下沉：工具箱不再列出；演示 `demos/procedures/CMAC-AES.json` 用基元搭出同一标签 |
| `sha3_hash` | FIPS 202 §4 / §6（pad10*1 0x06 + 吸收 + 挤压） | `keccak_state_init` → `sponge_pad` → `sponge_absorb` → `sponge_squeeze` | 已下沉：工具箱不再列出；演示 `demos/procedures/SHA3-Hash.json` 用海绵基元搭出同一结果 |
| `xts_encrypt` | SP 800-38E / IEEE 1619（T·α 逐块推进 + 末尾密文窃取） | `data_byte_length` → `data_block_count` → `data_bytes_slice` → `aes_encrypt_block`（T = E_K2(tweak)）→ `ctrl_iterate`（`data_bytes_xor` / `aes_encrypt_block` / `data_bytes_concat`，`xts_tweak_mul` 经显式转换推进 tweak）→ `controls_if`（密文窃取）→ `ctrl_abort`（非法输入） | 已下沉：工具箱不再列出；演示 `demos/procedures/XTS-Encrypt.json` 用基元搭出同一密文（整块与密文窃取两条路径），由 `scripts/build-demo-xts.py` 生成、`npm run demo:xts:check` 校验 |

迁移规则：

1. 新工作区用基元链，或从「演示」面板打开对应演示副本再改；
2. 旧工作区不必改，块照旧打开并出码；
3. 等价性由 `tests/unit/deprecated-blocks.test.ts` 钉住——同一组官方向量下，复合块与基元链在 JavaScript / Python 两端的执行输出逐字节相同（HKDF：RFC 5869 §A.1、§A.3；SHA3-256：`"abc"` 与 135 字节 rate 边界；CMAC-AES：RFC 4493 §4 的 0/16/40/64 字节消息；GCM：TC13/TC1/TC2；XTS：IEEE 1619 的 64 字节向量与 47 字节密文窃取；CCM：附录 C 的 Example 1/2/3），该测试同时要求每个降格条目都有等价用例。

至此块层不再有需要下沉的复合块。`ccm_encrypt` 之所以能在这轮下沉，是因为把 CCM 原语的 `TAGLEN` 从下拉字段改成了**值输入**：`ccm_b0` 与 `ccm_cbc_mac` 用值输入（SP 800-38C §5.1 的 t，偶数 4–16），`ccm_counter_block` 与 `ccm_ctr` 上不参与计算的 `TAGLEN` 直接删掉。这样一张过程图就能覆盖附录 C 的 t=4/6/8（`CCM_Encrypt` 与 `CCM_Decrypt` 都以 tagLen 为参数），不必为每个取值复制一份图。旧工作区里字段中存着的 t 由 `src/utils/migration/` 搬到连好的 `data_value` 块，密文不变（`migration.test.ts` 正反用例 + `deprecated-blocks.test.ts` 三组向量逐字节等价）。

`ccm_decrypt` 的失败路径曾经是这条线的缺口：它要在标签不符时中止，而画布上原本没有中止手段。补上 `data_bytes_equal`（逐字节比较，长度不等返回 false）与 `ctrl_abort`（JS `throw` / Python `raise`）之后，这条端点已经整条下沉，成功与拒绝两条路径都在演示里登记。

SHA-256 的逐块迭代不是块下沉（没有对应的复合块）：演示 `demos/procedures/SHA256-Hash.json` 的 `SHA256_Hash` 过程已经改成「填充 → 数块 → 逐块调度/压缩 → 状态转字节」的整条 FIPS 180-4 §6.2.2 链路，单块与两块各一条官方向量。
