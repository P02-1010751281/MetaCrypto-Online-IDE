# seat-opus5 报告：R3 判据裁决

只读取证。本席新增的实跑产物：`opus5-hard-suffix.txt`、`opus5-nospace.txt`、`opus5-template-probe.txt`（同目录）。

## 0. EVIDENCE.md 需更正的陈述

1. **§3「21 个含真实计算」不成立。** 按 `template-prefill.ts` 的 `returnChain`/`bodyState` 实际内容分档，29 个模板是：
   - 单块包装（`variables_get` + 1 个已在索引里的原子块，其余输入留空）**20 个**：sha256_hash、sm3_hash、ntt_vec、pq_cbd、pq_sample、vec_add、vec_sub、pq_mat_mul、mode_ecb/cbc/ctr/gcm、sponge_duplex、sm4_round、hmac_sha256、sm3_hmac、zuc_keystream、crypto_hash/encrypt/decrypt_func；
   - 2–4 块链 **3 个**：aes_round、aes_last_round、mlkem_keygen；
   - 空循环、不计算 **5 个**：pbkdf2、hkdf、aes_key_schedule、sm4_key_schedule、md_iterate；
   - 完整多语句算法 **1 个**：mlkem_encaps（`encaps-prefill.ts`）。
2. **`proc_sha256_hash` 被 EVIDENCE 列为「含真实计算」是错的。** 注释写「pad(msg) → compress」，但第 32 行 `returnChain: ['variables_get', 'hash_sha256_pad']` 只有填充，不做压缩，算不出 SHA-256。`proc_sm3_hash` 同样只填充（第 37 行）。这是注释与代码不符，比 §3 列的 8 个骨架更隐蔽。
3. **`proc_mlkem_keygen` 不是 ML-KEM KeyGen。** 链为 `NTT(CBD(seed))`（第 140 行），缺矩阵 A 采样、t=A·s+e 与编码。
4. **§1 块域只报了主集 100%。** 登记读数 `out/track-blocksearch-holdout3.json` recall@5 = 0.70、`holdout4` = 0.80、`holdout2` = 0.93。本席用 r3-probe（不施加类型约束，与 eval 口径不同）对现役索引重跑得 9/10、8/10、14/15，holdout3 登记值可能已过期（未用 eval 子命令核验）。无论哪个数，「块域 100%」都只代表与标签同词的主集。
5. 小处：`blocksearch-queries.json` 实际在 `experiments/ai-helper-2026-11-14/out/` 下，不在上级目录。

## Q1 R3 该判什么

**结论：单位不匹配是表象。主要矛盾是答案空间没有定义**：任务式问法的正确答案可能是「一个块 / 一条模板 / 一个演示工作区 / 本项目没有」，现有两个域都只认一种单位，且都没有「没有」这一档。按影响排序：

1. **答案空间缺「无」与「组合」两档（主要）。** 「SM4 密钥扩展用哪个块」在仓库里没有原子块（`block-index.json` 中 sm4 只有 linear_transform/round_func/sbox），模板是 32 次空循环，`demos/procedures/` 也只有 SM4-Round、SM4-Sbox。正确答案是「没有现成的，要用这三块自己搭」。任何只收块类型列表的 `expect` 都写不出这个答案，系统返回 hkdf_expand 也无从判错。
2. **问法后缀本身不是问题。** 本席把两套块集问法加「用哪个块」实跑（`opus5-nospace.txt`）：主集 30/30 → 加空格后缀 30/30；hard 集 29/30 → 29/30。任务式措辞不降分。
3. **分词缺陷：中文紧贴拉丁词元时拉丁词丢失。** `ECB用哪个块` 无命中，`ECB 用哪个块` 第 1 为 mode_ecb_decrypt；`SHA-256用哪个块` 第 1 为 pbkdf2。主集无空格后缀掉 1 条（`16 字节密钥算 MAC用哪个块`）。真实用户多半不打空格，现有评测集全部带空格，这个缺陷对评测不可见。
4. **词汇缺口**（「校验和」→ verify 类）属术语表问题，可按 `search-terms.ts` 现有做法补，不需要新判据。

文档域路径前缀判据本身没坏；「用哪个块」被送进文档域答非所问，是路由问题，不是文档判据单位问题（路由逻辑未核验）。

## Q2 「先补索引」顺序对不对

**结论：不对。应先定判据（含「无」档），再决定补不补索引；而且按本席分档，补模板进索引对答案几乎没有净收益。**

证据：

