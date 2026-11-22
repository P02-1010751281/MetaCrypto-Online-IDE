# AI Helper 方向提案：四个挂起问题的可执行结论（2026-11-22）

> 状态：提案 + owner 裁定记录（2026-11-22 逐条裁定见 §6）；正文仍是只读调查，落地改动另立提交
> 依据：`docs/guides/AI-HELPER.md` / `.en.md`、`experiments/ai-helper-2026-11-14/RESULTS.md`、同目录既有提案、`src/services/ai-helper/**`、本机命令实测
> 写法沿用 `MISSING-BLOCK-RULING.md` / `P3-SCOPE.md` / `P4-SCOPE.md` / `C-ASSEMBLER-SLICE.md`：结论先行、选项对比、逐条裁定、可重跑向量

## 0. 一句话结论与裁定

三条线仍并列，不做合并；**owner 2026-11-22 裁定：三线并行推进（第 1 条选 C），三条线都允许接用户自配的模型端点（第 2 条选 C，默认关闭）**。

| 线 | 裁定后定位 | 一句话理由 |
|---|---|---|
| **D** 独立检索 | 产品化主线之一，**验收形态 = 浏览器里能完成问答** | 语料全在仓库、构建期建索引、运行时纯客户端；核心检索与答案不需要模型，也不发出网络请求 |
| **A** 标准/论文 → 工作区 | 并行材料线，冻结扩面 | 原文没有可执行语义，只能给「能搭 / 部分 / 不能」并交人签核；不生成工作区 |
| **B** 参考代码 → 工作区 | 并行材料线，冻结扩面 | 唯一有确定性判据（可编译、可跑官方向量做差分），但 V3 只在维护者本机 Node harness，不是产品能力 |
| **C** 导入工作区 | 既有功能，不属本线 | 与 B 不是同一条路径：C 导入既有工作区文件，B 从代码反解析出新工作区 |

**裁定：1 选 C、2 选 C、3 选 B、4 选 B；5 确认、6 维持现状、7 确认、8 确认（有时限）、9 验收口径改为「AI 助手形态完成」、10 本提案优先、11 不改稿**（逐条见 §6；Q1–Q4 对应 1–4）。

先把两条容易写反的边界说清（按 1=C / 2=C 重写）：

1. 「三线并行」不等于「三线都扩面」。并行 = A/B 继续跑既有判据、继续维护；扩面仍须另立 owner 批准的切片（第 8 条的冻结就是这句话的约束形式）。
2. 「三条线都能接模型」不等于「默认联网」。模型是用户自配的 BYOK：没有默认端点、没有内置 key、默认关闭；不填配置时三条线都退化为纯本地能力（D 纯检索、A/B 纯解析），不发出任何外部请求。
3. 第 2 条与第 8 条不冲突：批准的是「允许接模型」这件事本身，不是「给 A/B 顺手加功能」；A/B 的模型调用要单独立切片。

## 1. 现状事实表

