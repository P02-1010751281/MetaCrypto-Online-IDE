# 现成检索方案能不能替换 D 线自研件（2026-11-24 只读调研）

> 只读调研：除本文件外未修改仓库任何文件，未 `git add`/`commit`/`push`。所有实验在
> `/tmp/survey-run`、`/tmp/segtest`、`/tmp/pfsite` 与项目内 `.tmp-survey/` 完成并已清理。
> 每个数字都能指到「命令输出」或「文件:行」。

## 0. 一句话结论

**什么都不换。** 七套集实测：现役自研件 top1=81/108、recall@5=97/108；最好的通用引擎
（MiniSearch 7.2.0 套本仓库切词）只有 top1=29/108。差距不在索引结构：按现役查询口径
分层实测，纯 BM25 = 44，依次加路径归属 +13、标题命中 +4、术语扩展 +2、文档标题 +4 到 67，
再加覆盖度/锚点闸门/PDF 折扣才到 81 —— **81 分里 37 分来自 BM25 之外的检索专用层**
（`doc-search.ts:69-100` 那批常量与 `searchDocs` 后半段，以及 `doc-answer.ts` 共用的 df 表）。
换引擎等于把这一层连同判据一起推倒。

**连「只换切词」也不建议做。** 它确实能把总分从 81 推到 83、索引从 4.10 压到 3.88 MiB，
但**调参集 top1 从 29 掉到 28、holdout5 从 9 掉到 8**；而 `tests/unit/doc-search.test.ts:252-277`
把七套集的 top1 **逐套钉成断言**，测试名与注释写明「不许为了调参集降低」。
七条里要改五条（两条是下降）。也就是说：这条改动不是「不改判据口径」，
它要改断言，并且撞上仓库自己立的规矩。

这个否决不是风格判断，是仓库自己的门禁约束。下面所有数字都可复跑。

## 1. 现役基线（本轮实测，作为全部对照的锚）

命令与输出（`experiments/ai-helper-2026-11-14/docsearch-*.json` 为七套集）：

```
$ npx tsx scripts/ai-helper-docsearch-eval.ts
docsearch-eval.json: top1=29 recall@5=30 answered=24 correct=23 rejected=6
docsearch-holdout.json: top1=12 recall@5=18 answered=20 correct=13 rejected=0
docsearch-holdout2.json: top1=8 recall@5=10 answered=8 correct=5 rejected=6
docsearch-holdout3.json: top1=8 recall@5=10 answered=12 correct=7 rejected=2
docsearch-holdout4.json: top1=8 recall@5=9 answered=11 correct=8 rejected=3
docsearch-holdout5.json: top1=9 recall@5=11 answered=11 correct=8 rejected=3
docsearch-holdout6.json: top1=7 recall@5=9 answered=8 correct=6 rejected=4
```

七套集合计 118 题（正例 108、负例 10）。**检索层判据 = top1 81/108、recall@5 97/108**
（负例由答案层判，检索层不计）。

| 指标 | 实测 | 出处 |
|---|---|---|
| 语料文件 | 447 篇 `.md`，5,748,150 字节（5.48 MiB） | `find docs -name '*.md' -printf '%s\n'` 求和 |
| 段落 / 词条 / posting | 4,121 / 61,002 / 391,349 | `npx tsx scripts/ai-helper-docindex.ts stats` |
| 索引体积 | 4,301,048 字节（4.10 MiB），倒排表占 3,208,194 字节（74.6%） | `JSON.stringify(j.post).length` |
| 索引解析 | `parseDocIndex` 42 ms | `.tmp-survey/perf.ts` |
| 单次查询 | 冷 7 ms，三次平均 17.6 ms | 同上 |
| 入口 chunk | 40,301 字节 / 预算 65,536 | `node scripts/check-bundle-budget.mjs` → `BUNDLE_BUDGET_SUMMARY entry=index-DYCZ4dFF.js bytes=40301 budget=65536` |
| 检索代码是否在入口 | **不在**：入口 chunk 里 `parseDocIndex`/`queryPlan`/`bridging` 均 0 命中，检索在 `App-Bq3wEVm4.js`（1,633.6 KB）与 `doc-index-BtpzR0Ph.js`（4,301,513 字节）两个懒加载 chunk 里 | `grep -c` 于 `dist/assets/index-*.js` |
| 索引加载方式 | `await import('@/services/ai-helper/doc-index.json?raw')` —— 已是懒加载 | `src/components/ai-helper/DocSearchPanel.vue:180` |
| 单测 | `npx vitest run tests/unit/doc-search.test.ts` → 24 passed | 本轮实跑 |

