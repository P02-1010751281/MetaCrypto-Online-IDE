# R4 独立顾问报告 · seat-opus55

> 题号按 TASK.md：Q1 第 2 步、Q2 兼容方案、Q3 `none` 第三条判据、Q4 三残留项。
> EVIDENCE.md §2 的表把题号排成「Q1 截止 / Q4 第 2 步」，与 TASK.md 不一致，本报告以 TASK.md 为准。
> 现场复核在 HEAD `bc66249`、索引 257 块上做，命令与输出见各节「复核」行。

## 0. 先指出 EVIDENCE 与规格里的三处错误

| # | 原陈述 | 实测 | 影响 |
| --- | --- | --- | --- |
| E1 | EVIDENCE §8.4、规格 §2.2:77「索引里没有 `ghash` 块」 | `gcm_ghash` 存在：`src/blocks/gcm/blocks.ts:15,59`，提交 `cedea38`；`block-index.json` 的 257 个 blockType 里有它；probe「GHASH 用哪个块」第 1 名 `gcm_ghash` 17.70 | 规格 §2.2 的注记和「GHASH 缺块该走 none 档」的推论都不成立。`proc_mode_gcm` 缺 GHASH 是**模板**缺口（`template-prefill.ts:85`），不是块缺口 |
| E2 | 规格 §2.2:74 示例 `requiredBlocks: ["mode_ctr_encrypt","hash_hmac","gcm_encrypt"]` | `demos/procedures/GCM-Encrypt.json` 里的块类型只有 `data_value`、`gcm_encrypt`、`procedures_defreturn`。GCM 本身不用 HMAC | 这条示例的「依赖块」不是该 demo 的依赖，按它冻结的题会把错的零件算成「零件找得到」 |
| E3 | EVIDENCE §5.1「这推翻了规格 §2.3 的一个隐含假设」 | §2.3 的 B 段判「前五不出现误导块」。SM4 这题第 1 名仍是 `hkdf_expand`，B 段对它照样是 0。新数据没有推翻 B 段，只说明 B 段「恒为 0」是从 1 道题外推出来的，其余 `none` 题**未核验** | 见 Q3 |

## Q1. 第 2 步现在该不该做

**结论：该做，现在做，范围只限「解析 + 校验 + 五套回放不变」。它不空转：测试对象是 schema 本身，回归语料是五套现有集，都不依赖第 3 步的题目。**

证据：

1. 不需要新题也能写测试。阴性对照全是合成夹具（裸 `none`、`components` 少于 2、缺 `witness`、同时带两档、未知 `kind`、空数组、`demo` 不在 `demos/tests.json`）。正例直接用 EVIDENCE §5 的三条探针各造一题。
2. 回归判据现成且可字节比对。我把主集和 holdout4 重跑一遍，输出与已提交的 track **逐字节相同**（`cmp` 通过）。所以「改完后五套 track 不变」可以写成一条硬断言。
3. 它能在第 3 步之前抓出错。E1、E2 两处错误都是在冻结 `expect` 时才会被察觉的那一类。一个检查「`blocks`/`components`/`requiredBlocks` 每项都在索引里」「`requiredBlocks` ⊆ 该 demo 文件实际用到的块」的校验器，第一次运行就会拒掉规格自己的 t02 示例。没有校验器，第 3 步冻结时只能靠人眼。

**最小可交付范围**：

- 新文件 `scripts/ai-helper-eval-expect.ts`，只放纯函数：`normalizeExpect(raw, ctx) → ExpectSpec | 报错`。`ctx` 带索引 blockType 集合与 `demos/tests.json` 的键集合（已核：它是以 `procedures/X.json` 为键的对象）。
- `runEval` 只改一处：读 `entry.expect` 时先过 `normalizeExpect`；`kind: blocks` 走现有判据，其余两档本步只登记、不出读数。
- 单测 `tests/unit/ai-helper-eval-expect.test.ts`。仓库已有测试直接从 `scripts/` 导入的先例（`tests/unit/ai-helper-reverse-gate.test.ts:30-31`），`vitest` 收 `tests/**/*.test.ts`。
- 回放断言：五套现有集重出的 track 与已提交版本 `cmp` 相同。
- 门禁：`npm run lint`、`npm run type-check`、`npx vitest run`。

**本步不做**：`demo` 档人工段的报表、`none` 档 A 段、`blocksearch-queries-task.json` 本身、分档报表的排版。

单独放模块的理由：`scripts/ai-helper-blocksearch.ts` 现 391 行。`RULES.md:26` 写「单文件 ≤500 行」，但 `RULES.md:28` 的核对命令只扫 `src`，`scripts/` 是否受约束有歧义（EVIDENCE §3.4 同样存疑）。拆出去就不必裁这个歧义。

若 owner 不采纳：等第 3 步收到第一批 ≥10 条非制作者题面时再做。代价是冻结前的第一轮 `expect` 只能人工核，E1/E2 这类错误要靠复核席。

## Q2. 三档 expect 怎么扩才不弄坏五套现有集