| # | 事实 | 证据（文件:行 / 命令输出） |
|---|---|---|
| 1 | A/B/D 三条线并列；C 是既有「导入工作区」；D 不是 A/B 的外壳 | `experiments/ai-helper-2026-11-14/PLAN.md:10-12`；`RESULTS.md:1275-1280`；`docs/guides/AI-HELPER.md:96` |
| 2 | A 线产品形态是「标准切片 → 条款单元 → 三档判据 + 人签核」，**不生成工作区** | `docs/guides/AI-HELPER.md:14`、`docs/guides/AI-HELPER.md:127` |
| 3 | A 线的判据强度：`semantic_equivalence = unverified`，只回答「能不能搭」，不回答「实现是否符合标准」 | `docs/guides/AI-HELPER.md:141`；`P4-SCOPE.md:238` |
| 4 | A 线签核绑定判据指纹；产物重生成后旧签核显示「数据已变，需复核」 | `docs/guides/AI-HELPER.md:142`；`src/services/ai-helper/signoff.ts:51`、`src/services/ai-helper/signoff.ts:82` |
| 5 | A 线当前 3 份标准 / 12 条款 / 1 能搭 / 9 部分 / 2 不能 / 25 缺口；3 个试点工程为 SHA-2 33 块 / CMAC 41 块 / CCM 113 块 | 本机 `node` 实读 `src/services/ai-helper/verdicts-index.json` 的 `totals`；`docs/guides/AI-HELPER.md:136` |
| 6 | B 线产品路径：本平台 Python 模板匹配、其它 Python AST、C 子集解析器；**不编译 C** | `docs/guides/AI-HELPER.md:105-111`；`src/services/ai-helper/reverse/code-to-workspace.ts:258` |
| 7 | B 线是唯一有确定性判据的线（可编译、可跑官方向量做差分）；但 V3 只作为维护者本机 Node harness，不进产品运行路径 | `PLAN.md:11`；`P3-SCOPE.md:164` |
| 8 | B 线 C 子集现状：`src/services/ai-helper/reverse/c/` 39 个 TS 文件、`tests/unit/ai-helper-reverse-c-*.test.ts` 54 个文件、`tests/fixtures/ai-helper-reverse-c/` 33 个目录 / 70 个文件；`KeyExpansion` 记录 279 块 / 3 条诊断 | 本机 `find`/`ls` 计数；`RESULTS.md:6096` |
| 9 | D 线产品形态：4 个入口；构建期索引、运行时浏览器检索；**不联网、不需要模型** | `docs/guides/AI-HELPER.md:3`、`docs/guides/AI-HELPER.md:20-22`；`docs/guides/AI-HELPER.en.md:3` |
| 10 | D 线当前规模：245 个块、447 篇 Markdown、4,115 节；`doc-index.json` 语料哈希 `b429fcb7663b5a14` | 本机 `node` 实读 `block-index.json` / `doc-index.json`；`RESULTS.md:7690` |
| 11 | D 线记录读数：查块 30/30、困难集 30/30、查文档 30/30、留出集 18/20（90%）、文献 16/16；调参集 16 条敢回答 / 14 条出处正确 | `RESULTS.md:1182`；`RESULTS.md:7705`；`tests/unit/doc-answer.test.ts:13-18`、`tests/unit/doc-answer.test.ts:108` |
| 12 | D 线模型：默认关闭；只发问题 + 最多 5 个候选句；key 默认 `sessionStorage`；真实 provider 未在仓库内验证；费用按用户填的单价估算 | `docs/guides/AI-HELPER.md:152`、`docs/guides/AI-HELPER.md:182`、`docs/guides/AI-HELPER.md:217`；`src/services/ai-helper/model/config.ts:8-11`；`RESULTS.md:5078` |
| 13 | 缺块回流：channel 1 已有 ticket 结构 + 本地收件箱（9 条 open）；浏览器导出报告 `expectedBlock` 恒为 `null`；channel 2 未做 | `RESULTS.md:3610`、`RESULTS.md:5300`、`RESULTS.md:3672`；`src/services/ai-helper/missing-block-signals.ts:12`、`src/services/ai-helper/missing-block-signals.ts:147`；本机收件箱实读 |
| 14 | B 的 C 样本：3 份自撰 + 3 份 `kokke/tiny-AES-c`（Unlicense，commit 钉死）；PQClean 只作外部 KAT 真值，不入库 | `p3/samples/manifest.json:3`、`p3/samples/manifest.json:10`、`p3/samples/manifest.json:51`、`p3/samples/manifest.json:67`、`p3/samples/manifest.json:112`、`p3/samples/manifest.json:141`；`PARALLEL-EXECUTION.md:49-50` |
| 15 | `PLAN.md` §3.2 记录过一次 2026-11-18 的「三线并行 / 接模型 / 缺块回流 / GitHub 样本」裁决；但 owner 仍把四项列为待答 | `PLAN.md:88-95`；本提案 §2 的选项表 |

表外还有三条与裁定直接相关的事实：

- §1 中标「记录」的评测读数是 `RESULTS.md` 的既有记录，本轮未重跑；标「本机实读」的是本次命令输出。
- 本机 `grep -rn "from '.*model/" src/services/ai-helper src/components/ai-helper` 只命中 `model/` 自身；也就是说，A/B 今天的产品路径本来就不经过模型。
- 工作区有并发未提交改动（`docs/guides/AI-HELPER.md`、`src/services/ai-helper/doc-index.json`、C 线解析器新增文件等）。本提案只引用工作区当前内容，不代提交、不代回滚；若这些改动落库，行号可能轻微漂移，以文件原文为准。

## 2. 四个开放问题的选项对比

### 2.1 Q1：是否按「D 线先做」推进？A 线与 B 线是否继续？