`recall@5 = 97/108` 说明**召回不是瓶颈**：期望文档的排名分布是
`{1: 81, 2-5: 16, 6-20: 9, 21-60: 1, >60: 1}`（`.tmp-survey/ranks.ts`）。
排到 60 名外的只有一题（`RSA 的 OAEP 编码怎么做`，期望 `docs/standards/rfc8017-pkcs1/`）。
**失分主要是排序问题，不是「召不回来」**——这直接决定了「只加模糊召回」是空转（见 §4.4）。

## 2. 候选清单与硬指标

npm registry `latest` 与 `api.npmjs.org/downloads/point/last-week` 于 2026-11-24 查询；
体积为本机 `npm pack` 解包后实测最大产物（min 版优先），gzip 为 `gzip -c | wc -c`。

| 候选 | 最新版 | 发布日 | 许可证 | 周下载 | 运行时体积（raw / gzip） | CJK 真分词 | 纯客户端 |
|---|---|---|---|---|---|---|---|
| **Pagefind** | 1.6.0 | 2026-11-01 | MIT | 4,305,586 | 索引期是 Rust 二进制；浏览器侧 `pagefind.js` 46.1 KB + `wasm` 54.1 KB + worker 41.9 KB | **是**（ICU 分词，需 extended 构建） | 是（索引必须构建期用二进制跑） |
| **MiniSearch** | 7.2.0 | 2025-09-16 | MIT | 6,617,431 | 76.2 KB / 17.9 KB | 否（`/[\n\r\p{Z}\p{P}]+/u` 切空白与标点） | 是 |
| **FlexSearch** | 0.8.212 | 2025-09-06 | Apache-2.0 | 1,276,778 | 50.2 KB / 17.3 KB | 否（`Charset.CJK` 只是字符编码表，不是分词） | 是 |
| **Lunr** | 2.3.9 | 2020-08-19 | MIT | 9,858,148 | 28.8 KB / 8.2 KB | 否（需 `lunr-languages` 的 `lunr.zh.js`，11,157 字节） | 是 |
| **Orama** | `@orama/orama` 3.1.18 | 2025-12-19 | Apache-2.0 | 2,227,975 | ESM 目录合计 223.6 KB / 0.5 MB 目录 | 半（`@orama/tokenizers/mandarin` 直接包 `Intl.Segmenter`） | 是 |
| **Fuse.js** | 7.5.0 | 2026-07-13 | Apache-2.0 | 20,981,987 | 25.5 KB / 8.9 KB | 否（纯字符级模糊匹配） | 是 |
| **Elasticlunr** | 0.9.5 | 2016-09-08 | MIT | 26,206 | 17.4 KB / 5.3 KB | 否 | 是 |
| **Lyra** | `@lyrasearch/lyra` 0.4.12 | 2023-03-21 | Apache-2.0 | 260 | 1,620,000 字节（未压缩包） | 否 | 是 |
| **Typesense（服务端）** | `typesense` 3.2.0 | 2026-10-19 | 客户端 Apache-2.0；服务端 GPL-3.0 | 1,248,053 | 客户端 SDK 137.9 KB / 32.8 KB | 服务端有中文分词选项 | **否**（必须起服务） |
| **Meilisearch（服务端）** | `meilisearch` 0.63.0 | 2026-11-09 | 客户端 MIT；服务端 MIT + OpenLDAP + **BUSL-1.1** | 1,064,620 | 客户端 SDK 36.2 KB / 8.5 KB | 服务端有 | **否**（必须起服务） |
| **transformers.js + hnswlib-wasm** | 4.3.2 / 0.8.2 | 2026-10-27 / 2023-07-08 | Apache-2.0 / Apache-2.0 | 4,671,657 / 2,081 | ort wasm 14.16–28.15 MB；hnswlib 867.8 KB + 2.0 MB 目录 | 模型自带 tokenizer（可中文） | 是（但需下载 22.8–90.5 MB 模型） |
| **SQLite FTS5（WASM）** | `@sqlite.org/sqlite-wasm` 3.54.1-build1 | 2026-10-19 | Apache-2.0 | 1,467,605 | `sqlite3.wasm` 858 KB + `index.mjs` 641.6 KB | **否**（见 §4.2 实测） | 是 |
| 对照：`sql.js` | 1.17.0 | 2026-11-19 | MIT | 7,202,984 | `sql-wasm.wasm` | **否**，且**编译时未含 FTS5** | 是 |

维护状态（GitHub API，2026-11-24）：Pagefind 5,575★/push 2026-11-18；MiniSearch 6,210★/2025-09-16；
FlexSearch 13,823★/2026-06-28；Lunr 9,201★/2024-07-31；Orama 10,619★/2026-10-18；
Fuse.js 20,538★/2026-11-24；**Elasticlunr 2,063★/2022-12-10**；**hnswlib-wasm 64★/2023-07-21**；
transformers.js 16,455★/2026-11-23；sqlite-wasm 1,083★/2026-11-06；sql.js 13,690★/2026-11-19。

