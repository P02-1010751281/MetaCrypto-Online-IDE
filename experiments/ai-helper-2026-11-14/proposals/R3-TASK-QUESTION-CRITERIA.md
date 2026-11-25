# R3 裁决：任务式问法该按什么判（2026-11-25）

> 本提案只做一件事：把「任务式问法没有判据」这个缺口折成一张可裁决的清单，并给推荐。
> **它不改评测集、不改索引、不改判据代码**——三者在下面被拆成独立选项，等 owner 裁定。

## 0. 一句话结论

R3 的障碍有三层，**后两层都是 2026-11-25 独立复核才发现的，且逐层改掉了本文的推荐**：

- **第一层（索引缺口）**：块索引里没有过程模板。实测问「ML-KEM 密钥封装用哪个块」，
  前 5 名全是 `pq_compress`/`pq_decompress`/`pq_intt`/`pq_ntt`/`pq_ntt_mul`，
  而 `proc_mlkem_encaps` **不在索引里**。先换判据只会把「量不到」升级成「量错了」。
- **第二层（模板本身名实不符，见 §2.1 / §2.1.1）**：29 个模板里 5 个空循环、20 个只是
  **单块包装**（内容就是索引里已有的那个原子块）、**只有 1 个是完整算法**
  （`proc_mlkem_encaps`）。另有两个名实不符（`proc_sha256_hash` 名为 SHA-256 但链
  `pad → ...` 只有填充、不算压缩）。**所以补模板进索引的净收益接近零**，
  20 个单块包装补进去只制造重复命中，2 个名实不符的会变成高分错答案。
- **第三层（分词缺陷，见 §3.5，已修复）**：中文紧贴拉丁词时拉丁词元被整段吞掉。
  `ECB用哪个块` 原为**无命中**，`ECB 用哪个块` 第 1；`GCM认证加密用哪个块` 里
  `gcm_encrypt` 原在第 3，加空格回到第 1。**现已按语种边界切分修好（RESULTS §175）**，
  连写与带空格版本读数一致。保留本层是为了记住当时为何把分词排在索引之前——
  词元在打分前就丢了，补索引对这类问法毫无帮助。

**推荐因此改为：优先级是「判据 > 索引」（分词一顶已闭合）。**
C（补索引）的收益远低于初稿判断；真要补，该补的是 `demos/procedures/` 下
**经过向量回归的演示工作区**（54 个文件、`demos/tests.json` 有登记用例），
而不是模板。A（双判据）仍要做，但必须同时收「有空格/无空格」两种写法。
B 不单独做。

> **勘误（2026-11-25 晚）：本节第三层已修，读数见 RESULTS §175。**
> 确切的缺陷在 `buildTerms` 的 chunk 切分：按 `\p{L}` 切，中英不分成词，于是 `ECB用哪个块`
> 整串一个 chunk。改法是把语种连续串补成词项（**只做加法**，保住 `s盒` 一类混合词项，
> 否则「S 盒」会被静默弄坏）。修后 `ECB用哪个块` 与带空格版本完全一致，
> `GCM认证加密用哪个块` 的 `gcm_encrypt` 回到第 1（28.95）。
> 五套块集在同一索引下 A/B **零变化**：主集 1.0000、hard 0.9667、holdout2 0.9333、
> holdout3 0.9000、holdout4 0.8000。因此下文「分词待立项」按**已完成**处理，
> 推荐优先级变为「判据 > 索引」（分词一项已闭合）。
> 另：登记的 `track-blocksearch-*.json` 本是 11-19 旧索引读数（`index.blockTypes`=225，
> 当前索引 257），「hard 30/30」与「holdout3 0.70」已不成立。**这五份 track 已于 2026-11-25
> 按 owner 决定重出**，现在与当前索引一致：主集 30/30、hard 29/30、holdout2 14/15、
> holdout3 9/10（`pass=true`）、holdout4 8/10。下文 §1 与 §2.1.1 的旧数字已改为本节口径。

## 1. 冲突的确切形态

两套判据各自成立，但单位不同、集也不同：

