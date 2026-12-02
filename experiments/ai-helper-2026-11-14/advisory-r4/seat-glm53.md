# R4 独立顾问报告 · seat-glm53

> 题号以 TASK.md 为准（EVIDENCE §2 的表把题号排成「Q1 截止 / Q4 第 2 步」，与 TASK.md 不一致，以 TASK.md 为准）。
> 现场复核在 HEAD `bc66249`、索引 257 块上做；探针命令 `npx tsx scripts/ai-helper-r3-probe.ts`（只读，退出码 0）。

## 0. 先指出 EVIDENCE / 规格里的三处错误

| # | 原陈述 | 我的实测 | 影响 |
| --- | --- | --- | --- |
| E1 | EVIDENCE §8.4「`ghash` 块不存在」、规格 §2.2 注记同 | **`gcm_ghash` 存在**：`src/blocks/gcm/blocks.ts:15,59`；`block-index.json` 4091/4214 行有 `gcm_ghash`；探针「GHASH 用哪个块」第 1 名 `gcm_ghash` 17.70（现场复核） | 「GHASH 缺块该走 none 档」的推论不成立。缺 GHASH 的是**模板** `proc_mode_gcm` 的预填（EVIDENCE §6「单块包装」），不是块域缺口 |
| E2 | 规格 §2.2 t02 示例 `requiredBlocks: ["mode_ctr_encrypt","hash_hmac","gcm_encrypt"]` | **GCM-Encrypt.json 实际只含 `data_value / gcm_encrypt / procedures_defreturn` 三种块类型**（现场解析 demo JSON），不含 `mode_ctr_encrypt`、不含 `hash_hmac`；`demos/tests.json` 以 `procedures/X.json` 为键、GCM 已登记 | 该示例若冻结，2/3 的 requiredBlocks 是假依赖；「零件找得到」自动段会考错零件 |
| E3 | EVIDENCE §5.1「这推翻了规格 §2.3 的一个隐含假设」 | 不成立。§2.3 B 段判「前五不出现误导块」，SM4 题第 1 名仍是 `hkdf_expand`，B 段对它照样是 0。§5.1 的新意只是「components 恰好占 3–5 名」，推翻的是「前五全被误导块占据」的极端想象，而规格并未做此假设 | 不影响 §2.3 的「仅登记」结论，但 §5.1 的措辞夸大了战果 |

 seat-opus55 的 E1/E2/E3 我逐一独立复核，全部成立。seat-gpt62 未列 E1，但它对 GCM 的判断（「演示只调用 gcm_encrypt，不含规格声称的 hash_hmac/mode_ctr_encrypt」）与我一致。

## Q1. 第 2 步（扩 `runEval` 三档解析 + 单测）现在该不该做

**结论：该做，现在做，但最小范围必须包含内容校验器，否则有半空转的风险。**

「没有题目怎么写测试」不成立：三档解析的单测对象是 **schema 本身**，不依赖代表性题面：

- 阴性对照全是合成夹具：裸 `none`、`components`<2、缺 `witness`、两档并出、未知 `kind`、空 `blocks`、`demo` 未登记（EVIDENCE §10 自检清单第 2 条正是这个要求）。
- 正例可用规格 §2.1 的 t01（`aes_add_round_key`，探针实测 56.45 第 1 名，见规格 §2.1:56）与 EVIDENCE §5 的三条探针输出各造一题。
- 回归语料就是五套现有集（95 题，EVIDENCE §3.2），改完重出 track 比对。

真正决定「做不做」的证据是 E2：规格自己的示例（t02）就是错的。第 3 步冻结 `expect` 时，这类错误靠人眼几乎必然漏——`requiredBlocks ⊆ demo 实际块` 这条校验第一次运行就会拒掉 t02。**先有校验器，第 3 步的冻结才有机器护栏；这就是第 2 步不是空转的证明。**

**最小可交付范围**：