1. **单块包装模板补进去只制造重复命中。** 20 个单块模板的唯一内容就是一个已在索引里的原子块（Q0 第 1 条）。本席把 26 个模板的中文名加「用哪个块」实跑（`opus5-template-probe.txt`）：有链的模板里，大多数问法已经在前五命中该链上的原子块（aes_round、ntt_vec、pq_cbd、hmac_sha256、zuc_keystream、sm4_round 等）。模板补进去，前五会出现「proc_hmac_sha256」和「hash_hmac」两条指向同一个块的结果。
2. **会把错误答案变成高分答案。** `proc_sha256_hash` 名为 SHA-256 但只做填充；`proc_mlkem_keygen` 只做 NTT(CBD)；`proc_mode_gcm` 没有 GHASH。这类模板名字与问法完全同词，补进去后会排第一，用户搭出来算不对。EVIDENCE §6 已推翻「补了就有正确答案」，本席补充：失效面不止 8 个，至少 10 个（8 + sha256_hash + sm3_hash，keygen 另计）。
3. **真正缺的对象是演示工作区，不是模板。** `demos/procedures/` 有 54 个文件，其中 SHA256-Hash、GCM-Encrypt、HKDF-SHA256、ML-KEM-Encaps 等在 `demos/tests.json` 登记了 py/js 用例，是经向量回归的完整算法。「GCM 怎么搭」「HKDF 用哪个」的可信答案是这些演示，而它们两个检索域都不收。
4. **连带改动。** 模板进契约要改 `scripts/verify-templates.ts:310` 的枚举口径和 362–367 行「重合恰好 3 个」断言，`BLOCK-IO-CONTRACT.json` 键数从 257 变化，`CONFORMANCE-INVENTORY.md:21` 的 283 去重口径要重写，块检索基线全部重登记。稿件锚在 tag v2.0.0 = 222，不受影响（EVIDENCE §2 结论成立，本席未独立复算 tag 树）。

若一定要补索引，次序应是：先给模板加成熟度字段并把 sha256_hash/sm3_hash/keygen 的名称或注释改实，再考虑收录；更值得收录的是带 tests.json 登记的演示工作区。

## Q3 任务式问法能否做成自动判据

**结论：能做，但只能做「封闭答案集 + 可判拒答」的那一半；「答得对不对」的另一半必须走 §173 式人工标注，不能用覆盖度代理。**

证据与理由：

1. **块域的自动判据已被证明可复算。** 加后缀不降分（Q1 第 2 条），说明问法形态不是瓶颈，`expect` = 块类型列表的判据可以原样承载任务式问法。
2. **需要扩的是 `expect` 的取值，不是判据算法。** 每题的期望答案写成三选一：`blocks: [...]`（任一进前五即中）、`demo: "procedures/X.json"`、`none: true`（期望拒答或只给组件块并提示「需自行组合」）。三种都能机器判，且都钉在仓库现有对象上。`none` 档是把 SM4 密钥扩展、AES 密钥扩展这类问题变成可失败用例的唯一办法。
3. **文档域覆盖度不能当判据。** EVIDENCE §4：覆盖度 0.78–1.00 的作答答非所问；§1：首句可用率 16.8%，off-topic 占 29.5%。覆盖度高与答对不相关，用它做任务式问法的判据就是自欺。文档域的任务式问法只应断言「被路由到块域或拒答」，不断言答案内容。
4. **不自欺的落地方式。** 评测集与调参分离（先冻结问法与期望再看结果）；必须含 `none` 题和无空格变体；读数只报命中率与拒答准确率，不报覆盖度；答案正确性另由人工抽检，κ 按 §173 已有流程计算。

## Q4 只下一道命令

**命令：**

```bash
npx tsx scripts/ai-helper-r3-probe.ts "SM4密钥扩展用哪个块" "SHA-256用哪个块" "ECB用哪个块" "GCM认证加密用哪个块" "ML-KEM封装用哪个块"
```

即把 EVIDENCE §4 的对照组与实验组问法去掉中文与拉丁词之间的空格重跑。

**能证伪什么：** 证伪「任务式问法的主要障碍是答案单位/索引缺模板」这一前提。本席已跑出其中两条：`ECB用哪个块` 无命中、`SHA-256用哪个块` 第 1 为 pbkdf2，而加空格后正常。若对照组（GCM、ECB）在无空格时也失败，则 R3 的第一优先级是查询分词，不是判据或索引；补索引在这些问法上不会有任何效果，因为拉丁词元在进入打分前就丢了。反之若对照组无空格仍命中，本席对分词缺陷的判断就被推翻，只剩「ECB/SHA-256」两个个例。

## 汇总

| 问题 | 本席结论 | 与既有推荐 |
|---|---|---|
| Q1 | 主要矛盾是答案空间缺「无/组合」档；问法后缀不降分；分词有缺陷 | 不同于「单位不匹配」 |
| Q2 | 先定判据；模板多为单块包装或名实不符，补索引收益近零、风险实在 | 反对提案「先 C」 |
| Q3 | 块域可自动判（扩 expect 三档）；文档域只判路由/拒答，内容走人工 | 部分同意 |
| Q4 | 无空格任务式问法重跑 | — |
