# R8 Kimi 席

结论：方向可批；但「加 objectType」已落地，别重做，直接读它。

- **Q1**：读索引字段，不引 `TEMPLATE_REGISTRY`。`objectType` 已在 `block-search.ts:43-47` 定义、`ai-helper-blocksearch.ts:237-241` 构造并写进双份索引（`out/block-index.json:45`）。TASK 事实 6「没有层级字段」过期。校验器只把该字段映成 `Map<blockType,objectType>` 进 `ExpectContext`（现仅 4 项，eval-expect.ts:87-96），无 Blockly 依赖；不必另开第三处事实源。
- **Q2**：`unit` 放 `expect` 内、与 `blocks` 并列；词沿用任务书 `atomic/composition`。legacy 记 `unspecified`：判分仍按 atomic 走，但报告里要看得出「未声明」，不能静默当 atomic 混进新读数。`kind` 不扩四档——demo 的对象是工作区（`R3-TASK-SET-SPEC.md` §2.2），与「模板」不是同一层；扩档会把三者再次混算。
- **Q3**：严格一致、非提示，否则补格无意义。但 `native` 桶不纯：`cmac_mac` 也落 `native`（索引 2416-2417 行），且 h02 仍期望它（hard 集 20-21 行）。先决：把退役块从 `native` 里分出，或全题集扫一遍 `native` 期望再定拦截面；其余 86 个真原生块在 atomic 档直接拒收。另注意 `crypto_encrypt_func` 等同名身份被标 `contract`（CONFORMANCE-INVENTORY:121），它们实为模板，严格规则下归不进 composition。
- **Q4**：删 `cmac_mac` 留 `["hash_hmac"]`。`cmac_subkeys` 只出 K1‖K2（索引 2484 行），不产 MAC，换它会把「算 MAC」记成「算子密钥」。读数口径 hit=OR 任一（ai-helper-blocksearch.ts:395,404），q01 的「部分命中→全命中」只动 `covered/missingExpected/meanExpectedRecall`，`hit` 与 30/30 不变；h02 的 cmac_mac 同案。
- **Q5**：拆 atomic/composition/unspecified 三行；30/30 会掩盖分层。禁跨层 OR：atomic 题命中模板不算对。
- **Q6**：holdout2/3/4 逐字节不变；主集与 hard 已是 v2，比「未改题 top5+score 逐项不变」，不比整文件。absence-cases 与 h12 同案迁 `proc_mode_ctr`；但该文件现无消费点（RESULTS.md:14986-14988），先接回测试再谈读数。`witness.indexBlockTypes` 读 `stats.blockTypes`（eval-expect.ts:360），加字段不改计数，400 不变（索引 14 行）。

本次未核实：未跑 eval、未跑 `verify:all`、未重建索引；proc_mode_gcm 的 GCM TC4/TC5 双语言结果按任务书记，未复跑；`native` 分桶的完整名单未逐条列。
