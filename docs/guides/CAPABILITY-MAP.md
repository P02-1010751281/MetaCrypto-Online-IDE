# 密码能力地图

本页按用途梳理平台中的密码算法与可复用构件，并说明如何从 Blockly 积木走到用户侧验证和平台随机性测评。它是导航总览；具体积木接口、演示断言和标准原文分别以链接文档为准。

分类按主要用途组织。后量子密码（PQC）不是与“对称密码、散列、公钥”并列的算法用途：ML-KEM、ML-DSA 和 SLH-DSA 分别放在密钥封装或数字签名下，再标明其格基或散列基构造。量子密钥分发（QKD）不属于本平台的范围。

## 1. 如何理解能力状态

| 能力状态 | 能说明什么 | 不能据此推出什么 |
|---|---|---|
| Blockly 积木 | 工具箱中有对应积木；相关语言生成能力见[积木索引](../blocks/INDEX.md)和[标准覆盖矩阵](../standards/COVERAGE.md) | 不自动表示完整算法、所有参数或所有语言实现均已覆盖 |
| 演示与测试 | [演示目录](../../demos/README.md)列出工作区及登记的向量、性质断言或交叉验证 | 某个演示通过，只能说明其登记测试通过；不等于完整标准符合性或认证 |
| 标准参照 | [标准覆盖矩阵](../standards/COVERAGE.md)连接标准条目、原文、公式、伪代码、积木和演示 | 有标准文档不等于对应实现已完成或已验证 |
| 后端随机性测评 | 服务端隔离执行用户提交的 Python 生成器，由服务端流程生成待测样本、执行统计检测并生成报告 | 统计结果不证明熵源质量，也不等于密码模块认证 |

这四类信息相互补充，不应互相替代。

## 2. 算法能力总览

| 类别 | 子类别 / 功能 | 代表算法或构件 | 能做什么 | 使用指南与标准参照 |
|---|---|---|---|---|
| 对称密码 | 分组密码与工作模式 | AES、SM4；ECB、CBC、CTR、XTS | 表达分组变换及其模式组合 | [对称密码积木](../blocks/symmetric.md) · [覆盖矩阵](../standards/COVERAGE.md) |
| 对称密码 | 认证加密 | CCM、GCM、ASCON | 加密并验证密文与附加认证数据 | [对称密码积木](../blocks/symmetric.md) · [演示目录](../../demos/README.md) |
| 对称密码 | 序列密码 | ZUC、EEA3 | 生成密钥流并构造序列加密流程 | [序列密码积木](../blocks/zuc.md) · [覆盖矩阵](../standards/COVERAGE.md) |
| 公钥密码 | 密钥协商 | ECDH、X25519、SM2 密钥交换 | 由双方密钥材料导出共享秘密 | [公钥与椭圆曲线积木](../blocks/ecc-sbox.md) · [覆盖矩阵](../standards/COVERAGE.md) |
| 公钥密码 | 密钥封装（后量子、格基） | ML-KEM | 封装与解封装共享密钥 | [后量子密码积木](../blocks/post-quantum.md) · [演示目录](../../demos/README.md) |
| 公钥密码 | 数字签名 | RSA、ECDSA、EdDSA、SM2、SM9；ML-DSA（格基）、SLH-DSA（散列基） | 对消息签名并验证签名 | [公钥与椭圆曲线积木](../blocks/ecc-sbox.md) · [数论积木](../blocks/numtheory.md) · [后量子密码积木](../blocks/post-quantum.md) |
| 公钥密码 | 公钥加密 | RSA、SM2；McEliece/Goppa（仅教学构件） | RSA/SM2 用公钥加密、用对应私钥解密；McEliece/Goppa 演示编码与译码步骤 | [公钥与椭圆曲线积木](../blocks/ecc-sbox.md) · [后量子密码积木](../blocks/post-quantum.md) |
| 散列与 XOF | 固定长度摘要、可扩展输出 | SHA-2、SHA-3、SHAKE、SM3、Keccak | 计算摘要或按需生成输出 | [散列积木](../blocks/hash.md) · [覆盖矩阵](../standards/COVERAGE.md) |
| 消息认证 | 消息完整性与来源认证 | HMAC、CMAC、EIA3 | 生成或验证消息认证码；EIA3 是 ZUC 消息完整性算法 | [散列积木](../blocks/hash.md) · [对称密码积木](../blocks/symmetric.md) · [序列密码积木](../blocks/zuc.md) |
| 密钥派生 | 密钥材料派生 | HKDF、PBKDF2 | 从已有密钥材料派生用途明确的密钥 | [覆盖矩阵](../standards/COVERAGE.md) |
| 口令处理 | 口令散列 | Argon2 | 以可配置成本提高离线口令猜测难度 | [覆盖矩阵](../standards/COVERAGE.md) |
| 随机数 | 确定性随机比特生成与平台测评 | SP 800-90A HMAC-DRBG；项目 `gm_rng`（受其状态更新启发的 SM3-HMAC 教学示例） | 展示标准 DRBG 与项目教学示例；随机性测评由后端执行 | [覆盖矩阵](../standards/COVERAGE.md) · [演示目录](../../demos/README.md) |
| 数学与数据表示 | 可复用算法原语 | 有限域、多项式、矩阵、NTT、采样、编码、比特/字节转换 | 表达密码算法中的数学步骤与数据转换，不单独构成密码算法 | [数论积木](../blocks/numtheory.md) · [后量子密码积木](../blocks/post-quantum.md) |

