# D 线句子级标注集（待人工裁定）

本文件由 `npx tsx scripts/ai-helper-answer-annotate.ts` 生成，**不含任何裁定**：
裁定栏留空，由人逐题填入后，用 `--score` 汇总。

## 裁定档定义（判的是**首句**，不是整张卡）

| 档 | 含义 | 判定要点 |
|---|---|---|
| `answered` | 首句直接回答了提问 | 问「怎么算」→ 首句给算法/步骤/取值规则 |
| `partial` | 首句相关但只覆盖提问的一部分 | 问「填充和换行规则」→ 只答了填充 |
| `off-topic` | 首句与该问题无关 | 用了正确的页，但首句讲的是别的事（如该页的编辑说明） |
| `meta` | 首句是来源行/免责声明/模板元信息 | 「来源: …」「不提供…保证」「仅移除了 PDF 分页标记」 |

**注意 `off-topic` 与 `meta` 的分界**：`meta` 是「这句本来就不是答案类型」，`off-topic` 是
「这句是实质内容但答的不是这个问题」。二者都要靠下面的原文上下文判——
例如「不提供独立的消息认证」对「XTS 尾块怎么处理」：若同段后文给了 ciphertext stealing，
该句属 `meta`（能力边界声明的例行插入）；若全文没有尾块处理，则整页都答不了，属 `off-topic`。

正例题 108（七套集）：作答 95，拒答 13。**本文件只对作答的 95 题裁定**，
拒答题已在文中标出，它们的判据是「该不该拒」，不是「首句好不好」。