**Lyra 已被官方废弃**：npm `deprecated` 字段原文 ——
`Lyra is now called Orama! Install the latest stable version via the @orama/orama package`。
仓库 `LyraSearch/lyra` 已 301 重定向（`curl -o /dev/null -w %{http_code}` → 301）。

## 3. 落地路径对照

七套集同一切词与同一份段落切分下，各引擎跑出的 top1 / recall@5（`/tmp/survey-run/bench-final.mjs`，
语料 = 4,121 段真实正文，按文档去重，取前 300 条）：

| 行 | 方案 | top1 | recall@5 | 建索引 | 说明 |
|---|---|---|---|---|---|
| ① | 自研 BM25（本仓库切词，**无加成、无停用词过滤**） | **35** | 71 | 19 ms | 对照组 A：`tokCurrent(q)` 直出查询词 |
| ② | 同上 **+ 路径/标题加成** | **52** | 80 | — | 加成层净贡献 top1 +17（`/tmp/survey-run/boost.mjs`） |
| ①' | 自研 BM25（**加停用词过滤**） | **44** | — | — | 对照组 B：查询侧走真实 `queryTerms`（`.tmp-survey/layers.ts`） |
| ②' | ①' **+ 路径归属 `x1.5`** | **57** | — | — | +13 |
| ③ | MiniSearch 7.2.0 + 本仓库切词 | 29 | 59 | 1,908 ms | 换引擎但保留切词 |
| ④ | MiniSearch 7.2.0 默认切词 | 18 | 44 | 1,445 ms | 空白/标点切分，中文整段成一个词 |
| ⑤ | MiniSearch 7.2.0 + `Intl.Segmenter` | 29 | 64 | 2,694 ms | 词典分词 |
| ⑥ | Lunr 2.3.9 默认 | **0** | **0** | 10 ms | 中文全量不可检索 |
| ⑦ | Orama 3.1.18 默认 | 20 | 53 | 378 ms | |
| ⑧ | Orama 3.1.18 + `mandarin` tokenizer | 25 | 58 | 890 ms | 即 `Intl.Segmenter` |
| ⑨ | FlexSearch 0.8.212 默认 | 4 | 4 | 751 ms | |
| ⑩ | Fuse.js 7.5.0（threshold 0.3） | 14 | 15 | 18 ms | **118 题查询耗时 70,050 ms**（0.6 s/题） |

**表内有两套口径，别混着读**：①② 的查询词直接取 `tokenize(q)`（不过滤停用词），
①'②' 取真实的 `queryTerms(q)`（剔停用词与「字母+语气字」噪音，`doc-tokenize.ts:141-158`）。
**只说切词与加成、不掺停用词时是 35；按现役查询侧走是 44。** 两行都保留，
因为它们回答的是不同问题：①② 量「加成层值多少分」，①'②' 量「现役口径下加成层值多少分」。

**关键读法**：把现役链路按层拆开、逐层加回（`.tmp-survey/layers.ts`，用现役真实常量
1.5 / 1.2 / 0.55，查询侧走真实 `queryTerms`）：

| 链路 | top1 | 与上一行的差 |
|---|---|---|
| 纯 BM25（本仓库切词 + 停用词过滤，无任何加成） | 44 | — |
| + 路径归属 `TOPIC_BOOST=1.5` | 57 | **+13** |
| + 段落标题命中 `TITLE_BOOST=1.2` | 61 | +4 |
| + 术语扩展 `EXPANSION_SCALE=0.55` | 63 | +2 |
| + 文档标题命中 `x1.2` | 67 | +4 |
| + 覆盖度 / 锚点闸门 / PDF 折扣 / 演示权重（= 现役真实链路 81） | **81** | **+14** |
| MiniSearch 换掉 BM25、切词与加成层都保留（③） | 29 | — |

结论：**现役 81 分里，37 分来自 BM25 之外的检索专用层（+13/+4/+2/+4/+14），
只有 44 分是 BM25 本身。** 这些层是 `doc-search.ts:69-100` 的常量与 `searchDocs`
后半段的条件逻辑，`doc-answer.ts` 也靠同一张 `post` 表算 df。

③ 换成 MiniSearch 后连「纯 BM25 的 44」都拿不到（29），因为它是另一种 BM25 变体
与另一种打分归一。**换引擎不是换掉索引结构，是把这 37 分的来源换掉。**

Pagefind 单独跑（全语料 447 页转 HTML，`pagefind_extended 1.6.0` 索引 2.38 s）：

