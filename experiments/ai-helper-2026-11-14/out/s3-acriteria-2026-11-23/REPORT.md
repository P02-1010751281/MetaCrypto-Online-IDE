# S3：既有 A 线判据（2026-11-23）

## 结论与边界

类型检查改为逐个已连接值输入按现有契约三值比较：可判定者必须 0 mismatch；未知逐条输出两端与计数，不称为已验证。当前三个样本的可判定子集都是 0 条，因此「0 mismatch」在这些样本上不能证明类型相容；独立相容/不相容正负对照与消费点变异证明检查器并非恒返回 unknown。工程或契约变化时须复核每条 unknown，不能以通过替代人工核验。已有 `build` 是步骤层机器候选，不是类型证明，更不是标准语义等价；`semantic_equivalence` 仍为 `unverified`。

SHA-256 L2 的实际限制是原始 tooltip 不含 FIPS 号，不是 L1 优先级或标题词表。四个 `hash_sha256_*` 的 tooltip 均无标准号；严格标准号匹配为 0。旧产物虽显示 `l2.hit=true`，但命中的是 SHA-224/SHA-512 其他变体，`sameVariant=false`。新增 `sha256Status` 明说「未取得原文证据：SHA-256 tooltip 无标准锚点」，并锁定当前 SHA-256 标准号锚点数 0；缺少 SHA-256 块或将来加入标准号均报错提示复核。仍不能声称有 SHA-256 L2 可点原文；面板也不渲染证据详情。

L2 升级需 owner 裁决：一是产品级 tooltip 补标准及可核查条款锚点；二是允许 L2 接受登记映射（改变判据语义）。本次不选择、不改块文本、不伪造关联。

## 类型检查：可复算分类

下表是按两端 **契约 check 缺失位置**的互斥分类，不把缺失位置推断为一定的运行期原因：

| 工程 | 值连接 | ok | mismatch | unknown | 两端缺 | 仅输入缺 | 仅输出缺 |
|---|---:|---:|---:|---:|---:|---:|---:|
| SHA-256 | 24 | 0 | 0 | 24 | 18 | 4 | 2 |
| CMAC | 32 | 0 | 0 | 32 | 17 | 7 | 8 |
| CCM | 85 | 0 | 0 | 85 | 33 | 19 | 33 |

例：两端缺 `hash_sha256_pad.INPUT <- variables_get`，输入 check 与变量输出均无契约标签；仅输入缺 `hash_sha256_compress.W <- pq_bytes_slice`，前者无 check、后者 `Bytes`；仅输出缺 `ctrl_iterate.TIMES <- variables_get`，输入 `Number` 而变量无静态输出。CMAC 的 `hex_to_bytes.INPUT <- data_value` 期望 `String`、字面量无输出标签；CCM 的 `ccm_b0.NONCE <- variables_get` 期望 `IntList`，变量输出未知。契约不记录部分原生块、变量流及过程调用的静态类型；动态字面量/变量亦不能只凭块名推断。宽度、长度、值域不是现有 check 能证明的事实，此处不将它们伪计为单独可观察原因。原有粗分类读数分别为 15/9/0、17/13/2、56/25/4（coreBlockNoContract/parentInputNoCheck/childOutputNoCheck），优先级归类与新表的双端缺失分类不同。

复现（隔离输出，禁止 verify:all）：

```sh
AIVERIFY_ENTRY=scripts/p4-typecheck.ts AIVERIFY_OUTDIR=.tmp-build/s3-acriteria/type npx vite build --config vite.verify.config.ts
node .tmp-build/s3-acriteria/type/p4-typecheck.js > type-run-1.txt
node .tmp-build/s3-acriteria/type/p4-typecheck.js > type-run-2.txt
diff -q type-run-1.txt type-run-2.txt
```

两个输出摘要相同（完整输出见本目录 `type-run-1.txt` 与 `type-run-2.txt`）：

```text
SHA-256 {"pairs":24,"ok":0,"mismatch":0,"unknown":24,"bothMissing":18,"inputMissing":4,"outputMissing":2}
CMAC {"pairs":32,"ok":0,"mismatch":0,"unknown":32,"bothMissing":17,"inputMissing":7,"outputMissing":8}
CCM {"pairs":85,"ok":0,"mismatch":0,"unknown":85,"bothMissing":33,"inputMissing":19,"outputMissing":33}
P4_TYPECHECK PASS；unknown 未验证，契约或工程变化时须重新复核
```

加载跨文件过程时 Blockly 有下拉名称不可用警告，计数与既有 `verify-project --exec` 各工程实跑值一致；这里不声称跨文件符号检查通过，原有 verify-project 另验证该项。原始三工程 `--exec` 均 Python/JS PASS（含阴性对照）。

