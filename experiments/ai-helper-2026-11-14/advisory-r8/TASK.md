# R8 任务书：「答案单位」收口设计评审（只读）

## 背景与已批准的决定

owner 2026-12-02 19:5x 批准 R7 后的四点收口：

1. `expect` 增加「答案单位」声明（原子块 / 组合）；
2. 校验器加硬规则：组合档每项必须是已注册模板，原子档每项必须是契约键；
3. q01（`cmac_mac`）收口，`absence-cases.json` 的 `mode_ctr_encrypt` carrier 一并迁；
4. 五套重跑、RESULTS 记账、`verify:all` 全绿。

## 事实（均已实测）

1. 对象分三层：**288 个契约原子块** + **29 个 procedure 模板身份** + **68 个 Demo 工作区**
   （`docs/standards/CONFORMANCE-INVENTORY.md:15-19`）。模板是「能由基元搭出的组合」，
   按块层原则（`src/blocks/deprecated.ts` 文件头「块层只保留不可约基元；能由基元搭出的组合下沉到 procedure」）
   它本来就不该是块。
2. `proc_mode_gcm` 已按 SP 800-38D §7.1 Algorithm 4 重写成原子组合（`H → J0 → GCTR → GHASH → C‖T`，
   GCM TC4/TC5 双语言通过，状态文档 §10）；`proc_mode_ctr/ecb/cbc` 同理。
3. 主集现有 28 条 expect 是原子块、2 条（q04/q05）是组合模板，全在同一个 `kind: blocks` 档；
   hard 的 h12 也已改成 `proc_mode_ctr`。
4. 期望值当前校验只查「在索引里」：`scripts/ai-helper-eval-expect.ts` 的 `checkIndexed()`
   用 `ExpectContext.indexed`（索引全部 blockType），**不区分对象层级**。
5. `ExpectContext` 目前只有 `indexed / currentIndexBlockTypes / registeredDemos / demoBlockTypes`
   （同文件 78-88 行），没有「某块属于哪一层」的信息。
6. 索引里已有可用于分层的现成事实：契约键 288 个、模板 26 个 `proc_*`（其中 21 个带 `signature`）、
   其余 86 个原生块；但索引条目现在**没有**显式的层级字段。
7. 规格 §2.2 的档位是 `blocks / demo / none`，其中「怎么搭」类意图归 `demo` 档；
   `blocks` 档内部不区分原子与组合（这正是要补的那一格）。
8. q01 期望 `['hash_hmac','cmac_mac']`，`cmac_mac` 已退契约；仓库**没有** `proc_cmac` 模板。

## 待评审的方案（主线程草案）

- 索引条目加 `objectType: 'contract' | 'template' | 'native'`（构造期已知，纯数据，不引 Blockly）；
- `expect` 的 `blocks` 档加 `unit: 'atomic' | 'composition'`；
- 校验器按 `unit` 查 `objectType`：`atomic` 必须是 `contract`，`composition` 必须是 `template`；
- 报告按 `unit` 分列命中（`blocks` 档内 atomic/composition 两个读数）；
- legacy 裸数组（无 `unit`）沿用现状，视为 `unit: 'atomic'` 但报告里标 `unit: 'unspecified'`。

## 问题（逐条作答，结论先行）

- **Q1** 分层信息放哪：索引条目加 `objectType`，还是让校验器另读 `TEMPLATE_REGISTRY`
  （会拉进 `blockly/core`）？有没有第三种更干净的位置？
- **Q2** `unit` 放 `expect` 内还是查询顶层？枚举用 `atomic/composition` 还是别的词？
  缺省（legacy）该记 `unspecified` 还是直接当 `atomic`？现有 `kind` 是否该扩成四档？
- **Q3** 校验规则强度：`unit` 与 `objectType` 必须严格一致，还是允许「组合档里既有模板又允许原子块」
  （即 unit 只作提示）？86 个原生块（`text`、`controls_if` 等）在 `atomic` 档算什么？
- **Q4** q01：删 `cmac_mac` 留 `["hash_hmac"]`，还是换 `cmac_subkeys`（契约原子块）？
  换的话 q01 从「部分命中」变「全命中」，这个读数变化该怎么记？
- **Q5** 报告：`blocks` 档命中率要不要拆成 atomic/composition 两行？30/30 这种总分会不会掩盖
  「不同层混在一起算一个数」？是否该禁止跨层 OR 命中（例如 atomic 题命中模板不该算对）？
- **Q6** 验收：哪些读数必须逐字节不变；`absence-cases.json` 与 h12 是否同案；`witness.indexBlockTypes`
  会不会因索引加字段而失效（现在是 400）？

## 约束

- **只读**：不改文件、不跑 eval、不做 git 写操作。报告写
  `experiments/ai-helper-2026-11-14/advisory-r8/seat-<席位>.md`，≤600 字，不确定的写「未核实」。
- 结论要能落到判据：要区分「值得做」与「机器可判」。