表中列出的是能力入口，不是认证清单。每项的参数、生成语言和已验证范围请沿“覆盖矩阵”或“演示目录”核对。

### 2.1 接口是接口块，还是用积木拼出来的

工具有两类密码算法块。**原语块**只做一步（填充、压缩、NTT、点乘等）；**接口块**把一整套标准算法封装成单块，例如 `rsa_encrypt`、`sm2_sign`、`mldsa_sign`、`gcm_encrypt`。接口块能直接用，但有接口块不等于能用更低层积木拼出同一接口——后者才是本平台的能力边界。

当前已用原语拼出接口的工作区：

| 接口 | 工作区 |
|---|---|
| ML-KEM Encaps | `demos/procedures/ML-KEM-Encaps.json` |
| AES 单轮 | `demos/AES-Atomic-Round.json`、`demos/procedures/AES-Round.json` |
| SM4 轮 | `demos/SM4-Atomic-Round.json`、`demos/procedures/SM4-Round.json` |
| SHA-256、SM3 | `demos/procedures/SHA256-Hash.json`、`SM3-Hash.json` |
| ECB / CBC / CTR 模式 | `demos/procedures/Mode-*.json` |
| EIA3 | `demos/procedures/EIA3.json` |

以下接口目前只有接口块，没有逐原语拼装的工作区或模板：RSA、SM2、SM9、ECDSA、EdDSA、X25519、ECDH、ML-DSA、SHA-224/384/512、SHA3-224/384/512、HMAC-SHA-256、Argon2、PBKDF2、DRBG。要补齐这些，需要先补中间层原语（如 RSA 的 PKCS#1/OAEP 编码链、SM2 的 KDF 与派生链、ML-DSA 的拒绝采样与 hint 链）和对应模板。GCM、CCM、XTS、HKDF 与 SHA3-256 已有逐原语组合（`demos/procedures/GCM-Encrypt.json`、`CCM-Encrypt.json`、`XTS-Encrypt.json`、`HKDF-SHA256.json`、`SHA3-Hash.json`），不再计入本清单。

## 3. 各类能力与适用边界

### 3.1 对称密码

对称密码包括分组密码、工作模式、认证加密和序列密码。AES、SM4 是分组密码；ECB、CBC、CTR、XTS 是模式；CCM、GCM、ASCON 提供认证加密；ZUC 与 EEA3 属于序列加密。它们解决的问题不同，不能把模式或认证加密构造当作新的分组密码。

AES 演示包含单轮原语链，不能据此声称演示了完整 AES-128 加密接口。ZUC、GCM、CCM、XTS 和 ASCON 的具体演示及测试范围见[演示目录](../../demos/README.md)与[覆盖矩阵](../standards/COVERAGE.md)。

