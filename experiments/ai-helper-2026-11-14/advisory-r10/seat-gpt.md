# R10 审查：GPT 席（只读，2026-12-02）

待审对象：`tests/unit/absence-cases.test.ts` 新增断言、`out/absence-cases.json` 的 AES-CTR carrier 改动、`RESULTS.md` §216（当时版本）。

## 逐条结论

Q1 **不成立**：`syn` 全小写，`wanted`、`includes` 与判据取法相同（absence-terms.ts:58-68、block-search.ts:376）；但 `algos` 用族级（absence-cases.test.ts:74-88），判据按 `queryMarkers` 收窄为 precise（block-search.ts:357-359）→ sha2 类假绿；每条 carrier 又比判据的 ∃一块严 → 可假红。

Q2 **成立**：「SHA-256 填充」的 carrier 写 `hash_sha512_pad` 仍全绿（sha2 族、含 sha-512/pad，不在 sha-256 的 precise 集），即 block-search.ts:354-356 注释要防的错配。

Q3 **不成立**（恒真但非空转）：18 条 satisfied 实测均 wanted=1、algos=1；它防样本错放 `why`，应保留并改核 precise，不必删。

Q4 **正确**：两 carrier 均含 aes/加密/encrypt，`proc_mode_ctr` 三者皆无。

Q5 **有三处超出**：RESULTS:15251「不另写一套匹配」不实；15265「8 个」实测带 `encrypt` 仅 7；15284 变异无产物、15294 全量为两次运行拼接，不可复核；15291「五套读数不变」非实测（absence-cases.json 唯一消费者即本测试）。

Q6 **成立**：RESULTS:15247 漏「点名算法」；「已记为已知局限」在 §215 无记录；测试头注释同 Q5 不符。

**结论：不可提交** —— 先改 Q2（算法归属改用 precise 或导出判据 predicate，补 sha2 阴性对照）与 Q5 措辞/读数。
