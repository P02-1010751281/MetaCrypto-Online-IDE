# R3 证据包（内嵌，无需工具也能判断）

> **⚠ 更正（2026-11-25）：本文件的 §3「8 个骨架 / 21 个含真实计算」分档是错的，已被推翻。**
> 正确分档见 `proposals/R3-TASK-QUESTION-CRITERIA.md` §2.1.1 与席位报告 `seat-opus5.md`：
> 单块包装 20 / 多块链 3 / 空循环 5 / 完整算法 1；另 `proc_sha256_hash`、`proc_sm3_hash`
> 名实不符（注释写 pad→compress，实际只有 pad）。
> 另本文件 §1 只报了块域主集 30/30，漏了 holdout3 = 0.70（`pass=false`）。
> 保留原文是为了让复核者看到「当时依据什么下的判断」。

> 本文件是为了让不支持工具调用的模型也能做判断而写的**自足证据包**。
> 每条都注明出处；能跑工具的话可自行复核。

## 0. 对象是什么

CipherCat 是积木式密码学教学 IDE。AI Helper 的 **D 线** = 本地检索助手：
构建期把语料建成索引，运行时纯客户端检索（不联网、不接模型）。
两个检索域各有评测集与判据：**查文档**、**查块**。

## 1. 判据现状

### 文档域
- 7 套评测集：`docsearch-eval.json`(30) + 6 套 holdout（20/14/14/14/14/12），共 **118 题，其中 10 题是负例**
- `expect` 形态：**路径前缀**，例 `"expect": ["docs/standards/gbt32907-SM4/"]`
- 判据：top1 = 期望文档（前缀匹配）排第一；recall@5 = 期望文档进前五
- 硬断言基线（见 `tests/unit/doc-search.test.ts`）：调参集 **29**；六套留出 **12/8/8/8/9/7**
- 分辨率：108 题上约 **±9.6 条**

### 块域
- 1 套：`blocksearch-queries.json`，**30 条**真实意图查询
- `expect` 形态：**块类型列表**，例 `"expect": ["hash_hmac", "cmac_mac"]`
- 判据：recall@5；`TARGET_RECALL = 0.8`
- **实测读数：recall@5 = 100%（30/30）**，meanExpectedRecall = 1.0
- 但这 30 条问法多数是「算法名+步骤名」（如 "AES 轮密钥加"、"SHA-256 压缩函数"）

### 已有的人工判据（RESULTS §173）
- 95 道正例题做了三席独立句子级标注
- 结果：**首句可用率 16.8%**（16/95）
- 席间一致性 **κ = 0.735**（n=15 小样本）
- 不可用里 `off-topic` 28 条（29.5%）：句子像答案、但答的是另一个问题

## 2. 块索引实况

```text
block-index.json 条目数       257
其中 proc_* 条目               0
其中 crypto_* 条目             4  (crypto_encrypt/decrypt/hash_func, crypto_return)
stats.blockTypes             257
```

契约 `docs/blocks/BLOCK-IO-CONTRACT.json` 键数 = 257，`proc_*` = 0。

**契约生成口径**（`scripts/verify-templates.ts`）：
- 第 310 行：`for (const type of [...ALL_BLOCK_TYPES].sort())` —— 只从 `ALL_BLOCK_TYPES` 枚举
- 第 362–367 行：断言「模板与基础块重合身份恰好 3 个」= `crypto_encrypt_func`/`crypto_decrypt_func`/`crypto_hash_func`
- 所以 `proc_*` 不在契约里是**设计使然**，不是漏掉一个循环

**计数属于哪棵树**：
```text
tag v2.0.0 的契约键数   222
HEAD 的契约键数         257
```
契约键数提交史：245 → 249 → 254 → 256 → 257。稿件数字锚在 tag v2.0.0 = 222。
`docs/standards/CONFORMANCE-INVENTORY.md:21` 写「257 个活动块 + 29 模板 − 3 重合 = 283 去重」。

## 3. 关键：29 个模板的成熟度（源码注释逐字）