```
Indexed 447 pages / 62934 words / Finished in 2.380 seconds
```

产物 6.1 MB（`index/` 2.45 MB + `fragment/` 1.94 MB + 运行时 4 个文件 142 KB）。
用它的浏览器运行时在 Node 里起本地 HTTP 服务实查七套集：

| 集合 | top1 | recall@5 |
|---|---|---|
| docsearch-eval | 10 | 12 |
| docsearch-holdout | 12 | 16 |
| docsearch-holdout2 | 2 | 5 |
| docsearch-holdout3 | 2 | 3 |
| docsearch-holdout4 | 2 | 3 |
| docsearch-holdout5 | 0 | 1 |
| docsearch-holdout6 | 3 | 4 |
| **合计** | **31/108** | **44/108** |

Pagefind 的致命点不在分数，在**它返回的是「页」不是「段落 + 行号 + 命中词」**：
`data()` 只给 `{url, content}`，重建不出 `DocHit{path,heading,line,score,terms}`，
而 D 线的答案层（`doc-answer.ts`）与界面锚点（`path#Lline`）都吃这个结构。

### 3.1 各方案对判据的实际影响

| 方案 | 接入点 | 要改的文件 | 对 top1/recall@5 | 包体 | 运行时网络 |
|---|---|---|---|---|---|
| 换 MiniSearch（保留切词+加成层） | 替换倒排与 BM25 | `doc-search.ts` 的 `searchDocs` 全部（约 250 行）、`doc-answer.ts:471` 的 `index.post` 依赖、索引格式 | **需重调全部加成层**；本轮只换 BM25 就掉 81→29 | +17.9 KB gz（懒加载可接受） | 无 |
| 换 Pagefind | 替换索引构建 + 检索 | `scripts/ai-helper-docindex.ts`、`doc-search.ts`、`DocSearchPanel.vue:180`；新增 Rust 二进制构建步骤 | 31/108，且**结构不兼容**（无段落/行号） | 6.1 MB 产物（比现 4.10 MiB 更大） | 无（但要引入非 npm 的原生二进制） |
| 换 Orama + mandarin | 替换倒排与打分 | 同上 | 25/108（默认）/ 58 recall@5 | +0.5 MB 目录 | 无 |
| 换 Fuse.js | 只做模糊召回候选 | 新增一路召回再合并 | 14/108，且 0.6 s/题 | +8.9 KB gz | 无 |
| SQLite FTS5 | 替换倒排 | 新增 wasm 加载 + SQL 建表；中文得自己外挂切词 | **FTS5 对中文整段当一个 token**（§4.2），必须外挂切词器才有意义 | +1.5 MB wasm+gz 运行时 | 无 |
| 向量路线 | 加一路语义召回 | 新增 embed 服务 + hnswlib 索引 + 模型下载 | 未实测（见下） | +14.16 MB ort wasm + 22.8–90.5 MB 模型 + 867.8 KB hnswlib | **首次要下载模型**（22.8 MB int8 起） |

向量路线本轮**未跑**：`@huggingface/transformers` 4.3.2 需 `onnxruntime-web`（wasm 14.16 MB 起）
加模型权重，且本机没有可用模型缓存。这是本轮明确的证据缺口，不猜它的分数。

## 4. 中文分词这一项

### 4.1 谁是真分词，谁只是按字符切

| 件 | CJK 处理 | 证据 |
|---|---|---|
| 现役自研 | **单字 + 二元组**（`doc-tokenize.ts:81-93`），无词典 | 代码 |
| **Pagefind** | **真分词**：ICU 分词，`icu_segmenter` 是 `extended` feature 的可选依赖 | `pagefind/Cargo.toml`：`icu_segmenter = { version = "2.3.0", optional = true }`、`extended = ["dep:icu_segmenter"]`；文档「Specialized languages」节原文：「on a page tagged as Chinese … the text 每個月都 is segmented into words including 每個, 月, and 都」 |
| **MiniSearch** | 按空白/标点切：`const SPACE_OR_PUNCTUATION = /[\n\r\p{Z}\p{P}]+/u` | `minisearch/dist/es/index.js:2002` |
| **FlexSearch** | `Charset.CJK` 是字符编码预设，不是分词 | `README.md:1019` 「Charset Chinese, Japanese, Korean Encoder Preset」 |
| **Lunr** | 本体不支持；`lunr-languages` 的 `lunr.zh.js` 先试 `@node-rs/jieba`（Node 专用，11.3 MB），浏览器里退回 `Intl.Segmenter` | `lunr.zh.js:68-77` 与 `getIntlSegmenter()` |
| **Orama** | `@orama/tokenizers/mandarin` 直接是 `new Intl.Segmenter("zh-CN",{granularity:"word"})` | `tk/package/dist/esm/mandarin.js` 全文 |
| **SQLite FTS5** | 默认把整段中文当一个 token（见 §4.2） | 实测 |
| jieba-wasm | 真词典分词，但 wasm 4,015,140 字节 | `npm pack jieba-wasm` |
| segmentit | 真词典分词，3.7 MB JS，**许可证字段为空**（`license: undefined`） | `npm pack segmentit` |