| 选项 | 内容 | 代价 | 可逆性 | 推荐 |
|---|---|---|---|---|
| **Q1-A** | D 先产品化；A 冻结在「三份已登记标准 + 三档判据 + 人签核」；B 冻结在「现有 Python/C 子集 + 双语言往返 + 维护者本机 V3」；A/B 继续并行维护，但不扩面、不接模型、不新增块 | A/B 的长期能力不增长；D 的语料与评测要持续维护；A/B 的「冻结」必须写成书面边界，否则会被「顺手扩一下」侵蚀 | 高：解冻只需新提案 | **推荐** |
| **Q1-B** | 只做 D，A/B 暂停 | 失去 B 的确定性判据与 A 的标准可追溯性；测试、夹具与签核记录会腐烂；与「三条并列」的既定结构冲突 | 低：知识、夹具与签核记录会过期 | 不推荐 |
| **Q1-C** | 三线并行（沿用 `PLAN.md` §3.2 的 2026-11-18 裁决） | D 的维护成本 + A/B 的扩面成本叠加；单人维护时 D 会被拖慢；A 的语料变化会持续制造判据漂移；B 每扩一类 C 构造都要全量回归 | 高 | 次推荐（若 owner 有额外人力） |

**推荐 Q1-A 的理由**：

1. D 的产品闭环已经成立：入口、检索、答案、出处、索引门禁都在产品里；它不需要新块、不需要新语料、不需要模型，是三条线里唯一可以「按现在的能力对外承诺」的线。
2. A 的产品承诺只能到「判据 + 人签核」：它不生成工作区，`semantic_equivalence` 始终是 `unverified`。把它当主线会逼着写「自动生成正确实现」这类越界断言，而仓库当前没有这个判据。
3. B 的判据最强，但产品路径只做静态解析；编译差分（V3）按 owner 2026-11-19 的纯 web 裁决固定在维护者本机（`P3-SCOPE.md:164`）。它能证明「反解析可对照」，不能证明「任意 C 程序都能翻」。
4. 「D 先做」与「A/B 继续」并不冲突：A/B 的判据、夹具与测试保留，作为维护者线的证据；新增能力必须先有 owner 批准的切片，避免把材料线误读成产品线。

**不推荐 Q1-B 的理由**：B 的确定性判据是三条线里唯一能「编译 + 官方向量差分」的；停掉它，等于把「代码 → 工作区」的可对照性一起停掉。A 的标准可追溯性也会随文档漂移而失效。暂停不是省钱，是把已有证据作废。

**Q1-C 的适用条件**：只有 owner 明确给出第二名维护者，且愿意承担 A 的语料扩面与 B 的语法族扩面，才选 C。否则「并行」会退化成「三件都做一半」。

### 2.2 Q2：A/B/D 是否接模型？接了要什么成本与合规代价？

| 选项 | 内容 | 代价 | 可逆性 | 推荐 |
|---|---|---|---|---|
| **Q2-A** | 全部不接模型：D 的选句也删除或永久关闭；A/B 不接 | 失去 D 的可选增强；核心检索与答案不受影响 | 高：代码可留，默认关即可 | 可选（若 owner 要求零外部请求） |
| **Q2-B** | 仅 D 保留默认关闭的 BYOK 选句；A/B 的产品路径不接模型 | 只有用户显式打开 D 开关时，问题 + 最多 5 个候选句出境；key 存浏览器；仓库内没有真实 provider 验证；费用用户自付 | 高：关掉开关即回到零请求 | **推荐** |
| **Q2-C** | A/B/D 都接模型（A 读标准写条款解释/草稿，不生成工作区；B 解释/建议映射） | 出境内容扩大到标准原文与参考代码；A 的模型输出可能被误当判据；B 的模型解释不能进 KAT；评审、许可与复现成本最高 | 高，但改造成本大 | 不推荐 |

**成本与合规代价对照**：

