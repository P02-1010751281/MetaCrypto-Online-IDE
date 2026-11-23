# 并行批次第二轮（2026-11-23 下午）

承接 `PARALLEL-BATCH-2026-11-23.md`（第一轮：S1 D 线验收 / S2 C3.59 / S3 A 线判据，已收口于 RESULTS §143–§147），本轮两路，写作用域互不重叠。

## 背景

第一轮收口后，L2 补锚点（RESULTS §148）把 SHA-256 的 L2 从「数据里没有」变成「有指向」，但暴露一条判据不精确：`L2 = tooltip 含标准号 ∩ 同查询 top5 BM25` 不看条款号，`03-MessageExpansion` 命中了填充块 `hash_sha256_pad_text`（§148.4）。owner 同意本轮改这条判据语义。

C 线 C3.59（§145）只放宽到「宏体恰为一个无后缀 floatnum」，带符号与带后缀写法仍落到「未定义变量」。

## 本批 spec

| ID | 线 | 内容 | 完成定义 | 写作用域 |
|---|---|---|---|---|
| **S4** | A | L2 命中要求「tooltip 条款号 ∩ 条款标准定位」有交集；无可比条款号的块显式标「不可比」 | 03 不再命中填充块；01/04/05 仍命中 compress；02 仍命中三 pad；CMAC/CCM 产物逐字节不变；`verdicts:index:check` ok | `scripts/p4-verdicts.ts`、`p4/`、`verdicts-index.json` |
| **S5** | C | C3.60：`#define NEG -2.5` / `2.5f` / `2.5L` / `1e3` 也给出 `float-literal`（带源码原文） | C 线套件全绿（基线 55 文件 / 407 例）+ 阴性对照 + gcc 差分 + lint 0/0 + typecheck 0 | `reverse/c/macros.ts`、C 线单测与夹具、`docs/guides/AI-HELPER*` |
| **S6** | 串行 | 合并后整树门禁 + RESULTS §149/§150 记账 | lead 一人跑 | — |

## 硬边界（沿用第一轮）

1. 不扩面：S5 只放宽一条判据，不加新块、不扩语法族。
2. 整树门禁是单点：并行期只跑本域单测与 typecheck，`verify:all` 由 lead 合并后跑一次。
3. 子代理不写 `RESULTS.md`、不提交、不碰他人 5 处未提交改动（`.gitignore`、`RULES.md`、`eslint.config.js`、冻结审计 README、组会报告）。
4. 子代理报告不是验收：lead 必须独立复跑读数。

## 已知环境约束

- 本会话（2026-11-23 下午新会话）的子代理策略不允许 `magpie/gpt-6.1-terra` 等跨家族路由（`child LLM route ... is not allowed for this Session`），只能用默认通道；第一轮那种按模型分派的做法在本会话不适用。
- Chrome 类浏览器验收脚本在长 `TMPDIR` 下会因 singleton socket 超 107 字符而 FATAL（§147.2）；本轮两路都无浏览器步骤，不受影响。
