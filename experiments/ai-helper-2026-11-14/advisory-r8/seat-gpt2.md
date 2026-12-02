结论：建议采纳“索引携带对象层级 + expect 显式 unit + 严格校验”；维持 blocks 三档，不把不同层级 OR 计为命中。

- **Q1**：`objectType` 放索引条目，由索引构建时标注；比校验器另读 `TEMPLATE_REGISTRY` 更干净，后者引入 Blockly 核心依赖（现加载上下文只读索引及 demo 登记：`scripts/ai-helper-eval-expect.ts:334-363`；模板身份与块层原则：`src/blocks/deprecated.ts:2-10`）。索引现无层级字段（任务书：`TASK.md:24-27`）。
- **Q2**：`unit` 放 `kind: blocks` 对象内，取 `atomic/composition`，是答案期望的语义而非查询条件；不扩 `kind`。新对象必填；旧裸数组保留 `unspecified`，勿伪标 atomic（裸数组当前被规范化为 blocks：`scripts/ai-helper-eval-expect.ts:302-316`）。
- **Q3**：严格匹配：atomic 只收 contract，composition 只收 template；native（如 `text`、`controls_if`）两档均拒绝，除非另设明确单位。否则“提示”会保留跨层误命中。此处可机器判对象归类，不代表能判组合语义正确。
- **Q4**：删 `cmac_mac`，只留 `hash_hmac`；不换 `cmac_subkeys`，它产子密钥、非 MAC（索引描述：`src/services/ai-helper/block-index.json:2396-2401`）。应如实记 q01 期望集变更导致旧命中率不可直比，不宣称修复后全命中；当前判据是期望任一项进前五即 hit（`scripts/ai-helper-blocksearch.ts:395-406`）。
- **Q5**：atomic/composition 分列命中率，并保留总计作辅助；禁止跨层 OR 命中。当前 OR 计分可掩盖层级误配（同上 395-406）；新增分层后主集 30/30 不足以证明单位判对。
- **Q6**：迁移 h12 与 absence carrier 同案处理：两者都指向已降格的 `mode_ctr_encrypt`；改为 `proc_mode_ctr`（模板与旧块关系：`docs/standards/CONFORMANCE-INVENTORY.md:15-19`；遗留载体：`RESULTS.md:15127-15128`）。仅增加索引元数据时 `witness.indexBlockTypes` 应仍为 400：校验读 `stats.blockTypes`，非字段数（`scripts/ai-helper-eval-expect.ts:338-360`；现值 `out/track-blocksearch.json:414-416`）。五套仍须全跑；未改集要求报告逐字节一致，改过的主集/hard 不可要求旧报告字节不变。

本次未核实：五套重跑结果、索引重建后的 400 是否保持、absence carrier 的具体消费路径；按只读约束未跑 eval。
