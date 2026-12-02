# R8 评审结论

- **Q1：用索引 `objectType`。** 构建器已基于契约、模板注册表、其他注册项分类，校验不应再导入 Blockly（`scripts/ai-helper-blocksearch.ts:183-190,221-244`）；现索引已有字段（`out/block-index.json`）。
- **Q2：`blocks` 内加 `unit: atomic|composition`，不扩 `kind`。** legacy 标 `unspecified`，不臆测；q04/q05 已属组合但仍在 blocks 档（`TASK.md:20-21`）。
- **Q3：严格匹配。** atomic=contract，composition=template；native（如 `text`、`controls_if`）两档均拒收。类型可机器判，题意合理性需人审（`TASK.md:26-27,34-36`）。
- **Q4：删 `cmac_mac`，留 `hash_hmac`。** 不换 `cmac_subkeys`（输出 K1‖K2，并非 MAC；`RESULTS.md:3751-3753`）；无 `proc_cmac`（`TASK.md:30`）。明确记录 q01 基线变化。
- **Q5：按 atomic/composition 分报，禁跨层 OR 命中。** 当前任一 expect 命中即算 hit（`scripts/ai-helper-blocksearch.ts:390-406`），会掩盖层级；单题仅标一种 unit。
- **Q6：索引增字段不要求索引逐字节不变；五套重跑，未迁移题的 top5/score 与题集保持不变，变更项单列。** `witness.indexBlockTypes` 比的是类型数（当前 400），不是字段；但 `out/none-probe-queries.json` 中 358 已过期，须更新（`scripts/ai-helper-eval-expect.ts:87-95,359-360`；`out/none-probe-queries.json:13`）。absence carrier 与 h12 同因迁移、分属不同数据集，须分别复验；absence 当前无消费点（`RESULTS.md:14986-14988`）。

**本次未核实：** 未运行五套评测、门禁及 absence 样本。