| | 文档检索 | 块检索 |
|---|---|---|
| 集 | `docsearch-eval.json` + 6 套留出，共 118 题（108 正例 + 10 负例） | `blocksearch-queries.json`，30 题 |
| `expect` 语义 | **路径前缀**（`docs/standards/fips197-AES/`） | **blockType**（`aes_add_round_key`） |
| 命中判据 | `path.startsWith(prefix)`；`top1` = 排第一，`recall@5` = 进前五 | `topTypes.includes(type)`；命中 = 期望集里任一进前五 |
| 现状读数 | top1 = 29/30（调参集）、六套留出 12/8/8/8/9/7 | 主集 **30/30**；hard 29/30（0.9667）；holdout2 14/15（0.9333）；holdout3 9/10（0.9000）；holdout4 8/10（0.8000）——均为 2026-11-25 重出、索引 257 块 |
| 位置 | `scripts/ai-helper-docsearch-eval.ts:73,91` | `scripts/ai-helper-blocksearch.ts:325` |

`expect` 字段名相同、类型相同（`string[]`）、语义完全不同，这是 R3 的冲突源：
一道「我想给文件算个校验和，用哪个块」放进文档集，`expect` 没法写——正确答案是块不是页。

## 2. 实测：任务式问法在两边的真实表现

探针 `scripts/ai-helper-r3-probe.ts`（入库，只读，跑在现役 `src/services/ai-helper/block-index.json` 上）：

> **⚠ 本节两处「正确答案」判断已于 2026-11-25 独立复核后推翻，见 §2.1。**
> 下面保留原始输出，但**不要引用其中的「正确答案是 proc_*」这句话**——它不成立。

```text
### ML-KEM 密钥封装用哪个块
  1 40.30 pq_compress     ← 与提问无关；proc_mlkem_encaps 不在索引（该模板确有真实计算）
  2 40.30 pq_decompress
  3 40.30 pq_intt
  4 40.30 pq_ntt
  5 40.30 pq_ntt_mul

### SM4 密钥扩展用哪个块
  1 26.99 hkdf_expand     ← 与提问无关；但 proc_sm4_key_schedule 也不是正确答案（见 §2.1）
  2 21.24 hkdf_extract
  3 19.30 sm4_linear_transform
  4 19.30 sm4_round_func
  5 19.30 sm4_sbox

### 我想给文件算个校验和，用哪个块
  1 5.40 ecdsa_verify     ← 全错，且清一色 verify 块
  2 5.40 eddsa_verify        命中证据全一致：label.zh:verify / blockType:verify
  3 5.40 mldsa_verify        即「校验和」里的「校验」命中了「验签」，而正确答案应是某个 hash 块
  4 5.40 rsa_verify
  5 4.96 fors_verify

### GCM 认证加密用哪个块
  1 28.95 gcm_encrypt     ← 对
### 怎么把一段十六进制字符串变成字节数组
  1 43.25 hex_to_bytes    ← 对
### CBC 模式加密用哪个块
  1 28.95 mode_cbc_encrypt ← 对（但正确答案本应是 proc_mode_cbc）
```

**结论分两层**：

1. **词面能对上的（GCM 加密、十六进制转字节、CBC 加密）已经查到了**，说明打分内核不是坏的；
2. **对不上的全落在两类**：(a) 正确答案是**过程模板**而模板不在索引；(b) 任务式词汇（"校验和"）
   与块标签（`hash_sha256_hash`）词面不通。

## 2.1 独立复核推翻的前提：`proc_*` 不全是「拼好的整算法模板」

本提案初稿把 26 个 `proc_*` 统称为「拼好的整算法模板」，并据此推荐「先补索引，
让正确答案第一次进入候选集」。**这个前提是错的。** 由独立顾问席（seat-kimi）首先指出，
我逐条回源码复核后确认，且范围比它说的更广。

证据：`src/blocks/procedure/blocks/template-prefill.ts` 的自带注释，逐字如下——

| 模板 | 源码注释原话 | 真实内容 |
|---|---|---|
| `proc_sm4_key_schedule` | 「SM4 密钥扩展起始模板：32 次空循环，**不计算轮密钥**」 | 空循环 |
| `proc_aes_key_schedule` | 「AES 密钥扩展起始模板：10 次空循环，**不计算轮密钥**」 | 空循环 |
| `proc_mode_gcm` | 「仅预填 CTR 核心；**缺少 GHASH/认证标签，不是可用的 GCM 加密流程**」 | 只有 CTR |
| `proc_pbkdf2` | 「1000 次空循环起始骨架；**未实现 PRF/派生计算**」 | 空循环 |
| `proc_hkdf` | 「两次空循环占位；**未实现 Extract/Expand 计算**」 | 空循环 |
| `proc_sponge_duplex` | 「**不是 duplex 构造**」 | 仅 squeeze |
| `proc_md_iterate` | 「16 轮迭代循环**骨架**」 | 骨架 |
| `proc_pq_mat_mul` | 「**不是格密码多项式环运算**」 | 教学示例 |