Metacrypto 后端另有 DES 已知明文密钥区间搜索演示；它是密码分析教学功能，不是 DES 加密积木或生产加密方案。[NIST 已认定 DES 强度不足以保护政府信息](https://csrc.nist.gov/news/2004/proposed-withdrawal-of-fips-for-the-des-and-reques)，DES 不应用于新的生产数据保护。

### 3.2 公钥密码：按用途比较经典与后量子方案

| 用途 | 经典构造 | 后量子构造 | 当前演示范围提示 |
|---|---|---|---|
| 密钥建立 | ECDH、X25519、SM2 密钥交换 | ML-KEM（格基密钥封装机制） | 密钥协商与 ML-KEM 密钥封装采用不同协议接口；ML-KEM 演示覆盖登记的参数与流程，不代表所有参数集 |
| 数字签名 | RSA、ECDSA、EdDSA、SM2、SM9 | ML-DSA（格基）、SLH-DSA（散列基） | RSA 和 ML-DSA 有登记测试；SLH-DSA 演示覆盖若干结构和性质，不代表完整参数族或完整 KAT |
| 公钥加密 | RSA、SM2 | McEliece/Goppa（仅教学构件） | RSA 演示采用教学用 PKCS#1 v1.5 流程；McEliece/Goppa 仅演示数学与译码步骤，不代表完整密码系统 |

后量子是面向量子攻击模型的安全目标分类；“格基、散列基、纠错码”描述构造依据。ML-KEM 属于格基密钥封装，ML-DSA 属于格基签名，SLH-DSA 属于散列基签名。三者用途不同，不能仅按“后量子”合并成同一种算法。

### 3.3 散列与可扩展输出

SHA-2、SHA-3、SM3 提供固定长度摘要；SHAKE 提供可扩展输出，Keccak 是相关置换构造。散列和 XOF 也会作为其他算法的构件，但有散列积木不代表已实现所有依赖散列的完整协议或签名方案。

### 3.4 消息认证与完整性

HMAC、CMAC 和 EIA3 用于消息完整性/认证。EIA3 基于 ZUC，属于消息完整性算法，不是加密算法。各项已登记的向量和参数范围以[演示目录](../../demos/README.md)为准。

### 3.5 密钥派生与口令散列

HKDF、PBKDF2 用于派生密钥；Argon2 用于口令散列。它们不是加密算法，也不能互相替代。具体输入限制、参数和测试向量见[覆盖矩阵](../standards/COVERAGE.md)。

### 3.6 随机数生成与平台测评

SP 800-90A 定义 HMAC-DRBG 确定性随机比特生成机制。Blockly 的 `gm_rng` 是受 HMAC_DRBG 状态更新启发的项目自定义 SM3-HMAC 教学示例，不是 SP 800-90A DRBG 实现。平台测评时，用户提交 Python 生成器与参数；后端在隔离环境中执行生成器，再对生成的样本运行登记的统计检测并生成报告。前端用于编辑和用户侧试验，以及提交任务、查看报告；不会依据浏览器生成的样本给出平台测评结论。

Blockly 的 `gm_rng` 仅为可复现教学示例；它不采集或验证熵源，也不声明符合 GM/T 0103、GM/T 0105 或 SP 800-90A。

统计检测针对给定样本和配置，不证明随机源的熵、抗攻击能力或密码模块合规性。测试项与判定边界见[随机数标准覆盖](../standards/COVERAGE.md)及项目的随机性测评说明。

### 3.7 数学、采样与编码原语

有限域、多项式、矩阵、NTT、采样、位/字节转换和编码是多种算法共享的构件，尤其常见于格基和纠错码算法。它们帮助表达算法步骤，但单独的数学构件不等于完整 ML-KEM、ML-DSA、SLH-DSA 或 McEliece 实现。块类型和连接规则见[用户指南](./USER-GUIDE.md)，端口与生成细节见积木索引及对应标准条目。

## 4. 从积木到验证与平台测评

1. **选择算法类别。** 从[积木索引](../blocks/INDEX.md)进入对应主题，先确认算法用途、输入类型和限制。
2. **搭建流程。** 在 Blockly 中连接积木；跨算法构件复用时，按端口类型和标准数据表示进行转换。
3. **生成并运行代码。** 选择 Python 或 JavaScript 生成代码，在用户侧运行环境中检查行为。代码生成供实验与学习使用，不会自动产生平台测评结论。
4. **复现演示。** 导入[演示工作区](../../demos/README.md)，并按该项登记的标准向量、性质断言或交叉验证检查；不要把固定输入结果误读为标准向量。
5. **提交随机性测评。** 如需平台统计报告，提交 Python 生成器和测评参数；后端在隔离环境中运行生成器并产生样本，再执行检测、记录参数与结果。该流程只针对随机性测评，不替代其他算法的验证。

## 5. 教学、科研与生产使用边界

| 使用目标 | 当前适合做什么 | 必须补齐的证据/能力 |
|---|---|---|
| 教学 | 用积木观察算法结构、生成代码、运行登记的演示与测试向量 | 明确区分原语、算法片段和完整算法；演示结果仅适用于其登记的输入和断言 |
| 科研 | 将平台用于受控实验、算法教学研究或实现对比的起点 | 固定源码版本、标准/向量来源、参数、随机种子或样本、依赖与硬件环境；保留原始结果、日志和重复实验。现有记录尚未覆盖所有算法的统一复现清单 |
| 生产 | 可用作设计参考或原型，不得直接把 Blockly 生成代码或平台统计报告当成生产安全结论 | 需要目标标准的完整测试、威胁模型、密钥与熵管理、侧信道/实现安全评估和独立验证。目前没有 MetaCrypto Online IDE 算法实现列入 [NIST CAVP 已验证结果](https://csrc.nist.gov/Projects/cryptographic-algorithm-validation-program)，也未取得 [CMVP/FIPS 140-3 密码模块验证证书](https://csrc.nist.gov/projects/cryptographic-module-validation-program)；平台不对熵源作认证 |

后端随机性统计检测属于样本诊断层，提供 GM/T 0005-2021（默认）与 NIST SP 800-22 Rev.1a（`testSuite=nist`，当前限 10⁶ bit 档）两套并列检测组合，判定口径相同、项目清单与参数不同，报告不可互相套用。NIST SP 800-22 不能替代 SP 800-90A/B/C 对 DRBG、熵源及完整随机比特生成器的适用评估；算法向量测试也不能替代密码模块验证。NIST 组合已与 NIST STS 参考实现在同一份 e 数据上逐项交叉核对（15 项中 14 项逐位一致，线型复杂度差 1.4×10⁻⁴ 源于参考实现 π₀ 印刷差异）。具体范围和路线见[标准覆盖矩阵](../standards/COVERAGE.md)及项目中的开发/评测说明。

## 6. 范围说明

- 积木可用、代码可生成、演示通过和标准原文齐全，是四种不同状态。
- 演示只覆盖其登记的输入、参数、向量或性质；需要了解未覆盖项时查[标准覆盖矩阵](../standards/COVERAGE.md)。
- 平台随机性统计报告不构成 CAVP 算法验证结果，也不证明 CMVP/FIPS 140-3 密码模块通过验证或熵源质量。
- AI 产出一律是候选：模型起草的块、模板、文档或攻击参数都必须过确定性门禁（官方向量、`verify:all`、双语言比对）才进入仓库；AI 输出不作为证据来源，也不写进报告或认证材料。见[调研：ShannonProver 与 AI 接入](../research/CRYPTO-RESEARCH-2026-10-16.md)。
- 外部形式化证明工具（如 EasyCrypt 上的 ShannonProver）只能在给定模型下证明协议级定理，既不管生成代码的实现正确性，也不构成认证；本项目当前对生成代码的证据是官方向量与交叉实现比对（测试，非证明）。
- 本页所称后量子密码不包括量子密钥分发等量子通信技术。

## 7. 按目的继续阅读

- **开始使用：**[用户指南](./USER-GUIDE.md) · [分步教程](./TUTORIALS.md) · [分步拼装指南](../build/INDEX.md)（每个函数怎么拼）· [Blockly 使用指南](./BLOCKLY-GUIDE.md) · [演示指南](./DEMO.md)
- **查找积木：**[积木索引](../blocks/INDEX.md) · [对称密码](../blocks/symmetric.md) · [公钥与椭圆曲线](../blocks/ecc-sbox.md) · [散列](../blocks/hash.md) · [后量子密码](../blocks/post-quantum.md) · [数论与编码](../blocks/numtheory.md) · [序列密码](../blocks/zuc.md)
- **核对依据与测试：**[标准覆盖矩阵](../standards/COVERAGE.md) · [标准文档状态](../standards/DOCUMENT-STATUS.md) · [演示工作区和验证清单](../../demos/README.md)
