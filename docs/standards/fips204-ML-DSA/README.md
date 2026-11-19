# FIPS 204 — 全算法索引

标准原文提取参考：[00-Standard-Source.md](./00-Standard-Source.md)。

来源: NIST FIPS 204 — Module-Lattice-Based Digital Signature Standard
      https://csrc.nist.gov/pubs/fips/204/final      (2024-08-13)

## NIST 潜在勘误跟踪

NIST 发布页自 2024-09-20 起持续登记 FIPS 204 的潜在更正，列表最后更新于 2026-07-31。发布页链接的[潜在更新表](./fips-204-potential-updates.xlsx)（本仓库于 2026-11-18 获取）共 12 条，按性质分五类：

- **文字与公式表述（6 条）**：§2.5/§7.5 的 NTT 说明把 `ζ_j` 写成对 `w` 的二次求值（应只求值一次）；§6.2/§6.3 两处句中的消息应为 `M′` 而非 `M`；§3.3 的 `c̃` 应为 `µ ‖ w1`（算法 7 已如此）；§6 有若干处把多项式向量写成多项式，且 `PowerTwoRound` 应为 `Power2Round`；§7 关于 `w1Encode` 调用位置应指内部签名/验签算法；§5 的 `NULL` 记为 `⊥`。
- **返回约定（1 条）**：§5.3 算法 3 第 2 步返回 `⊥`，改为返回 `false`。
- **范围与附录（2 条）**：§7.4 算法 40（UseHint）输出 `r1` 的真实上界为 `(q−1)/2γ2 − 1`，比原文少 1；附录 A 的 Montgomery 归约描述与 Dilithium 参考实现不一致（输入上界应为开区间、`t` 应取有符号表示并符号扩展、输出绝对值界应小于 `q` 而非 `2q`）。
- **参数表（1 条）**：表 1 的 Repetitions 应为 4.36 / 5.14 / 3.91（原 4.25 / 5.1 / 3.85），表 3 内部签名最小迭代上限相应为 821（原 814）。
- **文档内部（2 条）**：若干算法与脚注的文档内链接失效；§2 缩写表里的 AES 在正文未被使用，将删除。