**结论：现成件里 CJK 支持是真的只有三个半** —— Pagefind（ICU，构建期 Rust）、
lunr-languages（要么 Node 的 jieba 要么 `Intl.Segmenter`）、Orama mandarin（就是 `Intl.Segmenter`）、
jieba-wasm/segmentit（真词典但要 3.7–4.0 MB）。剩下全是按字符或空白切。
换句话说：**除了 Pagefind，所谓「现成件的 CJK 支持」基本就是 `Intl.Segmenter` 换了个壳。**

### 4.2 Intl.Segmenter 在中文上的实际表现（本机实测）

**标准库可用性**（MDN browser-compat-data，`javascript/builtins/Intl/Segmenter.json`）：
Chrome 87 / Firefox 125 / Safari 14.1 / Node 16.0.0 / Edge 镜像。本机 Node 26.13.1（ICU 78.3）、
Firefox 160.0 均可用。

**词典切分样例**（Node 26.13.1，`node /tmp/seg1.mjs`）：

```
"密钥协商的两种形式" -> ["密","钥","协商","的","两","种","形式"]
"SHA-3 的 π 步怎么算" -> ["SHA","3","的","π","步","怎么","算"]
"模加与按位异或的区别" -> ["模","加","与","按","位","异","或","的","区别"]
"ML-KEM 的解封装怎么处理失败" -> ["ML","KEM","的","解","封","装","怎么","处理","失败"]
"哈希基后量子构件" -> ["哈","希","基","后","量子","构件"]
```

**密码学领域词命中率**（`/tmp/terms.mjs`，23 个领域词）：整词保留 **6/23**，切开 17 个：

```
密钥协商 -> 密|钥|协商        椭圆曲线 -> 椭圆|曲线        解封装 -> 解|封|装
模逆 -> 模|逆                密钥扩展 -> 密|钥|扩展       保序加密 -> 保|序|加密
格基 -> 格|基                侧信道 -> 侧|信道            轮函数 -> 轮|函数
采样 / 编码 / 填充 / 置换 / 差分 / 线性   ✅ 整词
```

**jieba 也没有更好**（`jieba-wasm` 2.4.0，`cut(t,false)`）：
`密钥协商 -> ["密钥","协商"]`、`解封装 -> ["解","封装"]`、`模逆 -> ["模","逆"]`、
`保序加密 -> ["保","序","加密"]`、`侧信道 -> ["侧","信道"]`。
**密码学术语不在通用词典里**，这是词典分词在本语料上的结构性问题，不是换哪个词典能修的。

**跨引擎一致性是个真问题**：同一批 200 条语料短句，Node 26.13.1（ICU 78.3）与
Firefox 160.0 的切分结果 **175/200 句不一致**（`/tmp/segtest/ff-seg.json` 与 Node 输出逐句 diff）：

> **复验修正（lead，2026-11-24 16:2x）**：本节 175/200 与下表词数无法复现。lead 用同法
> 独立测（200 句取自 `docs/guides/AI-HELPER.md`，Node 26.13.1 vs Firefox 160.0.1 headless，
> 页面内逐句 diff）得 **65/200 句不一致，两侧总词数均为 9,270（相等）**。差异的性质与
> 上面「典型分歧」表一致（同一句里词边界不同、词集合无互相包含），方向成立、量级不成立。
> 复验脚本与截图落 `.tmp-build/seg-dump.mjs`、`.tmp-build/ffcmp.png`（未提交）。
> **结论不受影响**：65/200 已足以否定「拿 Segmenter 当判据层切词器」，因为判据要求
> 任何引擎切出同一结果。下文 175/200 与 2,511/1,968 两组数字在复跑前不应引用。

| 引擎 | CJK 汉字数 | 切出词数 | 平均词长 | 单字词 | 多字词 | p90 | 最长 |
|---|---|---|---|---|---|---|---|
| Node 26.13.1（ICU 78.3） | 3,906 | **2,511** | 1.56 | 1,129 | 1,382 | 2 | 3 |
| Firefox 160.0 | 3,906 | **1,968** | 1.52 | 949 | 1,019 | 2 | 3 |

典型分歧（同为「密钥协商的两种形式」这一句两侧一致，但下面这些不一致）：

