# 并行批次第三轮：A 线条款号收口 + C 线诊断完备性（2026-11-23 下午）

接 §150。第二轮（S4/S5）已把 L2 的条款号闸门与 C3.60 的浮点宏体做完并验收，剩余两项都写在 §150.4 里。
本轮把这两项并行推进，第三项（审阅 / 提交）由 lead 做。

## 为什么这么切（写作用域的硬冲突）

| 路 | 内容 | 写作用域 | 冲突点 |
|---|---|---|---|
| S6 | A 线：CMAC 条目页补条款号 + CCM 附录号口径显式化 | `docs/standards/sp800-38b-cmac/`、`docs/standards/sp800-38c-ccm/`、`scripts/p4-verdicts.ts`、`p4/`、`verdicts-index.json` | 与 S7 在 `doc-index.json` 撞车 |
| S7 | C 线：五类不支持构造的诊断完备性取证并锁死 | `src/services/ai-helper/reverse/c/`、`tests/unit/ai-helper-reverse-c-c361-*.ts`、`tests/fixtures/ai-helper-reverse-c/c361/` | 同上 |
| D | lead：整树门禁 + `docs:index` 重建 + 审阅清单 + 提交范围 | 无（只读 + 索引生成物） | — |

`docs:index.json` 与 `experiments/.../out/doc-index.json` 是**单一生成物**，两路都改 `docs/` 时只有一个人能重建。
按 §149.4 立的规矩：子代理只报告 `docs:index:check` 变红，不越界重建；由 lead 收口后统一跑一次。

## S6 的判据（不是补数据那么简单）

A 线 L2 = 块 tooltip 标准号 ∩（tooltip 条款号 ∩ 条目页「标准定位」条款号）∩ 同查询 top5 BM25。
2026-11-23 回盘更正了 §150.4 的旧理由：

- CMAC 缺号的是**条目页**（3/3 描述性文字），块侧 3 个里有 2 个带 `§6.1`；
- CCM 条目页 2/4 带号（`§6.1–§6.2`、`§6.3`），`ccm_decrypt` 的 `§6.2` 与 02 有交集，真正不相交的是 `§A.2` / `§A.3` / `§A.2.2` 附录号。

因此 S6 的两半性质不同：CMAC 是**补语料**（须回 SP 800-38B 原文核编号，禁止用块 tooltip 反推）；
CCM 是**语义口径**（附录↔正文映射或显式记不可比）。两者都要求：不得为凑命中放宽。

## S7 的判据（承诺 vs 实测）

C 线子集边界（`C-ASSEMBLER-SLICE.md`「指针、数组与 struct」）承诺五类构造「仍不支持并逐条诊断」：
解引用 `*p`、取址 `&x`、多级指针 `**`、多维数组 `b[2][2]`、struct 成员访问 `.` / `->`。
本片取证这句话是否成立：逐类记录诊断 code / 行号，缺的补上，并把结果锁成阴性对照单测（未来重构吞掉诊断必须红）。
变异验证沿用既有口径：删一条诊断 → 单测必须红；还原后源码 sha256 与变异前逐字节一致。

## 门禁顺序（lead 单点跑，禁止并行）

1. `npx vue-tsc --noEmit`
2. `npx eslint .`
3. `npm run test:unit`
4. `npm run verify:all`（**串行**，与并行作业抢 TMPDIR 会互相清目录）
5. `npm run docs:index` → `npm run docs:index:check`
6. `npm run verdicts:index:check`
7. `node dist-verify/p4/p4-verdicts.js --self-test`

## 交付

- S6 报告：`out/s5-clause-2026-11-23/REPORT.md`
- S7 报告：`out/s6-cguard-2026-11-23/REPORT.md`
- 记账：`RESULTS.md` §151（S6）、§152（S7）、§153（整树收口），由 lead 合并
- 两份报告都要求：完整命令 + 真实输出 + 字段级/例级 diff + 边界 + 下一候选

## 明确不做

- 不提交（等 owner 过 diff 后再定范围）
- 不改块 tooltip 文案（S6 只动条目页与判据脚本）
- 不新增块类型（S7 只是诊断完备性，五类构造仍不落块）

## 收口结果（2026-11-23 15:25）

| 路 | 结果 |
|---|---|
| S6 | 子代理起手即断（零改动），**lead 接管完成**：7 处定位 + 判据 + 三份产物，报告 `out/s5-clause-2026-11-23/` |
| S7 | 完成：5 组夹具 + 11 例单测 + 文档漂移改正，`reverse/c/` 零改动，报告 `out/s6-cguard-2026-11-23/` |
| D | lead 收口：单测 213/2176、`verify:all` rc=0、两个索引 check ok、`self-test` 12/12 |

记账：RESULTS §151（S6）、§152（S7）、§153（整树收口）。

**未做**：未提交（等 owner 过 diff）；未改块 tooltip（CCM 开闸门的前置，须 owner 点头）。

**补记（2026-11-24）**：上一行的「未改块 tooltip」已过期——CCM 闸门见 RESULTS §154 打开（附录号显式记录，不再直接与正文号比大小），CMAC 块 tooltip 条款号见 §156 补齐；本批次没有残留的未做项。
