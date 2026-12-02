# R9 Kimi 席

结论：90 题可按「单个契约对象」声明，但不等于题意已复核；缺席集已接线，分支断言仍不足。

**Q1**：规则成立仅因现行 `atomic=contract`，不能证明答案正确；待声明题无应改 `composition`。q18–q24、q26、q29、q30 的 RSA/ECDSA/SM2/ML-DSA 等整算法黑盒仍是单块，不是模板组合（R3-TASK-SET-SPEC.md:49-60；javascript/mldsa/blocks.ts:81-85）。

**Q2**：`atomic` 确会误示「不可约」。建议改为 `contract/template`，与 `objectType` 同名并严格校验，不加第三档；基元/整算法是另一维（ai-helper-eval-expect.ts:179-185）。

**Q3**：可用 R9 作签核记录，但「三席一致」须三份报告实际一致后填写；`DTY` 仅本人实签才保留，不虚拟并列。owner 授权见 TASK.md:5，独立签核要求见规格:262-268。

**Q4**：正例须断言 `reason=function-missing`、`witness` 等于当前块数，现测试已做到（absence-cases.test.ts:75-79）。`satisfied` 应查 carrier 在 `existingBlocks` 且确实在该算法语料中接住对应功能，勿限前五（Falcon 采样反例，block-search.ts:238-240）；另两支分别断言功能词表未匹配、已登记算法名未匹配，且 carrier 为空。现测试对 satisfied 仅核声明存在（:99-104），尚未核承载。

**Q5**：hit、top5/score、recall、索引及现有 witness 应不变；unit、分桶、签核字段与 v1→v2 会变，须先留前后逐题及汇总差分（ai-helper-blocksearch.ts:395-410,438-494）。none 的 witness 只随索引块数变化（ai-helper-eval-expect.ts:299-313）。

**Q6**：更干净的终态是取消重复 unit，由 expect 各项 `objectType` 派生并拒绝混层；代价是 schema/报告迁移，且签核须覆盖 expect 与层级。全局默认或按查询猜均不可。

本次未核实：未跑 eval/测试；第三席与 DTY 实签；声明后的实际报告差分。
