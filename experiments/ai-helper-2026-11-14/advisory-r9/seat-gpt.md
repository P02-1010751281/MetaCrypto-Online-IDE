结论：A 可按对象层级标注；B 要测三类负例前提，不能只验 absence。

- **Q1**：`atomic` 应指单个 contract，而非“原语”；整算法块 `mldsa_sign` 仍是单对象。已核题中无须改 composition 的明确例子；composition 是 procedure 模板。依据：规格只把模板定义为 composition（R3-TASK-SET-SPEC.md:49-60）；`mldsa_sign` 为 contract（block-index.json:10487-10488）。q18–24、q30 是单块期望，非模板。（blocksearch-queries.json:188-255,308-315）
- **Q2**：建议改名 `single-block` / `procedure`，不增档；校验器仍严格映射 contract/template，拒 compat/native。当前映射证据：ai-helper-eval-expect.ts:178-185。
- **Q3**：三席逐题一致且签核者非补 expect 者时可接受；仅有字符串不够审计，应记席位/题号；暂无记录则保留 DTY。依据：R3-TASK-SET-SPEC.md:262-268；TASK.md:5-7。
- **Q4**：正例验 `function-missing` 且缺词覆盖；负例验 absence=null。`satisfied` 还须 carrier 命中正常检索前五；不可查 absence.existingBlocks（无 absence 时不存在）。另以辅助判据确认 `no-function-term` 确无登记功能词、`no-named-algorithm` 确无已识别算法名，防错标样本空跑。（absence-cases.json:4-28；block-search.ts:334-392）
- **Q5**：只填 unit 不应改变查询、索引、前五/分数/hit；索引 400 与 witness 计数应不变。v2 的 unit 分列会变，须留改前逐题 top5、score、hit 与分列作对照。（ai-helper-blocksearch.ts:391-410,470-500；track-blocksearch.json:18-38）
- **Q6**：逐题声明并由校验器验层级最可靠；全局默认会误标，自动按题意推断缺少可证明依据。规格亦明确档位选择需人签。（R3-TASK-SET-SPEC.md:262-268,282-287）

本次未核实：90 题全量复核、R9签核记录、接线后测试/评测实跑。