1. 新文件 `scripts/ai-helper-eval-expect.ts`：纯函数 `normalizeExpect(raw, ctx)`，`ctx` = 索引 blockType 集合 + `demos/tests.json` 键集合 + demo 文件实际块集合。
2. `runEval` 只改读取处：先过 `normalizeExpect`；`kind:'blocks'` 走现有判据，`demo`/`none` 本步只登记、不出读数。
3. 单测 `tests/unit/ai-helper-eval-expect.test.ts`（仓库已有从 `scripts/` 导入的先例，seat-opus55 引 `ai-helper-reverse-gate.test.ts:30-31`，未复核但与其结论无依赖）。
4. 回放断言：五套现有集重出 track 与已提交版本逐字节相同（`cmp`）。
5. 门禁：`npm run lint`、`npm run type-check`、`npx vitest run`（EVIDENCE §9）。

拆独立文件的理由：`scripts/ai-helper-blocksearch.ts` 已 391 行（EVIDENCE §3.4），500 行约束对 `scripts/` 是否适用未确认，拆出去绕开歧义。

若 owner 不采纳：等第 3 步首批 ≥10 条非制作者题面到位再做，代价是冻结前第一轮 `expect` 全靠人工核，E2 类错误只能靠复核席事后抓。

## Q2. 三档 `expect` 怎么扩才不弄坏五套现有集

**结论：推荐「联合类型 + 运行时判别」；裸 `string[]` 原序规范化为 `{kind:'blocks', blocks:[...]}`。不推荐旁挂；换文件不能替代解析层改动。**

```ts
type RawExpect = string[]
  | { kind: 'blocks'; blocks: string[] }
  | { kind: 'demo'; demo: string; requiredBlocks: string[] }
  | { kind: 'none'; components: string[]; witness: { indexBlockTypes: number; commit: string; evidence: string } };
```

判别用 `Array.isArray` + `kind` 手写类型守卫；`package.json` 无 zod/ajv（seat-opus55 核过，我未复核，但结构校验用守卫本就不需要库）。

**拒收规则（含内容校验，这是本席与「只做形态校验」方案的差别）**：

- 未知 `kind`、非本档字段、`blocks` 空、`components`<2、缺 `witness` → 报错定位到题号；
- `blocks`/`components`/`requiredBlocks` 每项必须在当前索引 blockType 集合里；
- `demo` 必须在 `demos/tests.json` 登记且文件存在；**`requiredBlocks` 必须是 `demos/procedures/<name>.json` 实际出现的块类型的子集**（E2 就是栽在这里）；
- `witness.indexBlockTypes` ≠ 当前块数 → 报「题目过期需重出」，不静默跑（规格 §2.3:95-97）。

**字节兼容**：`kind:'blocks'` 走旧判据、旧行格式（`expected: string[]` 顺序不变），五套 track 逐字节相同。旧报表顶层有 `target: TARGET_RECALL, pass: …`（seat-opus55 核 `scripts/ai-helper-blocksearch.ts:45,346`；我未复核行号，但与「不设通过线」的冲突逻辑成立）——新集报告不得输出 `pass`/`target`/跨档总分（规格 §5.1），所以输出按「全 blocks → 旧格式；混档 → 分档格式」分路径。

不选另外两种的理由：

- **旁挂字段**：`expect` 与旁挂字段存同一事实两份，可互相矛盾；裸 `none` 会写成 `expect: []` + 旁挂，正是规格 §2.3:84 要防的假题形态。
- **换文件**：规格 §6 已规定新集独立成文件，但 `runEval` 仍要逐条解析新形态，解析层改动省不掉；换文件只解决「放哪」。

**主要代价**：两条输出路径 + 校验器要维护 demo→实际块集合的映射（54 个文件，构建时读一次）。下游是否直接消费 track 的 `expected` 字段：**未核验**。

若 owner 不采纳：退到旁挂方案，须加硬校验「有旁挂字段时 `expect` 必须为空数组且不参与旧判据」。

## Q3. `none` 档的第三条判据（「components 全在前五 + 第 1 名不是 components」）要不要采纳

**结论：不采纳为通过/计入通过率的判据。它度量的是「算法名词面召回 + 块族规模恰好凑得进前五」，不是「系统知道自己没有答案」。规格 §2.3 的「只登记、不计入通过率」保留，但理由行要改。**

关键事实判断（TASK.md 点名的第一处）：**「components 全在前五」这条判据不度量真实能力。** 证据：