按源码注释分类，29 个模板（含 3 个 `crypto_*`）中：

```text
骨架/占位型   8 个：proc_pq_mat_mul proc_mode_gcm proc_pbkdf2 proc_hkdf
                     proc_sponge_duplex proc_aes_key_schedule
                     proc_sm4_key_schedule proc_md_iterate
含真实计算   21 个：其余（含 proc_mlkem_encaps、proc_mlkem_keygen、
                     proc_sha256_hash、proc_hmac_sha256 等）
```

### 2.1.1 二次更正：上面这个「21 / 8」分档是错的（2026-11-25，独立席 opus5 复核）

独立席 `seat-opus5` 按 `returnChain`／`bodyState` 的**实际代码内容**重新分档，
我逐条回源码复核后确认它对、我错。正确分档如下（共 29）：

| 档 | 数量 | 判据 | 说明 |
|---|---|---|---|
| **单块包装** | **20** | `returnChain` 去掉 `variables_get` 后只剩 1 个原子块 | 内容就是**索引里已有的那个原子块**，其余输入留空 |
| **多块链** | 3 | 2–4 块 | `proc_aes_round`、`proc_aes_last_round`、`proc_mlkem_keygen` |
| **空循环** | 5 | `bodyState: iterateState(n)` | `proc_pbkdf2`、`proc_hkdf`、`proc_aes_key_schedule`、`proc_sm4_key_schedule`、`proc_md_iterate` |
| **完整算法** | **1** | `bodyState` 是真实多语句链 | 仅 `proc_mlkem_encaps`（28 条语句，`encaps-prefill.ts`） |

**两处名实不符（比空循环更隐蔽，注释说了但代码没做）：**

| 模板 | 注释声称 | `returnChain` 实际 | 后果 |
|---|---|---|---|
| `proc_sha256_hash` | 「pad(msg) → compress」 | `['variables_get', 'hash_sha256_pad']` **只有填充** | 算不出 SHA-256 |
| `proc_sm3_hash` | 「pad(msg) → compress」 | `['variables_get', 'hash_sm3_pad']` **只有填充** | 算不出 SM3 |

另：`proc_mlkem_keygen` 注释写「ML-KEM KeyGen」，实际链是 `NTT(CBD(seed))`，
缺矩阵 A 采样、`t = A·s + e` 与编码，**不是 ML-KEM 密钥生成**。

**这直接推翻 §5 推荐第 1 条的核心论据，而且比第一版更正更强。**
原话「补了它，『ML-KEM 封装用哪个块』这类题的正确答案才第一次进入候选集」：

- 对 `proc_mlkem_encaps` 成立（唯一的完整算法）；
- 对其余 28 个**基本不成立**——20 个单块包装补进去只制造重复命中（前五会同时出现
  `proc_hmac_sha256` 和 `hash_hmac` 两条指向同一个块），5 个空循环补进去是空的，
  2 个名实不符的会变成高分错答案。

**推论（与初稿相反）：补模板进块索引的净收益接近零，风险实在。**

真正的缺口不在模板，而在**演示工作区**：`demos/procedures/` 下有 **54 个 json**
（实测 `ls demos/procedures/*.json | wc -l` = 54），`demos/tests.json` 有 **60 条**登记用例，
每条都带 `py`/`js` 双语言的 driver + expect。抽查三条，期望值就是**官方向量**：

| 演示 | 期望值 | 出处 |
|---|---|---|
| `SHA256-Hash.json` | `ba7816bf8f01cfea...f20015ad` | FIPS 180-2 的 SHA-256("abc") 标准值 |
| `HKDF-SHA256.json` | `3cb25f25faacd57a...` | RFC 5869 Test Case 1 标准值 |
| `GCM-Encrypt.json` | 全零 key/IV、空 AAD 的期望密文 | NIST SP 800-38D 的 Test Case 形式 |

**这些是现成的、经过回归的「正确答案」来源，比模板可靠得多。**
用户问「GCM 怎么搭」「HKDF 用哪个」时，可信答案是这些演示，
而**两个检索域都不收它们**——这才是索引真正缺的那一层。

