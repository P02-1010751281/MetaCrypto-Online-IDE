# R4 证据包（内嵌，无需工具也能判断）

> 本文件为了让不支持工具调用的模型也能判断而写：**每条都给出处与实测输出**，能跑工具的可自行复核。
> 判断对象是**一份刚落盘的规格**与**四个待裁定的残留项**，不是重新论证规格。

## 0. 一句话背景

CipherCat 是积木式密码学教学 IDE。AI Helper 的 **D 线**是本地检索助手：构建期把语料建索引，运行时纯客户端检索（不联网、不接模型）。

R3 是 D 线的一条开工判据（原文见 §5）。前序工作（`proposals/R3-TASK-QUESTION-CRITERIA.md`）已把 R3 收成一份**落地规格** `proposals/R3-TASK-SET-SPEC.md`，owner 已裁定三条口径：

1. `expect` 接受三档 `blocks` / `demo` / `none`；
2. 非制作者出 ≥50% 题面；
3. 不设通过线，只报基线。

**规格已提交（`bc66249`）。本轮要判断的是规格的落地细节，不是推翻三条口径。**

## 1. 规格的落地顺序（原文 §8）

```text
1. 本规格（只定口径）                          ← 已完成
2. runEval 扩三档解析 + 单测（含「裸 none 必须报错」的阴性对照）
3. 题面征集（非制作者出 ≥50%）+ expect 补齐并冻结
4. 首跑基线读数，写 RESULTS 新节
5. none 档产品功能（拒答 + 组合提示）另立提案
```

## 2. 待裁定的四个问题（本轮的判断对象）

| # | 问题 | 规格原写的默认 | 现状 |
| --- | --- | --- | --- |
| Q1 | 第 3 步题面征集**截止时间** | 无期限，凑够 ≥40 题再跑 | 未定 |
| Q2 | `demo` 档人工抽检**由谁做、抽多少** | owner 抽 ≥5 题，κ 按 §173 算 | 未定 |
| Q3 | `none` 档产品功能是否**单独立项** | 是，本文只定规格不实现 | 未定 |
| Q4 | **是否现在就做第 2 步**（扩 `runEval`） | — | 未开始，等你答 |

## 3. 现有评测脚本与数据的实况（已实测）

### 3.1 `runEval` 现有实现（`scripts/ai-helper-blocksearch.ts:315-361`）

```ts
interface EvalQuery { id: string; query?: string; in?: string[] | string; out?: string[] | string; text: string; expect: string[]; note?: string }
// 判据：expect 是纯字符串数组，covered = expect.filter(type => topTypes.includes(type))，hit = covered.length > 0
const covered = entry.expect.filter((type) => topTypes.includes(type));
```

**要点：`expect` 现在是 `string[]`，判据是「任一进前五」。没有任何 schema 校验，没有档位概念。**

### 3.2 五套现有集的 `expect` 形态（实测，全部是纯列表）

```text
blocksearch-queries.json            n=30  expect types={'list'}
blocksearch-queries-hard.json       n=30  expect types={'list'}
blocksearch-queries-holdout2.json   n=15  expect types={'list'}
blocksearch-queries-holdout3.json   n=10  expect types={'list'}
blocksearch-queries-holdout4.json   n=10  expect types={'list'}
```

**含义：扩三档必须向后兼容纯列表，否则五套现有集的读数全部作废。**

### 3.3 现有单测覆盖（`tests/unit/block-search.test.ts`，108 行）

覆盖：索引新鲜度（契约摘要一致、运行期与留档副本逐字节一致、257 块）、术语层检索（模幂/按位与/S 盒）、空结果、matched 证据、结构化过滤。

**没有 `runEval` 自身的单测。`runEval` 是脚本内函数，不在 `src/` 下。**

### 3.4 脚本规模

```text
scripts/ai-helper-blocksearch.ts        391 行
src/services/ai-helper/block-search.ts  169 行
```

