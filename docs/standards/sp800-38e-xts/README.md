# NIST SP 800-38E — XTS 磁盘加密模式

标准原文提取参考：[00-Standard-Source.md](./00-Standard-Source.md)。

来源: NIST SP 800-38E — Recommendation for Block Cipher Modes: XTS-AES Mode
      PDF: [NIST.SP.800-38E.pdf](./NIST.SP.800-38E.pdf)

## 关键算法

- **AES-XTS**: XEX-based Tweaked-codebook mode with ciphertext Stealing
- 专为磁盘/存储加密设计，支持独立扇区加解密

## 文档文件

- `01-XTS.md` — XTS 算法参考
- `NIST.SP.800-38E.pdf` — 标准原文

## 实现状态

✅ 已实现：`xts_encrypt` 支持整块与末尾部分块 ciphertext stealing；拒绝相同 K1/K2，数据单元限制为 16 字节至 16 MiB。tweak 的 `α` 加倍另有独立块 `xts_tweak_mul`（GF(2¹²⁸) 乘 x），其进位分支由 `XTS_TWEAK_MUL` 过程与 `cmac-xts-primitives-contract.test.ts` 双向核对。Demo 核对 16、17、31、47 字节输入，期望值属项目固定回归（非官方向量）；这 5 条输出（含 64 字节整块）已由 `cryptography` 的 XTS 模式独立复算一致（`tests/unit/demo-vector-crosscheck.test.ts`），并在 16–1024 字节的 18 种长度 × 2 组 tweak 上与演示生成的 JS/Python 代码逐字节一致（`tests/unit/xts-demo-differential.test.ts`），但 IEEE 1619-2007 为付费文档且未随仓库分发，故仍不登记为官方向量。XTS 子密钥相同需在使用前拒绝，依据 [NIST FIPS 140-3 Implementation Guidance C.I](https://csrc.nist.gov/csrc/media/Projects/cryptographic-module-validation-program/documents/fips%20140-3/Archived/FIPS%20140-3%20IG%20%5B2024-12-20%5D.pdf)。Demo：`demos/procedures/XTS-Encrypt.json`。该回归不是 NIST 认证测试。

## 函数/原语索引

- [01-XTS.md](./01-XTS.md)：XTS 总览
- [02-Tweak.md](./02-Tweak.md)：tweak 与有限域加倍
- [03-Data-Unit.md](./03-Data-Unit.md)：数据单元与 ciphertext stealing 边界

<!-- standard-body:start -->

## 标准内容

本目录对应 **NIST SP 800-38E — XTS 磁盘加密模式**，按标准条款拆分为 3 个结构化条目，覆盖 「NIST SP 800-38E — XTS-AES 参考」、「XTS — tweak 与有限域加倍原语」、「XTS — 数据单元与 ciphertext stealing 边界」。每个条目页给出标准定位、原文出处、公式或伪代码，以及对应积木块与验证边界。

| 结构化条目 | 内容 | 项目状态 |
|---|---|---|
| [NIST SP 800-38E — XTS-AES 参考](./01-XTS.md) | NIST SP 800-38E — XTS-AES 参考 | 已映射为 `xts_encrypt`（整块与末尾部分块 ciphertext stealing；不代表完整标准覆盖） |
| [XTS — tweak 与有限域加倍原语](./02-Tweak.md) | XTS — tweak 与有限域加倍原语 | 已映射为 `xts_tweak_mul`（GF(2¹²⁸) 乘 x） |
| [XTS — 数据单元与 ciphertext stealing 边界](./03-Data-Unit.md) | XTS — 数据单元与 ciphertext stealing 边界 | 已映射为 `xts_encrypt`（16 字节至 16 MiB，含 ciphertext stealing；无解密块） |

## 实现与验证映射

| 积木块 | 规范语义范围 | 已登记验证入口 | 边界（本行不能证明什么） |
|---|---|---|---|
| `xts_tweak_mul` | SP 800-38E / IEEE 1619 tweak ×α | `cmac-xts-primitives-contract.test.ts` 双语言核对 0、低位 1 与最高位进位（0x87 约化）三个手算样例；同一工作区的 `XTS_TWEAK_MUL` 过程核对 `0^120‖0x80 → 0x87‖0…0` | 三个样例的接口契约；不覆盖多块 tweak 序列或 XTS 端点到其它向量 |
| `xts_encrypt` | IEEE 1619-2007 / SP 800-38E XTS（AES-128，32 字节 key 拆成两个半钥、16 字节 tweak） | `procedures/XTS-Encrypt.json` 为 `cross-implementation`：使用 IEEE 1619-2007 的经典向量（来源文档付费且未随仓库分发），并覆盖 17/31/47 字节消息的密文窃取路径、拒绝两半相同的 key 与短于一个分组的消息；64 字节整块与 16/17/31/47 字节数据单元的输出由 `cryptography` 的 XTS 模式独立复算一致，并在 16–1024 字节的 18 种长度 × 2 组 tweak 上做生成代码差分；输出容器由 `symmetric-bytes-output-contract.test.ts` 核对 | 不登记为官方向量；复算与差分覆盖所列 5 条登记向量与 18 种长度，不覆盖侧信道 |

示例工作区：`demos/procedures/XTS-Encrypt.json`（另含 `XTS_TWEAK_MUL` 原语过程）；搭建指南：[对称密码与工作模式 § XTS-Encrypt](../../build/symmetric.md#xts-encrypt)。

以上是当前实现与回归范围，不代表已通过认证或完成完整标准测试；逐块证据与缺项见[标准符合性对象清单](../CONFORMANCE-INVENTORY.md)。

<!-- standard-body:end -->
