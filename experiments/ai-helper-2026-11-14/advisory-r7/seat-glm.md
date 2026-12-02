# R7 · GLM（seat-glm，只读）

> 出处说明：本文件由主线程按该席位**收尾消息**转录（席位声称已写入 `advisory-r7/seat-glm.md`，
> 但磁盘上没有该文件；核对 `git status` 后确认它也没有覆盖 R6 的同名报告）。内容未经改写。

## 结论

**选 P2。** 现行方案在工作区已按 P2 落地（`IndexEntry.signature`，签名只进过滤不进打分），
本席核对后认为方向正确，但有一处与任务书不符、两处要补。

**Q1** P2。`TERM_FIELDS` 里 `input` 权重 2.2（`block-search.ts:91`），P1 会把签名文本送进打分，
且 `inputs/outputCheck` 还被面板标签（`BlockSearchPanel.vue:109`）、`SearchHit` 复制
（`block-search.ts:163-164`）读取。缺席判定走 `absenceCorpus`（`:247-256`），两个字段都不读，
P1 对缺席判定无污染，但打分污染已被 IMPACT §3 实测。

**Q2** 只给三条：`bytes→Bytes`、`int_list→IntList`、`message→Bytes`。`message→Bytes` 是推断，
依据是 `crypto_hash_func` 的 message 参数，未找到契约声明，建议标「待签核」。
`seed/poly/int/key` 不参与过滤。注意 `key` 在 29 个模板里都和 `bytes` 并列出现，单独保留会漏掉这些模板；
应把 `key` 视为 `bytes` 的别名，否则 `proc_hmac_sha256` 这类单参数模板在「输入 Bytes」下不可见。

**Q3** `out=Bytes` 不该命中 `proc_mlkem_keygen/encaps`。返回根块是 `variables_get`，契约无 `outputCheck`，
任何类型都是猜。建议 `returns` 留空（`outputCheck: []`），面板显示「返回类型未声明」。

**Q4** 要标。现行 diff 已把 `matched` 的 `source` 分成 `signature`，证据文案为「函数参数 … 的类型是」
「函数返回值类型是」，面板会显示这句。但 `:109` 的 `→ type` 标签只读 `hit.outputCheck`，
签名块不会出现该标签，所以不会被误读成有插槽。够用，无需新增控件。

**Q5** h12 同案换成 `proc_mode_ctr`。q01 不换：仓库无 `proc_cmac` 模板（`template-blocks.ts:123-155`
无 cmac），`CMAC-AES.json` 是演示不是模板。q01 的 `cmac_mac` 可换成 `cmac_subkeys`（契约 `:1594`），
`hash_hmac` 保留；是否换归 owner。

**Q6** 跑：索引重建、`check-expect`、五套 eval、`vitest`、`vue-tsc`、`eslint`。
必须逐字节不变：hard/holdout2/3/4 四份 track（但 IMPACT 说 holdout2 g05 因标签改名会变，
二者冲突，需主线程定夺是否接受 g05 变动并记在标签账上）。`absence-cases.json` 无消费点
（RESULTS §211.8），不必重跑。legacy→v2 切换可接受。`DTY` 作 `signedBy`：签核记录里
`operator=DTY`，与补 expect 的会话不同人，满足；但 RESULTS §176.2 只说「不得是补 expect 的人」，
未核实 DTY 是否知情本轮改动。

## 与任务书不符的一处

任务书写 GCM 标签现为 `🔧 GCM（…）`，但工作区 `messages-zh.ts:289` 已改为 `🔧 AES-128-GCM（…）`
（mtime 17:49，未提交）。IMPACT 把它算作「待改」，实际已改，验收时不能再算进本轮 diff。

## 本次未核实

- `DTY` 是否知悉 q04/q05 换 expect
- holdout2 g05 在标签改名后的实际 top5
- `absence-cases.json` 当前是否存在（RESULTS 称未跟踪）
- 英文 locale 下标签改名的同步（已见 `messages-en.ts:305` 改动，未逐字比对）
- 是否有其他消费方读 `SearchHit.signature`