**结论：推荐「联合类型 + 运行时判别」，裸 `string[]` 规范化为 `{kind:'blocks', blocks}`。不推荐旁挂字段，换文件不能替代解析层的改动。**

方案：

```ts
type RawExpect = string[]
  | { kind: 'blocks'; blocks: string[] }
  | { kind: 'demo'; demo: string; requiredBlocks: string[] }
  | { kind: 'none'; components: string[]; witness: { indexBlockTypes: number; commit: string; evidence: string } };
```

- 判别靠 `Array.isArray` 加 `kind` 字段，手写类型守卫。`package.json` 里没有 zod/ajv/valibot，不为一个联合类型引依赖。这是对已解析 JSON 对象做结构校验，不涉及用正则解析 JSON。
- 拒收规则：未知 `kind`；对象里出现非本档字段；`blocks` 为空；`none` 的 `components` 少于 2 或缺 `witness`；`witness.indexBlockTypes` 与当前索引块数不等时**报错**，提示「题目过期，需要重出」，不静默照跑（对应规格 §2.3:95-97）。
- 报表兼容：`kind: blocks` 的行继续写 `expected: string[]`，字段顺序不变，五套 track 才能保持字节相同。新档只增加字段，不改旧字段。

代价：

1. 现有报表顶层写 `target: TARGET_RECALL, pass: …`（`scripts/ai-helper-blocksearch.ts:45,346`，`TARGET_RECALL = 0.8`）。这与 owner 裁定的「不设通过线」冲突。旧集为保持字节不变必须留着这两个字段；新集的报告不得输出 `pass`/`target`，也不得输出跨档的顶层 `recallAt5`（规格 §5.1「不许加权成总分」）。所以报表要按「全是 blocks 档 → 旧格式；否则 → 分档格式」分两条路径。这是本方案最主要的复杂度。
2. 消费 track 的下游如果直接读 `expected` 当数组，遇到新集会读到别的结构。**未核验**有没有这样的下游。

不选另两种的原因：

- 旁挂字段（如 `expectKind` 加 `expectComponents`）：同一事实存了两份，`expect` 与旁挂字段可能互相矛盾，校验面更大。裸 `none` 还可能被写成 `expect: []` 加 `expectKind: none`，正是规格要防的假题。
- 换文件：规格 §6 本来就规定新集单独成文件，但 `runEval` 仍要逐条读 `expect`，解析层的改动省不掉。换文件只解决「放哪」，不解决「怎么读」。

若 owner 不采纳：退到「新增字段旁挂」，并加一条硬校验：有旁挂字段时 `expect` 必须为空数组且不参与旧判据。

## Q3. `none` 档的第三条判据要不要采纳

**结论：不采纳，规格 §2.3 的结论「只登记、不计入通过率」保留，但理由那一行要改。这条判据就是「高覆盖度当答对」的翻版，而且按 EVIDENCE 原文的写法它奖励的是错答案。**

证据（`npx tsx scripts/ai-helper-r3-probe.ts`，现场复核，退出码 0）：

```text
SM4 密钥扩展用哪个块   1 hkdf_expand 26.99 | 2 hkdf_extract | 3-5 sm4_linear_transform / sm4_round_func / sm4_sbox (19.30)
SM4 加密用哪个块       1-3 sm4_linear_transform / sm4_round_func / sm4_sbox (19.30) | 4 ascon_encrypt | 5 ccm_encrypt
SM4 随便什么东西       1-3 sm4_linear_transform / sm4_round_func / sm4_sbox (19.30) | 4 cmac_mac | 5 sbox
SM4密钥扩展用哪个块    与带空格版逐行相同
```

1. **「components 全在前五」靠的只是 `SM4` 这个词。** 三个块的命中证据全是 `label.zh:sm4 blockType:sm4`，分数都是 19.30。索引里 SM4 恰好只有这 3 块，所以任何带 `SM4` 的问法都会把它们全部带进前五，包括无意义的「SM4 随便什么东西」。这个条件度量的是算法名召回，不是「系统知道没有现成块」，与 §173 和规格 §3:125 的「覆盖度高与答对不相关」同一个错。
2. **按原文写法判据是反的。** EVIDENCE §5.1:113 与 TASK.md:31 写「第 1 名**不是** components」。SM4 密钥扩展这题因为第 1 名是错的 `hkdf_expand` 才通过；如果检索改进后第 1 名换成 `sm4_round_func`，这题反而不通过。若本意是「第 1 名不是误导块」，那就是规格已有的 B 段的单名次版本，仍受第 1 点限制。
3. **排序列表表达不了「缺席」。** `SearchOptions` 没有阈值字段，内核只做 `score > 0` 过滤后取前 N（EVIDENCE §4）。对 `none` 题，正确输出（「没有现成块，用这三块搭」）和错误输出（「用这三块，就是答案」）落到前五上可以完全相同。任何只看前五的判据都分不开这两种情况，A 段功能落地前没有机器判据能做到。
4. B 段「恒为 0」的结构原因：SM4 只有 3 个 components，前五必然还有 2 个非 components。如果「误导块」按「前五里任一非 components 块」理解，B 段结构上就不可能通过。规格没有给出「被误认为答案的块」在 schema 里的字段（§2.3 只写了「如 `hkdf_expand`」），B 段目前**不是机器可判**的。