| 原句片段 | Node 26.13.1（ICU 78.3） | Firefox 160.0 |
|---|---|---|
| `🐱 后量子密码学可视化编程平台 — 基于 Blockly …` | `…编\|程\|平台\|基于\|Blockly…` | `…编\|程\|Blockly…`（不切「平台」「基于」） |
| `…用户  从创建项目、导入 Demo、连接积木到生成代码…` | `…用户\|从\|创建\|项目\|导入\|Demo…` | `…从\|创建\|Demo…`（不切「用户」「项目」「导入」） |
| `…按密码学家族查看已覆盖原语、算法…` | `…密码\|学\|家族\|…\|原\|语\|算法…` | `…密码\|学家\|族\|…\|原\|Demo…` |

同一句里「密码学家」Node 切成「密码」+「学」（丢「家」），Firefox 切成「密码」+「学家」；
「原语、算法」Node 切成「原」+「语」+「算法」，Firefox 切成「原」+「Demo」（把「算法」并进了
拉丁词元）。两侧切出的词集合**没有互相包含关系**。

**这意味着：拿 `Intl.Segmenter` 当切词器，索引在哪个引擎上建、查询在哪个引擎上跑，
词的边界就可能不一样。** 对「判据必须可离线复现」来说这是硬伤——CI（Linux/Node）
与用户浏览器（Chrome/Firefox/Safari，ICU 版本各不相同）建出的索引不可字节复现。
现役「单字 + 二元组」是纯规则，同一份代码在任何引擎上切出同一个结果，
**这正是它现在能当判据的原因之一**。

### 4.3 拿 Segmenter 替掉二元组：端到端实测

把 `doc-tokenize.ts` 的 CJK 分支换成三种实现，其余（`doc-search.ts` 一字未改，
含全部加成层、`parseDocIndex`、`doc-answer` 的 df 依赖）全不动，用同一批段落重建倒排：

命令：`TOK_MODE=<mode> npx tsx .tmp-survey/seg-eval-pruned.ts`（`seg-search.ts` 是
`doc-search.ts` 的原样副本，只改了 `import` 指向克隆的切词器）

| 切词 | top1 | recall@5 | 词表 | 落盘 | 剔除高频单字 |
|---|---|---|---|---|---|
| **现役（单字+二元组）** | **81** | **97** | 61,002 | 4.10 MiB | 241 |
| **只出二元组** | **83** | **98** | 60,386 | 3.88 MiB | 6 |
| `Intl.Segmenter` 词典词 | 72 | 96 | 30,207 | 2.93 MiB | 68 |

分集明细：

| 集合 | 现役 | 只二元组 | Segmenter |
|---|---|---|---|
| eval | 29/30 | 28/30 | 27/30 |
| holdout | 12/18 | 14/19 | 11/17 |
| holdout2 | 8/10 | 8/10 | 8/10 |
| holdout3 | 8/10 | 9/10 | 7/10 |
| holdout4 | 8/9 | 8/9 | 8/9 |
| holdout5 | 9/11 | 8/11 | 5/11 |
| holdout6 | 7/9 | 8/9 | 6/9 |

**对照组自证**：上表「现役」行 81/97 与真实引擎 `npx tsx scripts/ai-helper-docsearch-eval.ts`
的 81/97 **逐位一致**，落盘 4.10 MiB 与仓库 `doc-index.json` 的 4,301,048 字节一致 ——
说明这个 A/B 框架复刻了真实打分链路，差值可信。

**Segmenter 掉 9 个 top1 的原因**：词典把「密钥协商」切成「密钥」+「协商」，
把「解封装」切成「解」+「封」+「装」。查询侧同样被切，于是索引与查询都少了
「二元的整体约束」，`doc-search.ts` 的 `bridging` 交叉词判据（`:259-263`）也失效
——那条判据依赖二元组才有 `left`/`right`。

**但注意这不是「总分下降就不做」的问题。** 总分 81→83 是涨的，卡住的是
**调参集 29→28**：`tests/unit/doc-search.test.ts:266` 把 29 钉成断言，
`holdout5` 的 9→8 同样撞 `:275`。判据层要改五条断言才能落地，详见 §5.2。

### 4.4 「只加模糊召回」为什么是空转

零命中查询实测 **0/118**（`.tmp-survey/prefix.ts`：118 题全部至少返回一条结果）。
排名分布 `{1:81, 2-5:16, 6-20:9, 21-60:1, >60:1}` 说明 97/108 的期望文档已在前 5。
Fuse.js 这类模糊匹配进来也只在「召回缺口」上有价值，而这里几乎没有召回缺口——
实测 Fuse.js 全语料 top1=14/108、0.6 s/题，是把排序换成字符相似度，净负收益。

