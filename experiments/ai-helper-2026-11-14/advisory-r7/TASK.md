# R7 任务书：D′（模板签名入检索）设计评审（只读）

## 决定与约束

- owner 2026-12-02 17:30 批 Kimi 案：q04/q05 的 `expect` 换成完整模板 `proc_mode_gcm` / `proc_mode_ctr`，
  `signedBy` = `DTY`（仓库既有签核记录里的 operator，见 `experiments/ai-helper-2026-11-14/p4/signoff/`）。
- 前置是「模板签名入索引」。上一轮以为注册表已声明返回类型，实测不成立（事实 1–2），故先把设计交三席。
- **只读**：不改文件、不跑 eval、不做 git 写操作。报告写 `experiments/ai-helper-2026-11-14/advisory-r7/seat-<席位>.md`，
  ≤600 字，不确定的显式写「未核实」。

## 事实（均已实测）

1. `TemplateInfo`（`src/blocks/procedure/blocks/shared.ts:264-269`）字段为 `name/paramName/paramType/category/params`，
   **没有返回类型**；`grep -rn returnType src/blocks/` 为空。
2. 参数类型词表 `CRYPTO_PARAM_TYPES`（同文件 15-18）只有 7 个：`bytes int int_list poly seed key message`。
3. 契约 check 词表 12 个：`BigPoly Bits Boolean Bytes FftPoly I64 IntList Number RandomStream SBox String U64 Words32`。
   两套词表不同源。
4. 模板块是定义块：`BODY` 语句输入、`RETURN` 值输入 `.setCheck(null)`、无输出连接；参数是文本字段 + 类型下拉
   （`src/blocks/procedure/blocks/template-blocks.ts:58-61`）。
5. 索引 400 块 = 契约 288 ∪ 已注册 112（26 `proc_*` + 86 原生）；非契约块 `inputs=[] / outputCheck=null`
   （`scripts/ai-helper-blocksearch.ts:196-203`）。
6. 过滤语义：`in` 要求 `type===1` 且 check 命中，`out` 要求 `outputCheck` 含该名，大小写不敏感
   （`src/services/ai-helper/block-search.ts:139-176`）。
7. 界面暴露输入/输出类型过滤（`src/components/ai-helper/BlockSearchPanel.vue:186-187`）。
8. 五套读数：主集 28/30（q04/q05 未命中）、hard 29/30、holdout2 14/15、holdout3 9/10、holdout4 8/10。
   **只有主集有 in/out**（30 条里 28 条），其余四套零过滤。
9. 三题的期望块都已退役：`gcm_encrypt`、`mode_ctr_encrypt`、`cmac_mac`（q01）；hard 集 h12 也期望 `mode_ctr_encrypt`。
10. 模板块的返回表达式两种形态：`returnChain`（根块类型可查契约 `outputCheck`）与 `returnState`（序列化状态，
    多为 `variables_get` 指向函数内变量，如 ML-KEM Encaps 的 `ret`）——后者静态看不出类型。

## 29 个模板（名字 [参数:类型]，从代码机械提取）

```
crypto_encrypt_func  [message:bytes, key:bytes]
crypto_decrypt_func  [ciphertext:bytes, key:bytes]
crypto_hash_func  [message:message]
proc_aes_round  [state:int_list]
proc_aes_last_round  [state:int_list]
proc_aes_key_schedule  [key:bytes]
proc_sm4_round  [state:int_list]
proc_sm4_key_schedule  [key:bytes]
proc_sha256_hash  [msg:message]
proc_sm3_hash  [msg:message]
proc_hmac_sha256  [key:bytes]
proc_sm3_hmac  [key:bytes]
proc_pbkdf2  [password:bytes]
proc_hkdf  [ikm:bytes]
proc_md_iterate  [iv:int_list]
proc_sponge_duplex  [state:int_list]
proc_mlkem_keygen  [seed:seed]
proc_mlkem_encaps  [ek:bytes, m:bytes]
proc_zuc_keystream  [key:bytes]
proc_mode_ecb  [data:bytes, key:bytes]
proc_mode_cbc  [data:bytes, key:bytes, iv:bytes]
proc_mode_ctr  [data:bytes, key:bytes, nonce:bytes]
proc_mode_gcm  [key:bytes, iv:int_list, aad:int_list, msg:bytes]
proc_ntt_vec  [vec:int_list]
proc_pq_cbd  [seed:seed]
proc_pq_mat_mul  [mat:int_list]
proc_pq_sample  [seed:seed]
proc_pq_vec_add  [a:int_list]
proc_pq_vec_sub  [a:int_list]
```

## 两个待选方案

- **P1 复用插槽字段**：`TemplateInfo` 加 `returns`，加「域类型 → 契约 check」归一表；索引构造器给非契约块
  合成 `inputs` / `outputCheck`。检索内核与界面不改。
- **P2 显式签名**：`IndexEntry` 加 `signature { params, returns }`，`search` 在无插槽时用签名满足 in/out 过滤；
  界面把筛选项标成「函数签名」。内核、单测、面板文案都要改。

## 问题（逐条作答）

- **Q1** P1 还是 P2？若 P1，把「函数签名」写进 `inputs`/`outputCheck` 会不会误导后续消费者
  （缺席判定、缺块工单、面板文案都读这两个字段）？
- **Q2** 7 → 12 词汇怎么映：`bytes/int/int_list/poly/seed/key/message` 各给一个目标名或「不参与过滤」？
  哪条映射是猜的，宁可让该模板不被该类型过滤命中？
- **Q3** 多返回值（`proc_mlkem_keygen`、`proc_mlkem_encaps` 的 `ret`）怎么表达？`out=Bytes` 该不该命中？
- **Q4** 定义块出现在「输入 Bytes」筛选下，界面要不要另行标注，怎么标才不让人以为有 Bytes 插槽？
- **Q5** q01（`cmac_mac`，期望两项 `hash_hmac` + `cmac_mac`）与 h12（`mode_ctr_encrypt`）是否同案换
  `proc_cmac` / `proc_mode_ctr`？若换，q01 两项怎么落。
- **Q6** 验收口径：我要跑什么；哪些必须逐字节不变；`absence-cases.json` 要不要重跑；legacy 裸数组切 v2
  报告格式能否接受；`DTY` 作 `signedBy` 是否满足「不是补 expect 的人」（补 expect 的是本会话）。

Q6 的现状：主集与四套 holdout 是 legacy 裸数组；填 `source`/`signedBy` 会让报告从 v1 切 v2（见
`experiments/ai-helper-2026-11-14/RESULTS.md` §「legacy 与 v2」相关段落）。