**规格这段要改**（只改理由与登记字段，不改口径）：

- §2.3:104 B 段「通过率恒为 0」改为「单题实测为 0，其余 `none` 题未核验；且『误导块』须逐题在 `witness.misleading` 里声明，否则不可判」。
- §2.3:106 补一句理由：「排序输出无法表达缺席，前五内容相同时正确与错误答复不可区分」。
- 允许登记两个诊断读数，旁边标「不是正确率」：`componentRecall@5` 与已声明误导块的最高名次。每道 `none` 题配一道同算法名的 `blocks` 对照题（如「SM4 S 盒用哪个块」），两题前五集合相同就标「component 命中来自名称匹配」。

若 owner 不采纳、坚持把第三条计入：至少改成「第 1 名属于 components」（方向修正），并强制配对照题。对照题前五集合相同的 `none` 题不计入，否则这条读数会被算法名召回撑高。

## Q4. 三个残留项

**a. 题面征集截止时间：定日历截止，到期按实际题数出「预备读数」。** 规格默认「无期限，不先跑半成品」，我建议相反。理由：规格 §5.3 已经不设通过线，40 题门槛只为降低抖动（§4.3:151），不是正确性条件；半成品读数只要按 §5.2 报题数 n、提交哈希、`none` 状态，就不会误导人。无期限的实际后果是 D 线判据一直空着。建议：自发出征集起 14 天截止；到期不足 40 题时出「预备读数 n=X」，不进 RESULTS 主结论；非制作者 ≥50% 的比例在任何 n 下都强制执行。14 天这个数没有仓库证据，是我的提议。
若 owner 不采纳：保留无期限，但每 7 天在 RESULTS 登记一次已收题数，让停滞可见。

**b. `demo` 档人工抽检：改为双人独立标注全部 `demo` 题，算两人 Cohen κ。owner 一人抽 5 题算不出 κ。** κ 需要至少两名标注者判同一批题。§173 的做法是三席分片不重叠，事后再补 18 题重叠校准集，由 X、Y 两席各判一遍，实际有效 15 题，κ=0.735（RESULTS.md:11497-11508）。§173.8 自己把分片不重叠记为设计失误，并说明那些席位是同一模型的多个实例，不是人（:11535-11538）。`demo` 档按 §4.3 约占 25%，40 题时约 10 题。建议这 10 题全部由 owner 与一个非制作者 agent 席独立判二元标签「该演示是不是这道任务的正确答案」，报 κ 时带 n，并标注「一人一模型」。
附带一条分档规则：我按「demo 文件里出现在索引中的非脚手架块类型数」粗算，54 个 procedures demo 里有 25 个只含 ≤1 个这样的块（如 GCM-Encrypt 只有 `gcm_encrypt`，HMAC-SHA256 只有 `hash_hmac`）。脚手架集合是我手定的，口径**未经第二人核验**。这类 demo 等于单块包装，问它的题应归 `blocks` 档。EVIDENCE §5.2 对 GCM 的判断与此一致。建议规定：`demo` 档的 demo 至少用到 2 个索引内的块。
若 owner 不采纳：维持 owner 抽 ≥5 题，但报告里写「单人判定，无 κ」，不得写「κ 按 §173 算」。

**c. `none` 档产品功能单独立项：同意立项，产物只是一份提案，不写代码。** 提案的第一节必须定输出契约：`search` 返回什么才算表达了「缺席」（例如在 hits 之外带 `absence: { reason, components }`），以及判定缺席的依据。现在 `SearchOptions` 没有阈值（EVIDENCE §4），这是新能力，不是调参。顺序是先出提案，owner 裁定后再实现；R3 期间不实现。提案里要讲清楚 Q3 第 3 点：在这个契约落地前，`none` 档无法计入通过率。
若 owner 不采纳：`none` 档无限期停在「只登记」，按 Q3 的诊断读数继续积累，不影响 `blocks` 档出基线。

## 只推进一件事

**推 Q1 的最小范围：落 `normalizeExpect` 校验器与单测，然后做两件事：(1) 用它校验规格 §2.1–§2.3 的三条示例；(2) 五套现有集重出 track，与已提交版本 `cmp`。**

它能证伪两件事：

- 「三档扩展不破坏五套现有集读数」：`cmp` 有任何一字节不同就证伪。
- 「规格示例的 `expect` 合法、可直接作为出题模板」：我预测 t02 会被拒（`hash_hmac` 不在 GCM-Encrypt.json 里，见 E2）。如果校验器放过它，说明校验规则不够，第 3 步冻结前必须补。

若 owner 不采纳：改推 Q3 的配对对照，给已有的 3 条 `none` 候选题各配一道同名 `blocks` 题跑 probe，只登记结果，不改代码。

保留：规格 §2.3 的 `witness` 必填与「裸 `none` 必须报错」。这两条是本规格防假题的核心，扩解析时不能放宽。
