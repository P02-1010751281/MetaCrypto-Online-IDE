# R7 预演：模板签名接进检索的两种落法（实测，未提交）

> 这是**预演**，不是正式读数。工具：`.tmp-build/sim/`（gitignored 的 scratch 入口，用同一 kernel
> `src/services/ai-helper/block-search.ts` 在同一份产品索引上跑五套题集）。没有重建仓库索引、没有跑
> `npm run …eval`、没有改任何仓库产物；`patch.json` 的端口与返回类型是**按 proposed 映射**手工喂进去的。

## 1. 预演覆盖了多少模板

29 个 `_makeTemplateBlock` 调用的返回类型分两类（逐个从 `TEMPLATE_PREFILL` 的根块推，见下表）：

- **18 个可机械推出**（返回根块在 `BLOCK-IO-CONTRACT.json` 里有 `outputCheck`）：`proc_aes_round`、
  `proc_aes_last_round`、`proc_sha256_hash`、`proc_sm3_hash`、`proc_ntt_vec`、`proc_pq_cbd`、`proc_pq_sample`、
  `proc_pq_vec_add`、`proc_pq_vec_sub`、`proc_pq_mat_mul`、`proc_mode_gcm`、`proc_sponge_duplex`、
  `proc_sm4_round`、`proc_hmac_sha256`、`proc_sm3_hmac`、`proc_mlkem_keygen`、`proc_zuc_keystream`、
  `crypto_hash_func`。
- **11 个不能**（返回 `variables_get`，类型随函数体变量走，注册表里没有声明）：`proc_mode_ecb/cbc/ctr`、
  `proc_pbkdf2`、`proc_hkdf`、`proc_mlkem_encaps`、`proc_aes_key_schedule`、`proc_sm4_key_schedule`、
  `proc_md_iterate`、`crypto_encrypt_func`、`crypto_decrypt_func`。

预演实际覆盖 17 个：`seed`/`poly` 两族没定映射，`proc_pq_cbd`、`proc_pq_sample`、`proc_mlkem_keygen` 被排除；
`proc_mode_ecb/cbc/ctr` 的返回按 Bytes 手工喂入（与 GCM 同族，用于估影响）。映射用
`bytes→Bytes`、`int_list→IntList`、`message→Bytes`；`seed`/`poly`/`int` 不给（不猜）。

## 2. 关键发现一：只补端口修不好 q04

`proc_mode_gcm` 的显示文本是 `🔧 GCM（key/iv/aad/msg）`，兄弟模板都是 `🔧 AES-128-ECB/CBC/CTR（…）`。
只补端口不改文本时，q04「AES-GCM 加密」的排名：

| 名次 | 块 | 分 |
| --- | --- | --- |
| 4 | aes_decrypt_block | 13.20 |
| 5 | aes_key_expand | 13.20 |
| **6** | **proc_mode_gcm** | **13.20** |

13.20 与第 4/5 名同分，按块名字典序排在后面 → **不入前五，expect 改成它也命不中**。
把 GCM 标签改成与兄弟一致的 `🔧 AES-128-GCM（…）` 后，它跳到第 1（33.90）。q05 不需要改标签
（`proc_mode_ctr` 的标签本来就是 `🔧 AES-128-CTR（…）`），补端口后它从无到第 2。

## 3. 关键发现二：P1 会污染打分的五套基线

`TERM_FIELDS` 里 `input` 权重 2.2（`block-search.ts:80-92`），所以把签名写进 `inputs` 不只是「多一个过滤面」，
还多出一段可被打分的文本（`key Bytes iv IntList …`）。实测：P1 让 holdout3 的 t03 从
`pq_mat_vec_mul,bin_mat_inv,bin_mat_mul,proc_pq_mat_mul,proc_pq_sample` 变成
`pq_mat_vec_mul,proc_pq_mat_mul,bin_mat_inv,bin_mat_mul,proc_pq_sample`——**一条无类型过滤的题也被改了名次**。
P2（签名不进打分、只在过滤面用）不动这条。

| 方案 | 主集 top5 变动 | hard | holdout2 | holdout3 | holdout4 | 命中变化 |
| --- | --- | --- | --- | --- | --- | --- |
| P1 复用插槽字段 | 9 | 0 | 1 | 1 | 0 | 无（expect 未改） |
| P2 显式签名 | 9 | 0 | 1 | 0 | 0 | 无（expect 未改） |

两案的 holdout2 g05 都会变，原因是 **GCM 标签改名本身**（g05 的 top5 原本就有 `proc_mode_gcm`），
不是签名通路造成的。这一条要记在标签改名账上。

## 4. 对 q04/q05 的效果（预演）

- q04：`aes_encrypt_block, proc_mode_gcm, ascon_encrypt, rsa_encrypt, aes_decrypt_block` → expect 改
  `proc_mode_gcm` 后命中（第 2）。
- q05：`ccm_ctr, proc_mode_ctr, gcm_gctr, aes_encrypt_block, aes_decrypt_block` → expect 改
  `proc_mode_ctr` 后命中（第 2）。
- 主集按此推得 30/30；其余四套命中数不变（29/30、14/15、9/10、8/10）。

## 5. 预演的局限

- 没有真跑 eval / 没有重建索引 / 没有跑 `absence-cases`；命中数是按「top5 含 expect」手算的。
- 12 个返回类型未定的模板被排除在预演外，它们的真实影响要等 `returns` 声明定稿后重跑。
- 映射表是我提的草案，未签核；`seed`、`poly` 两族缺席，等于这两族模板在类型过滤下仍然不可见。