1. **AES 反例（EVIDENCE §5.1b，我现场复核一致）**：`AES 密钥扩展用哪个块` 前五 = `aes_add_round_key / hkdf_expand / mode_cbc_encrypt / mode_ctr_encrypt / mode_ecb_decrypt`，4 个 AES 原子块只有 1 个进前五。SM4 之所以通过，唯一原因是 `sm4*` 只有 3 块（探针输出显示三个块分数同为 19.30，证据全是 `label.zh:sm4 blockType:sm4`），词面一撞就全进前五；AES 有 4 块且 `mode_*` 五个模式块标签带 `aes` 一起被拽上来，就挤不进。**通过与否由该算法在索引里的块数与词面碰撞决定，与系统能力无关——判据把「运气」记成「能力」。**
2. **证据字段暴露机制**：三个 SM4 块的命中证据只有 `label.zh:sm4`（现场探针输出），不含「扩展」「密钥」等题面词。即任何带「SM4」的问法（包括无意义的「SM4 随便什么东西」）都会把它们全带进前五。seat-opus55 已实测「SM4 随便什么东西」三块全进前五，我未复跑该条（未核验此一条，但其与机制解释完全吻合）。
3. **反事实检验**：检索改进后若第 1 名换成 `sm4_round_func`（一个真 components），判据反而不通过——它奖励的是「第 1 名是错块」。若改成「第 1 名属于 components」又变成纯词面命中。这正是 §173 / 规格 §3:125「覆盖度高与答对不相关」的翻版。
4. **结构原因**：`SearchOptions` 无阈值字段，内核只 `filter(score>0)` 排序取前 N（EVIDENCE §4）。排序列表表达不了「缺席」：正确输出（「没有现成块，用这三块搭」）与错误输出（「就用这三块」）落前五上可以完全相同。A 段（拒答+组合提示）落地前，没有只看前五的机器判据能区分。

**规格 §2.3 要改（只改理由与登记字段，不改「仅登记」口径）**：

- §2.3:104 B 段「通过率恒为 0」→「单题实测为 0，其余 `none` 题未核验；『误导块』须逐题在 `witness.misleading` 里声明，否则 B 段不可机器判」。
- §2.3:106 补理由行：「排序输出无法表达缺席，前五内容相同时正确与错误答复不可区分」。
- 允许登记两个**诊断**读数（旁标「不是正确率」）：`componentRecall@5` 与已声明误导块的最高名次。每道 `none` 题配一道同算法名的 `blocks` 对照题（如「SM4 S 盒用哪个块」），两题前五集合相同 → 标「component 命中来自名称匹配」。

关键事实判断（TASK.md 点名的第二处）：**规格 §2.2 t02 的 `requiredBlocks` 是错的，且这类错误该由校验器拦住。** 证据：现场解析 `demos/procedures/GCM-Encrypt.json`，块类型只有 `data_value / gcm_encrypt / procedures_defreturn`，不含 `mode_ctr_encrypt`、不含 `hash_hmac`。规格把「检索前五里出现的相邻块」当成了「demo 依赖」。这条错误不是笔误级别——它说明「出题人写的 requiredBlocks 不可信」是一个会真实发生的错误类（第一例就是规格自己），而它恰好机器可判（`requiredBlocks ⊆ demo 文件实际块类型`）。所以**该拦，且属于 Q1 第 2 步最小范围的一部分**。对照 E1：`gcm_ghash` 存在而规格声称没有，说明「凭印象写块名」是双向出错的，校验器对「写了不存在的块」和「写错依赖」都要拦。

若 owner 不采纳、坚持把第三条判据计入：至少做两个修正——判据方向改为「第 1 名属于 components」，且强制配同算法名对照题、对照题前五集合相同的 `none` 题不计入。即便如此它仍只度量名称召回，报告里必须写明。

## Q4. 三个残留项