| 维度 | Q2-A | Q2-B | Q2-C |
|---|---|---|---|
| 数据出境 | 无 | 仅用户打开 D 开关时：问题 + 5 个候选句 | 标准原文、参考代码片段、工作区 JSON 都可能出境 |
| 评审 | 无 | provider 条款、日志与数据驻留由用户自选；仓库不置默认 provider | 需新增 A/B 的数据分类、许可/保密审查、日志保留策略 |
| 可复现性 | 完全确定 | 模型输出不进判据；答案与出处仍由确定性检索给出 | 模型输出若进判据会破坏可复现性；只能作「解释/草稿」并与判据隔离 |
| 成本 | 0 | 用户自付；无内置价目表；失败也计费 | A 线长上下文，成本最高；B 线中等 |
| key 处理 | 无 | 默认 `sessionStorage`；同源脚本与扩展可读；只进 `Authorization` 头 | 同 Q2-B，且 A/B 的上传面更大 |

**推荐 Q2-B 的理由**：

1. D 的核心价值是「检索 + 答案 + 出处」，不是生成式回答；模型只做选句，默认关闭，关掉后完全离线。这条路径已经有真实浏览器验收（本地假 provider 走真实 HTTP），但真实 provider 仍未在仓库内验证（`docs/guides/AI-HELPER.md:217`），所以不能把它写成默认能力。
2. A/B 的判据分别是「三档 + 人签核」与「编译/向量差分」；模型只能在旁边写解释或建议，不能改写判据（`PARALLEL-EXECUTION.md:167`）。把模型接进 A/B 的产品路径，收益是「少写几段说明」，代价是「标准原文/参考代码出境 + 评审 + 复现性」三件事同时上升，不划算。
3. 2026-11-18 的 `PLAN.md` §3.2 记录过「A/B/D 接模型、允许出境」（`PLAN.md:88-95`）。本提案**收窄**为「仅 D 可选、A/B 不接」；如果 owner 认为那次裁决仍然优先，请选 Q2-C，并接受上表的评审与复现成本——不要在两份口径之间含糊。
4. 不接模型的替代不是「能力变差」：D 的抽取式答案、A 的三档判据、B 的静态解析与诊断都已经存在；模型只影响「解释文本」这一层，不影响判据。

### 2.3 Q3：缺块信号（MissingBlockReport / 缺块工单）是否回流维护者线？

| 选项 | 内容 | 代价 | 可逆性 | 推荐 |
|---|---|---|---|---|
| **Q3-A** | 浏览器直接创建远端工单（channel 2） | 需要服务、凭据、反滥用与隐私处理；纯 web 没有写仓库的能力；浏览器不知道 `expectedBlock` 该长什么样 | 难：外部 issue 已发出，难以撤回 | 不推荐 |
| **Q3-B** | 浏览器导出证据报告 → 维护者门禁入库（channel 1） | 多一个人工环节；报告可能堆积；需要维护者响应节奏 | 高：维护者接收前不写仓库 | **推荐** |
| **Q3-C** | 只在会话内计数，不导出 | 缺口对维护者不可见；用户以为已上报；下一轮还会重复踩同一个缺口 | 高 | 不推荐 |

**推荐 Q3-B 的理由与规则**：

1. 现有实现已经把 channel 1 的数据面做完：ticket 结构、去重键、稳定序列化、收件箱（9 条 open）、浏览器导出报告、维护者 `--report` 重算哈希（`RESULTS.md:3610`、`RESULTS.md:5300`）。**缺的不是能力，是裁定**：是否把它写成维护者线的正式入口。
2. 报告不是 ticket：浏览器只看得见「这一行翻不成块」，不知道期望块签名，所以 `expectedBlock` 恒为 `null`；维护者补齐签名后才入库（`src/services/ai-helper/missing-block-signals.ts:147`）。这条边界必须保留，否则收件箱会出现「假证据」。
3. 只收 `unresolved` / `unsupported` / `foreign-code`；`semantic-drift`（块出来了但语义有差）不算缺块，混进去会让计数说谎（`RESULTS.md:5312`、`RESULTS.md:5337`）。
4. 去重键是「语义标签 + 来源哈希」，不取整文件哈希、不取行号：整文件哈希会让无关编辑反复开新票，行号会随上游漂移（`RESULTS.md:3637`）。
5. A 线的「不能搭」是判据产物，不是一次解析报出来的节点，**不并入这个通道**（`RESULTS.md:5335-5336`）；如果 owner 要 A 线也回流，另立「gap note」字段，不要复用 ticket 的 `expectedBlock`。
6. 产品侧仍然纯 web：不联网、不存 key、不写仓库；导出用 Blob 下载，维护者脚本消费。channel 2 继续留接口，不做实现（`RESULTS.md:3672`）。

### 2.4 Q4：B 线的 C/C++ 样本来源怎么定？

