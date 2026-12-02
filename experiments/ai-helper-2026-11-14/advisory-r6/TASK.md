# R6 评审：冻结题集的三条未命中，是改题集、改排序，还是别动？

只读评审，**不要修改任何项目文件**；结论写进 `advisory-r6/seat-<你的模型名>.md`（≤600 字）。

## 1. 背景（已定事实）

- 块索引口径 2026-12-02 改为「契约键 ∪ 已注册块」= 400 块（契约 288 + 26 个 `proc_*` 模板 + 86 个原生块），已提交 `b1b2198`。回退原因：只按契约建索引会把用户能拖进工作区的模板块答成「库里没有」。
- 五套检索题集是 2026-11-25 owner 裁定后冻结的（`experiments/ai-helper-2026-11-14/out/blocksearch-queries*.json`），题集里的 `expect` 是**人工签核**内容，不是测试断言。当前五套读数：主集 **27/30**、hard 29/30、holdout2 14/15、holdout3 9/10、holdout4 8/10；后四套与 11-26 逐位相同，只有主集掉了 3 条。
- 归因实验：同一棵树上把索引换成「仅契约 288」重跑主集，**同样 27/30、同样三条未命中**。所以不是本次口径引入。
- 这三条的真实根因（2026-12-02 实查，**推翻了「q12 是排序问题」的初判**）：

| 题 | 查询 | 过滤 | 现行 expect | 实测 top5 | 根因 |
|---|---|---|---|---|---|
| q04 | AES-GCM 加密 | in/out=Bytes | `gcm_encrypt` | aes_encrypt_block, ascon_encrypt, rsa_encrypt, aes_decrypt_block, aes_key_expand | `gcm_encrypt` 已退契约（仍注册为废弃身份），工具箱里没有 |
| q05 | AES-CTR 计数器模式加密 | in/out=Bytes | `mode_ctr_encrypt` | ccm_ctr, gcm_gctr, aes_encrypt_block, aes_decrypt_block, aes_key_expand | 同上，`mode_ctr_encrypt` 已退契约 |
| q12 | SHA-256 压缩函数 | out=IntList | `hash_sha256_compress` | hash_sha512_compress, hash_sha1_compress_w, hash_sha512_compress_w, hash_sm3_compress, pq_compress | **不是排序**：该块契约输出是 `Words32`，题面过滤写 `IntList`，被结构过滤排除。把过滤改成 `Words32` 后它排第 1（score 57.96，第 2 名 50.82） |

- 评分口径：`blocks` 档 `hit = top5 与 expect 有交集`（OR 语义，q01 只命中两个期望块之一时算 hit）。所以往 expect 里加「同样是正确答案」的块会改变 hit。
- 可用的替代证据：
  - `gcm_encrypt` 的替代演示 `demos/procedures/GCM-Encrypt.json` 实际用块：aes_encrypt_block / gcm_j0 / gcm_gctr / gcm_inc32 / gcm_ghash + data_*；
  - `mode_ctr_encrypt` 的替代演示 `demos/procedures/Mode-CTR.json` 实际用块：aes_encrypt_block / data_bytes_increment / data_bytes_xor / data_bytes_slice / data_bytes_concat / data_byte_length / data_block_count / ctrl_iterate；
  - `src/blocks/deprecated.ts` 里这两个身份仍有 replacement + demo 登记。
- 规格里的硬规则（`proposals/R3-TASK-SET-SPEC.md`）：`requiredBlocks` 必须由工具从 demo 文件提取核对、不许手写；题集 expect 的改动属于口径变更，先出提案由 owner 裁定。
- 现行 `blocks` 档 v2 格式支持 `source` / `signedBy` 字段；五套旧集是裸 `string[]`（legacy，无签核字段）。

## 2. 要回答的问题

1. **q12**：把 `out` 从 `IntList` 改成 `Words32`（与契约一致）算「改题面」还是「修夹具」？有没有别的正解（改 expect 到别的块 / 保持不动并登记为已知缺陷 / 改排序）？给出你选的方案与理由。
2. **q04/q05**：expect 应该怎么迁移？候选：
   - A 换成替代演示的原子块集合（如 q04 用 aes_encrypt_block + gcm_ghash 等）；
   - B 保留旧复合块并追加原子块（OR 语义下两者都算对）；
   - C 不动题集，改检索排序让旧复合块回到前五；
   - D 别的写法（例如把题面改成能落到具体块的问法）。
   明确给出你选哪个、expect 的逐项值、以及「为什么这不是拟合」。
3. **是否「都做」**（改题集 + 改排序）：在 q12 根因已查清为类型过滤之后，「改排序」这一腿还有必要吗？如果没必要，说清；如果仍建议动排序，指出具体改哪里、影响面（五套题集、其它检索消费方）。
4. **验收判据**：改完后必须满足哪些可复核条件，才能证明这不是「把题集改成能过」？至少给出：命中依据（必须能回指 demo/工具箱块）、五套读数前后对比方式、逐题名次快照、签核字段怎么填、要不要第二人复核。
5. **最大风险**：一句话。

## 3. 边界

- 只读：不改代码、不改题集、不跑写操作。
- 结论必须能指到上面的事实或仓库文件；不确定的写「未核实」，不要猜。