**a. 题面征集截止：设日历窗口，到期按实数出「预备读数」。** 规格默认「无期限，凑够 40 再跑」。我建议相反：规格 §5.3 已不设通过线，40 题门槛只为降抖动（§4.3:151），不是正确性条件；预备读数只要按 §5.2 报 n、提交哈希、`none` 状态，不会误导人。无期限的实际后果是 D 线判据无限期空置。建议：发起征集起 14 天截止；到期不足 40 题出「预备读数 n=X」不进主结论；非制作者 ≥50% 与无空格 ≥30% 在任何 n 下强制执行。14 天无仓库证据，是我的提议。
若 owner 不采纳：保留无期限，但每 7 天在 RESULTS 登记一次已收题数，让停滞可见。

**b. `demo` 档抽检：改双人独立盲评全部 demo 题报 Cohen κ；owner 一人抽 5 题算不出 κ。** κ 的定义需要 ≥2 名标注者判同一批题（Cohen κ = (Po−Pe)/(1−Pe)）。§173 的 κ=0.735 来自两席各判同一批 15 题的重叠校准（seat-opus55 引 RESULTS:11497-11508，与 EVIDENCE §3 引文一致）。规格 §9 默认「owner 抽 ≥5 题，κ 按 §173 算」在数学上不成立：单人无 κ，5 题也无重叠。建议：按 §4.3 约 25% ≈ 10 题，由 owner 与一名未写 `expect` 的复核者（人或另一模型席，标注「一人一模型」）独立判二元标签「该演示是否该任务的正确答案」，报 κ 时带 n 与分歧题号。另补一条分档规则（seat-opus55 同见，我独立认可）：demo 文件只含 ≤1 个索引内非脚手架块的（GCM-Encrypt 即此类，现场解析实为单 `gcm_encrypt`），题应归 `blocks` 档；`demo` 档要求 demo 实际用到 ≥2 个索引内块。
若 owner 不采纳：维持 owner 单人抽 ≥5 题，但报告只能写「单人判定，无 κ」，不得写「κ 按 §173 算」。

**c. `none` 档产品功能单独立项：同意，产物是一份提案（输出契约），不写代码。** 提案第一节必须定「缺席」的表达契约：`search` 返回什么才算说了「没有现成块」（如 hits 之外带 `absence: {reason, components}`），以及判定缺席的依据。现状 `SearchOptions` 无阈值字段（EVIDENCE §4），这是新能力不是调参。顺序：提案 → owner 裁定 → 实现；R3 期间不实现。
若 owner 不采纳：`none` 档无限期停在「只登记」，按 Q3 的诊断读数继续积累，不阻塞 `blocks` 档出基线。

## 只推进一件事

**推 Q1 最小范围里的校验器：落 `normalizeExpect` + 内容校验 + 单测，然后立刻做两件事：(1) 用它校验规格 §2.1–§2.3 三条示例；(2) 五套现有集重出 track 与已提交版本 `cmp`。**

它能证伪两件事：

- 「三档扩展不破坏五套现有集读数」——`cmp` 任何一字节不同即证伪；
- 「规格示例的 expect 合法、可直接当出题模板」——我预测 t02 会被拒（`mode_ctr_encrypt`、`hash_hmac` 都不在 GCM-Encrypt.json 里，E2 已实测），t03 也会因 `witness.indexBlockTypes` 与当前 257 的关系被查一遍。如果校验器放过 t02，说明校验规则不够，第 3 步冻结前必须补。

若 owner 不采纳：改推 Q3 的配对对照——给已有 3 条 `none` 候选题各配一道同算法名 `blocks` 题跑 probe，只登记「前五集合是否相同」，零代码、只读，同样能证伪「component 命中来自真实理解」。

## 对两份已收报告的异议核对

- seat-opus55：E1/E2/E3 我独立复核全部成立，无异议；其 Q2 方案与本席一致。
- seat-gpt62：无 E1（未指出 `gcm_ghash` 存在），其 Q1/Q3 主张与本席相容；无明确错误条目。其「首推盲标小样」是一个合理排序，但我认为校验器更急——规格示例自身已错（E2），护栏应在题面到达之前就位，否则盲标小样的 expect 又要靠人眼核。

保留：规格 §2.3 的 `witness` 必填与「裸 `none` 必须报错」两条是防假题核心，扩解析时不能放宽；五套现有集读数的字节级回放不变是 Q2 的硬验收。