| 选项 | 内容 | 代价 | 可逆性 | 推荐 |
|---|---|---|---|---|
| **Q4-A** | 只用仓库内自撰夹具 | 零许可风险；但无法覆盖第三方真实代码的构造，V3 的「参考实现」说法会名不副实 | 高 | 可作基线，不单独推荐 |
| **Q4-B** | 仓库内自撰夹具作回归基线 + 外部白名单（tiny-AES-c 作样本，PQClean 作 KAT 真值）+ manifest 签核 | 需要维护来源、commit、file sha、许可证与获取日期；每条外部样本要人工签 | 高：外部样本只作证据，不随产品分发 | **推荐** |
| **Q4-C** | 运行时用户导入，不入库 | 用户自担许可；无法复现；不能当判据证据；容易把「用户贴的代码」误当成已验收语料 | 高 | 作为产品行为可以保留，但不作语料来源 |

**当前事实（不是印象）**：

- `p3/samples/` 有 6 份 C 样本：3 份自撰（按 FIPS 197 / SP 800-38A / GB/T 32907 的附录表转写，AGPL-3.0-or-later），3 份 `kokke/tiny-AES-c`（Unlicense，commit `23856752…`，`aes.c` 的 sha256 已钉死）。
- `tests/fixtures/ai-helper-reverse-c/` 有 33 个目录 / 70 个文件，以 C3 系列的合成回归样本为主（抽查 `c333/sample-web.c`、`c330/sample.c`、`c336/ternary/sample.c`；其中 `c336` 头部明写「自撰样本，非第三方参考实现」），不是第三方参考实现。
- PQClean 只作外部 KAT 真值：本机 clone 到临时目录（`PQCLEAN_DIR` 可覆盖），编译 `ml-kem-512/clean`，把 `pk/sk/ct/ss` 四项与生成代码对照；**没有把 PQClean 源码复制进仓库**（工作目录在系统临时目录，见 `p3/run-pqclean-kat.mjs:37`、`p3/run-pqclean-kat.mjs:42`）。
- `p3/samples/manifest.json:3` 写明它是「V0 的唯一哈希真值表」：样本任何改动都必须同步，否则 V0 直接失败，不提供自动刷新。

**合法性责任（建议写进维护者线）**：

| 角色 | 责任 |
|---|---|
| owner | 指定样本合规责任人；批准非 permissive 许可的样本 |
| 维护者（合规责任人） | 对每条外部样本在 manifest 上签 `repo` / `commit` / `file sha256` / `license` / `retrieved`；拒绝来源不明或许可不明的样本 |
| 贡献者 | 提交样本时附来源与许可证；不得贴入未授权代码；不得用「自动升级」替换样本 |
| 模型 / 用户 | 不承担合法性判断；运行时导入由用户自担，且不进仓库、不进判据 |

**推荐 Q4-B 的附加规则**：

1. 优先 `Unlicense` / `MIT` / `Apache-2.0` / `CC0`；`GPL` / `AGPL` 或未知许可的样本不得直接入库，除非 owner 书面批准并保留完整许可文本。
2. 外部样本只作维护者回归证据，不随产品分发；产品里只保留「用户导入」的运行时路径，导入内容不落仓库。
3. manifest 是唯一哈希真值表；任何样本改动都要同步 manifest，并让 V0 失败即拒绝。
4. 不接受自动刷新、自动升级或「按最新 commit 重取」；样本版本必须由人签。

## 3. 推荐落地：3 个可执行切片

> 三个切片都只做「证据与门禁」，不新增块类型、不改判据、不扩语料。每个切片都给出重跑命令；依赖浏览器或编译器的切片在命令里写明环境要求，不能重跑的读数不写进结论。

### 3.1 切片 D-1：D 线新留出集 + 索引新鲜度

| 项 | 内容 |
|---|---|
| 目标 | 在不调参的前提下新建一套 D 线留出集（≥20 题），同时把语料哈希与文档计数做成可核对的读数 |
| 产出 | 新留出集文件、一次 eval 报告、语料哈希与计数 |
| 不做 | 不改检索权重、不改答案阈值、不拿新留出集调参 |

**验收判据**：