仓库约束：源文件 ≤500 行（`R-FILE-01`）。`scripts/` 是否受同一约束未在规格中确认。

## 4. 检索内核有没有「拒答」能力（关键，Q3 依赖）

`src/services/ai-helper/block-search.ts` 的 `SearchOptions` **没有阈值字段**：

```ts
export interface SearchOptions { inTypes: string[]; outTypes: string[]; text: string | null; limit: number; allowTextless?: boolean; }
```

末尾只做 `filter(score > 0)` 再排序取前 N：

```ts
const filtered = options.text && !options.allowTextless ? hits.filter((hit) => hit.score > 0) : hits;
filtered.sort(...);
return filtered.slice(0, options.limit);
```

**这意味着内核有两种截然不同的「无答案」行为**：

| 情形 | 行为 | 实测 |
| --- | --- | --- |
| 词面完全无关联 | **返回空数组** | `zzzqqq无关联词abc` → `(无命中)` |
| 有部分词面相关但答案不存在 | **返回看似正常的前五** | `SM4 密钥扩展用哪个块` → 见下 |

## 5. 三条实测：任务式问法的真实输出（`scripts/ai-helper-r3-probe.ts`，只读）

### 5.1 `SM4 密钥扩展用哪个块`（正确答案是「没有现成块」）

```text
1 26.99 hkdf_expand     [label.zh:expand label.zh:key label.en:expand label.en:key]
2 21.24 hkdf_extract    [label.zh:extract label.en:extract]
3 19.30 sm4_linear_transform  [label.zh:sm4 blockType:sm4]
4 19.30 sm4_round_func        [label.zh:sm4 blockType:sm4]
5 19.30 sm4_sbox              [label.zh:sm4 blockType:sm4]
```

**这推翻了规格 §2.3 的一个隐含假设。** 规格写 `none` 档 B 段「前五里是否不出现被误认为答案的块」通过率恒为 0。
但实测显示：**三个 components 恰好都在第 3–5 名**，只有第 1 名 `hkdf_expand` 是错的。
所以存在第三条可能判据：**「components 全在前五」且「第 1 名不是 components」**——这条机器可判，且不恒为 0。

### 5.2 `GCM 认证加密怎么搭`（期望是 demo 档）

```text
1 28.95 gcm_encrypt    ← 有完整 gcm_encrypt 块
2 9.65 ascon_encrypt
3 9.65 ccm_encrypt
4 9.65 mode_cbc_encrypt
5 9.65 mode_ctr_encrypt
```

规格 §2.2 的示例把 `requiredBlocks` 写成 `["mode_ctr_encrypt", "hash_hmac", "gcm_encrypt"]`。
**实测第 1 名就是 `gcm_encrypt`**——说明这道题的正确答案其实更接近 `blocks` 档而非 `demo` 档。
规格自己也在 §2.2 注明「索引里没有 `ghash` 块」。**详见 Q2 的连带问题。**

### 5.1b 关键反例（本轮新核，直接决定 Q3 的答案）

同样是「仓库里没有现成块」，`components 全在前五` 这条判据**只在 SM4 上成立，在 AES 上不成立**：

```text
AES 密钥扩展用哪个块            ← 同样缺 key_schedule 块
  1 30.05 aes_add_round_key
  2 26.99 hkdf_expand
  3 21.75 mode_cbc_encrypt
  4 21.75 mode_ctr_encrypt
  5 21.75 mode_ecb_decrypt
  → 4 个 AES 原子块里只有 1 个进前五，判据不通过

SM4 密钥扩展用哪个块
  1 26.99 hkdf_expand
  2 21.24 hkdf_extract
  3 19.30 sm4_linear_transform
  4 19.30 sm4_round_func
  5 19.30 sm4_sbox
  → 3 个 SM4 原子块全进前五，判据通过
```

**差异的唯一原因是块族规模**：索引里 `sm4*` 只有 3 块、`aes*` 有 4 块，而 AES 那题还把
`mode_*` 五个模式块（标签里带 `aes`）一起拽了上来。SM4 之所以「恰好」通过，是因为它块少、凑得进前五。