出处 `src/blocks/procedure/blocks/template-prefill.ts`，注释由作者自己写：

| 模板 | 源码注释原话 |
|---|---|
| `proc_sm4_key_schedule` | SM4 密钥扩展起始模板：32 次空循环，**不计算轮密钥** |
| `proc_aes_key_schedule` | AES 密钥扩展起始模板：10 次空循环，**不计算轮密钥** |
| `proc_mode_gcm` | GCM 起始骨架仅预填 CTR 核心；**缺少 GHASH/认证标签，不是可用的 GCM 加密流程** |
| `proc_pbkdf2` | PBKDF2：1000 次空循环起始骨架；**未实现 PRF/派生计算** |
| `proc_hkdf` | HKDF：两次空循环占位；**未实现 Extract/Expand 计算** |
| `proc_sponge_duplex` | 仅预填 sponge_squeeze(state)；**不是 duplex 构造** |
| `proc_md_iterate` | 消息摘要迭代：16 轮迭代循环**骨架** |
| `proc_pq_mat_mul` | **不是格密码多项式环运算**（通用标量矩阵×向量教学示例） |

分档：**8 个骨架/残缺**、**21 个含真实计算**（含 `proc_mlkem_encaps`、`proc_mlkem_keygen`、
`proc_sha256_hash`、`proc_hmac_sha256`、`proc_aes_round`、`proc_mode_cbc` 等）。

## 4. 任务式问法在两个域的真实表现

### 查块（只读现役索引，`scripts/ai-helper-r3-probe.ts`）
```text
### ML-KEM 密钥封装用哪个块
  1 pq_compress 40.30   2 pq_decompress   3 pq_intt   4 pq_ntt   5 pq_ntt_mul
### SM4 密钥扩展用哪个块
  1 hkdf_expand 26.99   2 hkdf_extract   3 sm4_linear_transform   4 sm4_round_func   5 sm4_sbox
### 我想给文件算个校验和，用哪个块
  1 ecdsa_verify 5.40 （命中证据全是 label.zh:verify / blockType:verify）
```
对照组（词面对得上）表现正常：`AES 轮密钥加` → `aes_add_round_key` 第 1（56.45）；
`十六进制字符串变成字节数组` → `hex_to_bytes` 第 1；`GCM 认证加密` → `gcm_encrypt` 第 1。

### 查文档（`probe-realuser.ts`，24 条任务式问题，人工判读）
```text
作答 17 条 / 拒答 7 条
作答的首句覆盖度普遍 0.78–1.00，但内容答非所问：
  「我想给文件算个校验和，用哪个块」→ USER-GUIDE cov=1.000
      答「左边栏上方的面包屑显示"项目名 / 文件名 / 入口"…」
  「解密出来多了几个字节是怎么回事」→ AI-HELPER cov=0.832
      答「在「查文档」输入一句话描述要找的内容…停顿约 120 ms 后开始检索」
```

## 5. R3 的原文（要判断的对象）

`experiments/ai-helper-2026-11-14/RESULTS.md:11322-11323`：

```
- **R3**：评测集加入任务式问法（"XX 用哪个块"），且给出其判据——当前 `expect` 是路径前缀，
  任务式问法的正确答案常常是「某块」而不是「某页」。
```

同节 §172.9 的另外三条判据：R1 句子级标注集（§173 已做）、R2 `.txt` 进索引（已完成）、
R4 语料侧补主语与表格分类（未做）。

## 6. 已被推翻的旧结论（避免重复）

- ❌ 旧说「`proc_*` 全是拼好的整算法模板」→ 按 §3，8/29 是空循环或残缺骨架
- ❌ 旧说「补索引后正确答案就出现了」→ 对 `proc_mlkem_encaps` 成立，对
  `proc_sm4_key_schedule`/`proc_mode_gcm`/`proc_hkdf`/`proc_pbkdf2` 不成立
- ❌ 旧说「C 会碰稿件数字 222」→ 222 属 tag v2.0.0，HEAD 是 257，C 不影响稿件