1. 新留出集在跑之前落盘，题目不来自现有 `docsearch-eval.json` / `docsearch-holdout*.json`；跑完不因结果改阈值或权重。
2. `npm run docs:index:check` 返回 0；`doc-index.json` 的 `corpus.files` / `corpus.sections` / `corpus.hash` 与报告一致（当前工作区为 447 / 4,115 / `b429fcb7663b5a14`；若语料变动，记录旧值 → 新值）。
3. 报告给出 recall@5、答案可回链率、出处正确率；旧 eval / holdout 读数保持不变，或变化有逐条解释。
4. 失败样本逐条登记，不为了变绿改判据。

**可重跑向量**：

```bash
npm run docs:index:check
npx tsx scripts/ai-helper-docindex.ts eval experiments/ai-helper-2026-11-14/docsearch-holdout-new.json
node -e 'const d=require("./src/services/ai-helper/doc-index.json"); console.log(d.corpus.files, d.corpus.sections, d.corpus.hash)'
```

### 3.2 切片 D-2：无模型答案卡 + 拒答 + 出处

| 项 | 内容 |
|---|---|
| 目标 | 在模型开关关闭时，验证答案卡逐句可回链、答不出来时不冒充、PDF 命中只给路径 + 页码 |
| 产出 | 真浏览器验收读数与截图；网络请求计数为 0 |
| 不做 | 不接真实 provider、不把模型选句写进默认路径 |

**验收判据**：

1. 默认关闭：打开页面到完成一次查询，外部请求计数为 0；不打开模型设置窗就不发任何请求。
2. 有答案时每句带 `[n]` 序号与 `路径:行号`；点出处能定位到原文那一行。
3. 无答案时显示「没有找到能直接回答这句的依据」+ 缺词（最多 6 个），不拿最近段落冒充答案。
4. PDF 命中只给 `路径#page=页码`，不打开文件；控制台 0 error、0 CSP 违规。
5. 截图与 summary 落在 `experiments/ai-helper-2026-11-14/out/`，不写系统临时目录当交付物。

**可重跑向量**：

```bash
# 另开终端，干净 dev 实例
npm run dev -- --port 5240
BASE_URL=http://localhost:5240 node scripts/verify-ai-assistant.mjs

# 模型默认关的请求计数（本地假 provider，真实 HTTP 穿 CSP；复用同一个实例）
BASE_URL=http://localhost:5240 node scripts/verify-ai-helper-model.mjs
```

### 3.3 切片 M-1：材料线冻结 + 来源清单门禁

| 项 | 内容 |
|---|---|
| 目标 | 把 A 的 3 份标准 / 12 条款 / 签核指纹，与 B 的 6 份 C 样本 / 哈希 / 许可证冻结成一份可检查的清单；不新增块、不扩语料 |
| 产出 | A 的 `verdicts-index.json` 读数；B 的 `manifest.json` 与 sha256 核对结果；一份「材料线冻结」记录 |
| 不做 | 不新增语法族、不新增块类型、不把 V3 塞进 `verify:all` |

**验收判据**：

1. A：`npm run verdicts:index:check` 返回 0；`verdicts-index.json` 的 `totals` 为 3 份标准 / 12 条款 / 1 能搭 / 9 部分 / 2 不能 / 25 缺口。
2. A：签核指纹失效路径可复现——改一条条款文本后，旧签核显示「数据已变，需复核」；改回后恢复。
3. B：6 份样本的 sha256 与 `p3/samples/manifest.json` 逐条相等；每条都有 `source` / `license` / `retrieved`；外部 3 条还有 `repo` / `commit` / `file sha256`。
4. B：C 线单测通过；V3 仍只在维护者本机跑，不写成产品能力。
5. 清单里没有未签来源的样本；没有 GPL / AGPL / 未知许可的外部样本（除非 owner 书面批准）。

**可重跑向量**：

```bash
npm run verdicts:index:check
node -e 'const v=require("./src/services/ai-helper/verdicts-index.json"); console.log(v.totals)'
sha256sum experiments/ai-helper-2026-11-14/p3/samples/*.c
npx vitest run tests/unit/ai-helper-reverse-c-*.test.ts
```

## 4. 明确不做的与理由

