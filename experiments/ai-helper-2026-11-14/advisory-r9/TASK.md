# R9 任务书：90 条旧题的答案单位声明 + 缺席样本接线（只读评审）

## 背景

owner 2026-12-02 20:31 指示：**对抗审查约等于人工复核**，同意用对抗审查为那批旧题定性；
同时要求把 `absence-cases.json` 真正接进测试。R8 已落地：索引 `objectType`
（contract 288 / template 26 / compat 12 / native 74）、`expect.blocks.unit`、层级校验、报告拆行。

## 现状

- 已声明单位 5 条：q01 `atomic`；q04/q05/h12 `composition`。
- 待声明 90 条：主集 27、hard 28、holdout2 15、holdout3 10、holdout4 10。
  它们的 `expect` 都是裸 `string[]`，且每一项现在都落在契约键上（`cmac_mac` 已删）。
- 契约里既有基元（`aes_add_round_key`、`hash_hmac`），也有**整算法黑盒**
  （`rsa_sign`、`ecdsa_sign`、`mldsa_sign`、`sm2_encrypt`…）。procedure 模板则是「能由基元搭出的组合」。
- `absence-cases.json`（schemaVersion 2）：positives 2 条（应报缺席 + `missing` 词）、
  negatives 22 条（不应报缺席；`why` ∈ `satisfied` / `no-function-term` / `no-named-algorithm`，
  `satisfied` 带 `carrier`）。文件描述自称「block-search.test.ts 逐条跑」，实际**没有任何测试读它**
  （`grep -rn absence-cases tests/` 为空，RESULTS §211.8 也记了这一点）。

## 主线程草案

A. **90 条按规则机械声明 `unit: 'atomic'`**，`source` 沿用「题集 v1（2026-11-25 冻结，出题人未署名）」，
   `signedBy` 写「对抗审查 R9（三席一致）」。
B. **把 `absence-cases.json` 接进单测**：
   positives → `searchWithAbsence().absence != null` 且 `missingFunctions` 覆盖 `missing`；
   negatives → `absence == null`，且 `why === 'satisfied'` 时前五必须含 `carrier` 之一。

## 问题（逐条作答）

- **Q1** 「`expect` 全在契约键上 ⇒ 单位就是 `atomic`」这条规则成立吗？有没有旧题其实该标
  `composition`（期望是 `mldsa_sign` 这类整算法黑盒算不算「组合」）？请点名具体题号。
- **Q2** `atomic` 这个词是否掩盖了「契约里也有整算法黑盒」这一层？要不要改成
  `single-block` / `procedure`，或加第三档？给出你选哪种与理由（要能落到校验器）。
- **Q3** `signedBy: '对抗审查 R9（三席一致）'` 可接受吗？规格 §4.2 第 5 条写的是人签核，
  owner 已声明对抗审查≈人工。或者该保留 `DTY`、或两者并列？
- **Q4** B 案的判据够不够：positives 只查「报缺席 + `missing` 覆盖」够吗？negatives 的
  `carrier` 该查前五还是查 `absence.existingBlocks`？三个 `why` 分支各该断言什么才不是空跑？
- **Q5** 验收：90 条声明后哪些读数必须逐字节不变（hit 是否应不变？v2 报告的 `unit` 字段会变、
  `blocksAtomic` 分列会变），哪些必须先记录再接受？`witness.indexBlockTypes` 会不会受影响？
- **Q6** 有没有比「逐题写 unit」更干净的终态（例如 unit 由查询侧全局默认推到某档、或由校验器按
  题意自动推）？若更干净，代价是什么（要能保证不误标）。

## 约束

- **只读**：不改文件、不跑 eval、不做 git 写操作。报告写
  `experiments/ai-helper-2026-11-14/advisory-r9/seat-<席位>.md`，≤600 字，结论先行，逐条对应，
  末尾列「本次未核实」。不确定的写「未核实」，不要猜。