这是本提案初稿最严重的两处缺陷（第一版说 8 个骨架、第二版说 21/8），
均已在 §2 与 §5 加警示并改推荐。

## 3. 新发现：过程模板被拆成两个前缀，只有一个进索引

这是本轮取证时的意外发现，与 R3 直接相关：

```text
模板族（src/blocks/procedure/blocks/template-blocks.ts，29 个 _makeTemplateBlock 调用）
├── crypto_*  3 个   crypto_encrypt_func / crypto_decrypt_func / crypto_hash_func
│                    → BLOCK-IO-CONTRACT.json 有  → 块索引有
└── proc_*    26 个  proc_mlkem_encaps / proc_sm4_key_schedule / proc_mode_gcm / proc_sha256_hash …
                     → BLOCK-IO-CONTRACT.json 无  → 块索引无
```

（`crypto_return` 也在契约里，但它是 `basic-blocks.ts` 的返回块，不属于模板族，不计入。）


实测核对（`docs/blocks/BLOCK-IO-CONTRACT.json` 与 `src/services/ai-helper/block-index.json` 双查）：

```text
crypto_hash_func       contract: 有  index: 有
proc_mlkem_encaps      contract: 无  index: 无
proc_sm4_key_schedule  contract: 无  index: 无
proc_mode_gcm          contract: 无  index: 无
proc_sha256_hash       contract: 无  index: 无
contract keys 里 proc_* 数: 0
```

也就是说：**用户问「用哪个块」时最想要的那批「拼好的整算法模板」，恰好是索引里查不到的那批。**
30/30 的 recall@5 是在「算法名 + 步骤名」的问法上量的，它对模板族完全没有覆盖。
**而且 30/30 只是主集**——块域另有三套留出集，2026-11-25 重出后实测
`holdout2` 0.9333（14/15）、`holdout4` 0.8000（8/10）、`holdout3` 0.9000（9/10，`pass=true`）。
（重出前的旧读数是 0.93 / 0.80 / 0.70，差异来自 225→257 的索引重建，
与本轮分词改动无关——后者在五套集上 A/B 等价，见 RESULTS §175.3。）
所以「查块非常准」这个印象本身也要打折：主集 30/30，但 hard 已掉到 29/30、留出集在 0.80–0.93。

但**别把这句读成「补进去就好了」**：按 §2.1，这 26 个 `proc_*` 里有 8 个是空循环或残缺骨架
（`proc_sm4_key_schedule`、`proc_mode_gcm`、`proc_hkdf`、`proc_pbkdf2` 等），
补进索引只会让用户搭出算不对的东西。索引缺口要补，但**必须同时标注成熟度**。

## 3.5 比分档更根本的发现：中文紧贴拉丁词元时，拉丁词元被整段吞掉

独立席 `seat-opus5` 提出、我实跑复核确认。这是**优先级高于「补不补模板」**的缺陷。

实测（`npx tsx scripts/ai-helper-r3-probe.ts`，现役索引，无类型约束）：

| 问法 | top1 | 关键差异 |
|---|---|---|
| `ECB用哪个块` | **无命中** | 拉丁词元 `ECB` 未进入打分 |
| `ECB 用哪个块` | `mode_ecb_decrypt`（19.30） | 加空格后正常 |
| `SHA-256用哪个块` | `pbkdf2`（14.64，命中证据只有 `sha`） | `256`/`sha-256` 整个丢失 |
| `SHA-256 用哪个块` | `pbkdf2`（36.00，证据含 `sha-256`），`hash_sha256_compress` 进前 5 | 加空格才认得 `sha-256` |
| `GCM认证加密用哪个块` | `ascon_encrypt`（9.65），**`gcm_encrypt` 掉到第 3** | `gcm` 词元丢失 |
| `GCM 认证加密用哪个块` | `gcm_encrypt`（28.95） | 加空格后第 1 |

**机理**：分词在「中文 + 拉丁」紧贴时把整串当一个词（`ECB用`），
导致 `ECB`/`gcm`/`sha-256` 这些**决定性词元根本没进倒排索引查找**。

**为什么这比索引缺口更要紧**：

1. **现有评测集全部带空格**（`"AES 轮密钥加"`、`"SHA-256 压缩函数"`），
   所以这个缺陷在 30/30 的读数里**完全不可见**——评测集测不到它。