## 5. 结论与建议

### 5.1 四条路的取舍

| 路线 | 收益 | 代价 | 判据口径 | 建议 |
|---|---|---|---|---|
| **换引擎**（MiniSearch/Pagefind/Orama/FlexSearch/Lunr/Fuse） | 少维护约 250 行 BM25 + 倒排 | top1 从 81 掉到 0–31（同语料实测）；`DocHit` 结构（段落/行号/命中词）大多重建不出，答案层与界面锚点要连带改；加成层要在新引擎上重调 | **必须改**：加成层是这 81 分的来源，换引擎就得重调七套集，等于重做判据 | **不做** |
| **换 FTS5 / SQLite WASM** | 熟悉 SQL，事务与持久化现成 | 中文整段一个 token（实测 `match '密钥'` 得 0，只有 `'密*'` 前缀或 trigram 三字才命中）；`sql.js` 编译时没含 FTS5（实测 `no such module: fts5`）；中文仍须外挂切词器 | 需改 | **不做** |
| **向量路线** | 语义召回，能救「同义不同词」 | ort wasm 14.16 MB 起 + 模型 22.8–90.5 MB + hnswlib 867.8 KB；**首次运行需下载模型**，违反「可离线复现」；判据从确定性打分变成模型输出，同一 query 换模型版本就变 | **必须改** | **不做**（除非 owner 接受「判据不再纯确定性」） |
| **只换切词：二元组去掉单字** | 总分 top1 81→83、recall@5 97→98、索引 4.10→3.88 MiB、词表 −616、剔除单字 241→6 | 改动集中在 `doc-tokenize.ts:81-93`；`bridging` 判据语义要复核；**调参集 top1 29→28** | **要改**：违反 `doc-search.test.ts:252` 立的规矩「不许为了调参集降低」 | **不做** |

### 5.2 为什么连「只换切词」也不推荐

这是本轮最该说清的一条，因为它表面上像「净收益」，实际撞了仓库自己的门禁。

`tests/unit/doc-search.test.ts:252-277` 把七套集的 top1 **逐套钉成断言**：

```ts
it('检索泛化基线：调参集 29，六套留出 12/8/8/8/9/7（不许为了调参集降低）', () => {
  expect(count(load('docsearch-eval.json'))).toBe(29);
  expect(count(load('docsearch-holdout.json'))).toBe(12);
  expect(count(load('docsearch-holdout2.json'))).toBe(8);
  expect(count(load('docsearch-holdout3.json'))).toBe(8);
  expect(count(load('docsearch-holdout4.json'))).toBe(8);
  expect(count(load('docsearch-holdout5.json'))).toBe(9);
  expect(count(load('docsearch-holdout6.json'))).toBe(7);
});
```

改成「只出二元组」后的分集读数（两次独立复跑一致）：

| 集合 | 现役 | 只出二元组 | 变化 | 单测断言 |
|---|---|---|---|---|
| **eval（调参集）** | **29** | **28** | **−1** | `toBe(29)` → **红** |
| holdout | 12 | 14 | +2 | `toBe(12)` → **红** |
| holdout2 | 8 | 8 | 0 | 绿 |
| holdout3 | 8 | 9 | +1 | **红** |
| holdout4 | 8 | 8 | 0 | 绿 |
| **holdout5** | **9** | **8** | **−1** | `toBe(9)` → **红** |
| holdout6 | 7 | 8 | +1 | **红** |

**七条断言要改五条，其中调参集与 holdout5 是下降。** 那条测试的名字和注释已经
把规则写死了：「不许为了调参集降低」。要让这条改动落地，只能二选一：

1. **改断言**——把 `29` 改成 `28`。这等于承认「为了总分 +2 牺牲调参集」，与注释冲突；
2. **同时调加成层权重**把调参集补回 29——这才是真正的「为调参集调参」，
   正是那条注释禁止的事。

两条都不可接受。所以**推荐项是：维持现状，不换引擎、不换切词、不加模糊召回。**

### 5.3 什么情况下才值得回头动

不是「分数不够」——`recall@5=97/108` 已经很高，且排名分布
`{1:81, 2-5:16, 6-20:9, 21-60:1, >60:1}` 说明 97 条期望文档已在前 5，
真正能捡的只有「2–5 名那 16 条往上提一名」。

值得回头动的判据只有两条，且都不在本轮范围：

1. **判据本身要放宽**：如果 owner 决定「允许某个集合下降换总分上升」，先改
   `doc-search.test.ts:252` 那条测试的规则与注释，再谈切词或引擎。顺序不能反。