| # | 不做 | 理由 |
|---|---|---|
| 1 | 自动远端工单（channel 2） | 纯 web 没有写仓库的能力；需要服务、凭据、反滥用与隐私处理；浏览器不知道 `expectedBlock`，会产出假证据（`RESULTS.md:3672`；`src/services/ai-helper/missing-block-signals.ts:12`） |
| 2 | A/B 接模型 | A/B 的判据是确定性的；模型只能写解释/草稿，接进产品路径只会增加出境、评审与复现成本（`PARALLEL-EXECUTION.md:167`；`docs/guides/AI-HELPER.md:22`） |
| 3 | 任意 PDF / 标准自动切条款 | 三档判据只对登记原文成立；任意 PDF 导入不会生成新判据，这是已写明的边界（`docs/guides/AI-HELPER.md:125`） |
| 4 | 新增块类型 | 新增块必须在构建期改 `src/blocks` + 双生成器 + 注册链并重新打包；浏览器内做不到，属维护者线（`PLAN.md:18`） |
| 5 | 桌面 sidecar / 浏览器内编译 | owner 2026-11-19 已裁纯 web；V3 只作维护者本机 Node harness，不进产品运行路径（`P3-SCOPE.md:164`） |
| 6 | A 线「标准 → 工作区」生成 | A 线只给三档判据 + 人签核 + 试点工程复制；不生成工作区，也不承诺语义等价（`docs/guides/AI-HELPER.md:127`、`docs/guides/AI-HELPER.md:141`） |
| 7 | 把 D 叫「AI 助手」或当成 A/B 的外壳 | D 是三条并列线之一；它的交付物是「答案 + 出处」，不是 A/B 的入口壳（`RESULTS.md:1275-1280`） |
| 8 | 把 V3 写成产品能力 | V3 需要本机 gcc/clang 与维护者脚本；产品里只有静态解析（`P3-SCOPE.md:164`） |
| 9 | 用新留出集调参 | 留出集的价值在「出题后一次跑、未调参」；为刷分调权等于把它降级成第二个调参集（`RESULTS.md:1204-1206`） |
| 10 | 把外部样本随产品分发 | 外部样本只作回归证据；分发会引入许可与来源义务，且产品不需要它 |
| 11 | 在本轮改稿件 222 口径 | 工作区当前 245 块，稿件按 tag v2.0.0 的 222 口径；是否改稿由 owner 另行裁定，不混进本提案（`RESULTS.md:5415`） |
| 12 | 改 `docs/` / `RULES.md` / `README` / `src/**` / `tests/**`，或 `git add` / `git commit` | 本提案只新建一个文件；取证与裁定不靠改代码完成 |

## 5. 待 owner 逐条裁定清单

> **已裁定（2026-11-22）：11 条逐条结论见 §6。** 下表保留选项与建议原文作为裁定依据，不再要求回复。

| # | 裁定项 | 选项 | 建议 |
|---|---|---|---|
| 1 | Q1：是否按「D 先产品化、A/B 材料线并行维护」推进？ | A：D 主线，A/B 材料线；B：只做 D，A/B 暂停；C：三线并行（沿用 `PLAN.md` §3.2） | **A** |
| 2 | Q2：A/B/D 是否接模型？ | A：全部不接；B：仅 D 可选 BYOK，A/B 不接；C：A/B/D 都接 | **B** |
| 3 | Q3：缺块信号是否回流维护者线？ | A：自动远端工单；B：导出报告 + 维护者门禁入库；C：只在会话内计数 | **B** |
| 4 | Q4：B 的 C/C++ 样本来源怎么定？ | A：只用仓库内自撰夹具；B：仓库夹具 + 外部白名单 + manifest 签核；C：运行时用户导入，不入库 | **B** |
| 5 | 若 Q2 选 B：D 的模型选句是否保持「默认关闭、只在用户显式打开时发请求」？ | 确认 / 否决 | 确认 |
| 6 | 若 Q3 选 B：收件箱的响应责任人是谁、节奏如何？ | 维护者每周一次 / 每次发布前一次 / owner 指定 | 每次发布前一次 |
| 7 | 若 Q4 选 B：外部样本的合规责任人是谁？ | owner 指定（建议维护者兼）/ 另设 / 暂不引入外部样本 | owner 指定 |
| 8 | A/B 材料线冻结：在 owner 批准新切片前，是否不扩语料、不扩语法族、不新增块？ | 确认 / 否决 | 确认 |
| 9 | D 主线验收：是否接受 §3 的 D-1 / D-2 作为下一轮？ | 确认 / 否决 | 确认 |
| 10 | 与 `PLAN.md` §3.2 的 2026-11-18 裁决冲突时，以哪份为准？ | 本提案 / 2026-11-18 裁决 / 先合并再裁 | 本提案 |
| 11 | 稿件 222 口径 vs 工作区 245 块：本轮是否改稿？ | 不改（按 tag v2.0.0 口径）/ 改（另立切片） | 不改（`RESULTS.md:5415`） |