## 变异

备份最终 `scripts/p4-typecheck.ts` 到 `.tmp-build/s3-acriteria/typecheck-fixed.ts`，消费点将 `compatibility(expected, actual)` 临时替换为 `compatibility(expected, actual ?? ['IntList'])`，重建并运行：

```text
mutation rc=1
SHA-256 {"pairs":24,"ok":0,"mismatch":2,"unknown":22,"bothMissing":18,"inputMissing":4,"outputMissing":0}
CMAC {"pairs":32,"ok":0,"mismatch":8,"unknown":24,"bothMissing":17,"inputMissing":7,"outputMissing":0}
CCM {"pairs":85,"ok":13,"mismatch":20,"unknown":52,"bothMissing":33,"inputMissing":19,"outputMissing":0}
Error: P4 类型判据失败：连接缺失、可判定类型冲突、未知分类不守恒或比较器失效
```

完整标准输出与标准错误见 `mutation.txt`。还原后 `diff -q scripts/p4-typecheck.ts .tmp-build/s3-acriteria/typecheck-fixed.ts` 无输出（字节相同），重新构建正对照与 `type-run-1.txt` 的 `diff -q` 无输出。变异实际在连接消费点注入错误静态事实，触发 mismatch 断言；不只改断言字符串。

## 产物对比与输入漂移

改前六个锚点/裁决备份在 `baseline/`。`diff -q` 证实三个 anchors 与 CMAC、CCM 两份 verdict 均逐字节相同。SHA 裁决的字段级程序深度比对（详见 `field-diff.txt`）：

```text
inputs.blockTypes: 224 -> 245
clauses.0.evidence.l2.sha256Status: (缺失) -> "未取得原文证据：SHA-256 tooltip 无标准锚点"
clauses.1.evidence.l2.sha256Status: (缺失) -> "未取得原文证据：SHA-256 tooltip 无标准锚点"
clauses.2.evidence.l2.sha256Status: (缺失) -> "未取得原文证据：SHA-256 tooltip 无标准锚点"
clauses.3.evidence.l2.sha256Status: (缺失) -> "未取得原文证据：SHA-256 tooltip 无标准锚点"
clauses.4.evidence.l2.sha256Status: (缺失) -> "未取得原文证据：SHA-256 tooltip 无标准锚点"
字段总变化 6：inputs.blockTypes 1，evidence.l2.sha256Status 5；其余深度相等
```

旧裁决记录旧索引 224；当前索引 245。`git show` 对比索引集合：2026-11-17 `467ac72` 224；2026-11-19 `4d90341` 加 `data_bytes_to_int_list` 至 225；2026-11-22 `b43ac13` 加 20 块至 245：`i32_from_i64, i64_compare, i64_from_i32, i64_from_u64, i64_not, i64_number, i64_operation, u16_load, u16_store, u32_from_u64, u32_load, u32_store, u64_compare, u64_from_i64, u64_from_u32, u64_load, u64_not, u64_number, u64_operation, u64_store`。并非两个块造成此漂移。结论档位、计数、步骤、锚点与缺口没有变化；unknown 为对当前工作区现跑的观察值，不能由索引块总数变化推断类型改善。

判据脚本两次同输入运行输出 `verdict-run-1.txt` / `verdict-run-2.txt`，`diff -q` 无输出。`npm run verdicts:index` 生成索引，`npm run verdicts:index:check` 实际输出：

```text
VERDICTS_INDEX_CHECK ok（3 份标准 / 12 个条款 / 3 份试点工程 / hash 6f6247fac6b47af3）
```

`npx vue-tsc --noEmit` 与 `npx eslint scripts/p4-typecheck.ts scripts/p4-verdicts.ts` rc=0，0 error / 0 warning。构建临时文件移至 gitignore 覆盖的 `.tmp-build/s3-acriteria/`，out 下原构建目录已删除，Blockly 媒体文件不出现在 git status。未跑 `verify:all`、未扩充标准或语料、未修改 RESULTS、未提交。历史 P4-SCOPE 的 0 unknown 写法是原始提案，并未越权改写；本报告记录本批可复算口径与未验证边界。

## 后续（lead，2026-11-23 中午）

本报告把 L2 升级列为「须 owner 裁决」。owner 已选 A（补数据、不改判据定义）：四个 SHA-256 块 tooltip 补上 `FIPS 180-4 §5.1.1`／`§6.2.2 步骤 2–4`，判据从「锁死 0 锚点」改为「四块缺一即失败」，`l2.sha256Status` 改为实算。读数、门禁与一条仍存在的 L2 假阳性（03-MessageExpansion 命中填充块）见 RESULTS §148。
