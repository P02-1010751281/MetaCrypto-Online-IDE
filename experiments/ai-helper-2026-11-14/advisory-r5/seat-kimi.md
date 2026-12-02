# R5 评审：块索引口径 288 vs 400 —— Kimi 席

**结论：选 B（改认 400），但须分两步走，先把 R3 缺席判据的收益保住。**

## 1. 选 A 还是 B：选 B

证据（已逐项核对原文）：

- `scripts/ai-helper-blocksearch.ts:187-191` 确实是「契约键 ∪ 已注册块」，`blockTypes = [...contractKeys, ...extraRegistered]`。
- `R3-ABSENCE-CONTRACT.md §2.5`（2026-11-26）已实测证明：只按契约建会让 `ML-KEM 封装` 误报「库里没有」，而 `proc_mlkem_encaps` 等 26 个模板块是用户能拖进工作区的真积木。
- `RESULTS.md:12487-12512` 已记录同一改动 **257 → 358**（+101 = 26 模板 + 75 原生），并附 23 条判据 TP=2 FP=0、五套题集零回退、真浏览器截图——收益是真实可核对的，不是「实验性」。
- 当前 `BLOCK-IO-CONTRACT.json` 顶层键 **288**（实测 python `len(d)`）。`tests/unit/block-search.test.ts:78-82` 把 288 当成最终口径，注释还把 B 称作「实验性索引器（那会得到 400 型）」——这是 2026-12-01 块线下沉时对 ai-helper 线未合并工作的无知，不是独立判断。

A 的注释把已被 owner 授权、有完整验收读数的 R3 改动贬为「实验性」，且会让 `ML-KEM 封装` 这类查询重新误报——**等于把用户真实可见的块重新答成「没有」**。

## 2. 若选 B，数字如何改写

把 11 条断言按 B 实跑值重钉：

| 断言 | 当前 A | 改 B 后 |
| --- | --- | --- |
| `stats.blockTypes` / `blocks.length` | 288 | **400** |
| `labelCoverage.en/zh.labeled` | 288 | **396**（4 个原生块无显示文本，与 RESULTS §181.5 同性质） |
| `localizedZh` | 46 | 按 B 重跑（358 时是 130，含模板块中英不同） |
| 带下拉选项块 | 59 | **123**（TASK.md 已给） |
| `creationErrors` | 0 | 重跑核对 |

连带变：
- `tests/unit/block-search.test.ts:51` 标题与 `:78-82` 注释**整段重写**，删掉「实验性索引器」那句，改成「契约键 ∪ 已注册块，覆盖用户能拖入的全部块（含 proc_* 模板与 Blockly 原生块）」。
- `ai-helper-eval-expect.test.ts` 的 witness 夹具从 288 → 400。
- `ai-helper-linkage.test.ts` 词表数、可链接页数需重跑（RESULTS §181.5 同型）。
- `experiments/.../out/block-index.json` 与 `src/services/ai-helper/block-index.json` 两份索引副本同一次重建、逐字节一致（脚本 `writeFileSync` 同时写两处，已是单源）。
- 索引体积：当前 288 版 382,165 B；400 版按 RESULTS §181.5 358→403,300 B 的比例估算约 **~440 KB**。入口 chunk 预算 65,536 B 对应的是 bundle 切分（RESULTS §181.4 实测 40,301 B），与索引 JSON 体积是两个口径，需重跑 `npm run build:check-bundle` 确认仍 <65,536。
- `out/absence-cases.json` 的 23 条样本必须**重跑**：契约 288 比 R3 时的 257 多出 31 块，其中可能有承载块把原本的「缺席」翻成「正常」（如 falcon 系列在 §188 落地后 `falcon_samplerz` 进了索引）。
- RESULTS.md 新增一节，标注 288→400 的口径变更，并显式作废 `block-search.test.ts:78-82` 的「400 型」贬义注释。

## 3. 若选 A 的处置（**不推荐**）

撤 B 的代价：R3 §2.5 的 26 个 `proc_*` 模板块从索引里消失，「ML-KEM 封装 / ML-KEM 密钥封装 / 怎么做 ML-KEM 封装」三条查询重新误报为「库里没有」，且 `existingBlocks` 排序、`_`→`-` 归一这两条配套修正也一并回滚。这等于把已交付、已验收的功能砍掉——** owner 2026-11-26 已授权「连同原型一起交付」，不能再当实验性**。

第三种做法（索引分两层：契约块 + 模板块分字段）也能保收益，但收益方 `search()` 与 `absence.existingBlocks` 的语义会变（需要新增「这一层算不算答案」的开关），10+ 调用方都得改。**改动面比 B 大，收益相同**。

## 4. 最大风险

**两条线的口径治理。** 块线 2026-12-01 下沉时已把索引断言写死成 288 并加了贬义注释，如果 owner 没看到 R3 §2.5 的授权与验收读数，会以为 B 是「有人擅改口径」，把 ai-helper 线已交付的能力当噪声回滚。**这正好命中项目记忆里的已知坑**（`4be`「至少 3 条误报」、`7b3`「Gemini 派发不落盘」）——必须让 owner 在同一视野里看到：A 的注释与 B 的 §2.5 验收读数，让 owner 自己裁定 288 是不是错口径。

次要风险：索引体积从 382 KB → ~440 KB 后入口 chunk 是否仍 <65,536 B，需重跑 `build:check-bundle` 实测；另外 `out/absence-cases.json` 的 23 条样本在 400 索引下需要重跑并显式作废被新块承载的条目（项目纪律 §181.5 同型）。

---

**实测证据**：
- `python3 len(json.load(BLOCK-IO-CONTRACT.json))` → **288**
- `scripts/ai-helper-blocksearch.ts:187-191` 原文确认是 ∪ 建法
- `R3-ABSENCE-CONTRACT.md §2.5` 全文含 26 个模板与实测读数表
- `RESULTS.md:12487-12512` 257→358 改动记录与五项读数
- 当前 `block-index.json` stats 实测 blockTypes=288、labeled=288/288、localizedZh=46、creationErrors=0、proc_ count=0、体积 382,165 B

评审席：Kimi (kimi-k3.1-pro)
日期：2026-12-02
