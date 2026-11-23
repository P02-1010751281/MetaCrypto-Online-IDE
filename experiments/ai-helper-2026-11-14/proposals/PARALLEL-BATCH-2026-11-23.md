# AI Helper 并行批次（2026-11-23）：按线拆 spec 同时做

> 状态：待派工。派工后每个 spec 的记账写进 `RESULTS.md` 新节，不写进本文件。
> 依据：`AI-HELPER-DIRECTION.md` §6（owner 2026-11-22 逐条裁定）、`PARALLEL-EXECUTION.md` §1（写作用域与串行点）。
> 本文件只回答一件事：现在要同时推进的到底是哪几个 spec、各自能写哪些文件、做到什么算完。

## 0. 口径先对齐

1. **「都做」不是新决定**。owner 2026-11-22 已裁定：三条线并行（Q1=C）、三线都允许接用户自配的 BYOK 模型且默认关闭（Q2=C）、缺块回流走本地收件箱（Q3=B）、B 的样本走仓库夹具 + 白名单（Q4=B）。本批次是执行这份裁定，不再重复讨论方向。
2. **并行 ≠ 扩面**。同一份裁定第 8 条：A/B 现在冻结扩面，语料 / 语法族 / 新块要变时**另立切片并经 owner 点头**。所以 S2 只带一个候选构造，S3 只修既有判据、不新增标准。
3. **模型不进判据**（DIRECTION §3.6）：A 的三档覆盖、B 的 KAT 差分、D 的 recall@5 只能由确定性代码算，模型只进解释与草稿。

## 1. 本批 spec

| ID | 线 | 内容 | 独占写作用域 | 完成定义（判据） | 依赖 |
|---|---|---|---|---|---|
| **S1** | D 检索 | D-1 索引新鲜度 + D-2 无模型答案卡 / 拒答 / 出处 | `src/services/ai-helper/doc-*.ts`、`doc-index*.json`（只由脚本重建、不手改）、`src/components/ai-helper/{DocSearchPanel,AnswerCard,AnswerSection}.vue`、`tests/unit/doc-*.test.ts`、`scripts/verify-ai-helper-doc*.mjs` | `docs:index:check` ok；留出集读数不降（写题纪律：期望页先 grep 到关键词）；真浏览器里完成一次问答并留截图与断言数 | 无 |
| **S2** | C（B 线的 C 前端） | C3.59 候选①：对象式宏体是浮点字面量（`#define HALF 0.5`）时给出同一条 `float-literal`，而不是留成未定义变量 | `src/services/ai-helper/reverse/c/**`、`tests/unit/ai-helper-reverse-c-*.test.ts`、`tests/fixtures/ai-helper-reverse-c/c359/` | 阴性对照（整数宏体不报、`#define R 2.5` 与字面量文案同源）；gcc 差分实编实跑；C 线套件全绿；面板 `reason`/`detail` 与解析层同源 | 无。构造本身需 owner 点头（裁定 8） |
| **S3** | A 标准→工程 | 两处判据修复：`typecheck` 的「0 unknown」不可达、L2 tooltip 证据对 SHA-256 是死的 | `scripts/p4-*`、`experiments/ai-helper-2026-11-14/p4/`、`src/services/ai-helper/verdicts-index.json`（只由 `verdicts:index` 重生成） | 三份已登记标准的产物除判据字段外逐字节不变；判据可由脚本复算；`verdicts:index:check` ok | 无。不新增标准目录（扩面另批） |
| **S4** | 共享 | 缺块裁决 B/C 候选提案：`pointer_param_ref` / `cpp_directive` / 整函数块 | 新提案文件（`proposals/MISSING-BLOCK-RULING-B.md` 之类） | 只出提案与代价对比，不落代码 | 收件箱 9 条 open |
| **S5** | 共享（串行） | 合并后整树门禁 + 全量单测 + 真浏览器总检 | 无（只读 + 产出门禁产物） | `verify:all` rc=0、`vue-tsc` 0、全量单测 0 红 | S1–S3 全部交付 |

**明确不做**：缺块 channel 2（裁定 6 维持现状）、A 的其余 37 个目录切片、B1 多生成器非字面量诊断（另立切片）、新块类型（须构建期改 `src/blocks` + 双生成器 + 重打包）、P5 单入口（等 A/B 输出稳定）、AI Helper 镜像到 metacrypt_server（跨仓，另立）。

## 2. 串行点与冲突纪律

1. **整树门禁是单点**：S1–S3 只跑本域单测与类型检查，不跑 `verify:all`；S5 由一人跑一次。`PARALLEL-EXECUTION.md §1.2` 记过事故：`test:unit` 与 `verify:all` 共用 `TMPDIR=.tmp-build` 会互相清目录，31 个测试文件 `ENOENT`。
2. **三处真串行**（同文件 §1.3）：新增块类型、合并前整树门禁、P5 单入口。
3. **并发会话**：工作区有他人的 5 处未提交改动（`.gitignore`、`RULES.md`、`eslint.config.js`、冻结审计 `README.md`、未跟踪的 `组会报告-2026-11-19.md`）。本批不得改写它们，也不代提交；提交前核对 mtime 与断言原文（MEMORY 32f）。
4. **行数约定**：`reverse/c/parser.ts`（690 行）与 `types.ts`（551 行）早已越过 ≤500 行；S2 不改结构，只加判据，新增行数不回流到别处。

## 3. 派工编制

| 角色 | 建议通道 | 说明 |
|---|---|---|
| S1 / S2 / S3 builder | `magpie-anthropic`（Claude Sonnet 5.5）或 `magpie/auto/gpt-6.1-terra` | 需能写盘；完成后核对磁盘产物 |
| S4 只读提案 | 任一可用通道 | 只写一份提案 |
| S5 门禁 | lead 本人 | 收口只能一个人做 |

**通道纪律**：`kimi-k3.1-pro` 与部分 Gemini 路由接受派发但不落盘（MEMORY 7b3）；派工后先核对文件 mtime，再验收。

## 4. 验收纪律

1. 子代理完成报告**不是验收**：整合树重跑门禁与真浏览器（MEMORY 202）。
2. 每个 spec 交付必须带「命令 + 真实输出」，浏览器证据落 `experiments/ai-helper-2026-11-14/out/`。
3. 每片记账写 `RESULTS.md` 新节（编号续 §142 之后），含病因、做法、证据读数、边界与下一步候选。