2. **真实用户多半不打空格**（「ECB用哪个块」是自然写法）。
3. 补模板索引对这类问法**毫无帮助**：词元在进入打分前就丢了，
   索引里多几个 `proc_*` 也不会有任何一条命中。

**推论：若 R3 的目标是「任务式问法」，第一优先级可能是查询分词，
而不是判据或索引。** 这一点尚未在文档域验证；若成立，
A 的新评测集必须同时收「有空格 / 无空格」两种写法，否则又是一个测不到的盲区。

## 4. 三个候选

| 候选 | 做什么 | 解锁什么 | 改动面 | 风险 / 代价 |
|---|---|---|---|---|
| **A. 双判据并列** | 新建任务式问法集（≥40 题），每题显式声明 `answerUnit: doc \| block \| either`，按单位走各自判据；读数单独报，不与 108 题合并 | 任务式问法第一次有可复算的判据；`full \| pointer \| none` 三档沿用 §173 口径 | 新集 + 评测脚本加一支 + 单测固定读数 | 若索引缺口未补，新集基线会**很低且大多低在「对象不存在」而不是「排错了」**，读数解释不清 |
| **B. 单一「成品」判据** | 任务式题的正确答案 = 能搭出该任务的块组合，判据下沉到 A 线「能搭/部分/不能」 | 与 A 线既有判据统一 | 要接 `standards-entry` 的判据链 | 把检索问题换成搭建问题，答非所问；且 A 线判据本身要人签核，无法自动化复跑 |
| **C. 先补索引** | 把 29 个模板纳入 `BLOCK-IO-CONTRACT.json` 与块索引，**并按成熟度分级**（21 个有真实计算 / 8 个骨架占位，见 §2.1）；过程模板的输入输出已有定义（`template-blocks.ts` 里有），缺的是生成链与分级标注 | 让「整算法用哪个块」这类问题**有对象可选**；消掉两个前缀的契约分裂；成熟度标注防止把骨架当可用块 | 合同生成 + 块索引重建 + 索引加成熟度字段 + `docs` 契约文档 | 会动**活动块**口径（不影响稿件，见 §4.1）；**若不加成熟度标注，会把 8 个骨架型模板变成新的误导源** |

## 4.1 更正：块数口径不构成 C 的阻碍（2026-11-25 实测）

本提案初稿把「稿件固定 222 活动块」列为 C 的代价。实测后**这条不成立**，更正如下：

```text
tag v2.0.0 树的契约键数   222        ← 稿件 C1/C2 指向的树
HEAD（含工作区）契约键数  257        ← 当前门禁实际校验的树
```

契约键数的提交史（`git log -- docs/blocks/BLOCK-IO-CONTRACT.json`）：

```text
523183c  245
f8ee0b3  245
9f52a1e  249
20e65d3  254
75c1b6e  256
8987055  257
```

也就是说 **222 是发布树的数字，HEAD 早已长到 257**，`docs/standards/CONFORMANCE-INVENTORY.md:21`
写的就是「257 个活动块与 29 个模板身份有 3 项重合……合并去重后共 283 个」。
所以：

- C 若把 `proc_*` 纳入契约，会把 HEAD 的 257 推高，**但稿件数字锚在 tag v2.0.0，不受影响**；
- 真正需要同步的是 `CONFORMANCE-INVENTORY.md` 的 257/283 与 `verify-templates.ts` 里的
  并集断言（它按 `ALL_BLOCK_TYPES ∪ TEMPLATE_TYPES` 现算，会自动跟着变）。

**顺带更正一处代码注释陈旧**：`scripts/verify-templates.ts:368` 注释写「194 活动块 + 29 模板
− 3 重合 = 220」，与实测的 257/283 不符。注释只是说明，不参与判定（第 370 行用的是现算值
`unionBlockTypeCount`），但会误导人。这属可顺手修的一行。

## 5. 推荐（2026-11-25 二次修订，前两版推荐均已被推翻）

**优先级是「分词 > 判据 > 索引」，不是「索引 > 判据」。**

1. **先查分词缺陷（§3.5），这是最便宜也最可能改变读数的一步。**
   （已完成，见 §0 勘误与 RESULTS §175；下面保留当时的判断依据。）
   `ECB用哪个块` 无命中、`GCM认证加密用哪个块` 让 `gcm_encrypt` 掉到第 3，
   而加一个空格就恢复正常。真实用户不打空格，现有评测集全带空格，**所以测不到**。
   具体待确认：分词器在哪个模块、是「中文串整体当一个词」还是「拉丁子串未单独成词」。
   这一步不改检索算法，只补词元切分，风险最低。
