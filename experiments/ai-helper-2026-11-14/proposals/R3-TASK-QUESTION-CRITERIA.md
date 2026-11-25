# R3 裁决：任务式问法该按什么判（2026-11-25）

> 本提案只做一件事：把「任务式问法没有判据」这个缺口折成一张可裁决的清单，并给推荐。
> **它不改评测集、不改索引、不改判据代码**——三者在下面被拆成独立选项，等 owner 裁定。

## 0. 一句话结论

R3 的真实障碍不是「判据单位是页还是块」，而是**块索引里根本没有那些该被选中的对象**。
实测：「ML-KEM 密钥封装用哪个块」前 5 名全是 `pq_compress`/`pq_decompress`/`pq_intt`/`pq_ntt`/`pq_ntt_mul`，
而正确答案 `proc_mlkem_encaps` **不在索引里**。先换判据只会把「量不到」升级成「量错了」。

推荐顺序：**先 C（补索引）→ 再 A（双判据并列）**，B 不单独做。

## 1. 冲突的确切形态

两套判据各自成立，但单位不同、集也不同：

| | 文档检索 | 块检索 |
|---|---|---|
| 集 | `docsearch-eval.json` + 6 套留出，共 118 题（108 正例 + 10 负例） | `blocksearch-queries.json`，30 题 |
| `expect` 语义 | **路径前缀**（`docs/standards/fips197-AES/`） | **blockType**（`aes_add_round_key`） |
| 命中判据 | `path.startsWith(prefix)`；`top1` = 排第一，`recall@5` = 进前五 | `topTypes.includes(type)`；命中 = 期望集里任一进前五 |
| 现状读数 | top1 = 29/30（调参集）、六套留出 12/8/8/8/9/7 | **recall@5 = 100%（30/30）** |
| 位置 | `scripts/ai-helper-docsearch-eval.ts:73,91` | `scripts/ai-helper-blocksearch.ts:325` |

`expect` 字段名相同、类型相同（`string[]`）、语义完全不同，这是 R3 的冲突源：
一道「我想给文件算个校验和，用哪个块」放进文档集，`expect` 没法写——正确答案是块不是页。

## 2. 实测：任务式问法在两边的真实表现

探针 `scripts/ai-helper-r3-probe.ts`（入库，只读，跑在现役 `src/services/ai-helper/block-index.json` 上）：

```text
### ML-KEM 密钥封装用哪个块
  1 40.30 pq_compress     ← 全错。正确答案 proc_mlkem_encaps 不在索引
  2 40.30 pq_decompress
  3 40.30 pq_intt
  4 40.30 pq_ntt
  5 40.30 pq_ntt_mul

### SM4 密钥扩展用哪个块
  1 26.99 hkdf_expand     ← 错。正确答案 proc_sm4_key_schedule 不在索引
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

也就是说：**用户问「用哪个块」时最想要的那 26 个「拼好的整算法模板」，恰好是索引里查不到的那批。**
30/30 的 recall@5 是在「算法名 + 步骤名」的问法上量的，它对模板族完全没有覆盖。

## 4. 三个候选

| 候选 | 做什么 | 解锁什么 | 改动面 | 风险 / 代价 |
|---|---|---|---|---|
| **A. 双判据并列** | 新建任务式问法集（≥40 题），每题显式声明 `answerUnit: doc \| block \| either`，按单位走各自判据；读数单独报，不与 108 题合并 | 任务式问法第一次有可复算的判据；`full \| pointer \| none` 三档沿用 §173 口径 | 新集 + 评测脚本加一支 + 单测固定读数 | 若索引缺口未补，新集基线会**很低且大多低在「对象不存在」而不是「排错了」**，读数解释不清 |
| **B. 单一「成品」判据** | 任务式题的正确答案 = 能搭出该任务的块组合，判据下沉到 A 线「能搭/部分/不能」 | 与 A 线既有判据统一 | 要接 `standards-entry` 的判据链 | 把检索问题换成搭建问题，答非所问；且 A 线判据本身要人签核，无法自动化复跑 |
| **C. 先补索引** | 把 `proc_*` 26 个模板纳入 `BLOCK-IO-CONTRACT.json` 与块索引；过程模板的输入输出已有定义（`template-blocks.ts` 里有），只缺生成链 | 让「整算法用哪个块」这类问题**有对象可选**；同时消掉两个前缀的契约分裂 | 合同生成 + 块索引重建 + `docs` 契约文档 | 会动**活动块**口径；但**不影响稿件数字**（见 §4.1，222 属发布树、HEAD 已 257） |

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

## 5. 推荐

1. **先做 C**，且只做到「索引可见」为止：不动块定义、不加新块，只让已存在的 26 个 `proc_*`
   进入契约与索引。理由：不补它，A 的新集基线会低得无法解释；补了它，
   「ML-KEM 封装用哪个块」这类题的正确答案才第一次进入候选集。
2. **C 落地后再做 A**：新集 ≥40 题、每題声明 `answerUnit`，`doc`/`block` 各按自己的判据算，
   `either` 算命中任一。三项读数分开报：文档 recall、块 recall、路由正确率。
3. **B 不做**。它把检索问题替换成搭建问题，而搭建判据要人签核，进不了自动复跑。

## 6. 需要 owner 定的四件事

| # | 问题 | 默认（若不另行指定） |
|---|---|---|
| 1 | C 是否现在做？~~它会碰块数口径（222）~~ **经 §4.1 实测已排除该顾虑**：222 属 tag v2.0.0，HEAD 是 257，c 只动 HEAD 与盘点文档 | 做，且只需同步 `CONFORMANCE-INVENTORY.md` 的 257/283，稿件不用动 |
| 2 | 新集由谁出题？§173.9 已写明「制作者即出题人」是同类偏差 | 至少一半题目由非制作者出，题面禁止出现目标块 blockType 与标签拉丁串 |
| 3 | `answerUnit: either` 的命中如何计分？两个单位各算一次会双重计数 | 记「路由正确」，不计入任一 recall |
| 4 | 任务式集的通过线定多少？108 题集的分辨率是 ±9.6 条（§172.8） | 不下通过线，先只报基线读数 |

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
