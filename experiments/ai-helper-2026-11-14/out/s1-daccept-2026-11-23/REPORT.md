# S1：D 线验收闭环（2026-11-23）

## 结论

「AI 助手形态完成（能在浏览器里完成问答）」这条验收**跑通了**：真浏览器 14 条断言全过，四个入口（查文档 / 拒答 / 查文献 / 查块）各有截图与读数，全程零外部网络请求。

但这批的交付方式与计划不同，必须写清：**两任 S1 执行者在收口前失败**（第一任开工即死、第二任改完组件后死），组件改动与验收脚本由 S1 落盘，**验收由 lead 亲自跑**并修了两处脚本/环境问题。所以本报告是 lead 的第一人称记录，不是子代理的自述。

## 落了什么

| 位置 | 改动 | 为什么 |
|---|---|---|
| `src/components/ai-helper/AnswerCard.vue` | 每句的 `[n]` 从静态 `<span>` 改成可点按钮，各自带自己的来源行（`evidenceTarget(sentence.line)`）；原先只有一条汇总出处、且恒取第一句行号 | 裁定要求「每句可回链」，一行汇总做不到逐句 |
| `src/components/ai-helper/DocSearchPanel.vue` | 检索零命中时不再静默 `clearAnswer()`，而是调 `answerHits(text, [], …)` 产出一条显式拒答 | 「答不出就明说」在零命中分支上没有落地 |
| `scripts/verify-ai-helper-doc.mjs` | 新增：CDP 驱动的 D 线验收脚本（Playwright 缓存里的 Chromium，不依赖 playwright 包） | 原来 D 线没有可复跑的浏览器验收 |

## 判据（真浏览器，2026-11-23 10:43 实跑）

```
BASE_URL=http://localhost:5268 node scripts/verify-ai-helper-doc.mjs
```

```text
PASS 编辑器就绪
PASS 打开助手
PASS 文档输入就绪
PASS 文档有答案
PASS 每句有独立可点击引用
PASS 出处含路径行号
PASS 模型默认关闭
PASS 无依据明说拒答
PASS 拒答未冒充答案
PASS 零命中也明确拒答
PASS 文献 PDF 命中有页码
PASS 积木输入就绪
PASS 积木检索有结果
PASS 无外部网络请求
RESULT 14 passed, 0 failed
```

证据截图（同目录）：`doc-answer.png`（答 + 逐句引用）、`refusal.png`（无依据拒答）、`literature.png`（PDF 命中带页码）、`blocks.png`（查块）。

## 跑通过程中修的两处（都会骗人，记下来）

1. **`127.0.0.1` 打不通，页面根本没起来**。本机 vite 只监听 `[::1]`，而脚本默认 `BASE_URL=http://127.0.0.1:5268`，浏览器拿到的是 `ERR_CONNECTION_REFUSED`；随后 `query()` 在 `null` 上调用 `HTMLInputElement.prototype.value` 的 setter，报 `TypeError: Illegal invocation`——**这个报错看起来像输入框类型不对，实际是页面没加载**。改用 `http://localhost:5268` 即恢复。
2. **断言自身写错**：`/^\\[\\d+\\]$/` 在 Node 源码里是「字面反斜杠 + `[`」，永远匹配不上 `[1]`，导致 13/14、「每句有独立可点击引用」假红。改为 `/^\[\d+\]$/` 后 14/14。**假红比假绿更该记**：它差一点让人去改正确的产品代码。

## 未做与边界

- **模型路径未覆盖**：模型默认关闭是断言之一（`as-toggle` 未勾选），真实 provider 调用仓库内没有 key，测不了；BYOK 接入形态沿用既有 §59–§61 的读数。
- **证据详情不渲染**：答案卡只给路径与行号，点开是编辑器原文那一行，不在卡内展开原文片段（S3 在 A 线也独立发现同一事实）。
- **只覆盖四个入口的默认路径**：没有覆盖窄屏浮层、DocsView 内嵌检索、以及「答到一半切走」这类中断路径。

## 收口补记（lead，2026-11-23 中午）

本报告的验收由 lead 跑，脚本在跑完后被整树 lint 抓到两处问题并修正，故补记复跑证据：

1. **lint**：脚本用了裸 `fetch` / `WebSocket` / `Buffer`（3 条 `no-undef`）。改为 `import { Buffer } from 'node:buffer'` + `globalThis.fetch` / `globalThis.WebSocket`，未放宽规则。
2. **Chrome 起不来（真事故）**：Chrome 的单例 socket 路径由 `TMPDIR` 拼出，`TMPDIR=$PWD/.tmp-build` 时超过 unix socket 107 字符上限，Chrome `FATAL` 退出；脚本 `stdio: 'ignore'`，外面只看到 `Chrome CDP unavailable`。修法：给 Chrome 单独指定短 TMPDIR（`/tmp/cc-cdp-*`）。
   - 复现：`FATAL:...Socket path too long: /run/media/.../.tmp-build/org.chromium.Chromium.kigFum/SingletonSocket` + `Received signal 6`。
   - 修复后同一条件复跑：`RESULT 14 passed, 0 failed`、`DOC_ACCEPT_RC=0`。

两次 lint 修正后各复跑一次验收，读数相同（14/14），截图已由复跑覆盖。