**结论：`components 全在前五` 通过与否取决于该算法在索引里的块数与词面碰撞，不取决于系统是否真的知道自己没有答案。**
这条判据会把「运气」记成「能力」。另外两个实测对照：

```text
SHA-256 压缩函数用哪个块  → 第 1 名 hash_sha256_compress（这题其实有现成块，不属 none 档）
ML-KEM 密钥封装用哪个块   → 前五全是 pq_* 数学原语（pq_compress/decompress/intt/ntt/ntt_mul）
                            一个封装相关的块都没有，若 components 写数学原语就会假通过
```

### 5.3 `我想给文件算个校验和，用哪个块`（明确答错）

```text
1 5.40 ecdsa_verify   2 5.40 eddsa_verify   3 5.40 mldsa_verify   4 5.40 rsa_verify   5 4.96 fors_verify
```

期望应是某个 hash 块。实际前五全是**验签**块——任务式动词「校验」撞上「验签」词面。

## 6. 过程模板可见性（实测）

```text
proc_mlkem_encaps      不在索引  [完整算法]
proc_sm4_key_schedule  不在索引  [空循环——32 次空循环，不算轮密钥]
proc_mode_gcm          不在索引  [单块包装]
proc_sha256_hash       不在索引  [名实不符]
crypto_hash_func       在索引    [单块包装]
索引内 proc_* = 0，crypto_* = 4，块总数 = 257
```

**索引里 0 个过程模板。** 这就是为什么 `demo` 档无法自动判定：检索器根本不返回 demo 对象。

## 7. 已知的读数纪律（规格 §5，owner 已认同）

- 四档分开报，**不许加权成总分**；
- 任何读数必须同时报：`index.blockTypes`（当前 **257**）、提交哈希、`none` 档处于「仅登记」还是「计入通过率」；
- **不设通过线**。依据：108 题集分辨率 ±9.6 条；40 题集单题权重 2.5%；`holdout3` 在 10 题上从 0.70 跳到 0.90 恰好压在目标线上，且**该跳变原因未查证**。

## 8. 已被推翻 / 易犯错的旧结论（避免重复）

1. **「分词缺陷导致无空格问法零命中」——已修**（`1feea6a`）。现在 `ECB用哪个块` 与带空格版本完全一致。
2. **旧 `track-blocksearch-*.json` 记的是 225 块索引的读数**——已按 257 块重出（`a1ac373`）。
   当前读数：主集 1.0000 / hard 0.9667 / holdout2 0.9333 / holdout3 0.9000 / holdout4 0.8000。
3. **`holdout3` 的 0.70→0.90 被写成「已解释」——实际未查证。** 规格 §7.2 已如实降级。
4. **`ghash` 块不存在**，规格 §2.2 示例曾误写，已改为实际存在的块。
5. **`.tmp-build/advisory/probe-realuser.ts` 被 gitignore**，引用它的读数必须先入库。

## 9. 仓库纪律（影响建议的可执行性）

- 源文件 ≤500 行；lint 0 error / 0 warning，不改规则、不加 disable；
- 未经 owner 要求不提交；提交前核对文件 mtime（**本仓库可能有另一会话并发写工作区**）；
- 给 owner 的决策问题必须带：完整背景、白话解释、具体例子、一条推荐，**一次问完**；
- 门禁：`npm run lint`、`npm run type-check`、`npx vitest run`。

## 10. 判断时的自检清单

如果你的建议涉及以下任一项，请明确给出可执行判据，否则会被打回：

- 说「应该扩 runEval」→ 请说明**怎么向后兼容五套纯列表集**；
- 说「应该现在就做第 2 步」→ 请说明**没有题目时如何写测试**（否则是空转）；
- 说「`none` 档单独立项」→ 请说明**立项产物是什么**（提案？代码？两者的顺序）；
- 说「抽检若干题」→ 请说明**κ 怎么算**（§173 的算法是几席几轮重叠）；
- 任何结论若与规格 §2.3 冲突（例如认可 §5.1 的第三条判据）→ 请明确说「规格这段要改」。