对本目录的影响：这些条目都没有改变 2024 正式版算法的可执行步骤，ACVP 向量核对与生成器语义不受影响；唯一需要继续跟踪的是附录 A 的 Montgomery 归约描述——[49-MontgomeryReduce.md](./49-MontgomeryReduce.md) 按**发布文本**拆分，不据附录 A 的旧描述改写实现语义，若 NIST 正式发布勘误再复核。NIST 表格明确说明这些是**潜在更正**，不是正式变更，也不引入新技术要求；source 与算法拆分页继续忠实记录 2024 正式版，不把潜在修订混入原文。投稿或发布前应再次核对 [NIST FIPS 204 发布页](https://csrc.nist.gov/pubs/fips/204/final)及其更新表。

## ML-DSA Parameter Sets

| Parameter | ML-DSA-44 | ML-DSA-65 | ML-DSA-87 |
|-----------|:---------:|:---------:|:---------:|
| k         | 4         | 5         | 7         |
| l         | 4         | 5         | 7         |
| η         | 2         | 4         | 2         |
| τ         | 39        | 49        | 60        |
| λ         | 128       | 192       | 256       |
| q         | 8380417   | 8380417   | 8380417   |
| d         | 13        | 13        | 13        |
| γ₁        | 2^17      | 2^19      | 2^19      |
| γ₂        | (q-1)/88  | (q-1)/32  | (q-1)/32  |
| ω         | 80        | 55        | 75        |
| β = τ·η  | 78        | 196       | 120       |

Sizes (bytes):
|               | ML-DSA-44 | ML-DSA-65 | ML-DSA-87 |
|---------------|:---------:|:---------:|:---------:|
| public key    | 1312      | 1952      | 2592      |
| secret key    | 2560      | 4032      | 4896      |
| signature     | 2420      | 3309      | 4627      |

## 指南

| 指南 | 语言 | 说明 |
|------|------|------|
| [ML-DSA-Sign-搭建指南](guides/ML-DSA-Sign-搭建指南.md) | 中文 | 原子原语链搭建签名/验签（5 个签名原语块 + 黑盒对照 + 格基环辅助） |
| [ML-DSA-Sign-搭建指南.en](guides/ML-DSA-Sign-搭建指南.en.md) | English | Atomic primitive chain build guide for ML-DSA-44 Sign/Verify |

## 算法清单

| 序号 | 文件 | 名称 | 类别 | 块实现 |
|:--:|------|------|------|:--:|
| 1 | `01-ML-DSA.KeyGen.md` | ML-DSA.KeyGen() | ML-DSA 公开 API | — |
| 2 | `02-ML-DSA.Sign.md` | ML-DSA.Sign(𝑠𝑘, 𝑀 , 𝑐𝑡𝑥) | ML-DSA 公开 API | — |
| 3 | `03-ML-DSA.Verify.md` | ML-DSA.Verify(𝑝𝑘, 𝑀 , 𝜎, 𝑐𝑡𝑥) | ML-DSA 公开 API | — |
| 4 | `04-HashML-DSA.Sign.md` | HashML-DSA.Sign(𝑠𝑘, 𝑀 , 𝑐𝑡𝑥, PH) | HashML-DSA 公开 API | — |
| 5 | `05-HashML-DSA.Verify.md` | HashML-DSA.Verify(𝑝𝑘, 𝑀 , 𝜎, 𝑐𝑡𝑥, PH) | HashML-DSA 公开 API | — |
| 6 | `06-ML-DSA.KeyGen_internal.md` | ML-DSA.KeyGen_internal(𝜉) | ML-DSA 内部 API | — |
| 7 | `07-ML-DSA.Sign_internal.md` | ML-DSA.Sign_internal(𝑠𝑘, 𝑀 ′ , 𝑟𝑛𝑑) | ML-DSA 内部 API | — |
| 8 | `08-ML-DSA.Verify_internal.md` | ML-DSA.Verify_internal(𝑝𝑘, 𝑀 ′ , 𝜎) | ML-DSA 内部 API | — |
| 9 | `09-IntegerToBits.md` | IntegerToBits(𝑥, 𝛼) | 整数/比特/字节编码 | — |
| 10 | `10-BitsToInteger.md` | BitsToInteger(𝑦, 𝛼) | 整数/比特/字节编码 | — |
| 11 | `11-IntegerToBytes.md` | IntegerToBytes(𝑥, 𝛼) | 整数/比特/字节编码 | — |
| 12 | `12-BitsToBytes.md` | BitsToBytes(𝑦) | 整数/比特/字节编码 | — |
| 13 | `13-BytesToBits.md` | BytesToBits(𝑧) | 整数/比特/字节编码 | — |
| 14 | `14-CoeffFromThreeBytes.md` | CoeffFromThreeBytes(𝑏0 , 𝑏1 , 𝑏2 ) | 系数采样辅助 | — |
| 15 | `15-CoeffFromHalfByte.md` | CoeffFromHalfByte(𝑏) | 系数采样辅助 | — |
| 16 | `16-SimpleBitPack.md` | SimpleBitPack(𝑤, 𝑏) | 比特打包 | — |
| 17 | `17-BitPack.md` | BitPack(𝑤, 𝑎, 𝑏) | 比特打包 | — |
| 18 | `18-SimpleBitUnpack.md` | SimpleBitUnpack(𝑣, 𝑏) | 比特打包 | — |
| 19 | `19-BitUnpack.md` | BitUnpack(𝑣, 𝑎, 𝑏) | 比特打包 | — |
| 20 | `20-HintBitPack.md` | HintBitPack(𝐡) | 比特打包 | — |
| 21 | `21-HintBitUnpack.md` | HintBitUnpack(𝑦) | 比特打包 | — |
| 22 | `22-pkEncode.md` | pkEncode(𝜌, 𝐭1 ) | 密钥/签名编解码 | — |
| 23 | `23-pkDecode.md` | pkDecode(𝑝𝑘) | 密钥/签名编解码 | — |
| 24 | `24-skEncode.md` | skEncode(𝜌, 𝐾, 𝑡𝑟, 𝐬1 , 𝐬2 , 𝐭0 ) | 密钥/签名编解码 | — |
| 25 | `25-skDecode.md` | skDecode(𝑠𝑘) | 密钥/签名编解码 | — |
| 26 | `26-sigEncode.md` | sigEncode(𝑐,̃ 𝐳, 𝐡) | 密钥/签名编解码 | — |
| 27 | `27-sigDecode.md` | sigDecode(𝜎) | 密钥/签名编解码 | — |
| 28 | `28-w1Encode.md` | w1Encode(𝐰1 ) | 密钥/签名编解码 | — |
| 29 | `29-SampleInBall.md` | SampleInBall(𝜌) | 采样 | — |
| 30 | `30-RejNTTPoly.md` | RejNTTPoly(𝜌) | 采样 | — |
| 31 | `31-RejBoundedPoly.md` | RejBoundedPoly(𝜌) | 采样 | — |
| 32 | `32-ExpandA.md` | ExpandA(𝜌) | 采样 | — |
| 33 | `33-ExpandS.md` | ExpandS(𝜌) | 采样 | — |
| 34 | `34-ExpandMask.md` | ExpandMask(𝜌, 𝜇) | 采样 | — |
| 35 | `35-Power2Round.md` | Power2Round(𝑟) | 舍入与分解 | — |
| 36 | `36-Decompose.md` | Decompose(𝑟) | 舍入与分解 | — |
| 37 | `37-HighBits.md` | HighBits(𝑟) | 舍入与分解 | — |
| 38 | `38-LowBits.md` | LowBits(𝑟) | 舍入与分解 | — |
| 39 | `39-MakeHint.md` | MakeHint(𝑧, 𝑟) | 舍入与分解 | — |
| 40 | `40-UseHint.md` | UseHint(ℎ, 𝑟) | 舍入与分解 | — |
| 41 | `41-NTT.md` | NTT(𝑤) | NTT 运算 | — |
| 42 | `42-NTT−1.md` | NTT−1 (𝑤)̂ | NTT 运算 | — |
| 43 | `43-BitRev8.md` | BitRev8 (𝑚) | NTT 运算 | — |
| 44 | `44-AddNTT.md` | AddNTT(𝑎,̂ 𝑏)̂ | NTT 运算 | — |
| 45 | `45-MultiplyNTT.md` | MultiplyNTT(𝑎,̂ 𝑏)̂ | NTT 运算 | — |
| 46 | `46-AddVectorNTT.md` | AddVectorNTT(𝐯,̂ 𝐰) | NTT 运算 | — |
| 47 | `47-ScalarVectorNTT.md` | ScalarVectorNTT(𝑐,̂ 𝐯)̂ | NTT 运算 | — |
| 48 | `48-MatrixVectorNTT.md` | MatrixVectorNTT(𝐌̂, 𝐯̂) | NTT 运算 | — |
| 49 | `49-MontgomeryReduce.md` | MontgomeryReduce(𝑎) | Montgomery 约简 | — |

平台已实现 ML-DSA-44 签名/验签（`mldsa_sign` / `mldsa_verify`），并提供 5 个签名原语原子块（`pq_power2round` / `pq_decompose` / `pq_make_hint` / `pq_use_hint` / `pq_sample_in_ball`，参数固定 ML-DSA-44：d=13、γ₂=95232、τ=39）。当前回归取 NIST ACVP `ML-DSA-sigGen-FIPS204` 内部投影里 ML-DSA-44 的确定性用例（hashAlg=none、空 context，tgId=1 的 tcId 5、8，共 2 例），用官方 sk/message 驱动块生成的双语言实现，与官方 signature 逐字节一致；其余参数集、拒绝路径和完整用例集未覆盖，也不是 ACVP 验证会话或认证。NIST 当前发布的 ML-DSA ACVP JSON 规范仍是 Internet-Draft（2026-10-02 版）：测试数随注册能力组合变化，sigGen AFT 每种组合至少 15 项，内部确定性接口还须覆盖签名拒绝路径与多次拒绝情形；因此不能用固定“30 项”描述完整套件。实现范围和缺项见[逐块符合性清单](../CONFORMANCE-INVENTORY.md)。搭建教程见上表指南；Demo 见 `demos/procedures/ML-DSA-Primitives.json` 与 `demos/procedures/ML-DSA-Sign.json`。其余算法章节为参考规范。

<!-- standard-body:start -->

## 标准内容

本目录对应 **FIPS 204 — 全算法索引**，按标准条款拆分为 49 个结构化条目，覆盖 「§5.1」、「§5.2」、「§5.3」、「§5.4.1」 等。每个条目页给出标准定位、原文出处、公式或伪代码，以及对应积木块与验证边界。

| 结构化条目 | 内容 | 项目状态 |
|---|---|---|
| [Algorithm 1  ML-DSA.KeyGen()](./01-ML-DSA.KeyGen.md) | §5.1 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 2  ML-DSA.Sign(𝑠𝑘, 𝑀 , 𝑐𝑡𝑥)](./02-ML-DSA.Sign.md) | §5.2 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 3  ML-DSA.Verify(𝑝𝑘, 𝑀 , 𝜎, 𝑐𝑡𝑥)](./03-ML-DSA.Verify.md) | §5.3 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 4  HashML-DSA.Sign(𝑠𝑘, 𝑀 , 𝑐𝑡𝑥, PH)](./04-HashML-DSA.Sign.md) | §5.4.1 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 5  HashML-DSA.Verify(𝑝𝑘, 𝑀 , 𝜎, 𝑐𝑡𝑥, PH)](./05-HashML-DSA.Verify.md) | §5.4.1 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 6  ML-DSA.KeyGen_internal(𝜉)](./06-ML-DSA.KeyGen_internal.md) | §6.1 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 7  ML-DSA.Sign_internal(𝑠𝑘, 𝑀 ′ , 𝑟𝑛𝑑)](./07-ML-DSA.Sign_internal.md) | §6.2 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 8  ML-DSA.Verify_internal(𝑝𝑘, 𝑀 ′ , 𝜎)](./08-ML-DSA.Verify_internal.md) | §6.3 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 9  IntegerToBits(𝑥, 𝛼)](./09-IntegerToBits.md) | §7.1 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 10  BitsToInteger(𝑦, 𝛼)](./10-BitsToInteger.md) | §7.1 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 11  IntegerToBytes(𝑥, 𝛼)](./11-IntegerToBytes.md) | §7.1 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 12  BitsToBytes(𝑦)](./12-BitsToBytes.md) | §7.1 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 13  BytesToBits(𝑧)](./13-BytesToBits.md) | §7.1 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 14  CoeffFromThreeBytes(𝑏0 , 𝑏1 , 𝑏2 )](./14-CoeffFromThreeBytes.md) | §7.1 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 15  CoeffFromHalfByte(𝑏)](./15-CoeffFromHalfByte.md) | §7.1 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 16  SimpleBitPack(𝑤, 𝑏)](./16-SimpleBitPack.md) | §7.1 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 17  BitPack(𝑤, 𝑎, 𝑏)](./17-BitPack.md) | §7.1 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 18  SimpleBitUnpack(𝑣, 𝑏)](./18-SimpleBitUnpack.md) | §7.1 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 19  BitUnpack(𝑣, 𝑎, 𝑏)](./19-BitUnpack.md) | §7.1 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 20  HintBitPack(𝐡)](./20-HintBitPack.md) | §7.1 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 21  HintBitUnpack(𝑦)](./21-HintBitUnpack.md) | §7.1 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 22  pkEncode(𝜌, 𝐭1 )](./22-pkEncode.md) | §7.2 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 23  pkDecode(𝑝𝑘)](./23-pkDecode.md) | §7.2 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 24  skEncode(𝜌, 𝐾, 𝑡𝑟, 𝐬1 , 𝐬2 , 𝐭0 )](./24-skEncode.md) | §7.2 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 25  skDecode(𝑠𝑘)](./25-skDecode.md) | §7.2 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 26  sigEncode(𝑐,̃ 𝐳, 𝐡)](./26-sigEncode.md) | §7.2 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 27  sigDecode(𝜎)](./27-sigDecode.md) | §7.2 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 28  w1Encode(𝐰1 )](./28-w1Encode.md) | §7.2 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 29  SampleInBall(𝜌)](./29-SampleInBall.md) | §7.3 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 30  RejNTTPoly(𝜌)](./30-RejNTTPoly.md) | §7.3 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 31  RejBoundedPoly(𝜌)](./31-RejBoundedPoly.md) | §7.3 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 32  ExpandA(𝜌)](./32-ExpandA.md) | §7.3 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 33  ExpandS(𝜌)](./33-ExpandS.md) | §7.3 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 34  ExpandMask(𝜌, 𝜇)](./34-ExpandMask.md) | §7.3 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 35  Power2Round(𝑟)](./35-Power2Round.md) | §7.4 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 36  Decompose(𝑟)](./36-Decompose.md) | §7.4 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 37  HighBits(𝑟)](./37-HighBits.md) | §7.4 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 38  LowBits(𝑟)](./38-LowBits.md) | §7.4 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 39  MakeHint(𝑧, 𝑟)](./39-MakeHint.md) | §7.4 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 40  UseHint(ℎ, 𝑟)](./40-UseHint.md) | §7.4 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 41  NTT(𝑤)](./41-NTT.md) | §7.5 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 42  NTT−1 (𝑤)̂](./42-NTT−1.md) | §7.5 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 43  BitRev8 (𝑚)](./43-BitRev8.md) | §7.5 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 44  AddNTT(𝑎,̂ 𝑏)̂](./44-AddNTT.md) | §7.6 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 45  MultiplyNTT(𝑎,̂ 𝑏)̂](./45-MultiplyNTT.md) | §7.6 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 46  AddVectorNTT(𝐯,̂ 𝐰)](./46-AddVectorNTT.md) | §7.6 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 47  ScalarVectorNTT(𝑐,̂ 𝐯)̂](./47-ScalarVectorNTT.md) | §7.6 | 部分实现（不代表完整标准覆盖） |
| [Algorithm 48 — MatrixVectorNTT(`M̂`, `v̂`)](./48-MatrixVectorNTT.md) | Algorithm 48 — MatrixVectorNTT(`M̂`, `v̂`) | 仅参考（未映射为块实现） |
| [Algorithm 49  MontgomeryReduce(𝑎)](./49-MontgomeryReduce.md) | 附录 A | 部分实现（不代表完整标准覆盖） |