---
## [001] SM4 的密钥扩展怎么算
- 集：`eval` | 期望：`docs/standards/gbt32907-SM4/`
- 落到：`docs/standards/gbt32907-SM4/03-Algorithm.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L15）：

> “本加密算法由 32 次迭代运算和 1 次反序变换 R 组成。

句 2（L25）：

> 密钥扩展使用不同的 线性变换  L' ；

句 3（L25）：

> SM4 加密先将明文拆成四个 32-bit 字，进行 32 次轮迭代，再做反序变换。

**该页 L15 所在小节**：L13 ## 原文定位与引用

**该页 L15 附近原文**（判断首句角色用）：

```text
    9 | | 原文证据 | [SM4 原文提取](./00-Standard-Source.md) · [PDF](./GBT-32907-2016-SM4.pdf) |
   10 | | 原文位置 | PDF 物理第 6–7 页（标准页 3–4）；[提取稿 §7](./00-Standard-Source.md#L361) |
   11 | | 项目状态 | 轮结构和密钥扩展可由模板拼装；高层实现状态见 README |
   12 | 
   13 | ## 原文定位与引用
   14 | 
   15 | > “本加密算法由 32 次迭代运算和 1 次反序变换 R 组成。”
   16 | >
   17 | > — GB/T 32907-2016 §7.1；[提取稿第 364 行](./00-Standard-Source.md#L364)
   18 | 
   19 | ## 原文摘录
   20 | 
   21 | > 以下为 00-Standard-Source.md 的说明性定位引文；仅规范化了空白和分页换行，完整正文、公式和表格请回看 [source 提取稿](./00-Standard-Source.md#L361)。
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [002] AES 密钥扩展里 Rcon 轮常量怎么生成
- 集：`eval` | 期望：`docs/standards/fips197-AES/`
- 落到：`docs/standards/fips197-AES/01-AES.md` | 覆盖度 0.819 | ✅ 在期望集内

**首句**（L97）：

> 轮密钥由四个扩展字组成，并按列与状态异或：

句 2（L109）：

> temp = w[i-1] if i mod Nk == 0: temp = SUBWORD(ROTWORD(temp)) xor Rcon[i/Nk] elif Nk   6 and i mod Nk == 4: temp = SUBWORD(temp) w[i] = w[i-Nk] xor temp

句 3（L131）：

> 该向量用于 MetaCrypto Online IDE 的 AES 结构/生成器回归；

**该页 L97 所在小节**：L95 ### 2.4 AddRoundKey

**该页 L97 附近原文**（判断首句角色用）：

```text
   91 | 逆变换使用矩阵行 `[0e 0b 0d 09]`、`[09 0e 0b 0d]`、
   92 | `[0d 09 0e 0b]`、`[0b 0d 09 0e]`。详见
   93 | [03-MixColumns-AddRoundKey.md](./03-MixColumns-AddRoundKey.md)。
   94 | 
   95 | ### 2.4 AddRoundKey
   96 | 
   97 | 轮密钥由四个扩展字组成，并按列与状态异或：
   98 | 
   99 | ```text
  100 | [s'0,c,s'1,c,s'2,c,s'3,c] = [s0,c,s1,c,s2,c,s3,c]
  101 |                              xor w[4*round+c]
  102 | ```
  103 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [003] HKDF 的 extract 与 expand 两步各做什么
- 集：`eval` | 期望：`docs/standards/rfc5869-hkdf/`

**答案层拒答**（`missing` = ["两步","步","各"]）

----

## [004] GCM 如何用 GHASH 做认证
- 集：`eval` | 期望：`docs/standards/sp800-38d-gcm/`
- 落到：`docs/standards/sp800-38d-gcm/08-GCM-AE.md` | 覆盖度 0.870 | ✅ 在期望集内

**首句**（L103）：

> - 结构核验：GCM-AE/AD、GHASH、GCTR 与块乘法是不同层次，不能由一个高层 demo 代替全部条目。

句 2（L104）：

> 现有 demo 只证明明确列出的加密结果。

**该页 L103 所在小节**：L100 ## 核验与缺项

**该页 L103 附近原文**（判断首句角色用）：

```text
   97 | 
   98 | `gcm_encrypt` 覆盖选定加密路径；完整 IV、标签长度和调用限制仍需按标准核验。
   99 | 
  100 | ## 核验与缺项
  101 | 
  102 | - 原文覆盖：Algorithm 4 已独立定位到 source 第 926 行。
  103 | - 结构核验：GCM-AE/AD、GHASH、GCTR 与块乘法是不同层次，不能由一个高层 demo 代替全部条目。
  104 | - 向量核验：需覆盖空/部分块、96-bit 与非 96-bit IV、标签篡改和失败路径；现有 demo 只证明明确列出的加密结果。
  105 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [005] CCM 的首块 B0 里放什么
- 集：`eval` | 期望：`docs/standards/sp800-38c-ccm/`
- 落到：`docs/standards/sp800-38c-ccm/02-Formatting.md` | 覆盖度 0.874 | ✅ 在期望集内

**首句**（L60）：

> 编码不再是  ccm_encrypt  的独占内部步骤： ccm_b0  输出首块、 ccm_aad_len_prefix  输出 AAD 长度前缀、 ccm_counter_block  输出计数器块  A_i ， ccm_encrypt  消费同一组积木。

**该页 L60 所在小节**：L58 ## 项目映射

**该页 L60 附近原文**（判断首句角色用）：

```text
   54 | | nonce | 7–13 字节 |
   55 | | 标签 | 标准允许的偶数长度；项目 demo 覆盖 4/6/8 字节 |
   56 | | 输出 | `C ‖ T` |
   57 | 
   58 | ## 项目映射
   59 | 
   60 | 编码不再是 `ccm_encrypt` 的独占内部步骤：`ccm_b0` 输出首块、`ccm_aad_len_prefix` 输出 AAD
   61 | 长度前缀、`ccm_counter_block` 输出计数器块 `A_i`，`ccm_encrypt` 消费同一组积木。CBC-MAC 和 CTR
   62 | 的独立语义分别见 [03-CBC-MAC.md](./03-CBC-MAC.md) 和 [04-CTR.md](./04-CTR.md)。
   63 | 
   64 | ## 核验与缺项
   65 | 
   66 | 核验不同 nonce/tag 长度、空/非空 AAD、长度字段边界和 SP 800-38C 附录 C 向量。非法 nonce、
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [006] XTS 模式怎么处理不满一个分组的尾块
- 集：`eval` | 期望：`docs/standards/sp800-38e-xts/`
- 落到：`docs/standards/sp800-38e-xts/01-XTS.md` | 覆盖度 0.706 | ✅ 在期望集内

**首句**（L21）：

> XTS 是面向存储扇区的 XEX 类分组模式，不提供独立的消息认证。

句 2（L41）：

> 没有解密块，也不做数据单元号管理、密钥轮换或存储协议约束。

句 3（L41）：

> 末尾部分块走 ciphertext stealing，因此接受非 16 字节倍数数据 （Demo 覆盖 16/17/31/47 字节）。

**该页 L21 所在小节**：L17 ## 原文摘录

**该页 L21 附近原文**（判断首句角色用）：

```text
   15 | > 本页按 source 中的“NIST SP 800-38E — XTS-AES 参考”拆分；这是定位说明，不替代标准逐字引文。完整正文、公式和表格请回看 [source 提取稿](./00-Standard-Source.md) 与同目录 PDF。
   16 | 
   17 | ## 原文摘录
   18 | 
   19 | > 本页正文是按 source 的“NIST SP 800-38E — XTS-AES 参考”拆出的结构化说明；该定位是概览/组合页，未强行截取不唯一的行号。需要核对时请按 [source 提取稿](./00-Standard-Source.md) 的章节标题和同目录 PDF 查看原文。
   20 | 
   21 | 原件：[NIST.SP.800-38E.pdf](./NIST.SP.800-38E.pdf)。XTS 是面向存储扇区的 XEX 类分组模式，不提供独立的消息认证。
   22 | 
   23 | ## 公式或伪代码
   24 | 
   25 | > 以下是面向用户的结构化公式/伪代码摘要，不是标准原文的完整逐字摘录；完整规范单元请以本页“原文摘录”、source 提取稿和 PDF 为准。
   26 | 
   27 | ### 整块计算
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [007] PBKDF2 的迭代次数要求
- 集：`eval` | 期望：`docs/standards/sp800-132-pbkdf2/`
- 落到：`docs/standards/sp800-132-pbkdf2/01-PBKDF2.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L21）：

> SP 800-132 的适用范围和密码管理要求仍以标准全文为准。

句 2（L29）：

> PBKDF2 使用 PRF、口令  P 、盐  S 、迭代次数  c  和派生长度  dkLen ：

**该页 L21 所在小节**：L17 ## 原文摘录

**该页 L21 附近原文**（判断首句角色用）：

```text
   15 | > 本页按 source 中的“NIST SP 800-132 — PBKDF2 参考”拆分；这是定位说明，不替代标准逐字引文。完整正文、公式和表格请回看 [source 提取稿](./00-Standard-Source.md) 与同目录 PDF。
   16 | 
   17 | ## 原文摘录
   18 | 
   19 | > 本页正文是按 source 的“NIST SP 800-132 — PBKDF2 参考”拆出的结构化说明；该定位是概览/组合页，未强行截取不唯一的行号。需要核对时请按 [source 提取稿](./00-Standard-Source.md) 的章节标题和同目录 PDF 查看原文。
   20 | 
   21 | 原件：[NIST.SP.800-132.pdf](./NIST.SP.800-132.pdf) · 结构与 RFC 8018 PBKDF2 对照；SP 800-132 的适用范围和密码管理要求仍以标准全文为准。
   22 | 
   23 | ## 公式或伪代码
   24 | 
   25 | > 以下是面向用户的结构化公式/伪代码摘要，不是标准原文的完整逐字摘录；完整规范单元请以本页“原文摘录”、source 提取稿和 PDF 为准。
   26 | 
   27 | ### 定义
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [008] Argon2 的三种变体有什么区别
- 集：`eval` | 期望：`docs/standards/rfc9106-argon2/`
- 落到：`docs/standards/rfc9106-argon2/README.md` | 覆盖度 0.682 | ✅ 在期望集内

**首句**（L13）：

> 当前块实现固定 v1.3（version  0x13 ），提供三种变体。

句 2（L38）：

> 示例工作区： demos/procedures/ARGON2.json 。

**该页 L13 所在小节**：L5 ## 变体

**该页 L13 附近原文**（判断首句角色用）：

```text
    7 | | 变体 | RFC 描述的用途 | 项目实现 |
    8 | |------|------|----------|
    9 | | Argon2d | 数据相关访问；适用于侧信道不是主要威胁的场景 | `argon2_hash`（VARIANT 下拉） |
   10 | | Argon2i | 数据无关访问 | `argon2_hash`（VARIANT 下拉） |
   11 | | Argon2id | 首 pass 前半采用 Argon2i，其余采用 Argon2d；RFC 推荐 | `argon2_hash`（VARIANT 下拉） |
   12 | 
   13 | 当前块实现固定 v1.3（version `0x13`），提供三种变体。RFC 9106 §3.1 规定 `p`、`t`、`m` 与 Tag 长度的编码范围，且 `m ≥ 8p`；密码、盐、Secret 和附加数据（`P/S/K/X`）长度均不得超过 `2^32−1` 字节。盐推荐 16 字节，但 RFC 没有规定盐的最小长度。项目输入接受字节序列或 UTF-8 文本，拒绝任意迭代器，并将每项输入限制为 1 MiB；这是项目级资源限制，不是 RFC 限值。其他项目执行预算为 `m ≤ 65,536 KiB`、`t ≤ 10`、`p ≤ 16`、Tag `≤ 1,024` 字节，且 `m × t ≤ 65,536 KiB-pass`。
   14 | 
   15 | 因此本实现不能运行 RFC 推荐的 2 GiB/1-pass 或 64 MiB/3-pass 参数配置，不应作为生产口令存储或密钥派生实现。RFC 9106 §5.1–5.3 的 Demo 回归只核验三种变体的最终 Tag 输出；未核验 pre-hash digest 或每 pass 的中间内存块，也不是完整官方测试集。Demo：[`demos/procedures/ARGON2.json`](../../../demos/procedures/ARGON2.json)。
   16 | 
   17 | ## 与 PBKDF2 对比
   18 | 
   19 | | 特性 | PBKDF2 | Argon2 |
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [009] Ed25519 的签名与验签流程
- 集：`eval` | 期望：`docs/standards/rfc8032-eddsa/`

**答案层拒答**（`missing` = ["验","流","流程","程"]）

----

## [010] X25519 的密钥协商怎么算共享密钥
- 集：`eval` | 期望：`docs/standards/rfc7748-x25519/`
- 落到：`docs/standards/rfc7748-x25519/README.md` | 覆盖度 0.625 | ✅ 在期望集内

**首句**（L16）：

> 当前实现的 ladder 含依赖私有标量位的条件分支，并使用 JavaScript  BigInt  / Python 整数运算，不提供常数时间保证，不应保护生产密钥。

句 2（L16）：

> 本积木只实现 X25519 标量乘法，不提供协议层策略。

**该页 L16 所在小节**：L12 ## 实现状态

**该页 L16 附近原文**（判断首句角色用）：

```text
   10 | - **X448**: Curve448 上的 ECDH 密钥交换，224-bit 安全级别
   11 | 
   12 | ## 实现状态
   13 | 
   14 | 已实现 `x25519` 函数并提供 JavaScript/Python 生成器。当前回归以 RFC 7748 §5.2 V1 示例核对两种语言的输出，另检查低阶坐标的全零输出、输入长度/字节范围及输出容器。Demo：[`X25519.json`](../../../demos/procedures/X25519.json)。这不是完整 RFC 测试向量集或第三方算法验证。
   15 | 
   16 | 积木输入为 32 个 0..255 字节值；RFC 7748 要求对 X25519 的 `u` 坐标清除最高位，并接受非规范编码后按底层素域处理。低阶输入可以产生全零结果，协议可按 RFC 7748 §6.1 检查并中止；本积木只实现 X25519 标量乘法，不提供协议层策略。当前实现的 ladder 含依赖私有标量位的条件分支，并使用 JavaScript `BigInt` / Python 整数运算，不提供常数时间保证，不应保护生产密钥。
   17 | 
   18 | X448 未实现。
   19 | 
   20 | <!-- standard-body:start -->
   21 | 
   22 | ## 标准内容
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [011] 确定性 ECDSA 的随机数 k 怎么来
- 集：`eval` | 期望：`docs/standards/rfc6979-ecdsa/`
- 落到：`docs/standards/rfc6979-ecdsa/README.md` | 覆盖度 0.741 | ✅ 在期望集内

**首句**（L15）：

> 项目使用 RFC 6979 §A.2.5 的 P-256/SHA-256 “sample”/“test” 用例作为  ecdsa_sign  的期望值来源： 签名  k  由 RFC 6979 §3.2 的确定性流程派生（HMAC-SHA-256）， r / s  与该附录一致。

句 2（L20）：

> 不提供常数时间、密钥管理、证书/身份绑定或认证结论。

**该页 L15 所在小节**：L13 ## 向量与验证范围

**该页 L15 附近原文**（判断首句角色用）：

```text
    9 | | 块 | 说明 |
   10 | |----|------|
   11 | | `ecdsa_sign` / `ecdsa_verify` | 项目固定 P-256/SHA-256，签名按 RFC 6979 §3.2 的 HMAC_DRBG 派生确定性 `k` |
   12 | 
   13 | ## 向量与验证范围
   14 | 
   15 | 项目使用 RFC 6979 §A.2.5 的 P-256/SHA-256 “sample”/“test” 用例作为 `ecdsa_sign` 的期望值来源：
   16 | 签名 `k` 由 RFC 6979 §3.2 的确定性流程派生（HMAC-SHA-256），`r`/`s` 与该附录一致。
   17 | 回归覆盖非法私钥、签名长度/标量与公钥点的拒绝路径；`demos/procedures/ECDSA.json` 由 JS/Python 双语言驱动执行该向量。
   18 | 
   19 | 边界：只覆盖 P-256 + SHA-256 与附录 A.2.5 的用例，不是 FIPS 186-5 或 RFC 6979 的完整测试集；
   20 | 不提供常数时间、密钥管理、证书/身份绑定或认证结论。该 RFC 附录与 FIPS 186-5 对确定性签名的定位不同，
   21 | 项目按 RFC 6979 声明这一路径，不据此声称通过 CAVP/ACVP。
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [012] SM2 数字签名算法
- 集：`eval` | 期望：`docs/standards/gbt32918-SM2/`
- 落到：`docs/standards/gbt32918-SM2/03-Signature.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L23）：

> 6.1 数字签名的生成算法 A1：置 M = ZA ‖ M；

句 2（L38）：

> SM2 签名先把用户标识、曲线参数和公钥绑定到  ZA ，再对  ZA    M  做 SM3。

**该页 L23 所在小节**：L19 ## 原文摘录

**该页 L23 附近原文**（判断首句角色用）：

```text
   17 | > — GB/T 32918.2-2016 §6.1；[提取稿第 6620 行](./00-Standard-Source.md#L6620)
   18 | 
   19 | ## 原文摘录
   20 | 
   21 | > 以下为 00-Standard-Source.md 中 §6.1、§7.1 的说明性定位引文；仅规范化了空白和分页换行，完整正文、公式和表格请回看 [source 提取稿](./00-Standard-Source.md#L6651)。
   22 | 
   23 |     6.1 数字签名的生成算法
   24 |     A1：置 M = ZA ‖ M；
   25 |     A2：计算 e = Hv(M)；
   26 |     A3：用随机数发生器产生随机数 k ∈ [1,n−1]；
   27 |     A4：计算椭圆曲线点 (x1,y1) = [k]G；
   28 |     A5：计算 r = (e+x1) mod n，若 r=0 或 r+k=n 则返回 A3；
   29 |     A6：计算 s = ((1+dA)^−1 · (k−r·dA)) mod n，若 s=0 则返回 A3。
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [013] ZUC 的 LFSR 初始化模式
- 集：`eval` | 期望：`docs/standards/gbt33133-ZUC/`
- 落到：`docs/standards/gbt33133-ZUC/03-F-and-LFSR.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L25）：

> 运行模式为初始化模式和工作模式。

句 2（L95）：

> ZUC_Initialization(k, iv): load s0..s15 using s_i = k_i    d_i    iv_i R1 = 0 R2 = 0 repeat 32 times: (X0, X1, X2, X3) = BitReconstruction() W = F(X0, X1, X2) LFSRWithInitializationMode(W    1)

**该页 L25 所在小节**：L23 ### LFSR 状态

**该页 L25 附近原文**（判断首句角色用）：

```text
   19 | 完整算法来自 GB/T 33133.1-2016 §5.2、§5.4–§5.6；对应原文行号见上方“原文证据”和“原文位置”。
   20 | 
   21 | ## 公式或伪代码
   22 | 
   23 | ### LFSR 状态
   24 | 
   25 | LFSR 包含 16 个 31-bit 寄存器单元 `s0, s1, ..., s15`。运行模式为初始化模式和工作模式。
   26 | 
   27 | ### 初始化模式
   28 | 
   29 | ```text
   30 | LFSRWithInitializationMode(u):
   31 |     v = (2^15*s15 + 2^17*s13 + 2^21*s10 + 2^20*s4
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [014] SM3 的压缩函数结构
- 集：`eval` | 期望：`docs/standards/gbt32905-SM3/`
- 落到：`docs/standards/gbt32905-SM3/01-SM3.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L22）：

> 及 SM3 算法条款重新核对的结构化参考，不是 OCR/PDF 文本层转录。

句 2（L31）：

> SM3 输出 256 bit，压缩分组为 512 bit，使用 64 轮、32-bit 字运算。

**该页 L22 所在小节**：L17 ## 原文摘录

**该页 L22 附近原文**（判断首句角色用）：

```text
   16 | 
   17 | ## 原文摘录
   18 | 
   19 | > 本页正文是按 source 的“GB/T 32905-2016 — SM3 算法参考”拆出的结构化说明；该定位是概览/组合页，未强行截取不唯一的行号。需要核对时请按 [source 提取稿](./00-Standard-Source.md) 的章节标题和同目录 PDF 查看原文。
   20 | 
   21 | > **来源版本**：GB/T 32905-2016。本文是依据同目录 [GBT-32905-2016-SM3.pdf](./GBT-32905-2016-SM3.pdf)
   22 | > 及 SM3 算法条款重新核对的结构化参考，不是 OCR/PDF 文本层转录。块覆盖和验证边界见
   23 | > [README.md](./README.md)。
   24 | 
   25 | ## 公式或伪代码
   26 | 
   27 | > 以下是面向用户的结构化公式/伪代码摘要，不是标准原文的完整逐字摘录；完整规范单元请以本页“原文摘录”、source 提取稿和 PDF 为准。
   28 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [015] SHA-256 消息填充怎么补位
- 集：`eval` | 期望：`docs/standards/fips180-4-SHA2/`
- 落到：`docs/standards/fips180-4-SHA2/02-Padding.md` | 覆盖度 0.678 | ✅ 在期望集内

**首句**（L29）：

> 对消息追加一个  1  位、 k  个  0  位和原始消息 bit 长度的大端编码，使结果成为完整分组。

句 2（L54）：

> SHA-384/512、SHA-512/224 与 SHA-512/256 共用 §5.1.2 的 1024-bit 填充，变体差异只在初值与截断，由  hash_sha512_hash  的 SIZE 下拉承接。

**该页 L29 所在小节**：L27 ## 标准定义

**该页 L29 附近原文**（判断首句角色用）：

```text
   23 |     5.1 Padding the Message
   24 |     The purpose of this padding is to ensure that the padded message is a multiple of 512 or 1024
   25 |     bits, depending on the algorithm. Padding can be inserted before hash computation begins on a
   26 | 
   27 | ## 标准定义
   28 | 
   29 | 对消息追加一个 `1` 位、`k` 个 `0` 位和原始消息 bit 长度的大端编码，使结果成为完整分组。
   30 | 长度字段使用原始消息长度，不能把 UTF-8 字符数当作字节长度。
   31 | 
   32 | ## 公式或伪代码
   33 | 
   34 | ```text
   35 | SHA2-PAD(M, blockBits, lengthBits):
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [016] SHA-3 的海绵结构吸收与挤压
- 集：`eval` | 期望：`docs/standards/fips202-SHA3/`
- 落到：`docs/standards/fips202-SHA3/08-SPONGE.md` | 覆盖度 0.746 | ✅ 在期望集内

**首句**（L17）：

> 章节  : §4   类别  : 海绵构造

句 2（L44）：

> 空输入对应零次内部吸收，不等同于完整 SPONGE 对空消息执行填充后的结果。

句 3（L48）：

> 另一个独立  keccak_f  置换块虽支持 200/400/800 位，但不因此成为 SHA-3/SHAKE 构造。

**该页 L17 所在小节**：L12 ## 原文定位与引用

**该页 L17 附近原文**（判断首句角色用）：

```text
   11 | 
   12 | ## 原文定位与引用
   13 | 
   14 | > 本页按 source 中的“§4”拆分；这是定位说明，不替代标准逐字引文。完整正文、公式和表格请回看 [source 提取稿](./00-Standard-Source.md#L1072) 与同目录 PDF。
   15 | 
   16 | 
   17 | **章节**: §4
   18 | **类别**: 海绵构造
   19 | 
   20 | ### 规范
   21 | 
   22 | ```
   23 | Input:  string N;  nonnegative integer d
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [017] ML-KEM 密钥封装的三步
- 集：`eval` | 期望：`docs/standards/fips203-ML-KEM/`

**答案层拒答**（`missing` = ["三","三步","步"]）

----

## [018] ML-DSA 签名里怎么用拒绝采样
- 集：`eval` | 期望：`docs/standards/fips204-ML-DSA/`
- 落到：`docs/standards/fips204-ML-DSA/guides/ML-DSA-Sign-搭建指南.md` | 覆盖度 0.796 | ✅ 在期望集内

**首句**（L213）：

> SampleInBall(c̃) ：SHAKE256(c̃) 采样，恰 τ=39 个非零系数（±1，符号由输出字节决定）， 其余为 0。

句 2（L296）：

> 用黑盒块跑通完整签名/验签，并用一组 ML-DSA-44 确定性固定样例作端到端回归（来源 ID 未随仓库登记，不作为官方 ACVP 证据）；

**该页 L213 所在小节**：L211 ## 步骤 7：In_Ball — 挑战多项式采样

**该页 L213 附近原文**（判断首句角色用）：

```text
  207 | > 这是验签能重建 w1′ 的数学基础。
  208 | 
  209 | ---
  210 | 
  211 | ## 步骤 7：In_Ball — 挑战多项式采样
  212 | 
  213 | FIPS 204 算法 29。`SampleInBall(c̃)`：SHAKE256(c̃) 采样，恰 τ=39 个非零系数（±1，符号由输出字节决定），
  214 | 其余为 0。签名与验签两端必须得到同一个 c——这是承诺绑定的关键。
  215 | 
  216 | | # | 操作 |
  217 | |---|------|
  218 | | 1 | **函数** → 拖 `procedures_defreturn`，NAME 改为 `In_Ball`。 |
  219 | | 2 | 添加参数 `seed`，类型 `bytes`。 |
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [019] SLH-DSA 有哪些参数集
- 集：`eval` | 期望：`docs/standards/fips205-SLH-DSA/`
- 落到：`docs/standards/fips205-SLH-DSA/26-slh_sign.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L25）：

> Algorithm 22 slh_sign(𝑀, 𝑐𝑡𝑥, SK) Generates a pure SLH-DSA signature.

句 2（L68）：

> 字节串长度、 n 、 a 、 k 、 h′ 、 d 、 len  和地址类型必须绑定所选标准参数集。

**该页 L25 所在小节**：L21 ## 原文摘录

**该页 L25 附近原文**（判断首句角色用）：

```text
   19 | 该条目从 [FIPS 205 原文提取稿](./00-Standard-Source.md#L2088) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。
   20 | 
   21 | ## 原文摘录
   22 | > 以下为 source 中 Algorithm 22 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。
   23 | 
   24 | ```text
   25 | Algorithm 22 slh_sign(𝑀, 𝑐𝑡𝑥, SK)
   26 | Generates a pure SLH-DSA signature.
   27 | Input: Message 𝑀, context string 𝑐𝑡𝑥, private key SK.
   28 | Output: SLH-DSA signature SIG.
   29 |   1: if |𝑐𝑡𝑥| > 255 then
   30 |   2:      return ⊥                ▷ return an error indication if the context string is too long
   31 |   3: end if
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [020] Classic McEliece 的 Goppa 码参数
- 集：`eval` | 期望：`docs/standards/mceliece-goppa/`
- 落到：`docs/standards/mceliece-goppa/README.md` | 覆盖度 0.871 | ✅ 在期望集内

**首句**（L17）：

> Classic McEliece KEM 的密钥生成、封装/解封装接口或所列参数集，也不构成标准符合性声明。

句 2（L54）：

> - Goppa 码 + Patterson 译码是 Classic McEliece 码基 KEM 的数学背景；

**该页 L17 所在小节**：L12 ## 实现范围

**该页 L17 附近原文**（判断首句角色用）：

```text
   11 | 
   12 | ## 实现范围
   13 | 
   14 | > MetaCrypto Online IDE 基于纠错码的数学构件（`src/blocks/numtheory/codebased.ts` + `gf2mpoly.ts` +
   15 | > `src/blocks/numtheory/` 二进制矩阵/汉明）覆盖 Goppa 码构造、syndrome 计算与
   16 | > Patterson 译码——McEliece 公钥密码与 Goppa 码纠错的教学原语。它不实现 ISO
   17 | > Classic McEliece KEM 的密钥生成、封装/解封装接口或所列参数集，也不构成标准符合性声明。
   18 | > 教学参数（固定）：GF(2^8) AES 域（不可约 x⁸+x⁴+x³+x+1 = 0x11B）、t = 2、n = 14。
   19 | 
   20 | ## 教学参数
   21 | 
   22 | | 参数 | 值 | 说明 |
   23 | |------|----|------|
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [021] Base64 的填充字符和换行规则
- 集：`eval` | 期望：`docs/standards/rfc4648-base64/`

**答案层拒答**（`missing` = ["换","换行","行","规"]）

----

## [022] PKCS#7 填充长度怎么计算
- 集：`eval` | 期望：`docs/standards/rfc2315-pkcs7/`

**答案层拒答**（`missing` = ["长","长度","度","计","计算"]）

----

## [023] CMAC 的子密钥 K1 K2 如何派生
- 集：`eval` | 期望：`docs/standards/sp800-38b-cmac/`
- 落到：`docs/standards/sp800-38b-cmac/README.md` | 覆盖度 0.876 | ✅ 在期望集内

**首句**（L11）：

> - 可与任何 NIST 批准的分组密码配合使用

句 2（L20）：

> ✅ 已实现： cmac_mac （CIPHER 下拉：AES-128 / SM4）、独立的  cmac_subkeys （ K1‖K2 ）、单步  cmac_double （GF(2¹²⁸) 加倍）与  cmac_last_mask （§6.2 步骤 2–4 的最后块掩码）。

句 3（L34）：

> 本目录对应   NIST SP 800-38B — CMAC 认证模式  ，按标准条款拆分为 3 个结构化条目，覆盖 「NIST SP 800-38B — CMAC 参考」、「CMAC — 子密钥生成原语」、「CMAC — CBC-MAC 与标签输出原语」。

**该页 L11 所在小节**：L8 ## 关键算法

**该页 L11 附近原文**（判断首句角色用）：

```text
    5 | 来源: NIST SP 800-38B — Recommendation for Block Cipher Modes: CMAC Mode for Authentication
    6 |       PDF: [NIST.SP.800-38B.pdf](./NIST.SP.800-38B.pdf)
    7 | 
    8 | ## 关键算法
    9 | 
   10 | - **AES-CMAC**: 基于 AES 的消息认证码，用于数据完整性验证
   11 | - 可与任何 NIST 批准的分组密码配合使用
   12 | 
   13 | ## 文档文件
   14 | 
   15 | - `01-CMAC.md` — CMAC 算法参考
   16 | - `NIST.SP.800-38B.pdf` — 标准原文
   17 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [024] ASCON 的置换函数怎么做
- 集：`eval` | 期望：`docs/standards/sp800-232-ascon/`
- 落到：`docs/standards/sp800-232-ascon/README.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L19）：

> 来源: NIST SP 800-232 — Ascon-Based Lightweight Cryptography Standards for Constrained Devices: Authenticated Encryption, Hash, and Extendable Output Functions https://csrc.nist.gov/pubs/sp/800/232/final      (2025-08-13 正式发布) PDF:  NIST.SP.800-232.pdf （Final 版；

句 2（L34）：

> 当前 Demo 只核验少量固定输出、空消息解密和错误标签/参数拒绝；

句 3（L40）：

> -  02-Permutation.md ：320-bit 置换（由高层块内部使用）

**该页 L19 所在小节**：L5 ## 算法逐项拆分

**该页 L19 附近原文**（判断首句角色用）：

```text
   13 | | 3 `Ascon-AEAD128.enc` | [`07-Ascon-AEAD128-enc.md`](./07-Ascon-AEAD128-enc.md) | 部分实现 |
   14 | | 4 `Ascon-AEAD128.dec` | [`08-Ascon-AEAD128-dec.md`](./08-Ascon-AEAD128-dec.md) | 已实现选定路径 |
   15 | | 5 `Ascon-Hash256` | [`09-Ascon-Hash256.md`](./09-Ascon-Hash256.md) | 已实现选定路径 |
   16 | | 6 `Ascon-XOF128` | [`10-Ascon-XOF128.md`](./10-Ascon-XOF128.md) | 已实现选定路径 |
   17 | | 7 `Ascon-CXOF128` | [`11-Ascon-CXOF128.md`](./11-Ascon-CXOF128.md) | 已实现选定路径 |
   18 | 
   19 | 来源: NIST SP 800-232 — Ascon-Based Lightweight Cryptography Standards for Constrained
   20 |       Devices: Authenticated Encryption, Hash, and Extendable Output Functions
   21 |       https://csrc.nist.gov/pubs/sp/800/232/final      (2025-08-13 正式发布)
   22 |       PDF: [NIST.SP.800-232.pdf](./NIST.SP.800-232.pdf)（Final 版；仓库曾误存 2024-11 IPD 草案，2025-08-05 替换）
   23 | 
   24 | ## 算法
   25 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [025] DRBG 需要多少熵输入
- 集：`eval` | 期望：`docs/standards/sp800-90a-drbg/`

**答案层拒答**（`missing` = ["多","少","熵","输","输入"]）

----

## [026] 分组密码怎么做带认证的加密
- 集：`eval` | 期望：`docs/standards/sp800-38c-ccm/` / `docs/standards/sp800-38d-gcm/` / `docs/standards/gbt36624-aead/`
- 落到：`docs/standards/gbt36624-aead/README.md` | 覆盖度 0.752 | ✅ 在期望集内

**首句**（L16）：

> 项目已有 GCM、CCM 和 Ascon 等独立标准路径，但这些实现不能自动证明覆盖 GB/T 36624 的机制、参数、编码或认证要求。

句 2（L26）：

> 本目录对应   GB/T 36624-2018 — 可鉴别的加密机制  ，按标准条款拆分为 2 个结构化条目，覆盖 「GB/T 36624—2018《信息技术 安全技术 可鉴别的加密机制》」。

**该页 L16 所在小节**：L14 ## 与项目实现的关系

**该页 L16 附近原文**（判断首句角色用）：

```text
   10 | - 该 PDF 共 28 页，是扫描图像，`pdftotext -layout` 未恢复正文。PDF 元数据中的站点标记为 `bingdian001.com`，来源链未经官方核验；本地文件只作为扫描件参考，不作为可逐字引用的权威文本。
   11 | - 当前环境没有 OCR 引擎。未将视觉识别或第三方转录结果冒充已核对条文；完整结构化拆分需基于可合法取得的清晰原件逐页核验。
   12 | - 官方记录已核实，但 manifest 仍为 `review`：在取得可搜索原件或完成人工逐页转录前，本标准不计入“条款文档已核实”。
   13 | 
   14 | ## 与项目实现的关系
   15 | 
   16 | 项目已有 GCM、CCM 和 Ascon 等独立标准路径，但这些实现不能自动证明覆盖 GB/T 36624 的机制、参数、编码或认证要求。当前没有对应 Blockly 块、Demo 或完整验证路径。
   17 | 
   18 | 待补：可合法取得的清晰原件及逐页核验、条款目录、机制/参数矩阵、向量来源、解密失败语义和与现有 AEAD 实现的逐项映射。
   19 | 
   20 | 结构化缺项页：[01-Extraction-Gap.md](./01-Extraction-Gap.md)。
   21 | 
   22 | <!-- standard-body:start -->
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [027] 环境搭建与验收怎么做
- 集：`eval` | 期望：`docs/guides/SETUP.md`
- 落到：`docs/guides/SETUP.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L3）：

> 本指南用于在本地启动 MetaCrypto Online IDE、构建生产前端、运行桌面版本，并确认文档、代码生成和 Demo 验证链路可用。

句 2（L84）：

> 容器运行失败时，先使用浏览器开发模式完成前端验收，再单独排查容器运行时。

**该页 L3 所在小节**：L1 # 环境搭建与验收指南

**该页 L3 附近原文**（判断首句角色用）：

```text
    1 | # 环境搭建与验收指南
    2 | 
    3 | 本指南用于在本地启动 MetaCrypto Online IDE、构建生产前端、运行桌面版本，并确认文档、代码生成和 Demo 验证链路可用。它只覆盖 MetaCrypto Online IDE 前端；平台后端随机性测评由独立的 `metacrypt_server` 后端负责。
    4 | 
    5 | ## 1. 环境要求
    6 | 
    7 | | 项目 | 要求 | 检查命令 |
    8 | |---|---|---|
    9 | | Node.js | 24 或更高版本 | `node --version` |
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [028] 积木之间的类型检查与转换规则
- 集：`eval` | 期望：`docs/guides/TYPE-SYSTEM.md`
- 落到：`docs/guides/USER-GUIDE.md` | 覆盖度 0.958 | ❌ 不在期望集内

**首句**（L55）：

> 生成代码同样可以复制到对应运行环境或测试脚本中执行，前端不把任意生成代码直接转换为平台后端测评结论。

句 2（L95）：

> 类型帮助 Blockly 检查积木能否连接。

句 3（L109）：

> 完整的类型名称、块端口声明和开发约定见开发文档中的 类型系统规范 。

**该页 L55 所在小节**：L43 ### 2.3 编辑、生成与保存

**该页 L55 附近原文**（判断首句角色用）：

```text
   49 | 3. 点击“生成代码”生成代码文本，点击“复制代码”复制结果。
   50 | 4. 需要立刻看效果时点击“运行”：代码在浏览器内的独立线程里执行，Python 由 Pyodide 运行、JavaScript 由独立 Worker 运行，输出显示在代码栏下方的运行输出区。
   51 | 5. 使用“保存”或自动保存保存项目。
   52 | 
   53 | 代码栏顶部显示当前文件名与语言，活动文件是入口文件时挂“入口”徽标；左边栏上方的面包屑显示“项目名 / 文件名 / 入口”，底部状态栏显示块数、文件数和当前语言。多文件项目里，先看栏头确认代码属于哪个文件，再看 `# file:` 注释确认拼接顺序。
   54 | 
   55 | “运行”只是自测：单次执行有 10 秒超时、输出上限 64KB，超时或超限会终止该次执行并给出提示。它不校验算法是否正确，也不产生任何验证结论。Python 首次运行前需要从同源下载约 12MB 运行时（通常几秒），期间运行输出区显示下载进度；加载完成后复用，不再重复下载。当前前端生成器支持 Python 和 JavaScript；生成代码同样可以复制到对应运行环境或测试脚本中执行，前端不把任意生成代码直接转换为平台后端测评结论。
   56 | 
   57 | ![生成 Python 代码后的编辑器](/docs-assets/tutorials/05-generated-python.png)
   58 | 
   59 | _图：代码面板显示生成结果；代码显示不等于后端测评结论。_
   60 | 
   61 | 菜单操作：
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [029] 怎么把工作区导出成生成的代码
- 集：`eval` | 期望：`docs/guides/USER-GUIDE.md` / `docs/guides/BLOCKLY-GUIDE.md`
- 落到：`docs/guides/BLOCKLY-GUIDE.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L11）：

> flowchart LR TOOLBOX[工具箱 控制流 · 数据 · 哈希 · 数论 · 后量子 · 对称 · 函数] WORKSPACE[工作区 拖入、连接和编辑积木] GENERATOR[代码生成 JavaScript / Python] TOOLBOX --  WORKSPACE --  GENERATOR

句 2（L76）：

> 工具栏「函数管理」面板支持：＋新建函数、📥 导入函数（.json）、📤 导出函数、模板加入/移出工具箱（＋📦）。

**该页 L11 所在小节**：L8 ## 1. 界面概览

**该页 L11 附近原文**（判断首句角色用）：

```text
    5 | 
    6 | ---
    7 | 
    8 | ## 1. 界面概览
    9 | 
   10 | ```mermaid
   11 | flowchart LR
   12 |   TOOLBOX[工具箱<br/>控制流 · 数据 · 哈希 · 数论 · 后量子 · 对称 · 函数]
   13 |   WORKSPACE[工作区<br/>拖入、连接和编辑积木]
   14 |   GENERATOR[代码生成<br/>JavaScript / Python]
   15 |   TOOLBOX --> WORKSPACE --> GENERATOR
   16 | ```
   17 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [030] How is the SM4 round function defined
- 集：`eval` | 期望：`docs/standards/gbt32907-SM4/`
- 落到：`docs/standards/gbt32907-SM4/02-RoundFunction.md` | 覆盖度 0.686 | ✅ 在期望集内

**首句**（L79）：

> 块实现： sm4_round_func （轮函数 F，含 τ 的 4 S 盒 + L 线性变换，已过

**该页 L79 所在小节**：L71 ### b) 线性变换 L

**该页 L79 附近原文**（判断首句角色用）：

```text
   73 | 非线性变换 τ 的输出是线性变换 L 的输入。设输入为 B ∈ ℤ₂³²，输出为 C ∈ ℤ₂³²，则见式 (3)：
   74 | 
   75 | ```
   76 | C = L(B) = B ⊕ (B <<< 2) ⊕ (B <<< 10) ⊕ (B <<< 18) ⊕ (B <<< 24)    (3)
   77 | ```
   78 | 
   79 | > 块实现：`sm4_round_func`（轮函数 F，含 τ 的 4 S 盒 + L 线性变换，已过
   80 | > GB/T 32907 附录 A 首轮输出 27fad345 官方向量）+ `sm4_sbox` + `sm4_linear_transform`。
   81 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [031] 项目整体架构分几层
- 集：`holdout` | 期望：`docs/guides/ARCHITECTURE.md`
- 落到：`docs/standards/gmt0005-randomness/03-Backend-Evaluation.md` | 覆盖度 0.740 | ❌ 不在期望集内

**首句**（L50）：

> 只有两层条件都满足且检测套件覆盖该长度档的适用项目，报告才给出“通过”。

句 2（L52）：

> 按各长度档参数和检测模式展开后，报告应包含完整且有序的 22/27/30 个 P/Q 参数化项目（分别对应 20,000、1,000,000、100,000,000 bit）。

句 3（L56）：

> 两者是并列的两套检测项清单，判定口径（样本通过率 + 样本均匀性）相同，但列结构、项目名和参数不同，报告不能互相套用。

**该页 L50 所在小节**：L48 ## 当前批次判定范围

**该页 L50 附近原文**（判断首句角色用）：

```text
   44 | ```
   45 | 
   46 | 浏览器试验结果不能替代平台后端随机性测评；前端也不应接收并执行服务端任意 `exec(user_code)`。平台执行用户提交的生成代码并检测其产出的样本，但不证明生成器诚实、熵源合格或算法获得认证。样本来源、随机种子、样本长度、失败项目和规则版本应进入报告元数据。
   47 | 
   48 | ## 当前批次判定范围
   49 | 
   50 | 平台默认使用 20,000 bit 长度档、1000 条样本。后端逐项统计 `P-value ≥ 0.01` 的样本数，并对 1000 个 `Q-value` 做 10 分箱均匀性检验（`αT = 0.0001`）；只有两层条件都满足且检测套件覆盖该长度档的适用项目，报告才给出“通过”。样本数不足、报告行数不匹配或检测项目不完整时，结论为“无法判定”，不把单条样本通过当作批次通过。
   51 | 
   52 | 标准定义 15 种检测方法；按各长度档参数和检测模式展开后，报告应包含完整且有序的 22/27/30 个 P/Q 参数化项目（分别对应 20,000、1,000,000、100,000,000 bit）。检测方法数不等于报告项目数；缺项、重复、乱序或 P/Q 配对不一致均不能形成批次判定。
   53 | 
   54 | ## NIST SP 800-22 检测组合（`nist`）
   55 | 
   56 | 除默认的 GM/T 组合外，后端另有 NIST SP 800-22 Rev.1a 组合，由检测器 `-suite nist` 选择、任务参数 `testSuite` 指定。两者是并列的两套检测项清单，判定口径（样本通过率 + 样本均匀性）相同，但列结构、项目名和参数不同，报告不能互相套用。
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [032] 能力地图里对称密码有哪些
- 集：`holdout` | 期望：`docs/guides/CAPABILITY-MAP.md`
- 落到：`docs/guides/CAPABILITY-MAP.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L5）：

> 后量子密码（PQC）不是与“对称密码、散列、公钥”并列的算法用途：ML-KEM、ML-DSA 和 SLH-DSA 分别放在密钥封装或数字签名下，再标明其格基或散列基构造。

句 2（L93）：

> 统计检测针对给定样本和配置，不证明随机源的熵、抗攻击能力或密码模块合规性。

**该页 L5 所在小节**：L1 # 密码能力地图

**该页 L5 附近原文**（判断首句角色用）：

```text
    1 | # 密码能力地图
    2 | 
    3 | 本页按用途梳理平台中的密码算法与可复用构件，并说明如何从 Blockly 积木走到用户侧验证和平台随机性测评。它是导航总览；具体积木接口、演示断言和标准原文分别以链接文档为准。
    4 | 
    5 | 分类按主要用途组织。后量子密码（PQC）不是与“对称密码、散列、公钥”并列的算法用途：ML-KEM、ML-DSA 和 SLH-DSA 分别放在密钥封装或数字签名下，再标明其格基或散列基构造。量子密钥分发（QKD）不属于本平台的范围。
    6 | 
    7 | ## 1. 如何理解能力状态
    8 | 
    9 | | 能力状态 | 能说明什么 | 不能据此推出什么 |
   10 | |---|---|---|
   11 | | Blockly 积木 | 工具箱中有对应积木；相关语言生成能力见[积木索引](../blocks/INDEX.md)和[标准覆盖矩阵](../standards/COVERAGE.md) | 不自动表示完整算法、所有参数或所有语言实现均已覆盖 |
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [033] 规格卡怎么把标准变成断言
- 集：`holdout` | 期望：`docs/guides/SPEC-CARDS.md`
- 落到：`docs/guides/SPEC-CARDS.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L52）：

> 声明  composes  的条目必须同时声明  level ，子级必须严格更低且整体无环——这是「小块拼中块、中块拼大块」能被机器判定的前提（见调研报告 §4.3.1）。

句 2（L130）：

> - 不能声称「AI 已核对标准」——门禁只复核  卡片写下的字  ，不复核人对规范的理解；

句 3（L208）：

> 自检是 16 条控制：2 条正控（未变异副本、已实现形态）必须通过，14 条负控（删文件、坏 JSON、改 schema、改卡名或条目、积木漂移、清单缺项、语法错、 setCheck / setOutput  与契约不符、生成器注册错块、 @/  别名、契约标记反了、去掉 TODO 却不读输入）必须各自变红。

**该页 L52 所在小节**：L34 ## 3. 门禁重算什么（卡片自己说的不算）

**该页 L52 附近原文**（判断首句角色用）：

```text
   46 | | 结构化 | 按 schema 严格校验；未声明的字段直接报错 | 加了 schema 没有的键 |
   47 | 
   48 | 还有三条纪律：
   49 | 
   50 | - **`fidelity` 三档**：`verbatim`（与锚点引文逐字一致）、`text-layer`（与文本层一致，但文本层本身有已知失真，必须列 `known_defects`）、`paraphrase`（项目改写，只能当导航，不能进证据层）。前两档要求 `text` 与锚点引文规范化后完全相等。
   51 | - **`anchor_grade` 阶梯**：`A` = 行级引文可复核 **且** PDF 物理页由 `spec:anchors` 逐页重抽取确认（所以 A 必须给 `pdf_pages`，且页码要与提取稿换页位置一致）；`B` = 行级引文可复核但 PDF 页未核；`C` = 仅章节级定位。核对对象是文本层，不替代人工目视版式（见 §8）。
   52 | - **粒度阶梯（`level`）**：`L0` 运算/字面量、`L1` 原语块、`L2` 过程、`L3` 算法、`L4` 族/模式。声明 `composes` 的条目必须同时声明 `level`，子级必须严格更低且整体无环——这是「小块拼中块、中块拼大块」能被机器判定的前提（见调研报告 §4.3.1）。
   53 | 
   54 | 门禁每轮都会跑**负控自检**：对首张卡做 12 种变异（改引文、改哈希、越界行号、把 B 标成 A、改制品哈希、verbatim 文本不符、写不存在的块、reviewed 却没签核人、composes 指向不存在的条目、自引用、子级层级不低于父级、composes 成环），每一种都必须让门禁变红。自检不过即视为门禁失效——自己不能开火的门禁不算门禁。
   55 | 
   56 | ```
   57 | $ npm run spec:validate
   58 | SPEC_CARD_SELFTEST controls=12 fired=12
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [034] 新手教程从哪里开始
- 集：`holdout` | 期望：`docs/guides/TUTORIALS.md`
- 落到：`docs/guides/TUTORIALS.md` | 覆盖度 0.755 | ✅ 在期望集内

**首句**（L3）：

> 本教程的主线是  用积木块从零拼出算法  ：拖块 → 连线 → 生成代码。

句 2（L9）：

> 开屏本身会直接进编辑器（上次项目 → 最近修改 → 新建一个），所以多数情况下不必手动新建。

句 3（L13）：

> 只有工具箱没有工作区时看浏览器控制台是否有 Blockly 初始化报错。

**该页 L3 所在小节**：L1 # 用户教程：用积木块拼出算法

**该页 L3 附近原文**（判断首句角色用）：

```text
    1 | # 用户教程：用积木块拼出算法
    2 | 
    3 | 本教程的主线是**用积木块从零拼出算法**：拖块 → 连线 → 生成代码。
    4 | 
    5 | 请把 Procedure 模板和 Demo 理解为**便利起点**（省去重复拖块），而不是能力本身。平台的能力边界是“能不能用块拼出来”；模板与 Demo 存在与否，不影响这一判断。因此下面的步骤**不使用导入 Demo**，需要导入的部分集中放在[附录 A](#附录-a想走捷径时导入-demo)。
    6 | 
    7 | ## 1. 打开编辑器，认清四块区域
    8 | 
    9 | **做什么**：编辑器左侧栏点「项目」图标展开项目面板，再点面板标题右侧的「＋」新建项目；已有项目时直接点列表里的行打开。开屏本身会直接进编辑器（上次项目 → 最近修改 → 新建一个），所以多数情况下不必手动新建。
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [035] 开发命令有哪些
- 集：`holdout` | 期望：`docs/guides/DEVELOPMENT.md`
- 落到：`docs/guides/DEVELOPMENT.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L7）：

> 最小启动命令如下：

句 2（L10）：

> npm install            安装依赖 npm run dev            启动开发服务器 → http://localhost:3001 npm run build          构建生产版本 npm run build:check-bundle   检查首屏入口体积 npm run tauri:dev      Tauri 桌面开发模式 npm run tauri:build    Tauri 打包 npm run test:unit      Vitest 单元测试

**该页 L7 所在小节**：L3 ## 环境搭建

**该页 L7 附近原文**（判断首句角色用）：

```text
    1 | # MetaCrypto Online IDE 开发指南
    2 | 
    3 | ## 环境搭建
    4 | 
    5 | 环境准备和浏览器验收步骤见[环境搭建与验收指南](./SETUP.md)。本页只保留开发者工作流和代码修改步骤。
    6 | 
    7 | 最小启动命令如下：
    8 | 
    9 | ```bash
   10 | npm install          # 安装依赖
   11 | npm run dev          # 启动开发服务器 → http://localhost:3001
   12 | npm run build        # 构建生产版本
   13 | npm run build:check-bundle # 检查首屏入口体积
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [036] 位运算块支持哪些算子
- 集：`holdout` | 期望：`docs/blocks/bitwise-logic.md`
- 落到：`docs/standards/fips186-5-ecdsa/02-Curve-Operations.md` | 覆盖度 0.671 | ❌ 不在期望集内

**首句**（L32）：

> 点运算前应检查坐标域、曲线方程和 阶条件。

句 2（L75）：

> ecc-point-operations.test.ts  通过真实 Blockly 块生成并执行 JavaScript/Python，使用小曲线回归核对 倍点、异点相加、单位元、逆点、 y = 0 、标量  0/1/2/3/19 、负标量拒绝、越界/不在曲线上的点拒绝、奇异曲线拒绝、无效无穷远标记拒绝，以及不存在的模逆拒绝。

句 3（L77）：

> 这不是对合数域的支持声明。

**该页 L32 所在小节**：L30 ## 标准定义

**该页 L32 附近原文**（判断首句角色用）：

```text
   26 | signature generation and verification be generated with respect to a particular set of domain
   27 | parameters. Domain parameters are of the form (q, FR, h, n, Type, a, b, G, {domain_parameter_seed}).
   28 | ```
   29 | 
   30 | ## 标准定义
   31 | 
   32 | 曲线点属于素域上的短 Weierstrass 曲线。公钥为 `Q=[d]G`；点运算前应检查坐标域、曲线方程和
   33 | 阶条件。无穷远点是群运算中的特殊元素，不能当作普通 `(x,y)` 编码。
   34 | 
   35 | ## 公式或伪代码
   36 | 
   37 | ```text
   38 | Curve: y^2 = x^3 + a*x + b (mod p)
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [037] Base64 编码块在哪
- 集：`holdout` | 期望：`docs/blocks/data-encoding.md`
- 落到：`docs/standards/rfc4648-base64/README.md` | 覆盖度 1.000 | ❌ 不在期望集内

**首句**（L22）：

> 本目录对应   RFC 4648 — Base64 编码  ，目前以标准来源与积木块映射为主，尚未拆出独立的条款条目页；

**该页 L22 所在小节**：L20 ## 标准内容

**该页 L22 附近原文**（判断首句角色用）：

```text
   16 | 块采用 RFC 4648 Base64 字母表和标准 `=` 填充；默认拒绝字母表以外字符、空白和缺失/错误填充。回归用例覆盖合法往返及非法输入拒绝。这些项目测试不是 RFC 认证或第三方验证。
   17 | 
   18 | <!-- standard-body:start -->
   19 | 
   20 | ## 标准内容
   21 | 
   22 | 本目录对应 **RFC 4648 — Base64 编码**，目前以标准来源与积木块映射为主，尚未拆出独立的条款条目页；具体覆盖范围见下方映射与覆盖矩阵。
   23 | 
   24 | ## 实现与验证映射
   25 | 
   26 | | 积木块 | 规范语义范围 | 已登记验证入口 | 边界（本行不能证明什么） |
   27 | |---|---|---|---|
   28 | | `base64_encode` | — | — | — |
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [038] 数论块里的模幂怎么用
- 集：`holdout` | 期望：`docs/blocks/numtheory.md`
- 落到：`docs/blocks/numtheory.md` | 覆盖度 0.875 | ✅ 在期望集内

**首句**（L59）：

> nt_mod_pow(a, e)  使用块内选定的模数，要求  a 、 e  是安全整数且  e ≥ 0 ；

**该页 L59 所在小节**：L56 ### 运算契约

**该页 L59 附近原文**（判断首句角色用）：

```text
   53 | | `bn_mul` | 1 | value(→) | IntList&IntList→IntList |
   54 | | `bn_div` | 1 | value(→) | IntList&IntList→IntList |
   55 | 
   56 | ### 运算契约
   57 | 
   58 | - `nt_div_rem(a, d)` 返回与 Python `divmod(a, d)` 同定义的 `[商, 余数]`：商向负无穷取整，并满足 `a = 商 × d + 余数`。两个输入都必须是安全整数（绝对值不超过 2^53−1）；其他数值和 `d = 0` 均报错。
   59 | - `nt_mod(a, n)` 要求 `a`、`n` 均为安全整数且 `n > 0`，返回 `[0, n)` 中与 `a` 同余的值。`nt_mod_pow(a, e)` 使用块内选定的模数，要求 `a`、`e` 是安全整数且 `e ≥ 0`；JS 侧以 `BigInt` 做中间运算，避免 32 位移位或浮点乘法精度损失。
   60 | - `nt_field_add` 要求 `a`、`b`、`p` 为安全整数且 `p > 0`，结果规范化到 `[0, p)`；仅在把运算解释为有限域时，调用者才需保证 `p` 为素数，块本身不做素性测试。JS 使用 `BigInt` 做中间运算。`nt_mod_inverse(e, m)` 要求安全整数输入、`m > 0` 且 `gcd(e, m)=1`，负 `e` 会先按模数规范化；结果位于 `[0, m)`，JS/Python 分别输出 `Number`/`int`。JS 的 `BigInt` 中间运算不表示输入支持任意精度。无逆元、非正模数或不符合整数范围的输入会报错。
   61 | - `bn_*` 把 `IntList` 视为低位在前的无符号 32 位 limb 数组，每个 limb 范围为 `0..2^32−1`；空列表表示零，输出也按低位在前排列并将零规范化为 `[0]`。非列表、非整数或越界 limb 会被拒绝；`bn_sub(a, b)` 在 `a < b` 时拒绝无符号下溢，`bn_div(a, b)` 在除数为零（包括空列表）时拒绝计算。
   62 | - 这些是通用数值构件，不能单独代表 RSA 或其他标准算法的符合性。
   63 | 
   64 | ## RSA 公钥密码教学块
   65 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [039] ZUC 积木块参考
- 集：`holdout` | 期望：`docs/blocks/zuc.md`
- 落到：`docs/standards/gbt33133-ZUC/01-ZUC.md` | 覆盖度 0.682 | ❌ 不在期望集内

**首句**（L60）：

> 项目当前有  zuc_keystream 、 zuc_eia3  块，以及 EEA3/EIA3 Blockly Demo；

**该页 L60 所在小节**：L53 ## 完整规范单元

**该页 L60 附近原文**（判断首句角色用）：

```text
   54 | 
   55 | - [S0/S1 与线性变换](./02-SBox-Linear.md)
   56 | - [LFSR、密钥装入与初始化](./03-F-and-LFSR.md)
   57 | - [BR、F 与 ZUC 密钥流](./04-Keystream.md)
   58 | - [128-EEA3 与 128-EIA3](./05-EEA3-EIA3.md)
   59 | 
   60 | 项目当前有 `zuc_keystream`、`zuc_eia3` 块，以及 EEA3/EIA3 Blockly Demo；当前 EIA3 向量范围见 [05-EEA3-EIA3](./05-EEA3-EIA3.md)。
   61 | 
   62 | ## MetaCrypto Online IDE 覆盖边界
   63 | 
   64 | | 能力 | 当前状态 |
   65 | |---|---|
   66 | | `S0/S1`、`L1/L2`、`F` 原子演示 | 已覆盖 |
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [040] 后量子积木块有哪些
- 集：`holdout` | 期望：`docs/blocks/post-quantum.md`
- 落到：`docs/standards/china-pqc-tracking/README.md` | 覆盖度 1.000 | ❌ 不在期望集内

**首句**（L30）：

> 本目录对应   中国抗量子密码公开进展  ，目前以标准来源与积木块映射为主，尚未拆出独立的条款条目页；

**该页 L30 所在小节**：L28 ## 标准内容

**该页 L30 附近原文**（判断首句角色用）：

```text
   24 | 核验具体标准时，应保存对应标准记录或发布公告，并记录标准编号、状态、发布日期和实施日期。目录首页或搜索无结果不足以证明不存在相关标准。
   25 | 
   26 | <!-- standard-body:start -->
   27 | 
   28 | ## 标准内容
   29 | 
   30 | 本目录对应 **中国抗量子密码公开进展**，目前以标准来源与积木块映射为主，尚未拆出独立的条款条目页；具体覆盖范围见下方映射与覆盖矩阵。
   31 | 
   32 | ## 实现与验证映射
   33 | 
   34 | 本目录当前没有直接映射的积木块：它作为标准依据或索引存在，实现映射见覆盖矩阵。
   35 | 
   36 | 暂无示例工作区、模板或搭建指南。
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [041] RSA 的密钥生成怎么搭
- 集：`holdout` | 期望：`docs/build/rsa.md`
- 落到：`docs/standards/fips186-5-ecdsa/05-RSA-Key-Generation.md` | 覆盖度 0.916 | ❌ 不在期望集内

**首句**（L15）：

> RFC 8017 定义 RSA 加密与签名方案，但不定义本项目的密钥生成算法。

**该页 L15 所在小节**：L13 ## 标准定义

**该页 L15 附近原文**（判断首句角色用）：

```text
    9 | | 原文证据 | [完整原文提取稿](./00-Standard-Source.md)；[NIST 发布页](https://csrc.nist.gov/pubs/fips/186-5/final) |
   10 | | 原文位置 | §5.1：[提取稿第 973 行起](./00-Standard-Source.md#L973)，A.1.1：[第 1800 行起](./00-Standard-Source.md#L1800)，A.1.3：[第 1900 行起](./00-Standard-Source.md#L1900)，B.3/表 B.1：[第 2724 行起](./00-Standard-Source.md#L2724)；相关 PDF 物理页 25–27、43–51、65–68（印刷页 16–18、34–42、56–59）。本轮人工视觉核对范围仅为物理页 27、44–51、65–68、76 |
   11 | | 项目状态 | 标准参照；当前 `rsa_keygen` 是教学实现，不声明符合 FIPS 186-5 |
   12 | 
   13 | ## 标准定义
   14 | 
   15 | FIPS 186-5 的 RSA 条款适用于数字签名密钥对；该密钥对不得用于密钥建立等其他用途。RFC 8017 定义 RSA 加密与签名方案，但不定义本项目的密钥生成算法。
   16 | 
   17 | - 模数 `n = p × q` 的位长 `nlen` 必须为不小于 2048 的偶数；`p`、`q` 等长，各为 `nlen/2` 位。
   18 | - 公钥指数 `e` 必须在生成素数和私钥指数前选定，且为满足 `2^16 < e < 2^256` 的奇数正整数。
   19 | - `p`、`q` 必须满足附录 A.1.1 的候选范围及 `gcd(p−1,e)=gcd(q−1,e)=1`；还须满足 `|p−q| > 2^(nlen/2−100)`。
   20 | - 私钥指数须满足 `2^(nlen/2) < d < lcm(p−1,q−1)` 且 `e·d ≡ 1 (mod lcm(p−1,q−1))`；若 `d` 未达到下界，须重新生成相关参数。
   21 | - 生成过程须使用获批随机比特生成器。A.1.3 要求 DRBG 安全强度不低于按 `nlen` 确定的安全强度。
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [042] 随机数生成怎么配置
- 集：`holdout` | 期望：`docs/build/rng.md`
- 落到：`docs/build/rng.md` | 覆盖度 0.718 | ✅ 在期望集内

**首句**（L3）：

> 确定性随机比特生成的教学链与固定回归，随机性测评本身由平台后端执行。

句 2（L21）：

> 函数  DRBG_Generate()  的返回值

**该页 L3 所在小节**：L1 # 随机数生成

**该页 L3 附近原文**（判断首句角色用）：

```text
    1 | # 随机数生成
    2 | 
    3 | 确定性随机比特生成的教学链与固定回归，随机性测评本身由平台后端执行。
    4 | 
    5 | ## 本页覆盖的工作区
    6 | 
    7 | | 工作区 | 文件 |
    8 | |---|---|
    9 | | `DRBG` | `demos/procedures/DRBG.json` |
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [043] 密钥派生与口令处理
- 集：`holdout` | 期望：`docs/build/kdf.md`
- 落到：`docs/build/kdf.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L20）：

> - 核对入口： print(''.join(f'{x:02x}' for x in HKDF_Sha256()))

**该页 L20 所在小节**：L15 ### HKDF-SHA256

**该页 L20 附近原文**（判断首句角色用）：

```text
   14 | 
   15 | ### HKDF-SHA256
   16 | 
   17 | - 证据类别：标准/官方用例
   18 | - 参数范围：HMAC-SHA-256，L=42 bytes
   19 | - 依据：RFC 5869 A.1 Test Case 1
   20 | - 核对入口：`print(''.join(f'{x:02x}' for x in HKDF_Sha256()))`
   21 | - 期望结果：`3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf34007208d5b887185865 8da4…`
   22 | 
   23 | #### 拼装步骤
   24 | 
   25 | **函数 `HKDF_Sha256()` 的返回值**
   26 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [044] 纠错码与多变量构件
- 集：`holdout` | 期望：`docs/build/code-based.md`
- 落到：`docs/build/code-based.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L3）：

> GF(2)、GF(2^m)、Goppa 码、多变量与通用数学构件：为多种算法提供可组合的原语。

句 2（L176）：

> - 依据：根判定与逆元、syndrome 原子链已知值、无错/单错/双错往返、篡改不可纠

**该页 L3 所在小节**：L1 # 纠错码、多变量与共享数学构件

**该页 L3 附近原文**（判断首句角色用）：

```text
    1 | # 纠错码、多变量与共享数学构件
    2 | 
    3 | GF(2)、GF(2^m)、Goppa 码、多变量与通用数学构件：为多种算法提供可组合的原语。
    4 | 
    5 | ## 本页覆盖的工作区
    6 | 
    7 | | 工作区 | 文件 |
    8 | |---|---|
    9 | | `Code-Based-Math` | `demos/procedures/Code-Based-Math.json` |
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [045] 格基后量子构件
- 集：`holdout` | 期望：`docs/build/pq-lattice.md`
- 落到：`docs/build/pq-lattice.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L17）：

> - 证据类别：代数或结构性质

句 2（L18）：

> pq_mat_vec_mul 为非标准标量教学辅助

句 3（L64）：

> 字节值限  0..255 ，文本按严格 UTF-8 编码）：RATE=1088，SUFFIX=0x06

**该页 L17 所在小节**：L15 ### ML-KEM-Atomic

**该页 L17 附近原文**（判断首句角色用）：

```text
   11 | | `ML-DSA-NTT` | `demos/procedures/ML-DSA-NTT.json` |
   12 | | `ML-DSA-Primitives` | `demos/procedures/ML-DSA-Primitives.json` |
   13 | | `ML-DSA-Sign` | `demos/procedures/ML-DSA-Sign.json` |
   14 | 
   15 | ### ML-KEM-Atomic
   16 | 
   17 | - 证据类别：代数或结构性质
   18 | - 依据：CBD 采样与 NTT 冲激响应性质；pq_mat_vec_mul 为非标准标量教学辅助
   19 | - 核对入口：`print(','.join(str(x) for x in sample_poly_cbd_eta2(list(range(128)), q=3329)[:4]))`
   20 | - 期望结果：`0,0,1,0 NTT_IMPULSE_OK 2566,870,1565,1884 5,11`
   21 | 
   22 | #### 拼装步骤
   23 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [046] 哈希基后量子构件
- 集：`holdout` | 期望：`docs/build/pq-hash.md`
- 落到：`docs/build/pq-hash.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L3）：

> 这些是结构构件，不是 FIPS 205 的兼容实现。

句 2（L3）：

> 哈希链、Merkle 树与 FORS 的教学组合；

句 3（L26）：

> - 变量  msg

**该页 L3 所在小节**：L1 # 后量子密码（哈希基教学构件）

**该页 L3 附近原文**（判断首句角色用）：

```text
    1 | # 后量子密码（哈希基教学构件）
    2 | 
    3 | 哈希链、Merkle 树与 FORS 的教学组合；这些是结构构件，不是 FIPS 205 的兼容实现。
    4 | 
    5 | ## 本页覆盖的工作区
    6 | 
    7 | | 工作区 | 文件 |
    8 | |---|---|
    9 | | `Hash-Based-Structures` | `demos/procedures/Hash-Based-Structures.json` |
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [047] AES 演示步骤
- 集：`holdout` | 期望：`docs/demos/aes.md`
- 落到：`docs/demos/aes.md` | 覆盖度 0.715 | ✅ 在期望集内

**首句**（L6）：

> 单轮加密与函数封装两个示例，对应  Demo 指南 。

句 2（L21）：

> 1.   加载 Demo  ：导入  demos/AES-Atomic-Round.json

句 3（L25）：

> 3.   执行顺序  ：生成代码按工作区顺序调用原语，逐步修改同一状态；

**该页 L6 所在小节**：L1 # AES 演示

**该页 L6 附近原文**（判断首句角色用）：

```text
    1 | # AES 演示
    2 | 
    3 | 
    4 | > [← 返回索引](../guides/DEMO.md) · [demo 文件清单](../../demos/README.md)
    5 | >
    6 | > 单轮加密与函数封装两个示例，对应 [Demo 指南](../guides/DEMO.md)。
    7 | 
    8 | ---
    9 | 
   10 | > 逐步块链以[分步拼装指南](../build/INDEX.md)为准；本页讲场景、输入输出与边界。
   11 | 
   12 | ## 场景 2：AES 单轮变换（10 分钟）
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [048] SM2 演示怎么做
- 集：`holdout` | 期望：`docs/demos/sm2.md`
- 落到：`docs/demos/sm2.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L6）：

> 椭圆曲线点乘示例，对应  Demo 指南 。

句 2（L15）：

> 用 ECC 语句块搭 sm2p256v1 曲线上的标量乘法，验证 GB/T 32918.5-2017 官方向量 k·G。

**该页 L6 所在小节**：L1 # SM2 演示

**该页 L6 附近原文**（判断首句角色用）：

```text
    1 | # SM2 演示
    2 | 
    3 | 
    4 | > [← 返回索引](../guides/DEMO.md) · [demo 文件清单](../../demos/README.md)
    5 | >
    6 | > 椭圆曲线点乘示例，对应 [Demo 指南](../guides/DEMO.md)。
    7 | 
    8 | ---
    9 | 
   10 | > 逐步块链以[分步拼装指南](../build/INDEX.md)为准；本页讲场景、输入输出与边界。
   11 | 
   12 | ## 场景 8：SM2 点乘（10 分钟）
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [049] 后量子演示
- 集：`holdout` | 期望：`docs/demos/post-quantum.md`
- 落到：`docs/demos/post-quantum.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L6）：

> 后量子原语、标量数学示例与 ML-KEM Encaps，对应  Demo 指南 。

**该页 L6 所在小节**：L1 # 后量子演示

**该页 L6 附近原文**（判断首句角色用）：

```text
    1 | # 后量子演示
    2 | 
    3 | 
    4 | > [← 返回索引](../guides/DEMO.md) · [demo 文件清单](../../demos/README.md)
    5 | >
    6 | > 后量子原语、标量数学示例与 ML-KEM Encaps，对应 [Demo 指南](../guides/DEMO.md)。
    7 | 
    8 | ---
    9 | 
   10 | > 逐步块链以[分步拼装指南](../build/INDEX.md)为准；本页讲场景、输入输出与边界。
   11 | 
   12 | ## 场景 4：后量子原语与标量数学示例（10 分钟）
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [050] 端点矩阵是什么
- 集：`holdout` | 期望：`docs/demos/ENDPOINT-MATRIX.md`
- 落到：`docs/standards/SPEC-CARD-MATRIX.md` | 覆盖度 1.000 | ❌ 不在期望集内

**首句**（L70）：

> 本表与  ENDPOINT-MATRIX.md  的分工：  端点矩阵以 Demo 为主体  （每个工作区用了哪些块、测试来源是什么），  本表以卡片条目为主体  （每条标准义务由哪些 Demo/过程执行、哪些没有）。

**该页 L70 所在小节**：L59 ## 5. 相关入口

**该页 L70 附近原文**（判断首句角色用）：

```text
   64 | | [`npm run spec:plan`](../guides/SPEC-CARDS.md) | 把卡片缺口算成可执行工作项 |
   65 | | [`npm run spec:candidates`](../guides/SPEC-CARDS.md) | 复核 `spec-runs/candidates/` 的候选骨架 |
   66 | | [`demos/ENDPOINT-MATRIX.md`](../demos/ENDPOINT-MATRIX.md) | Demo 端点级的「测试来源 + 参数范围 + 缺口」 |
   67 | | [`CONFORMANCE-INVENTORY.md`](./CONFORMANCE-INVENTORY.md) | 全量符合性对象边界与逐块证据表 |
   68 | | [`COVERAGE.md`](./COVERAGE.md) | 标准目录与积木的聚合覆盖矩阵 |
   69 | 
   70 | 本表与 `ENDPOINT-MATRIX.md` 的分工：**端点矩阵以 Demo 为主体**（每个工作区用了哪些块、测试来源是什么），**本表以卡片条目为主体**（每条标准义务由哪些 Demo/过程执行、哪些没有）。
   71 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [051] HMAC 的密钥处理规则
- 集：`holdout2` | 期望：`docs/standards/fips198-1-hmac/`
- 落到：`docs/standards/fips198-1-hmac/README.md` | 覆盖度 0.737 | ✅ 在期望集内

**首句**（L5）：

> 来源: NIST FIPS 198-1 — The Keyed-Hash Message Authentication Code (HMAC) https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.198-1.pdf PDF:  NIST.FIPS.198-1.pdf

句 2（L25）：

> -  02-Key-Normalization.md ：密钥规范化

句 3（L32）：

> 每个条目页给出标准定位、原文出处、公式或伪代码，以及对应积木块与验证边界。

**该页 L5 所在小节**：L1 # FIPS 198-1 — HMAC 消息认证码

**该页 L5 附近原文**（判断首句角色用）：

```text
    1 | # FIPS 198-1 — HMAC 消息认证码
    2 | 
    3 | 标准原文提取参考：[00-Standard-Source.md](./00-Standard-Source.md)。
    4 | 
    5 | 来源: NIST FIPS 198-1 — The Keyed-Hash Message Authentication Code (HMAC)
    6 |       https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.198-1.pdf
    7 |       PDF: [NIST.FIPS.198-1.pdf](./NIST.FIPS.198-1.pdf)
    8 | 
    9 | ## 公式
   10 | 
   11 | HMAC(K, text) = H((K₀ ⊕ opad) ‖ H((K₀ ⊕ ipad) ‖ text))
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [052] GB/T 15852 的 MAC 怎么计算
- 集：`holdout2` | 期望：`docs/standards/gbt15852-mac/`

**答案层拒答**（`missing` = ["计","计算","算"]）

----

## [053] SM9 的私钥提取流程
- 集：`holdout2` | 期望：`docs/standards/gbt38635-SM9/`
- 落到：`docs/standards/gbt38635-SM9/03-Signature.md` | 覆盖度 0.970 | ✅ 在期望集内

**首句**（L74）：

> 随机生成的 r 若导致 l=0 会重新抽取；

句 2（L76）：

> 调用方仍须提供与身份私钥来自同一系统参数和密钥生成流程的公钥；

句 3（L80）：

> sm9_sign / sm9_verify 的 JavaScript 和 Python 生成器位于 src/generators/{javascript,python}/sm9/blocks.ts。

**该页 L74 所在小节**：L60 ## 块的输入与输出

**该页 L74 附近原文**（判断首句角色用）：

```text
   68 | | sm9_verify: H | 32 字节数组 | 签名中的 h；验签要求其整数值位于 [1,N−1] |
   69 | | sm9_verify: S | 65 字节数组 | 未压缩点格式 0x04 ‖ x ‖ y；x、y 各 32 字节 |
   70 | | sm9_verify: PPUB | 128 字节数组 | 签名主公钥 Ppub-s；四个基域坐标按 x、y 的两个 Fp2 分量编码 |
   71 | | sm9_verify: HID | 固定值 `0x01` | 本块仅用于 SM9 签名；与用户签名私钥生成块保持一致 |
   72 | | sm9_verify: 输出 | Boolean | 有效返回 true；被验签拒绝的输入返回 false |
   73 | 
   74 | 生成代码只接受元素为整数 [0,255] 的字节数组。签名 R 插槽留空会使用 Web Crypto（JavaScript）或 secrets（Python）生成标量；显式 R 不做模 N 约减，越界或非 32 字节输入拒绝。随机生成的 r 若导致 l=0 会重新抽取；固定 R 出现该情况则返回错误。
   75 | 
   76 | 项目签名块将 HID 固定为 `0x01`（签名用途），不提供加密用途 `0x03`。签名与验签入口均检查 Ppub-s 坐标小于 q、非无穷远点、满足 G2 曲线方程及 [N]Ppub-s = O；签名入口还对 DS 做相应的 G1 检查。验签入口检查 H、S、Ppub-s 的长度、h 的区间、S 坐标小于 q、非无穷远点、满足曲线方程及 [N]S = O。非法或非规范点会被拒绝。调用方仍须提供与身份私钥来自同一系统参数和密钥生成流程的公钥；点有效性检查不能证明 DS 与 Ppub-s 相互匹配。
   77 | 
   78 | ## 实现映射与核验
   79 | 
   80 | sm9_sign / sm9_verify 的 JavaScript 和 Python 生成器位于 src/generators/{javascript,python}/sm9/blocks.ts。验签测试 tests/unit/sm9-verification.test.ts 直接加载 Blockly 块、生成两种语言代码并执行，覆盖：
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [054] RSA 的 OAEP 编码怎么做
- 集：`holdout2` | 期望：`docs/standards/rfc8017-pkcs1/`

**答案层拒答**（`missing` = ["rsa","oaep"]）

----

## [055] ECDH 的静态密钥与临时密钥有什么区别
- 集：`holdout2` | 期望：`docs/standards/rfc5903-ecdh/`

**答案层拒答**（`missing` = ["静","静态","态","临","区别","别"]）

----

## [056] 分组密码 ECB 与 CBC 模式有什么区别
- 集：`holdout2` | 期望：`docs/standards/sp800-38a-modes/`
- 落到：`docs/standards/gbt17964-modes/02-ECB.md` | 覆盖度 0.703 | ❌ 不在期望集内

**首句**（L29）：

> ECB 对每个完整分组独立调用底层分组密码：

**该页 L29 所在小节**：L27 ### 计算

**该页 L29 附近原文**（判断首句角色用）：

```text
   23 | ## 公式或伪代码
   24 | 
   25 | > 以下是面向用户的结构化公式/伪代码摘要，不是标准原文的完整逐字摘录；完整规范单元请以本页“原文摘录”、source 提取稿和 PDF 为准。
   26 | 
   27 | ### 计算
   28 | 
   29 | ECB 对每个完整分组独立调用底层分组密码：
   30 | 
   31 | ```text
   32 | C_i = E_K(P_i)
   33 | P_i = D_K(C_i)
   34 | ```
   35 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [057] GB/T 17964 的分组链接模式
- 集：`holdout2` | 期望：`docs/standards/gbt17964-modes/`
- 落到：`docs/standards/gbt17964-modes/README.md` | 覆盖度 0.685 | ✅ 在期望集内

**首句**（L5）：

> 来源: GB/T 17964-2021 — 信息安全技术 分组密码算法的工作模式（代替 2008 版） 下载: https://openstd.samr.gov.cn/ (需登录)

**该页 L5 所在小节**：L1 # GB/T 17964 — 分组密码操作模式

**该页 L5 附近原文**（判断首句角色用）：

```text
    1 | # GB/T 17964 — 分组密码操作模式
    2 | 
    3 | 标准原文提取参考：[00-Standard-Source.md](./00-Standard-Source.md)。
    4 | 
    5 | 来源: GB/T 17964-2021 — 信息安全技术 分组密码算法的工作模式（代替 2008 版）
    6 |       下载: https://openstd.samr.gov.cn/ (需登录)
    7 | 
    8 | ## 模式
    9 | 
   10 | | 模式 | 名称 | 对标 | 块实现 |
   11 | |------|------|------|----------|
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [058] GM/T 0103 的随机数发生器结构
- 集：`holdout2` | 期望：`docs/standards/gmt0103-rng/`
- 落到：`docs/standards/gmt0103-rng/01-rng.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L39）：

> 它不是 GM/T 0103 所规定的算法，也不是完整随机数发生器；

句 2（L39）：

> gm_rng  是一个确定性 SM3-HMAC 教学路径，借鉴 HMAC_DRBG 结构，以  entropy 、 nonce 、 personalization  为输入并输出指定字节数。

**该页 L39 所在小节**：L37 ## MetaCrypto Online IDE 映射与缺项

**该页 L39 附近原文**（判断首句角色用）：

```text
   33 | - 产品检测及使用阶段对随机源序列或随机数序列进行有效性检验或随机性检验；检测失败时应根据检测输出采取相应处理，标准举例为产生报警信号。
   34 | 
   35 | 标准还把框架类、设计类和检测类文件组织成随机数发生器标准体系，并引用 GB/T 32915、GM/T 0062、GM/T 0078、GM/T 0105 等相关规范。
   36 | 
   37 | ## MetaCrypto Online IDE 映射与缺项
   38 | 
   39 | `gm_rng` 是一个确定性 SM3-HMAC 教学路径，借鉴 HMAC_DRBG 结构，以 `entropy`、`nonce`、`personalization` 为输入并输出指定字节数。它不是 GM/T 0103 所规定的算法，也不是完整随机数发生器；长度限定为 0–65536 字节，空输入只用于可复现演示。
   40 | 
   41 | 对 GM/T 0103 框架的演示映射不代表符合该标准或 GM/T 0105。生成器不接入真实熵源；其内嵌 SM3-HMAC 有一组使用 Node.js/OpenSSL 计算的固定交叉回归，但该样例不是官方标准向量，也不证明完整算法实现正确。
   42 | 
   43 | 以下内容不在当前前端块中：物理熵源采集、熵估计报告、在线健康测试、故障响应、产品检测和随机性测评。随机性测评应由 `metacrypt_server` 后端执行并保存报告，前端只负责用户测试和展示。
   44 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [059] ECDSA 的密钥对怎么生成
- 集：`holdout2` | 期望：`docs/standards/fips186-5-ecdsa/`
- 落到：`docs/standards/rfc6979-ecdsa/README.md` | 覆盖度 0.949 | ❌ 不在期望集内

**首句**（L15）：

> 项目使用 RFC 6979 §A.2.5 的 P-256/SHA-256 “sample”/“test” 用例作为  ecdsa_sign  的期望值来源： 签名  k  由 RFC 6979 §3.2 的确定性流程派生（HMAC-SHA-256）， r / s  与该附录一致。

句 2（L20）：

> 不提供常数时间、密钥管理、证书/身份绑定或认证结论。

句 3（L35）：

> 以上是当前实现与回归范围，不代表已通过认证或完成完整标准测试；

**该页 L15 所在小节**：L13 ## 向量与验证范围

**该页 L15 附近原文**（判断首句角色用）：

```text
    9 | | 块 | 说明 |
   10 | |----|------|
   11 | | `ecdsa_sign` / `ecdsa_verify` | 项目固定 P-256/SHA-256，签名按 RFC 6979 §3.2 的 HMAC_DRBG 派生确定性 `k` |
   12 | 
   13 | ## 向量与验证范围
   14 | 
   15 | 项目使用 RFC 6979 §A.2.5 的 P-256/SHA-256 “sample”/“test” 用例作为 `ecdsa_sign` 的期望值来源：
   16 | 签名 `k` 由 RFC 6979 §3.2 的确定性流程派生（HMAC-SHA-256），`r`/`s` 与该附录一致。
   17 | 回归覆盖非法私钥、签名长度/标量与公钥点的拒绝路径；`demos/procedures/ECDSA.json` 由 JS/Python 双语言驱动执行该向量。
   18 | 
   19 | 边界：只覆盖 P-256 + SHA-256 与附录 A.2.5 的用例，不是 FIPS 186-5 或 RFC 6979 的完整测试集；
   20 | 不提供常数时间、密钥管理、证书/身份绑定或认证结论。该 RFC 附录与 FIPS 186-5 对确定性签名的定位不同，
   21 | 项目按 RFC 6979 声明这一路径，不据此声称通过 CAVP/ACVP。
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [060] RSA 的 PSS 签名填充怎么算
- 集：`holdout2` | 期望：`docs/standards/rfc8017-pkcs1/`
- 落到：`docs/standards/fips186-5-ecdsa/05-RSA-Key-Generation.md` | 覆盖度 0.659 | ❌ 不在期望集内

**首句**（L15）：

> RFC 8017 定义 RSA 加密与签名方案，但不定义本项目的密钥生成算法。

**该页 L15 所在小节**：L13 ## 标准定义

**该页 L15 附近原文**（判断首句角色用）：

```text
    9 | | 原文证据 | [完整原文提取稿](./00-Standard-Source.md)；[NIST 发布页](https://csrc.nist.gov/pubs/fips/186-5/final) |
   10 | | 原文位置 | §5.1：[提取稿第 973 行起](./00-Standard-Source.md#L973)，A.1.1：[第 1800 行起](./00-Standard-Source.md#L1800)，A.1.3：[第 1900 行起](./00-Standard-Source.md#L1900)，B.3/表 B.1：[第 2724 行起](./00-Standard-Source.md#L2724)；相关 PDF 物理页 25–27、43–51、65–68（印刷页 16–18、34–42、56–59）。本轮人工视觉核对范围仅为物理页 27、44–51、65–68、76 |
   11 | | 项目状态 | 标准参照；当前 `rsa_keygen` 是教学实现，不声明符合 FIPS 186-5 |
   12 | 
   13 | ## 标准定义
   14 | 
   15 | FIPS 186-5 的 RSA 条款适用于数字签名密钥对；该密钥对不得用于密钥建立等其他用途。RFC 8017 定义 RSA 加密与签名方案，但不定义本项目的密钥生成算法。
   16 | 
   17 | - 模数 `n = p × q` 的位长 `nlen` 必须为不小于 2048 的偶数；`p`、`q` 等长，各为 `nlen/2` 位。
   18 | - 公钥指数 `e` 必须在生成素数和私钥指数前选定，且为满足 `2^16 < e < 2^256` 的奇数正整数。
   19 | - `p`、`q` 必须满足附录 A.1.1 的候选范围及 `gcd(p−1,e)=gcd(q−1,e)=1`；还须满足 `|p−q| > 2^(nlen/2−100)`。
   20 | - 私钥指数须满足 `2^(nlen/2) < d < lcm(p−1,q−1)` 且 `e·d ≡ 1 (mod lcm(p−1,q−1))`；若 `d` 未达到下界，须重新生成相关参数。
   21 | - 生成过程须使用获批随机比特生成器。A.1.3 要求 DRBG 安全强度不低于按 `nlen` 确定的安全强度。
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [061] SM9 的数字签名算法
- 集：`holdout2` | 期望：`docs/standards/gbt38635-SM9/`
- 落到：`docs/standards/gbt38635-SM9/03-Signature.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L58）：

> 坐标字节若解码为 q 或更大的整数，不是合法的基域元素，即使对模 q 运算后会落到曲线上，也必须拒绝。

句 2（L92）：

> tests/unit/sm9-randomness.test.ts  还执行签名块在  MSG 、 DS 、 Ppub  各输入含非字节元素时的 JavaScript/Python 拒绝路径；

句 3（L94）：

> 当前测试不等于独立熵源质量检测或正式算法验证。

**该页 L58 所在小节**：L43 ### 验签

**该页 L58 附近原文**（判断首句角色用）：

```text
   52 | B6. Q = [h1]P2 + Ppub-s
   53 | B7. u = e(S′, Q)
   54 | B8. w′ = u · t，并按标准编码 w′
   55 | B9. h2 = H2(M′ || w′, N)；当且仅当 h2 = h′ 时通过
   56 | ~~~
   57 | 
   58 | S′ ∈ G1 不是仅检查曲线方程：标准还要求有效有限域坐标和 [N]S′ = O。坐标字节若解码为 q 或更大的整数，不是合法的基域元素，即使对模 q 运算后会落到曲线上，也必须拒绝。
   59 | 
   60 | ## 块的输入与输出
   61 | 
   62 | | 参数 | Blockly 表示 | 约束 / 含义 |
   63 | |---|---|---|
   64 | | sm9_sign: MSG、DS、PPUB | 字节数组 | 消息、身份私钥 deA、签名主公钥 Ppub-s |
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [062] HMAC 与 CMAC 的区别
- 集：`holdout2` | 期望：`docs/standards/fips198-1-hmac/` / `docs/standards/sp800-38b-cmac/`

**答案层拒答**（`missing` = ["hmac","区别","别"]）

----

## [063] SHA-3 的 θ 步怎么算
- 集：`holdout3` | 期望：`docs/standards/fips202-SHA3/01-Theta.md`
- 落到：`docs/standards/fips202-SHA3/01-Theta.md` | 覆盖度 0.875 | ✅ 在期望集内

**首句**（L46）：

> Algorithm 1: θ(A)

句 2（L91）：

> 输入、输出、取值域和错误返回以完整算法块中的  Input 、 Output  及其步骤为准；

**该页 L46 所在小节**：L42 ## 原文摘录

**该页 L46 附近原文**（判断首句角色用）：

```text
   40 | 
   41 | 由 Blockly 块 `keccak_f` 按所选 lane 位宽执行。
   42 | ## 原文摘录
   43 | > 以下为 source 中 Algorithm 1 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。
   44 | 
   45 | ```text
   46 | Algorithm 1: θ(A)
   47 | 
   48 | Input:
   49 | state array A.
   50 | 
   51 | Output:
   52 | state array A′.
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [064] AES 的 MixColumns 和轮密钥加怎么实现
- 集：`holdout3` | 期望：`docs/standards/fips197-AES/03-MixColumns-AddRoundKey.md`
- 落到：`docs/standards/fips197-AES/03-MixColumns-AddRoundKey.md` | 覆盖度 0.701 | ✅ 在期望集内

**首句**（L29）：

> 初始轮和每个加密轮都调用它，最后一轮不调用 MixColumns。

句 2（L59）：

> 密钥扩展见  04-KeyExpansion.md ， 完整轮次见  01-AES.md 。

**该页 L29 所在小节**：L27 ## 标准定义

**该页 L29 附近原文**（判断首句角色用）：

```text
   23 |     5.1.3 M IX C OLUMNS()
   24 |     M IX C OLUMNS() is a transformation of the state that multiplies each of the four columns of the
   25 |     state by a single fxed matrix, as described in Section 4.3, with its entries taken from the following
   26 | 
   27 | ## 标准定义
   28 | 
   29 | MixColumns 将每一列视为 `GF(2^8)` 上的 4 元向量并乘以固定矩阵。AddRoundKey 将当前状态与
   30 | 该轮四个扩展密钥字按列异或；初始轮和每个加密轮都调用它，最后一轮不调用 MixColumns。
   31 | 
   32 | ## 公式或伪代码
   33 | 
   34 | ```text
   35 | MixColumns:
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [065] XTS 的 tweak 怎么计算
- 集：`holdout3` | 期望：`docs/standards/sp800-38e-xts/02-Tweak.md`
- 落到：`docs/standards/sp800-38e-xts/02-Tweak.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L29）：

> 将数据单元号编码为 128-bit tweak，先计算：

句 2（L41）：

> xts_encrypt  内部再用它推进  T0→T1→… 。

**该页 L29 所在小节**：L27 ### 计算

**该页 L29 附近原文**（判断首句角色用）：

```text
   23 | ## 公式或伪代码
   24 | 
   25 | > 以下是面向用户的结构化公式/伪代码摘要，不是标准原文的完整逐字摘录；完整规范单元请以本页“原文摘录”、source 提取稿和 PDF 为准。
   26 | 
   27 | ### 计算
   28 | 
   29 | 将数据单元号编码为 128-bit tweak，先计算：
   30 | 
   31 | ```text
   32 | T0 = AES_K2(tweak)
   33 | T(i+1) = α · Ti  in GF(2^128)
   34 | ```
   35 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [066] PBKDF2 的参数边界有哪些
- 集：`holdout3` | 期望：`docs/standards/sp800-132-pbkdf2/03-Parameter-Boundaries.md`
- 落到：`docs/standards/sp800-132-pbkdf2/03-Parameter-Boundaries.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L25）：

> 本条目只定义 PBKDF2 的参数边界，不新增独立公式或伪代码；

**该页 L25 所在小节**：L23 ## 公式或伪代码

**该页 L25 附近原文**（判断首句角色用）：

```text
   19 | > 本页正文是按 source 的“PBKDF2 — 参数与使用边界”拆出的结构化说明；该定位是概览/组合页，未强行截取不唯一的行号。需要核对时请按 [source 提取稿](./00-Standard-Source.md) 的章节标题和同目录 PDF 查看原文。
   20 | 
   21 | 原件：[NIST SP 800-132 PDF](./NIST.SP.800-132.pdf)。
   22 | 
   23 | ## 公式或伪代码
   24 | 
   25 | > 本条目只定义 PBKDF2 的参数边界，不新增独立公式或伪代码；完整的 `U_j`/`T_i` 派生公式见 [02-PRF-and-Block.md](./02-PRF-and-Block.md)。
   26 | 
   27 | ## 必查参数
   28 | 
   29 | | 参数 | 约束 |
   30 | |---|---|
   31 | | 口令 `P` | 按明确字符/字节编码处理 |
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [067] ML-DSA 的 MakeHint 怎么算
- 集：`holdout3` | 期望：`docs/standards/fips204-ML-DSA/39-MakeHint.md`
- 落到：`docs/standards/fips204-ML-DSA/39-MakeHint.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L21）：

> Algorithm 39 MakeHint(𝑧, 𝑟) Computes hint bit indicating whether adding 𝑧 to 𝑟 alters the high bits of 𝑟.

句 2（L50）：

> 输入、输出、取值域和错误返回以完整算法块中的  Input 、 Output  及其步骤为准；

**该页 L21 所在小节**：L17 ## 原文摘录

**该页 L21 附近原文**（判断首句角色用）：

```text
   15 | > 本页按 source 中的“§7.4”拆分；这是定位说明，不替代标准逐字引文。完整正文、公式和表格请回看 [source 提取稿](./00-Standard-Source.md#L2288) 与同目录 PDF。
   16 | 
   17 | ## 原文摘录
   18 | > 以下为 source 中 Algorithm 39 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。
   19 | 
   20 | ```text
   21 | Algorithm 39 MakeHint(𝑧, 𝑟)
   22 | Computes hint bit indicating whether adding 𝑧 to 𝑟 alters the high bits of 𝑟.
   23 | Input: 𝑧, 𝑟 ∈ ℤ𝑞 .
   24 | Output: Boolean.
   25 |   1: 𝑟1 ← HighBits(𝑟)
   26 |   2: 𝑣1 ← HighBits(𝑟 + 𝑧)
   27 |   3: return [[𝑟1 ≠ 𝑣1 ]]
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [068] SLH-DSA 的 FORS 怎么生成签名
- 集：`holdout3` | 期望：`docs/standards/fips205-SLH-DSA/03-FORS.md`
- 落到：`docs/standards/fips205-SLH-DSA/23-slh_sign_internal.md` | 覆盖度 0.726 | ❌ 不在期望集内

**首句**（L25）：

> Algorithm 19 slh_sign_internal(𝑀, SK, 𝑎𝑑𝑑𝑟𝑛𝑑) Generates an SLH-DSA signature.

句 2（L69）：

> 分页造成的空白/字形异常以 PDF 为准。

句 3（L125）：

> - 结构核验：实现/教学块不得以同名替换标准函数；

**该页 L25 所在小节**：L21 ## 原文摘录

**该页 L25 附近原文**（判断首句角色用）：

```text
   19 | 该条目从 [FIPS 205 原文提取稿](./00-Standard-Source.md#L1876) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。
   20 | 
   21 | ## 原文摘录
   22 | > 以下为 source 中 Algorithm 19 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。
   23 | 
   24 | ```text
   25 | Algorithm 19 slh_sign_internal(𝑀, SK, 𝑎𝑑𝑑𝑟𝑛𝑑)
   26 | Generates an SLH-DSA signature.
   27 | Input: Message 𝑀, private key SK = (SK.seed, SK.prf, PK.seed, PK.root),
   28 |        (optional) additional randomness 𝑎𝑑𝑑𝑟𝑛𝑑.
   29 | Output: SLH-DSA signature SIG.
   30 |   1: ADRS ← toByte(0, 32)
   31 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [069] McEliece 的 Goppa 码怎么构造
- 集：`holdout3` | 期望：`docs/standards/mceliece-goppa/01-Goppa-Codes.md`
- 落到：`docs/standards/mceliece-goppa/README.md` | 覆盖度 1.000 | ❌ 不在期望集内

**首句**（L15）：

> src/blocks/numtheory/  二进制矩阵/汉明）覆盖 Goppa 码构造、syndrome 计算与

句 2（L16）：

> Patterson 译码——McEliece 公钥密码与 Goppa 码纠错的教学原语。

**该页 L15 所在小节**：L12 ## 实现范围

**该页 L15 附近原文**（判断首句角色用）：

```text
    9 | | ISO/IEC | ISO/IEC 18033-2:2006/Amd 2:2026 于 2026-06-05 发布；修正案新增 Classic McEliece KEM。 | ISO 目录确认修正案已发布；算法团队页面列出纳入的算法与参数集。标准全文受版权及付费访问限制，本仓库不保存或转录全文。 |
   10 | | NIST | NIST IR 8545 和 2025-03-11 公告记录：Classic McEliece 是第四轮候选，但未获选；HQC 获选进入 NIST 标准化。NIST 当前 PQC 项目页（2026-08-05 更新）说明 HQC 标准化正在进行。 | 额外数字签名项目页虽于 2026-09-22 更新，正文仍保留“第四轮 KEM 候选仍在考虑”的旧段落，与已发布的第四轮结果不符；按陈旧页面内容处理，不把它视作未决的现行流程结论。 |
   11 | 
   12 | ## 实现范围
   13 | 
   14 | > MetaCrypto Online IDE 基于纠错码的数学构件（`src/blocks/numtheory/codebased.ts` + `gf2mpoly.ts` +
   15 | > `src/blocks/numtheory/` 二进制矩阵/汉明）覆盖 Goppa 码构造、syndrome 计算与
   16 | > Patterson 译码——McEliece 公钥密码与 Goppa 码纠错的教学原语。它不实现 ISO
   17 | > Classic McEliece KEM 的密钥生成、封装/解封装接口或所列参数集，也不构成标准符合性声明。
   18 | > 教学参数（固定）：GF(2^8) AES 域（不可约 x⁸+x⁴+x³+x+1 = 0x11B）、t = 2、n = 14。
   19 | 
   20 | ## 教学参数
   21 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [070] ZUC 的 S 盒怎么构造
- 集：`holdout3` | 期望：`docs/standards/gbt33133-ZUC/02-SBox-Linear.md`
- 落到：`docs/standards/gbt33133-ZUC/01-ZUC.md` | 覆盖度 0.822 | ❌ 不在期望集内

**首句**（L51）：

> EEA3 和 EIA3 是建立在该密钥流算法上的保密性/完整性构造，不是另一种分组密码。

句 2（L51）：

> ZUC 属于流密码：算法生成密钥流，再与明文逐位异或；

**该页 L51 所在小节**：L40 ## ZUC-128 参数与结构

**该页 L51 附近原文**（判断首句角色用）：

```text
   45 | | 初始向量 `IV` | 128 bit |
   46 | | LFSR | 16 个 31-bit 单元，模 `2³¹−1` 运算 |
   47 | | BR | 从 LFSR 状态重组 `X0..X3` 四个 32-bit 字 |
   48 | | F | 由模加、异或、循环移位和 `S0/S1` 组成的非线性函数 |
   49 | | 输出 | 32-bit 密钥流字 `Z_i` |
   50 | 
   51 | ZUC 属于流密码：算法生成密钥流，再与明文逐位异或；EEA3 和 EIA3 是建立在该密钥流算法上的保密性/完整性构造，不是另一种分组密码。
   52 | 
   53 | ## 完整规范单元
   54 | 
   55 | - [S0/S1 与线性变换](./02-SBox-Linear.md)
   56 | - [LFSR、密钥装入与初始化](./03-F-and-LFSR.md)
   57 | - [BR、F 与 ZUC 密钥流](./04-Keystream.md)
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [071] GM/T 0005 有哪些随机性检测项目
- 集：`holdout3` | 期望：`docs/standards/gmt0005-randomness/02-Test-Suites.md`
- 落到：`docs/standards/gmt0005-randomness/02-Test-Suites.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L37）：

> 样本通过率、样本分布均匀性、显著性水平、样本量和参数边界必须以 PDF 条款为准；

句 2（L48）：

> 检测项目不是 MetaCrypto Online IDE Blockly 原语。

**该页 L37 所在小节**：L27 ## 检测项目

**该页 L37 附近原文**（判断首句角色用）：

```text
   31 | | 频数 | 单比特频数、块内频数、扑克 |
   32 | | 子序列/游程 | 重叠子序列、游程总数、游程分布、块内最大游程 |
   33 | | 关系 | 二元推导、自相关 |
   34 | | 矩阵/累加 | 矩阵秩、累加和 |
   35 | | 复杂度/谱 | 近似熵、线性复杂度、Maurer 通用统计、离散傅立叶 |
   36 | 
   37 | 合计 15 项。样本通过率、样本分布均匀性、显著性水平、样本量和参数边界必须以 PDF 条款为准；本表不是测评结果。
   38 | 
   39 | 公式拆分：
   40 | 
   41 | - [频数与子序列](./04-Frequency-and-Pattern-Tests.md)：5.1–5.4；
   42 | - [游程与关系](./05-Runs-and-Relation-Tests.md)：5.5–5.9；
   43 | - [矩阵、复杂度与频谱](./06-Matrix-Complexity-and-Spectrum.md)：5.10–5.15；
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [072] SM2 的密钥交换怎么算共享密钥
- 集：`holdout3` | 期望：`docs/standards/gbt32918-SM2/05-Key-Exchange.md`
- 落到：`docs/standards/gbt32918-SM2/05-Key-Exchange.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L61）：

> 协议使用静态/临时公钥点组合计算共享点，再将共享点坐标和身份绑定信息送入 KDF；

句 2（L80）：

> 故此处只证明列明输入契约与 B 侧共享密钥派生路径的回归，不构成完整 SM2 密钥交换符合性结论；

**该页 L61 所在小节**：L59 ## 协议骨架

**该页 L61 附近原文**（判断首句角色用）：

```text
   55 | ## 公式或伪代码
   56 | 
   57 | > 本条目当前没有从 GB/T 32918.3 原件完整恢复协议算法块；下面的项目公式不能冒充标准原文。完整标准公式仍须回到原件和 source 的第 6 章逐项核对。
   58 | 
   59 | ## 协议骨架
   60 | 
   61 | 双方分别拥有静态密钥、临时密钥和身份绑定值 `ZA/ZB`。协议使用静态/临时公钥点组合计算共享点，再将共享点坐标和身份绑定信息送入 KDF；确认值用于证明双方得到同一共享密钥。
   62 | 
   63 | ## MetaCrypto Online IDE 映射
   64 | 
   65 | `sm2_key_exchange` 当前实现第 3 部分 §6.1 中响应方 B 的 B1–B7 共享密钥派生路径：
   66 | 
   67 | ```text
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [073] CCM 的认证标签长度怎么选
- 集：`holdout3` | 期望：`docs/standards/sp800-38c-ccm/02-Formatting.md`
- 落到：`docs/standards/sp800-38c-ccm/README.md` | 覆盖度 0.606 | ❌ 不在期望集内

**首句**（L20）：

> ✅ 已实现： ccm_encrypt （§6.1）与  ccm_decrypt （§6.2，标签不符即抛错）。

句 2（L33）：

> 本目录对应   NIST SP 800-38C — CCM 认证加密模式  ，按标准条款拆分为 4 个结构化条目，覆盖 「NIST SP 800-38C — CCM 参考」、「NIST SP 800-38C §6.1–§6.2」、「NIST SP 800-38C §6.3」、「CCM — CTR 加密原语」。

**该页 L20 所在小节**：L18 ## 实现状态

**该页 L20 附近原文**（判断首句角色用）：

```text
   14 | 
   15 | - `01-CCM.md` — CCM 算法参考
   16 | - `NIST.SP.800-38C.pdf` — 标准原文
   17 | 
   18 | ## 实现状态
   19 | 
   20 | ✅ 已实现：`ccm_encrypt`（§6.1）与 `ccm_decrypt`（§6.2，标签不符即抛错）。加密路径回归 SP 800-38C 附录 C Example 1-3 官方向量（tagLen 4/6/8）并由独立实现复算；解密路径回归 Example 1/2 的明文恢复与三类拒绝（篡改标签、篡改 AAD、Clen ≤ Tlen）。Demo：`demos/procedures/CCM-Encrypt.json`。
   21 | 
   22 | ## 函数/原语索引
   23 | 
   24 | - [01-CCM.md](./01-CCM.md)：CCM 总览
   25 | - [02-Formatting.md](./02-Formatting.md)：B0、AAD 与计数器编码
   26 | - [03-CBC-MAC.md](./03-CBC-MAC.md)：认证链
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [074] ML-KEM 的解封装怎么处理失败
- 集：`holdout3` | 期望：`docs/standards/fips203-ML-KEM/18-ML-KEM-Decaps-internal.md`
- 落到：`docs/standards/fips203-ML-KEM/Compress.md` | 覆盖度 0.663 | ❌ 不在期望集内

**首句**（L19）：

> d<12 ，计算在有理数上完成并按标准取最近整数，禁止使用浮点近似。

句 2（L88）：

> ML-KEM 的编码、解码和封装流程分别在编号算法页中核对。

**该页 L19 所在小节**：L17 ## 标准定义

**该页 L19 附近原文**（判断首句角色用）：

```text
   13 | ## 原文定位与引用
   14 | 
   15 | > 本页按 source 中的“Compress / Decompress (§4.2.1)”拆分；这是定位说明，不替代标准逐字引文。完整正文、公式和表格请回看 [source 提取稿](./00-Standard-Source.md#L1232) 与同目录 PDF。
   16 | 
   17 | ## 标准定义
   18 | 
   19 | ML-KEM 在 `q=3329` 上定义整数压缩与解压缩；`d<12`，计算在有理数上完成并按标准取最近整数，禁止使用浮点近似。
   20 | 
   21 | ## 公式或伪代码
   22 | 
   23 | ```text
   24 | q = 3329
   25 | Compress_d:   Z_q -> Z_(2^d)
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [075] SHA-2 的 σ 函数在消息扩展里怎么用
- 集：`holdout4` | 期望：`docs/standards/fips180-4-SHA2/03-MessageExpansion.md`
- 落到：`docs/standards/fips180-4-SHA2/03-MessageExpansion.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L17）：

> 消息扩展目前由压缩块内部执行，没有独立 Blockly 块，因此单独记录为可核验算法阶段。

句 2（L28）：

> SHA-256 / SHA-224, for each message block M(i): W_t = M_t(i)                                             0 ≤ t ≤ 15 W_t = σ1(256)(W_t−2) + W_t−7 + σ0(256)(W_t−15) + W_t−16  16 ≤ t ≤ 63

句 3（L51）：

> 得到  W[0..63]  后，按轮次与  K[t]  送入压缩函数。

**该页 L17 所在小节**：L12 ## 原文定位与引用

**该页 L17 附近原文**（判断首句角色用）：

```text
   11 | 
   12 | ## 原文定位与引用
   13 | 
   14 | > 本页拆出 FIPS 180-4 §6.2.2 和 §6.4.2 中的消息调度；说明性定位引文来自 source，完整上下文仍以 PDF 为准。
   15 | 
   16 | 
   17 | 原件：[FIPS 180-4 PDF](./NIST.FIPS.180-4.pdf)。消息扩展目前由压缩块内部执行，没有独立 Blockly 块，因此单独记录为可核验算法阶段。
   18 | 
   19 | ## 标准定义
   20 | 
   21 | SHA-224/SHA-256 和 SHA-384/SHA-512 分别使用 32-bit 与 64-bit 消息调度；每个分组的消息字先初始化，再按标准递推到完整调度长度。消息调度属于哈希压缩流程的规范组成部分，不能用最终摘要或项目 helper 摘要替代。
   22 | 
   23 | ## 公式或伪代码
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [076] AES 的 SubBytes 怎么做
- 集：`holdout4` | 期望：`docs/standards/fips197-AES/01-SubBytes.md`
- 落到：`docs/standards/fips197-AES/01-SubBytes.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L29）：

> SubBytes 对状态的每个字节独立应用 AES S 盒。

**该页 L29 所在小节**：L27 ## 标准定义

**该页 L29 附近原文**（判断首句角色用）：

```text
   23 |     5.1.1 S UB B YTES()
   24 |     S UB B YTES() is an invertible, non-linear transformation of the state in which a substitution table,
   25 |     called an S-box, is applied independently to each byte in the state. The AES S-box is denoted by
   26 | 
   27 | ## 标准定义
   28 | 
   29 | SubBytes 对状态的每个字节独立应用 AES S 盒。S 盒先在 `GF(2^8)` 中求乘法逆元（零的逆元定义为零），
   30 | 再做固定仿射变换；结果仍是一个 8-bit 字节。逆变换使用 `InvSBox`。
   31 | 
   32 | ## 公式或伪代码
   33 | 
   34 | ```text
   35 | SubBytes(state):
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [077] GCM 的 J0 怎么算
- 集：`holdout4` | 期望：`docs/standards/sp800-38d-gcm/03-GCTR-and-J0.md`
- 落到：`docs/standards/sp800-38d-gcm/08-GCM-AE.md` | 覆盖度 0.700 | ❌ 不在期望集内

**首句**（L25）：

> Algorithm 4: GCM-AE_K (IV, P, A)

句 2（L58）：

> 以下保留 source 提取稿中的算法标题、输入/输出和步骤；

**该页 L25 所在小节**：L21 ## 原文摘录

**该页 L25 附近原文**（判断首句角色用）：

```text
   19 | 该条目从 [NIST SP 800-38D 原文提取稿](./00-Standard-Source.md#L926) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。
   20 | 
   21 | ## 原文摘录
   22 | > 以下为 source 中 Algorithm 4 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。
   23 | 
   24 | ```text
   25 |        Algorithm 4: GCM-AE_K (IV, P, A)
   26 | 
   27 |        Prerequisites:
   28 |        approved block cipher CIPH with a 128-bit block size;
   29 |        key K;
   30 |        definitions of supported input-output lengths;
   31 |        supported tag length t associated with the key.
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [078] ML-KEM 的 NTT 怎么算
- 集：`holdout4` | 期望：`docs/standards/fips203-ML-KEM/09-NTT.md`
- 落到：`docs/standards/fips203-ML-KEM/Compress.md` | 覆盖度 0.832 | ❌ 不在期望集内

**首句**（L88）：

> ML-KEM 的编码、解码和封装流程分别在编号算法页中核对。

**该页 L88 所在小节**：L86 ## 项目映射

**该页 L88 附近原文**（判断首句角色用）：

```text
   82 | 
   83 | - `pq_compress`: Compress_d(x, d, q) — 标准参数 `d∈{1,3,4,5,6,10,11}`；积木额外保留 `d=12` 项目扩展，不属于 FIPS 203 §4.2.1 参数范围。
   84 | - `pq_decompress`: Decompress_d(y, d, q) — 参数范围同上；`d=12` 仅为项目扩展。
   85 | 
   86 | ## 项目映射
   87 | 
   88 | `pq_compress` 与 `pq_decompress` 对应本条目；ML-KEM 的编码、解码和封装流程分别在编号算法页中核对。
   89 | 
   90 | ## 核验与缺项
   91 | 
   92 | 至少核验 `d=1`、`d=10`、`d=11`、边界系数和 `Compress(Decompress(y))=y`；完整 source 规范单元见上方原文摘录。
   93 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [079] SLH-DSA 的 WOTS+ 怎么工作
- 集：`holdout4` | 期望：`docs/standards/fips205-SLH-DSA/02-WOTS.md`
- 落到：`docs/standards/fips205-SLH-DSA/04-SLH-DSA.md` | 覆盖度 0.655 | ❌ 不在期望集内

**首句**（L25）：

> SLH-DSA 用   超树（hypertree）   把海量一次性密钥对压缩进一棵根： d 层 XMSS 子树，第 0 层叶子是 WOTS+ 公钥，上层叶子是下层子树的根；

句 2（L63）：

> 由 (R, FORS 签名) 重建 FORS 根 → 作为第 0 层 WOTS+ 消息 → 逐层验证认证路径 → 最终根与 PK.root 比对。

**该页 L25 所在小节**：L17 ## 原文摘录

**该页 L25 附近原文**（判断首句角色用）：

```text
   19 | > 以下为 00-Standard-Source.md 的说明性定位引文；仅规范化了空白和分页换行，完整正文、公式和表格请回看 [source 提取稿](./00-Standard-Source.md#L1881)。
   20 | 
   21 |     Algorithm 19 slh_sign_internal(𝑀, SK, 𝑎𝑑𝑑𝑟𝑛𝑑)
   22 |     Generates an SLH-DSA signature.
   23 |     Input: Message 𝑀, private key SK, optional additional randomness 𝑎𝑑𝑑𝑟𝑛𝑑.
   24 | 
   25 | SLH-DSA 用 **超树（hypertree）** 把海量一次性密钥对压缩进一棵根：
   26 | d 层 XMSS 子树，第 0 层叶子是 WOTS+ 公钥，上层叶子是下层子树的根；
   27 | FORS 一次性密钥对挂在最底层。签名 = FORS 签名 + 每层的 WOTS+ 签名与认证路径。
   28 | 
   29 | ## 数据格式
   30 | 
   31 | - 私钥（4n）：`SK.seed (n) ‖ SK.prf (n) ‖ PK.seed (n) ‖ PK.root (n)`
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [080] SM9 的密钥封装机制
- 集：`holdout4` | 期望：`docs/standards/gbt38635-SM9/01-SM9.md`
- 落到：`docs/standards/gbt38635-SM9/01-SM9.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L21）：

> 来源: GB/T 38635-2020 — 信息安全技术 SM9标识密码算法 第1部分  GBT+38635.1-2020.pdf  · 第2部分  GBT+38635.2-2020.pdf

句 2（L85）：

> 项目未覆盖第 2 部分第 7 章密钥交换、第 8 章密钥封装机制及第 9 章公钥加密；

**该页 L21 所在小节**：L17 ## 原文摘录

**该页 L21 附近原文**（判断首句角色用）：

```text
   15 | > 本页按 source 中的“SM9 — 标识密码算法（签名部分）”拆分；这是定位说明，不替代标准逐字引文。完整正文、公式和表格请回看 [source 提取稿](./00-Standard-Source.md) 与同目录 PDF。
   16 | 
   17 | ## 原文摘录
   18 | 
   19 | > 本页正文是按 source 的“SM9 — 标识密码算法（签名部分）”拆出的结构化说明；该定位是概览/组合页，未强行截取不唯一的行号。需要核对时请按 [source 提取稿](./00-Standard-Source.md) 的章节标题和同目录 PDF 查看原文。
   20 | 
   21 | 来源: GB/T 38635-2020 — 信息安全技术 SM9标识密码算法
   22 |       第1部分 [GBT+38635.1-2020.pdf](./GBT+38635.1-2020.pdf) · 第2部分 [GBT+38635.2-2020.pdf](./GBT+38635.2-2020.pdf)
   23 | 
   24 | > 本页按 GB/T 38635.1/.2-2020 的标准目录、曲线参数和签名流程重新整理为结构化教学参考。
   25 | > 参数与公式仍以块实现（`src/blocks/sm9/`）、官方向量和标准原文共同核验。
   26 | 
   27 | ## 公式或伪代码
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [081] DRBG 的 reseed 怎么执行
- 集：`holdout4` | 期望：`docs/standards/sp800-90a-drbg/01-DRBG.md`
- 落到：`docs/standards/sp800-90a-drbg/01-DRBG.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L58）：

> Generate 反复执行  V = HMAC(K, V)  产生请求字节数，生成后再次更新状态。

句 2（L64）：

> - 当前未对外提供  reseed 、 additional_input 、 prediction_resistance  或 Hash/CTR 两类 DRBG。

**该页 L58 所在小节**：L40 ### HMAC_DRBG 核心状态

**该页 L58 附近原文**（判断首句角色用）：

```text
   52 | K = HMAC(K, V || 00 || provided_data)
   53 | V = HMAC(K, V)
   54 | K = HMAC(K, V || 01 || provided_data)
   55 | V = HMAC(K, V)
   56 | ```
   57 | 
   58 | Generate 反复执行 `V = HMAC(K, V)` 产生请求字节数，生成后再次更新状态。Additional input、reseed、重播保护、请求上限、健康测试和预测抗性仍需按标准逐项处理。
   59 | 
   60 | ## MetaCrypto Online IDE 覆盖边界
   61 | 
   62 | - `drbg_generate(entropy, nonce, perso, bits)`：一次性 HMAC-SHA-256 生成路径。
   63 | - Demo：`demos/procedures/DRBG.json`；现有登记用例为少量固定回归，并非完整 NIST CAVP HMAC-DRBG 向量集。
   64 | - 当前未对外提供 `reseed`、`additional_input`、`prediction_resistance` 或 Hash/CTR 两类 DRBG。
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [082] XTS 的数据单元怎么处理
- 集：`holdout4` | 期望：`docs/standards/sp800-38e-xts/03-Data-Unit.md`
- 落到：`docs/standards/sp800-38e-xts/03-Data-Unit.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L35）：

> XTS 不提供认证，数据单元号/扇区号和密钥轮换由调用方管理。

句 2（L39）：

> 末尾部分块由 ciphertext stealing 处理，因此非 16 字节倍数（17/31/47 字节）是受支持输入而非拒绝输入。

**该页 L35 所在小节**：L27 ### 整块路径

**该页 L35 附近原文**（判断首句角色用）：

```text
   29 | 密钥为 `K1||K2`，每个数据块计算：
   30 | 
   31 | ```text
   32 | Ci = AES_K1(Pi xor Ti) xor Ti
   33 | ```
   34 | 
   35 | XTS 不提供认证，数据单元号/扇区号和密钥轮换由调用方管理。
   36 | 
   37 | ### 项目状态
   38 | 
   39 | `xts_encrypt` 要求数据单元 16 字节至 16 MiB，并拒绝两半相同的 `K1‖K2`；末尾部分块由
   40 | ciphertext stealing 处理，因此非 16 字节倍数（17/31/47 字节）是受支持输入而非拒绝输入。
   41 | 缺项是解密方向、tweak/数据单元号的管理与存储协议约束，以及其它数据单元长度的覆盖。
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [083] PBKDF2 的 PRF 怎么用
- 集：`holdout4` | 期望：`docs/standards/sp800-132-pbkdf2/02-PRF-and-Block.md`
- 落到：`docs/standards/sp800-132-pbkdf2/02-PRF-and-Block.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L21）：

> PBKDF2 的构造也与 RFC 8018 的 PBKDF2 定义对照核验。

句 2（L32）：

> U1 = PRF(P, S    INT32_BE(i)) Uj = PRF(P, U(j−1)) Ti = U1 xor U2 xor ... xor Uc

**该页 L21 所在小节**：L17 ## 原文摘录

**该页 L21 附近原文**（判断首句角色用）：

```text
   15 | > 本页按 source 中的“PBKDF2 — PRF 与派生块原语”拆分；这是定位说明，不替代标准逐字引文。完整正文、公式和表格请回看 [source 提取稿](./00-Standard-Source.md) 与同目录 PDF。
   16 | 
   17 | ## 原文摘录
   18 | 
   19 | > 本页正文是按 source 的“PBKDF2 — PRF 与派生块原语”拆出的结构化说明；该定位是概览/组合页，未强行截取不唯一的行号。需要核对时请按 [source 提取稿](./00-Standard-Source.md) 的章节标题和同目录 PDF 查看原文。
   20 | 
   21 | 原件：[NIST SP 800-132 PDF](./NIST.SP.800-132.pdf)。PBKDF2 的构造也与 RFC 8018 的 PBKDF2 定义对照核验。
   22 | 
   23 | ## 公式或伪代码
   24 | 
   25 | > 以下是面向用户的结构化公式/伪代码摘要，不是标准原文的完整逐字摘录；完整规范单元请以本页“原文摘录”、source 提取稿和 PDF 为准。
   26 | 
   27 | ### 单个派生块
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [084] CCM 的 CBC-MAC 怎么算
- 集：`holdout4` | 期望：`docs/standards/sp800-38c-ccm/03-CBC-MAC.md`
- 落到：`docs/standards/sp800-38c-ccm/03-CBC-MAC.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L25）：

> CCM 的 CBC-MAC 输入编码不能替换成普通裸 CBC-MAC。

句 2（L47）：

> 标签掩码  T = MSB_t(X_last ⊕ S0)  不再是闭包独占： S0  可由  ccm_counter_block  →  data_int_list_to_bytes  →  mode_ecb_encrypt  算出，异或用  data_bytes_xor ， MSB_t  用  pq_bytes_slice  取   0, t) （t 以 字节计）；

**该页 L25 所在小节**：L23 ## 标准定义

**该页 L25 附近原文**（判断首句角色用）：

```text
   19 | ## 原文摘录
   20 | 
   21 | > 本页正文是按 source 的“NIST SP 800-38C §6.3”拆出的结构化说明；该定位是概览/组合页，未强行截取不唯一的行号。需要核对时请按 [source 提取稿](./00-Standard-Source.md) 的章节标题和同目录 PDF 查看原文。
   22 | 
   23 | ## 标准定义
   24 | 
   25 | 将 `B0`、编码后的 AAD 和明文块按 CBC-MAC 链处理，得到认证值 `X`；再用 `S0` 掩码并截取前 `t`
   26 | 字节生成标签。CCM 的 CBC-MAC 输入编码不能替换成普通裸 CBC-MAC。
   27 | 
   28 | ## 公式或伪代码
   29 | 
   30 | ```text
   31 | X0 = 0^128
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [085] SHA-3 的 ρ 步怎么算
- 集：`holdout4` | 期望：`docs/standards/fips202-SHA3/02-Rho.md`

**答案层拒答**（`missing` = ["步","ρ"]）

----

## [086] ECDSA 的验签怎么算
- 集：`holdout4` | 期望：`docs/standards/fips186-5-ecdsa/04-Verify.md`
- 落到：`docs/standards/fips186-5-ecdsa/04-Verify.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L21）：

> 随后验证签名整数，再使用消息摘要、签名和公钥计算曲线点；

句 2（L42）：

> 当  R1  不是无穷远点且  R1.x mod n = r  时验签通过。

句 3（L50）：

> ecdsa_verify  输出 Boolean；

**该页 L21 所在小节**：L19 ## 标准定义

**该页 L21 附近原文**（判断首句角色用）：

```text
   15 | 
   16 | 
   17 | 原件：[FIPS 186-5 PDF](./NIST.FIPS.186-5.pdf)。
   18 | 
   19 | ## 标准定义
   20 | 
   21 | 开始验签前，必须确保域参数有效；公钥有效性也应按 [NIST SP 800-186 Appendix D.1](https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-186.pdf) 检查。随后验证签名整数，再使用消息摘要、签名和公钥计算曲线点；无穷远点必须拒绝，最后比较曲线点横坐标归约值与 `r`。
   22 | 
   23 | ## 公式或伪代码
   24 | 
   25 | ```text
   26 | Inputs: message M; integers (r,s); public key Q; domain parameters D.
   27 | Output: accept or reject.
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [087] SHA-3 的 π 步怎么算
- 集：`holdout5` | 期望：`docs/standards/fips202-SHA3/03-Pi.md`
- 落到：`docs/standards/fips202-SHA3/03-Pi.md` | 覆盖度 0.872 | ✅ 在期望集内

**首句**（L45）：

> Algorithm 3: π(A)

句 2（L84）：

> 输入、输出、取值域和错误返回以完整算法块中的  Input 、 Output  及其步骤为准；

**该页 L45 所在小节**：L41 ## 原文摘录

**该页 L45 附近原文**（判断首句角色用）：

```text
   39 | 
   40 | 由 Blockly 块 `keccak_f` 执行。
   41 | ## 原文摘录
   42 | > 以下为 source 中 Algorithm 3 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。
   43 | 
   44 | ```text
   45 | Algorithm 3: π(A)
   46 | 
   47 | Input:
   48 | state array A.
   49 | 
   50 | Output:
   51 | state array A′.
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [088] SHA-3 的 ι 步是什么
- 集：`holdout5` | 期望：`docs/standards/fips202-SHA3/06-Iota.md`
- 落到：`docs/standards/fips202-SHA3/06-Iota.md` | 覆盖度 0.823 | ✅ 在期望集内

**首句**（L17）：

> 章节  : §3.2.5   类别  : KECCAK-p 步映射 — 轮常数异或

句 2（L47）：

> Algorithm 6: ι(A, ir)

**该页 L17 所在小节**：L12 ## 原文定位与引用

**该页 L17 附近原文**（判断首句角色用）：

```text
   11 | 
   12 | ## 原文定位与引用
   13 | 
   14 | > 本页按 source 中的“§3.2.5”拆分；这是定位说明，不替代标准逐字引文。完整正文、公式和表格请回看 [source 提取稿](./00-Standard-Source.md#L967) 与同目录 PDF。
   15 | 
   16 | 
   17 | **章节**: §3.2.5
   18 | **类别**: KECCAK-p 步映射 — 轮常数异或
   19 | 
   20 | ### 规范
   21 | 
   22 | ```
   23 | Input:  state array A;  round index ir
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [089] ML-KEM 的 SampleNTT 怎么采样
- 集：`holdout5` | 期望：`docs/standards/fips203-ML-KEM/07-SampleNTT.md`
- 落到：`docs/standards/fips203-ML-KEM/README.md` | 覆盖度 0.799 | ❌ 不在期望集内

**首句**（L13）：

> ML-KEM NTT 生成代码按算法使用  i=1…127 ，不读取  i=0  表项，因此此说明未要求更改当前生成逻辑。

句 2（L86）：

> 本目录对应   FIPS 203 — 全算法索引  ，按标准条款拆分为 22 个结构化条目，覆盖 「§2.4 伪代码符号约定」、「§4.2.1 编码与压缩」、「§4.2.2 采样」、「§4.3 NTT 变换」 等。

**该页 L13 所在小节**：L9 ## NIST 潜在勘误跟踪

**该页 L13 附近原文**（判断首句角色用）：

```text
    7 |       https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.203.pdf
    8 | 
    9 | ## NIST 潜在勘误跟踪
   10 | 
   11 | NIST 发布页现有一条 2025-11-17 的计划说明，指出 FIPS 203 将在未来版本中更正已发现的问题。该页链接的[潜在更新表](./fips-203-potential-updates.xlsx)（本仓库于 2026-10-04 获取）列出两项：
   12 | 
   13 | - Appendix A：补充说明表中数值 `1` 对应 `i=0`，使表项与 `ζ^{BitRev₇(i)}` 的索引关系更明确。当前 source 已保留该 `1`；ML-KEM NTT 生成代码按算法使用 `i=1…127`，不读取 `i=0` 表项，因此此说明未要求更改当前生成逻辑。
   14 | - §5.3 Algorithm 15：把一条注释里的 `v` 改为 `w`，属于变量名勘误；K-PKE.Decrypt 当前没有对应的完整 Blockly 实现。
   15 | 
   16 | NIST 表格明确说明这些是**潜在更正**，不是正式变更，也不引入新技术要求。source 与算法拆分页继续忠实记录当前发布的 2024 正式版，不把潜在修订混入原文。发布前应再次核对 [NIST FIPS 203 发布页](https://csrc.nist.gov/pubs/fips/203/final)及其更新表。
   17 | 
   18 | ## 参数集
   19 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [090] AES 的 ShiftRows 怎么做
- 集：`holdout5` | 期望：`docs/standards/fips197-AES/02-ShiftRows.md`
- 落到：`docs/standards/fips197-AES/02-ShiftRows.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L29）：

> ShiftRows 对状态的第  r  行循环左移  r  个字节。

句 2（L57）：

> 使用 FIPS 197 Appendix B/C 的 AES-128 中间状态向量核验，并检查四行循环置换可逆。

**该页 L29 所在小节**：L27 ## 标准定义

**该页 L29 附近原文**（判断首句角色用）：

```text
   23 |     5.1.2 S HIFT R OWS()
   24 |     S HIFT ROWS() is a transformation of the state in which the bytes in the last three rows of the state
   25 |     are cyclically shifted. The number of positions by which the bytes are shifted depends on the row
   26 | 
   27 | ## 标准定义
   28 | 
   29 | ShiftRows 对状态的第 `r` 行循环左移 `r` 个字节。第 0 行保持不变，行内不发生字节丢失或复制。
   30 | 逆变换按相同距离循环右移。
   31 | 
   32 | ## 公式或伪代码
   33 | 
   34 | ```text
   35 | ShiftRows(state):
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [091] CCM 的 CTR 部分怎么生成密钥流
- 集：`holdout5` | 期望：`docs/standards/sp800-38c-ccm/04-CTR.md`
- 落到：`docs/standards/sp800-38c-ccm/04-CTR.md` | 覆盖度 0.726 | ✅ 在期望集内

**首句**（L29）：

> 用计数器块生成  S1,S2,... ，并计算：

句 2（L40）：

> ccm_ctr  只做密钥流异或，输出密文段  C ，不含认证标签。

**该页 L29 所在小节**：L27 ### 计算

**该页 L29 附近原文**（判断首句角色用）：

```text
   23 | ## 公式或伪代码
   24 | 
   25 | > 以下是面向用户的结构化公式/伪代码摘要，不是标准原文的完整逐字摘录；完整规范单元请以本页“原文摘录”、source 提取稿和 PDF 为准。
   26 | 
   27 | ### 计算
   28 | 
   29 | 用计数器块生成 `S1,S2,...`，并计算：
   30 | 
   31 | ```text
   32 | Ci = Pi xor Si
   33 | T  = MSB_t(X xor S0)
   34 | ```
   35 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [092] SHA-2 的摘要输出怎么截断
- 集：`holdout5` | 期望：`docs/standards/fips180-4-SHA2/05-Digest.md`
- 落到：`docs/standards/fips180-4-SHA2/05-Digest.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L63）：

> hash_sha512_hash  的 SIZE 下拉提供 SHA-224/256/384/512 四档（§5.3.4–§5.3.6 的 IV 与 §6.5–§6.7 的截断）。

句 2（L65）：

> 画布上的输出变换拆成两块： hash_state_to_bytes （状态字按大端串成摘要字节，字宽 32/64 bit 可选、字数由输入列表决定） 与  hash_truncate （取左起 t bit，t = 224/256/384/512）。

**该页 L63 所在小节**：L61 ## 项目映射

**该页 L63 附近原文**（判断首句角色用）：

```text
   57 | | SHA-256 | 32 字节 |
   58 | | SHA-384 | 48 字节 |
   59 | | SHA-512 | 64 字节 |
   60 | 
   61 | ## 项目映射
   62 | 
   63 | `hash_sha224_hash` 提供 SHA-224 IV 和 28-byte 输出；`hash_sha512_hash` 的 SIZE 下拉提供
   64 | SHA-224/256/384/512 四档（§5.3.4–§5.3.6 的 IV 与 §6.5–§6.7 的截断）。
   65 | 画布上的输出变换拆成两块：`hash_state_to_bytes`（状态字按大端串成摘要字节，字宽 32/64 bit 可选、字数由输入列表决定）
   66 | 与 `hash_truncate`（取左起 t bit，t = 224/256/384/512）。消息扩展和压缩分别见 [03-MessageExpansion.md](./03-MessageExpansion.md) 与
   67 | [04-Compression.md](./04-Compression.md)。
   68 | 
   69 | ## 核验与缺项
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [093] GM/T 0091 的口令派生流程
- 集：`holdout5` | 期望：`docs/standards/gmt0091-kdf/01-kdf.md`

**答案层拒答**（`missing` = ["流","流程","程"]）

----

## [094] GB/T 32915 的适用范围是什么
- 集：`holdout5` | 期望：`docs/standards/gbt32915-randomness/README.md`
- 落到：`docs/standards/gbt32915-randomness/README.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L16）：

> metacrypt_server  当前已有参考 GM/T 0005 的后端测评流程，但尚未完成 GB/T 32915 的逐条适用性和符合性核查。

句 2（L34）：

> 以上是当前实现与回归范围，不代表已通过认证或完成完整标准测试；

**该页 L16 所在小节**：L12 ## 适用范围与项目边界

**该页 L16 附近原文**（判断首句角色用）：

```text
   10 | - [国家标准信息公共服务平台的版本替代关系](https://std.samr.gov.cn/gb/search/gbDetailed?id=oOfJ0FpRS8Q%3D&mode=p)
   11 | 
   12 | ## 适用范围与项目边界
   13 | 
   14 | 本标准规定二元序列的统计随机性检测方法。它检测的是给定输出序列，不是熵源的最小熵评估、健康状态认证或密码模块认证；统计检测通过不能单独证明熵源质量。
   15 | 
   16 | GB/T 32915 与密码行业标准 GM/T 0005《随机性检测规范》是不同标准，不应因检测对象相近而视为等同。`metacrypt_server` 当前已有参考 GM/T 0005 的后端测评流程，但尚未完成 GB/T 32915 的逐条适用性和符合性核查。
   17 | 
   18 | ## 文档与待办状态
   19 | 
   20 | 本目录目前是标准状态入口，未收录标准全文或完成函数、检测步骤、公式、参数表的结构化拆分。官方页面提供在线预览和下载入口；本次检查发现下载流程要求输入验证码，因此尚未取得并纳入原件，未使用非官方镜像替代。待办见 `metacrypt_server/docs/ASSESSMENT-ROADMAP.md` 第 5 节；原件和逐条映射完成前，不宣称符合 GB/T 32915，也不将序列统计结论表述为熵源质量保证。
   21 | 
   22 | <!-- standard-body:start -->
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [095] AES 的密钥扩展里 RotWord 怎么用
- 集：`holdout5` | 期望：`docs/standards/fips197-AES/04-KeyExpansion.md`
- 落到：`docs/standards/fips197-AES/01-AES.md` | 覆盖度 1.000 | ❌ 不在期望集内

**首句**（L97）：

> 轮密钥由四个扩展字组成，并按列与状态异或：

句 2（L109）：

> temp = w[i-1] if i mod Nk == 0: temp = SUBWORD(ROTWORD(temp)) xor Rcon[i/Nk] elif Nk   6 and i mod Nk == 4: temp = SUBWORD(temp) w[i] = w[i-Nk] xor temp

句 3（L118）：

> AES-256 额外使用  i mod Nk == 4  的  SUBWORD  分支。

**该页 L97 所在小节**：L95 ### 2.4 AddRoundKey

**该页 L97 附近原文**（判断首句角色用）：

```text
   91 | 逆变换使用矩阵行 `[0e 0b 0d 09]`、`[09 0e 0b 0d]`、
   92 | `[0d 09 0e 0b]`、`[0b 0d 09 0e]`。详见
   93 | [03-MixColumns-AddRoundKey.md](./03-MixColumns-AddRoundKey.md)。
   94 | 
   95 | ### 2.4 AddRoundKey
   96 | 
   97 | 轮密钥由四个扩展字组成，并按列与状态异或：
   98 | 
   99 | ```text
  100 | [s'0,c,s'1,c,s'2,c,s'3,c] = [s0,c,s1,c,s2,c,s3,c]
  101 |                              xor w[4*round+c]
  102 | ```
  103 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [096] GCM 的 GCTR 怎么迭代
- 集：`holdout5` | 期望：`docs/standards/sp800-38d-gcm/07-GCTR.md`
- 落到：`docs/standards/sp800-38d-gcm/07-GCTR.md` | 覆盖度 0.644 | ✅ 在期望集内

**首句**（L91）：

> - 结构核验：GCM-AE/AD、GHASH、GCTR 与块乘法是不同层次，不能由一个高层 demo 代替全部条目。

**该页 L91 所在小节**：L88 ## 核验与缺项

**该页 L91 附近原文**（判断首句角色用）：

```text
   85 | 
   86 | `gcm_encrypt` 内部使用计数器加密路径；没有独立 GCTR 块。
   87 | 
   88 | ## 核验与缺项
   89 | 
   90 | - 原文覆盖：Algorithm 3 已独立定位到 source 第 849 行。
   91 | - 结构核验：GCM-AE/AD、GHASH、GCTR 与块乘法是不同层次，不能由一个高层 demo 代替全部条目。
   92 | - 向量核验：需覆盖空/部分块、96-bit 与非 96-bit IV、标签篡改和失败路径；现有 demo 只证明明确列出的加密结果。
   93 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [097] ML-DSA 的 UseHint 怎么用
- 集：`holdout5` | 期望：`docs/standards/fips204-ML-DSA/40-UseHint.md`
- 落到：`docs/standards/fips204-ML-DSA/40-UseHint.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L21）：

> Algorithm 40 UseHint(ℎ, 𝑟) Returns the high bits of 𝑟 adjusted according to hint ℎ.

**该页 L21 所在小节**：L17 ## 原文摘录

**该页 L21 附近原文**（判断首句角色用）：

```text
   15 | > 本页按 source 中的“§7.4”拆分；这是定位说明，不替代标准逐字引文。完整正文、公式和表格请回看 [source 提取稿](./00-Standard-Source.md#L2299) 与同目录 PDF。
   16 | 
   17 | ## 原文摘录
   18 | > 以下为 source 中 Algorithm 40 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。
   19 | 
   20 | ```text
   21 | Algorithm 40 UseHint(ℎ, 𝑟)
   22 | Returns the high bits of 𝑟 adjusted according to hint ℎ.
   23 | Input: Boolean ℎ, 𝑟 ∈ ℤ𝑞 .
   24 | Output: 𝑟1 ∈ ℤ with 0 ≤ 𝑟1 ≤ 𝑞−1
   25 |                              2𝛾 . 2
   26 | 
   27 |  1: 𝑚 ← (𝑞 − 1)/(2𝛾2 )
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [098] CCM 的 AAD 长度怎么编码
- 集：`holdout5` | 期望：`docs/standards/sp800-38c-ccm/02-Formatting.md`
- 落到：`docs/standards/sp800-38c-ccm/02-Formatting.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L60）：

> 编码不再是  ccm_encrypt  的独占内部步骤： ccm_b0  输出首块、 ccm_aad_len_prefix  输出 AAD 长度前缀、 ccm_counter_block  输出计数器块  A_i ， ccm_encrypt  消费同一组积木。

**该页 L60 所在小节**：L58 ## 项目映射

**该页 L60 附近原文**（判断首句角色用）：

```text
   54 | | nonce | 7–13 字节 |
   55 | | 标签 | 标准允许的偶数长度；项目 demo 覆盖 4/6/8 字节 |
   56 | | 输出 | `C ‖ T` |
   57 | 
   58 | ## 项目映射
   59 | 
   60 | 编码不再是 `ccm_encrypt` 的独占内部步骤：`ccm_b0` 输出首块、`ccm_aad_len_prefix` 输出 AAD
   61 | 长度前缀、`ccm_counter_block` 输出计数器块 `A_i`，`ccm_encrypt` 消费同一组积木。CBC-MAC 和 CTR
   62 | 的独立语义分别见 [03-CBC-MAC.md](./03-CBC-MAC.md) 和 [04-CTR.md](./04-CTR.md)。
   63 | 
   64 | ## 核验与缺项
   65 | 
   66 | 核验不同 nonce/tag 长度、空/非空 AAD、长度字段边界和 SP 800-38C 附录 C 向量。非法 nonce、
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [099] SHA-3 的 χ 步怎么做
- 集：`holdout6` | 期望：`docs/standards/fips202-SHA3/04-Chi.md`
- 落到：`docs/standards/fips202-SHA3/04-Chi.md` | 覆盖度 0.822 | ✅ 在期望集内

**首句**（L44）：

> Algorithm 4: χ(A)

句 2（L83）：

> 输入、输出、取值域和错误返回以完整算法块中的  Input 、 Output  及其步骤为准；

**该页 L44 所在小节**：L40 ## 原文摘录

**该页 L44 附近原文**（判断首句角色用）：

```text
   38 | 
   39 | 由 Blockly 块 `keccak_f` 按 lane 位宽掩码执行。
   40 | ## 原文摘录
   41 | > 以下为 source 中 Algorithm 4 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。
   42 | 
   43 | ```text
   44 | Algorithm 4: χ(A)
   45 | 
   46 | Input:
   47 | state array A.
   48 | 
   49 | Output:
   50 | state array A′.
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [100] GCM 的 inc32 怎么递增计数器
- 集：`holdout6` | 期望：`docs/standards/sp800-38d-gcm/10-inc32.md`
- 落到：`docs/standards/sp800-38d-gcm/10-inc32.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L16）：

> GCM 的计数器使用  inc32 ，即  s=32 。

句 2（L44）：

> gcm_encrypt  内部使用计数器递增；

**该页 L16 所在小节**：L13 ## 标准定义

**该页 L16 附近原文**（判断首句角色用）：

```text
   10 | | 原文位置 | `00-Standard-Source.md` 第 745 行起；PDF 物理页以 PDF 核对 |
   11 | | 项目状态 | 由 GCM 内部调用；无独立 Blockly 块 |
   12 | 
   13 | ## 标准定义
   14 | 
   15 | `inc_s(X)` 保留 `X` 的左侧 `len(X)-s` 位，只对最右侧 `s` 位作为整数加一并按 `2^s` 取模。
   16 | GCM 的计数器使用 `inc32`，即 `s=32`。
   17 | 
   18 | ## 原文定位与引用
   19 | 
   20 | 本页从 [§6.2 原文](./00-Standard-Source.md#L745) 拆出；完整 bit-string 运算定义回到 source 与 PDF 核验。
   21 | 
   22 | ## 原文摘录
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [101] ML-DSA 的 w1Encode 怎么编码
- 集：`holdout6` | 期望：`docs/standards/fips204-ML-DSA/28-w1Encode.md`
- 落到：`docs/standards/fips204-ML-DSA/28-w1Encode.md` | 覆盖度 0.631 | ✅ 在期望集内

**首句**（L18）：

> 仅移除了 PDF 分页标记和页眉页码。

句 2（L21）：

> Algorithm 28 w1Encode(𝐰1 ) Encodes a polynomial vector 𝐰1 into a byte string.

**该页 L18 所在小节**：L17 ## 原文摘录

**该页 L18 附近原文**（判断首句角色用）：

```text
   12 | 
   13 | ## 原文定位与引用
   14 | 
   15 | > 本页按 source 中的“§7.2”拆分；这是定位说明，不替代标准逐字引文。完整正文、公式和表格请回看 [source 提取稿](./00-Standard-Source.md#L2005) 与同目录 PDF。
   16 | 
   17 | ## 原文摘录
   18 | > 以下为 source 中 Algorithm 28 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。
   19 | 
   20 | ```text
   21 | Algorithm 28 w1Encode(𝐰1 )
   22 | Encodes a polynomial vector 𝐰1 into a byte string.
   23 | Input: 𝐰1 ∈ 𝑅𝑘 whose polynomial coordinates have coefficients in [0, (𝑞 − 1)/(2𝛾2 ) − 1].
   24 | Output: A byte string representation 𝐰̃ 1 ∈ 𝔹32𝑘⋅bitlen ((𝑞−1)/(2𝛾2 )−1) .
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [102] ML-DSA 的 SampleInBall 怎么采样
- 集：`holdout6` | 期望：`docs/standards/fips204-ML-DSA/29-SampleInBall.md`
- 落到：`docs/standards/fips204-ML-DSA/guides/ML-DSA-Sign-搭建指南.md` | 覆盖度 1.000 | ❌ 不在期望集内

**首句**（L75）：

> 见步骤 8c 的完整拼装与  demos/procedures/ML-DSA-NTT.json  性质向量。

句 2（L213）：

> SampleInBall(c̃) ：SHAKE256(c̃) 采样，恰 τ=39 个非零系数（±1，符号由输出字节决定）， 其余为 0。

**该页 L75 所在小节**：L52 ## 原语块角色表

**该页 L75 附近原文**（判断首句角色用）：

```text
   69 | | PolyAdd | `pq_poly_add` | A, B → IntList | `MODULUS`: 3329 / **8380417** | 算法 44 | 向量/多项式加法 |
   70 | | SampleNTT | `pq_sample_ntt` | SEED → IntList | `MODULUS`: 3329 / **8380417** | 算法 30 | 矩阵 A 的 NTT 域采样（q=8380417：SHAKE128 3 字节 → 23-bit < q） |
   71 | 
   72 | > ⚠ **块事实**：签名原语（前 5 块）内部固定 ML-DSA-44 参数（d=13、γ₂=95232、τ=39），
   73 | > q=8380417 已内嵌。NTT 域环运算块（`pq_ntt`/`pq_intt`/`pq_ntt_mul`/`pq_poly_add`/`pq_sample_ntt`）
   74 | > 均已支持 **q=8380417（ML-DSA）**——NTT 分支按 FIPS 204 Alg 41/42（ζ=1753、BitRev8、INTT 乘 256⁻¹），
   75 | > 见步骤 8c 的完整拼装与 `demos/procedures/ML-DSA-NTT.json` 性质向量。
   76 | 
   77 | ---
   78 | 
   79 | ## 前置：理解两个 demo
   80 | 
   81 | 本指南的两条搭建线对应两个已入库 demo（`demos/procedures/`）：
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [103] ML-KEM 的 K-PKE.Encrypt 有哪些输入
- 集：`holdout6` | 期望：`docs/standards/fips203-ML-KEM/14-K-PKE-Encrypt.md`
- 落到：`docs/standards/fips203-ML-KEM/14-K-PKE-Encrypt.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L21）：

> Algorithm 14 K-PKE.Encrypt(ekPKE , 𝑚, 𝑟) Uses the encryption key to encrypt a plaintext message using the randomness 𝑟.

句 2（L142）：

> 输入、输出、取值域和错误返回以完整算法块中的  Input 、 Output  及其步骤为准；

**该页 L21 所在小节**：L17 ## 原文摘录

**该页 L21 附近原文**（判断首句角色用）：

```text
   15 | > 本页按 source 中的“§5.2 K-PKE”拆分；这是定位说明，不替代标准逐字引文。完整正文、公式和表格请回看 [source 提取稿](./00-Standard-Source.md#L1727) 与同目录 PDF。
   16 | 
   17 | ## 原文摘录
   18 | > 以下为 source 中 Algorithm 14 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。
   19 | 
   20 | ```text
   21 | Algorithm 14 K-PKE.Encrypt(ekPKE , 𝑚, 𝑟)
   22 | Uses the encryption key to encrypt a plaintext message using the randomness 𝑟.
   23 | Input: encryption key ekPKE ∈ 𝔹384𝑘+32 .
   24 | Input: message 𝑚 ∈ 𝔹32 .
   25 | Input: randomness 𝑟 ∈ 𝔹32 .
   26 | Output: ciphertext 𝑐 ∈ 𝔹32(𝑑𝑢 𝑘+𝑑𝑣 ) .
   27 |   1: 𝑁 ← 0
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [104] SHA-3 的 pad10*1 怎么填充
- 集：`holdout6` | 期望：`docs/standards/fips202-SHA3/09-pad10star1.md`
- 落到：`docs/standards/fips202-SHA3/09-pad10star1.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L32）：

> pad10 1 确保输出长度对齐 rate x。

句 2（L100）：

> sha256-padding-contract.test.ts   从真实 Blockly 块生成并执行双语言代码，核对 SHA-3 文本/Hex 填充、严格文本与 Hex 输入、非法字节，以及五种受支持 rate（SHA3-224/256/384/512、SHAKE128）在  rate−1 、 rate 、 rate+1  输入长度和  0x06 / 0x1F  suffix 下的边界行为。

**该页 L32 所在小节**：L30 ### 备注

**该页 L32 附近原文**（判断首句角色用）：

```text
   26 | 1: Let j = (−m − 2) mod x
   27 | 2: Return P = 1 ‖ 0^j ‖ 1
   28 | ```
   29 | 
   30 | ### 备注
   31 | 
   32 | pad10*1 确保输出长度对齐 rate x。
   33 | 上标 `*` 表示 `0^j` 长度可变 (j≥0)。
   34 | 
   35 | 通俗理解: 消息后追加 `1`, 再追加 `0` 直到对齐前一组, 最后追加 `1`。
   36 | 
   37 | 块实现 (标准, 对照 FIPS 202 Table 6)——伪代码按项目实现展开：
   38 | 
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [105] ML-DSA 的 BitPack 怎么打包
- 集：`holdout6` | 期望：`docs/standards/fips204-ML-DSA/17-BitPack.md`

**答案层拒答**（`missing` = ["打","打包","包"]）

----

## [106] McEliece 的 Patterson 译码怎么纠错
- 集：`holdout6` | 期望：`docs/standards/mceliece-goppa/02-Patterson.md`
- 落到：`docs/standards/mceliece-goppa/02-Patterson.md` | 覆盖度 1.000 | ✅ 在期望集内

**首句**（L21）：

> Patterson 算法对二元 Goppa 码做  代数译码  ：由 syndrome 直接解出错误定位 多项式 σ(z)，无需查表——这是 McEliece 码基密码能实际纠错的核心。

**该页 L21 所在小节**：L17 ## 来源要点（转述，非逐字引用）

**该页 L21 附近原文**（判断首句角色用）：

```text
   15 | > 本页是 Patterson 译码的教学推导和实现说明，不是标准全文转录。原始来源与访问限制见[来源索引](./00-Research-Source.md#L17)。
   16 | 
   17 | ## 来源要点（转述，非逐字引用）
   18 | 
   19 | > 参考原文入口：Patterson 1975《The algebraic decoding of Goppa codes》；书目信息和可访问来源见 [00-Research-Source.md](./00-Research-Source.md#L17)。
   20 | 
   21 | Patterson 算法对二元 Goppa 码做**代数译码**：由 syndrome 直接解出错误定位
   22 | 多项式 σ(z)，无需查表——这是 McEliece 码基密码能实际纠错的核心。
   23 | 
   24 | ## 公式或伪代码
   25 | 
   26 | > 本页没有可直接核对的单一标准原件；下面内容是项目教学推导和实现笔记，不是完整标准原文，不能把它当作标准公式或伪代码摘录。
   27 | > 完整书目信息与待核对原始文献见 [README.md](./README.md)。
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [107] 数论块里的模逆怎么用
- 集：`holdout6` | 期望：`docs/blocks/numtheory.md`
- 落到：`docs/standards/fips203-ML-KEM/10-INTT.md` | 覆盖度 0.802 | ❌ 不在期望集内

**首句**（L76）：

> 输入、输出、取值域和错误返回以完整算法块中的  Input 、 Output  及其步骤为准；

句 2（L84）：

> 标准向量、实现语义、边界负例和认证结论仍须按本目录记录分别核验。

**该页 L76 所在小节**：L74 ## 输入与输出

**该页 L76 附近原文**（判断首句角色用）：

```text
   70 | 14: 𝑓 ← 𝑓 ⋅ 3303 mod 𝑞                              ▷ multiply every entry by 3303 ≡ 128−1 mod 𝑞
   71 | 15: return 𝑓
   72 | ```
   73 | 
   74 | ## 输入与输出
   75 | 
   76 | 输入、输出、取值域和错误返回以完整算法块中的 `Input`、`Output` 及其步骤为准；标准未列出的字段不由项目自行补写。
   77 | 
   78 | ## 项目映射
   79 | 
   80 | 本页是标准结构化参考条目；项目是否有同名 Blockly 块、源码入口或 demo，按本目录 README 和覆盖矩阵核对。本页不把文档条目等同于已实现。
   81 | 
   82 | ## 核验与缺项
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```

----

## [108] AES 单轮变换的演示怎么走
- 集：`holdout6` | 期望：`docs/demos/aes.md`
- 落到：`docs/demos/aes.md` | 覆盖度 0.929 | ✅ 在期望集内

**首句**（L6）：

> 单轮加密与函数封装两个示例，对应  Demo 指南 。

句 2（L15）：

> 按 FIPS 197 §5.1 的顺序执行一次 AES 单轮变换。

**该页 L6 所在小节**：L1 # AES 演示

**该页 L6 附近原文**（判断首句角色用）：

```text
    1 | # AES 演示
    2 | 
    3 | 
    4 | > [← 返回索引](../guides/DEMO.md) · [demo 文件清单](../../demos/README.md)
    5 | >
    6 | > 单轮加密与函数封装两个示例，对应 [Demo 指南](../guides/DEMO.md)。
    7 | 
    8 | ---
    9 | 
   10 | > 逐步块链以[分步拼装指南](../build/INDEX.md)为准；本页讲场景、输入输出与边界。
   11 | 
   12 | ## 场景 2：AES 单轮变换（10 分钟）
```

裁定（填 `answered` / `partial` / `off-topic` / `meta` 之一，可加一句理由）：

```text
首句: 
```