## 11. 本轮新核出的事实（席位评审过程中发现，供后来者复核）

### 11.1 `gcm_ghash` 块**存在**——先前「索引里没有 GHASH 块」的判断是错的

```text
$ python3 -c "... 在 block-index.json 里搜 ghash ..."
命中数: 2
  gcm_ghash | zh: ['GHASH_H( a:', 'c:']
$ grep -rn gcm_ghash src/blocks/
src/blocks/gcm/blocks.ts:15:  'gcm_ghash',
src/blocks/gcm/blocks.ts:59: Blockly.Blocks['gcm_ghash'] = {
$ git log --oneline -1 -S'gcm_ghash' -- src/blocks/gcm/blocks.ts
cedea38 feat(blocks): GCM 内部算子与 HKDF Extract/Expand 原子块
$ npx tsx scripts/ai-helper-r3-probe.ts "GHASH 用哪个块"
  1 17.70 gcm_ghash
```

**当初错在哪**：用 `ghash` 子串搜块名，而块名是 `gcm_ghash`（带前缀），所以漏了。

**真实情况**：缺 GHASH 的是**模板** `proc_mode_gcm`（`template-prefill.ts:85` 返回链只有
`mode_ctr_encrypt`），不是块。而且该处源码注释「缺少 GHASH/认证标签」现在已**过期**——
块已存在，注释没跟着改。

**影响**：规格 §2.2 那条注记（「索引里没有 ghash 块」「GHASH 缺块该走 none 档」）**不成立，须改**。

### 11.2 规格 §2.2 的 t02 示例 `requiredBlocks` 写错了

```text
GCM-Encrypt.json 里出现的块类型: ['data_value', 'gcm_encrypt', 'procedures_defreturn']
规格 §2.2 line 74 写的:          ["mode_ctr_encrypt", "hash_hmac", "gcm_encrypt"]
```

三块里两块（`mode_ctr_encrypt`、`hash_hmac`）**不是该 demo 的依赖**。GCM 本身也不使用 HMAC。
按这条示例冻结的题，会把「零件找得到」记成通过，而零件根本不是这道题的零件。

### 11.3 54 个 procedures demo 里，25 个只用到 1 个索引内块

独立核算（`demos/tests.json` 的 `procedures/*` 键 vs `block-index.json` vs 文件内 `"type"` 字段）：

```text
索引内非脚手架块数分布: {1: 25, 2: 9, 3: 7, 4: 2, 5: 5, 6: 2, 7: 1, 8: 2, 18: 1}
```

只用到 1 个的包括：`GCM-Encrypt`(gcm_encrypt)、`HMAC-SHA256`(hash_hmac)、`HKDF-SHA256`(hkdf)、
`PBKDF2`(pbkdf2)、`Mode-ECB/CBC/CTR`、`SHA224/384/512/3-Hash`、`SM4-Sbox`、`SM4-Round`、
`SM2-Sign`、`X25519`、`ECDH`、`ARGON2`、`ASCON`、`DRBG`、`EEA3`、`EIA3`、`GM-RNG`、`SM2-KeyExchange`。

**这批 demo 本质是单块包装**，问它们的题在 `blocks` 档就能答，不必走 `demo` 档。
实测对照：

```text
$ npx tsx scripts/ai-helper-r3-probe.ts "HKDF 怎么派生密钥"
  1 44.69 hkdf_expand      ← 分解步骤排第一
  2 38.94 hkdf_extract
  3 28.89 hkdf             ← 完整块反而第 3
```

**含义**：`demo` 档若收单块包装的题，`requiredBlocks` 只有 1 项，自动段恒真（那块几乎必然在前五），
等于把送分题记成能力。建议 `demo` 档只收用到 ≥2 个索引内块的演示（54 减去 25 = 29 个可选）。