**裁定后的执行顺序**：先落 Q1–Q4 四条（决定方向），再落 5–9（决定边界与责任人），最后处理 10–11（决定口径冲突）。在 Q1–Q4 未回复前，A/B 不扩面、D 不接真实 provider、缺块报告不自动入库。

## 6. 裁定记录（owner，2026-11-22）

> 本节是裁定的唯一记录处；正文 §0–§4 的建议与选项保留原样，冲突时以本节为准。

| # | 裁定项 | 裁定 | 落地口径与现状 |
|---|---|---|---|
| 1 | Q1：三条线怎么排 | **C：三线并行**（沿用 `PLAN.md` §3.2 的 2026-11-18 裁决） | A/B 继续维护既有判据、D 继续产品化；任何扩面另立切片 |
| 2 | Q2：A/B/D 是否接模型 | **C：三条线都可以接**，但只走用户自配的 BYOK，默认关闭 | 复用 `src/services/ai-helper/model/config.ts`：无默认端点、无环境变量、无内置 key，空配置即「没接模型」；key 默认 `sessionStorage`，勾「记住」才落 `localStorage`；http 仅允许 loopback 主机。A/B 的模型调用单列切片，当前产品路径不过模型 |
| 3 | Q3：缺块信号怎么回流 | **B：导出报告 + 维护者门禁入库** | 已实现 channel 1：`src/services/ai-helper/missing-block-ticket.ts` 定义 ticket（去重键 = 语义标签 + 来源哈希）、`experiments/ai-helper-2026-11-14/inbox/*.json` 现有 9 条 open（unsupported-pointer 3 / unsupported-preprocessor 6）、面板只读计数、`scripts/verify-ai-helper-missing-block.mjs` 做真浏览器验收 |
| 4 | Q4：B 的 C/C++ 样本来源 | **B：仓库夹具 + 外部白名单 + manifest 签核** | 现状 3 份自撰 + 3 份 `kokke/tiny-AES-c`（Unlicense，commit 钉死）；PQClean 只作外部 KAT 真值、不入库 |
| 5 | D 的模型开关默认状态 | **确认**：默认关闭，不打开设置窗就不发请求 | `ModelSettingsDialog.vue` + `model/config.ts` 现状即此；「用户/管理员不填接入点」时连接不存在，退化为纯检索 |
| 6 | 缺块报告谁响应、多久一次 | **维持现状**：落仓库收件箱（channel 1），不开远端 issue、不做后台工单面板；每次发布前扫一遍 inbox | 远端自动工单属 channel 2，需要服务与凭据，`missing-block-ticket.ts` 只定义结构、不实现上报；浏览器导出的 `expectedBlock` 目前恒为 `null` |
| 7 | 外部样本合规责任人 | **确认**：owner 指定（建议维护者兼） | manifest 逐条记录来源、许可证、commit；责任人签字后才入库 |
| 8 | A/B 冻结扩面 | **确认（有时限）**：现在冻结；语料 / 语法族 / 新块要变时另立切片，不顺手扩 | 复核点：每次发布前重看一次冻结边界（问题集本身会变，冻结是快照不是永久承诺） |
| 9 | D 主线验收 | **改口径**：验收 = **AI 助手形态完成（能在浏览器里完成问答）** | D-1（新留出集 + 索引新鲜度）与 D-2（无模型答案卡 + 拒答 + 出处）是实现手段，不是终点；「答不出就明说 + 每句可回链」是形态的一部分 |
| 10 | 与 `PLAN.md` §3.2 冲突以哪份为准 | **本提案优先** | 1=C 本就沿用 §3.2 的并行结论，两份文档在方向上一致；差异只在「是否接模型」的表述细化 |
| 11 | 稿件 222 口径 vs 工作区 245 块 | **不改稿** | `tag v2.0.0` 已钉 222 活动块 / 248 合并去重（`git rev-parse 'v2.0.0^{commit}'` = `0d6ba14`）；245 是 main 上的新块（int16/32/64 那 20 个），下次发版重钉 tag 时再同步稿件四源 |
