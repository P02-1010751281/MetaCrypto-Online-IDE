结论：不应把“整算法”误作 composition；90 条可机械声明 atomic，但须由独立审查签核，不能以字符串命中代替题意判断。

- **Q1**：规则仅在 `atomic` 定义为“单个契约对象”时成立，不等于原语。q18–q23（RSA/ECDSA/ECDH/X25519/SM2）及 q30（ML-DSA）均是单项答案；即使是整算法黑盒，也不因此成为组合。契约含 `mldsa_sign`（`BLOCK-IO-CONTRACT.json:6350`），而 composition 专指 procedure 模板（`R3-TASK-SET-SPEC.md:49-60`）。q04/q05/h12 已声明 composition，不在待声明 90 条中（`blocksearch-queries.json:42-70`; `blocksearch-queries-hard.json:106-117`）。
- **Q2**：保留 `atomic/composition`，不加第三档；明确 atomic=一个 contract 索引对象（可为整算法块），composition=template。换 `single-block` 也不能区分原语与黑盒；校验仍按 `objectType`：contract/template（`ai-helper-eval-expect.ts:179-185`）。
- **Q3**：可用“对抗审查 R9（三席一致）”，前提是三席共识有记录，且签核者不同于补写 expect 者（规格要求：`R3-TASK-SET-SPEC.md:262-268`）。owner 已认可对抗审查约等于人工（`TASK.md:5`）；不应无证保留 DTY。
- **Q4**：正例还断言 `reason=function-missing`。反例 `satisfied`：无 absence 且前五命中 carrier；查 `existingBlocks` 不保证前五。`no-function-term` 应核实该题功能词未登记（实现确实以 FUNCTION_TERMS 为门：`block-search.ts:375-390`）；`no-named-algorithm` 应核实题面无已知算法名，分别用“按位与”与无效词样本防止空跑（`absence-cases.json:155-168`）。
- **Q5**：只改标注时逐题 query、top5/score/hit、索引计数及 witness 应逐字节不变；命中率也应不变。v2 的 unit 与 `blocksAtomic`/`blocksLegacyAtomic` 分桶会变，整份报告不可要求字节相同。索引当前 400（`RESULTS.md:14935-14944`）；脚本按 unit 分列（`ai-helper-blocksearch.ts:438-479`）。
- **Q6**：可由索引 objectType 生成候选 unit，但保留逐题声明与签核；自动推导只能验证对象层级，不能判断题意是否应答单块、模板或演示（规格：`R3-TASK-SET-SPEC.md:282-287`）。

本次未核实：三席实际签核记录；标注后五套报告逐题对比；absence-cases 接线后的真实测试读数（当前未接线：`RESULTS.md:14986-15010`）。