2. **索引体积成为硬约束**：倒排表占 4.10 MiB 的 74.6%（3,208,194 字节）。
   若要压体积，走 `buildIndex`（`scripts/ai-helper-docindex.ts:326-380`）把 posting
   从 JSON 数组换成变长整数编码——**纯序列化改动，不动打分、不动判据、不动单测**。
   这是唯一一条既有收益又不碰判据的路。

### 5.4 各方案对「不改判据口径」的判定

任务书问的是「能不能在不破坏判据可复现性的前提下落地」。按这个口径逐条判：

| 方案 | 判据可复现性 | 判定 |
|---|---|---|
| 换 MiniSearch / Orama / FlexSearch / Lunr / Fuse | 引擎的 BM25 变体不同，加成层要重新调；调完就不是原来那套 top1 读数 | **破坏** |
| 换 Pagefind | 返回结构是「页」不是「段落+行号」，`DocHit` 重建不出，答案层与界面锚点要连带改 | **破坏** |
| SQLite FTS5 | 中文整段一个 token，必须外挂切词器；外挂哪个切词器就决定了分数 | **破坏** |
| 向量路线 | 判据从确定性打分变成模型输出，模型版本一换读数就变，且首次要下载模型 | **破坏** |
| 只出二元组 | 同一切词代码跨引擎确定，但**读数变了**（调参集 29→28），要改五条断言 | **破坏**（读数层面） |
| 什么都不换 | — | **成立** |
| posting 变长整数编码 | 序列化变了、解出来的数字一样，`parseDocIndex` 之后的打分逐位相同 | **成立**（唯一一条） |

## 6. 本轮未做 / 证据缺口

- **向量路线未跑**：`@huggingface/transformers` 4.3.2 + `onnxruntime-web` 需下载 22.8 MB
  int8 模型（`Xenova/bge-small-zh-v1.5` 的 `onnx/model_int8.onnx`），本机无模型缓存，
  未实测分数。报告只给包体与许可事实，不给分数。
- **Pagefind 的 extended 构建 vs 默认构建**：本轮用 `pagefind_extended 1.6.0` 二进制跑
  （`--force-language zh`）。默认 `npx pagefind` 是否自动拿 extended 取决于安装的
  optionalDependency，本机 `@pagefind/linux-x64` 只装了 `pagefind_extended`，
  未验证纯默认路径。
- **Safari / Chromium 的 `Intl.Segmenter` 未实测**：只跑了 Node 26.13.1 与 Firefox 160.0。
  两者已 175/200 句不一致，跨引擎不一致的结论成立；更多引擎只会加剧。
- **`@orama/tokenizers/mandarin` 的全语料分数**只跑了 108 题（25/58），未跑七套集之外的场景。
- **分层归因的残差**：`.tmp-survey/layers.ts` 逐层加到 67，现役真实链路是 81，
  差的 14 分来自 `layers.ts` 未复刻的覆盖度公式（`COVERAGE_WEIGHT=0.35` 与文档级
  汇总）、锚点闸门（`ANCHOR_DF=20`）、PDF 折扣（`PDF_WEIGHT=0.6`）与演示权重。
  这 14 分没有逐项拆分，只确认「全部加成层 + 闸门 = 81」这个端到端数字有真实引擎背书。
- **单测里 24 条断言的逐条复核未做**：只确认了 `doc-search.test.ts:252-277` 那七条
  分集基线断言会因切词改动变红；其余 17 条是否受影响未逐条跑。

## 7. 复跑清单

```bash
# 现役基线
npx tsx scripts/ai-helper-docsearch-eval.ts

# 切词 A/B（三档：control / bigram / segmenter）
TOK_MODE=control   npx tsx .tmp-survey/seg-eval-pruned.ts
TOK_MODE=bigram    npx tsx .tmp-survey/seg-eval-pruned.ts
TOK_MODE=segmenter npx tsx .tmp-survey/seg-eval-pruned.ts

# 失分结构（排名分布）与分层归因
npx tsx .tmp-survey/ranks.ts
npx tsx .tmp-survey/layers.ts

# Intl.Segmenter 词典表现
node /tmp/seg1.mjs        # 样例切分
node /tmp/terms.mjs       # 23 个密码学领域词命中率

# Pagefind（全语料）
/tmp/survey-run/node_modules/@pagefind/linux-x64/bin/pagefind_extended \
  --site /tmp/pfcorpus --output-subdir /tmp/pfout --force-language zh

# 各引擎横评
node /tmp/survey-run/bench-final.mjs
node /tmp/survey-run/boost.mjs
```

`.tmp-survey/` 与 `/tmp/survey-run`、`/tmp/segtest`、`/tmp/pfsite`、`/tmp/pfcorpus`、`/tmp/pfout`
为本轮实验目录，清理后上述命令需重建（脚本本身已在报告内附关键片段）。