## 实现与验证映射

| 积木块 | 规范语义范围 | 已登记验证入口 | 边界（本行不能证明什么） |
|---|---|---|---|
| `mldsa_sign` | — | — | — |
| `mldsa_verify` | — | — | — |
| `pq_power2round` | — | — | — |
| `pq_decompose` | — | — | — |
| `pq_make_hint` | — | — | — |
| `pq_use_hint` | — | — | — |
| `pq_sample_in_ball` | — | — | — |
| `pq_rej_sample` | FIPS 204 拒绝采样（Rej 边界） | `procedures/PQC-Gaps.json` 断言 Rej 边界排他性质 | 性质断言；不覆盖完整拒绝采样分布或 ML-DSA 端点 |
| `共享构件 pq_xof/prf、pq_sample_ntt、pq_ntt/intt/ntt_mul、pq_poly_add/sub（逐项范围见 Inventory）` | — | — | — |

示例工作区：`demos/procedures/ML-DSA-Sign.json`、`demos/procedures/ML-DSA-Primitives.json`、`demos/procedures/ML-DSA-NTT.json`；搭建指南：✅ ML-DSA-Sign-搭建指南（+ en）。

以上是当前实现与回归范围，不代表已通过认证或完成完整标准测试；逐块证据与缺项见[标准符合性对象清单](../CONFORMANCE-INVENTORY.md)。

<!-- standard-body:end -->