2. **A 仍要做，但判据形态变了。** 依据独立席 opus5 与 dspro 的一致判断：
   `expect` 的取值应从「块类型列表」扩成三档，且**必须含「无」档**：
   - `blocks: [...]` —— 任一进前五即中（现有形态）
   - `demo: "procedures/X.json"` —— 期望答案是经过向量回归的演示工作区
   - `none: true` —— 期望「本项目没有现成块，需自行组合」或拒答

   `none` 档是把「SM4 密钥扩展」这类问题变成**可失败用例**的唯一办法：
   仓库里没有这个原子块，模板是空循环，正确答案是「没有」。
   任何只收块类型的 `expect` 都表达不了它，系统返回 `hkdf_expand` 也无从判错。
   新集还必须同时收「有空格 / 无空格」两种写法。
3. **C（补模板进索引）降级，不建议按原方案做。** 按 §2.1.1：20 个单块包装补进去
   只是重复命中，5 个空循环是空的，2 个名实不符（`proc_sha256_hash`/`proc_sm3_hash`）
   会变成高分错答案。若确实要补，**先修名实不符的注释或链，再考虑收录**；
   更值得收录的是 `demos/procedures/` 下 54 个经过 `demos/tests.json` 回归的演示工作区。
4. **B 不做**。它把检索问题替换成搭建问题，而搭建判据要人签核，进不了自动复跑。

**文档域不可用覆盖度当判据**（独立席一致，我已复核数字）：
`answer-annotation-verdicts.json` 实测 108 题分档
`off-topic 28 / meta 35 / partial 16 / answered 16 / rejected 13`，
可用率 16/95 = **16.8%**。24 条任务式问法里作答 17 条、覆盖度 0.78–1.00 却答非所问。
高覆盖度与答对不相关。文档域的任务式问法只应断言「被正确路由到块域 / 拒答」，
不断言答案内容。

## 6. 需要 owner 定的四件事

| # | 问题 | 默认（若不另行指定） |
|---|---|---|
| 1 | **优先级是否改为「先修分词 → 再定判据 → 索引降级」？** 依据 §3.5：无空格问法下拉丁词元整段丢失，而现有评测集全带空格、测不到 | 改为按此优先级；分词先立项，补模板索引降级 |
| 2 | **新集 `expect` 是否接受三档（`blocks`/`demo`/`none`）？** 依据 §5 第 2 条：只有 `none` 档能表达「本项目没有现成块」 | 接受三档，且必须含 `none` 题与无空格变体 |
| 3 | 新集由谁出题？§173.9 已写明「制作者即出题人」是同类偏差 | 至少一半由非制作者出，题面禁用目标块 blockType 与标签拉丁串 |
| 4 | 任务式集的通过线定多少？108 题分辨率 ±9.6 条（§172.8） | 不下通过线，先只报命中率与拒答准确率，不报覆盖度 |

**原第 3 条（`either` 怎么计分）已作废**：三档方案下不存在「两单位各算一次」的双重计数问题。

## 7. 复跑（本提案里的数字都能重算）

```bash
# 任务式探针（本提案 §2 的输出；已入库，见 scripts/ai-helper-r3-probe.ts）
npx tsx scripts/ai-helper-r3-probe.ts

# 块检索基线（30/30）
node dist-verify/track-blocksearch/ai-helper-blocksearch.js eval

# 文档七套集
npx tsx scripts/ai-helper-docsearch-eval.ts

# 模板族与契约/索引的分裂核对
node -e "const c=require('./docs/blocks/BLOCK-IO-CONTRACT.json');const i=require('./src/services/ai-helper/block-index.json');console.log('contract proc_*:',Object.keys(c).filter(k=>k.startsWith('proc_')).length,'index proc_*:',i.blocks.filter(b=>b.blockType.startsWith('proc_')).length)"
```

## 8. 本提案没做的事

- 没改评测集、没改 `expect` 语义、没改任何判据代码；
- 没动 `BLOCK-IO-CONTRACT.json` 与块索引（C 是待裁选项，不是既成事实）；
- 没把任务式问法加进七套集——那会让 108 题的分辨率进一步失真（§172.8）。
