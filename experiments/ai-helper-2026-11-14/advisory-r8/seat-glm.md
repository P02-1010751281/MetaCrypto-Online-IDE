# R8 设计评审：答案单位（席位 glm，只读）

**总结论**：方向成立，值得做；草案有四处要先改。①`objectType` 已在工作区落地（未提交），不是「要不要加」而是「怎么收口」；②`legacy` 不能默记 `atomic`；③跨层 OR 应禁止；④q01 换 `cmac_subkeys` 会让读数变化，必须单列记账。

**Q1 放哪**：放索引条目。证据：`scripts/ai-helper-blocksearch.ts:237-240` 已在构建期算出 `objectType`（`contractSet`→`contract`、`TEMPLATE_REGISTRY`→`template`、其余→`native`），`block-search.ts:47` 已声明类型；索引实测 288/26/86。构建脚本本就引 Blockly，校验器只读 JSON，不拉 `blockly/core`，比另读 `TEMPLATE_REGISTRY` 干净。无需第三处。

**Q2 放哪**：`unit` 放 `expect` 内（它是答案属性，不是查询属性）。词用 `atomic/composition` 可；`legacy` 记 `unspecified`，不得默认 `atomic`——否则等于替出题人签核。`kind` 不扩四档：`demo` 档已承接「怎么搭」，四档会让互斥判定（`eval-expect.ts:171-177`）多一层组合。

**Q3 强度**：`unit` 声明了就严格一致（机器可判）；`legacy` 只查「在索引里」（现状）。86 个原生块在 `atomic` 档：`text/controls_if` 属脚手架，不该作答案；但 `cmac_mac` 等 12 个兼容身份在索引里是 `native`（实测 `cmac_mac objectType=native`），按草案会被拒。建议 `atomic` = `contract`，兼容身份另标或显式拒绝并写明理由，别静默归 `native`。

**Q4 q01**：删 `cmac_mac` 留 `["hash_hmac"]`。`cmac_subkeys` 是子密钥步骤，不是「算 MAC」的答案单位，换它等于改题意。读数：原「部分命中」→「全命中」须在 RESULTS 记为「题目收口引起的读数变化」，不并入检索改进。

**Q5 报告**：拆两行。现 `blocksHitRate=1`（`track-blocksearch.json`）把 28 原子 + 2 模板混算，掩盖层级。跨层 OR 应禁止：`atomic` 题命中模板不算对，反之同理，否则 `unit` 失去判据意义。

**Q6 验收**：不变项——五套 `queries` 原字节、`track` 的 `top5` 与 `score`、`absence-cases` 期望。`absence-cases` 的 `mode_ctr_encrypt` carrier 与 h12 不同案：前者是负例「不该报缺席」，后者是检索期望，迁移要分开记。`witness.indexBlockTypes` 现值 358（`none-probe-queries.json:13`）≠ 当前 400，加字段不改变块数，但该题已过期，须重出而非靠加字段修复。

**本次未核实**：`verify:all` 当前是否全绿；`absence-cases` 迁移后 TP/FP 读数；q01 改动后 `track` 实际 `top5`；`cmac_mac` 在 `native` 下是否应显式拒绝的最终裁决。
