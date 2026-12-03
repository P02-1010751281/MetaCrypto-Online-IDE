# 旧闭包名兼容性审计（legacy-closure-audit）

关联：[RESULTS §226](../RESULTS.md)（已作废）、[RESULTS §227](../RESULTS.md)（现行结论）、待办 §223.4 第 4 条。

## 问题

ECC / SamplerZ 去重后，`src/services/ai-helper/reverse/closure-names.json` 少了 5 个
Python 闭包名。反解析在「代码里没有生成器题头」时按「名单外即 procedure」兜底
（`code-to-workspace.ts` 的 `traced.length ? … : closures.size ? …` 分支），因此要回答：

> 用户把旧版本生成的 Python 代码贴进来（题头可能被 LLM 改写掉），这些消失的名字会不会
> 被静默当成用户 procedure，产出「看起来对、语义错」的工作区？

## 固定点与产物

| 项 | 值 |
| --- | --- |
| 旧树 | `b0d691c~1` = `26c3a0816fe28d087d097d975c7b362a2205c6f8`（去重前，`ecdh_point_add` 等还在） |
| 新树 | 审计时的 HEAD（名单已去掉 5 个旧名）——这正是 §227 要复现的故障状态；§227 之后这 5 个名字已作为别名补回名单 |
| 输入 | `demos/procedures/` 下 5 个 demo：ECDH、ECDSA、Falcon-1024-Verify、Falcon-FullChain、Falcon-SamplerZ |
| 旧代码 fixture | `tests/fixtures/legacy-closure-names/*.py`（sha256 见该目录 `MANIFEST.md`） |
| 回归测试 | `tests/unit/ai-helper-reverse-legacy-closures.test.ts` |

## 复现

```bash
# 1) 只验证 fixture 与固定点一致（重生成到 /tmp，不覆盖仓库）
LEGACY_OUT_DIR=/tmp/cc-regen bash experiments/ai-helper-2026-11-14/legacy-closure-audit/regenerate.sh
sha256sum tests/fixtures/legacy-closure-names/*.py /tmp/cc-regen/*.py   # 两列应逐一相同

# 2) 跑 A/B 判据
npx vitest run tests/unit/ai-helper-reverse-legacy-closures.test.ts
```

`regenerate.sh` 会临时 `git worktree add` 固定 rev、链接本仓 `node_modules`，用**那棵树自己的**
Python 生成器产出代码，然后删除 worktree。脚本不写源码、不改测试。

## 结论（实测）

原始输出（未改顺序）在删题头后两套名单结果相同；但**这不是普遍结论**——R12 审查席构造了反例，
主线程已复现：

| 输入 | 现状名单 A | 名单 + 5 旧名 A2 |
| --- | --- | --- |
| ECDH 原样（含题头 / 删题头） | 正常解析 | 相同 |
| ECDH 删题头 + `ecdh_shared_secret` 提到最前 | 整份误拒 `foreign-code` | 正常解析（1 procedure） |
| 最小例：`ecdh_point_add` + 用户函数 | **0 诊断静默 2 个 procedure** | 1 个 procedure |
| Falcon-SamplerZ | 16 条 `unresolved`（显式） | 相同（别名不修这条） |

原因是 `locateBlockCode` 直接用 `names = defs \ closures` 判断从哪一行开始是块代码；旧闭包后面
没有「仍在名单里的闭包」垫底时就会翻车。**因此 5 个旧名已作为历史别名并入 `closure-names.json`**
（`scripts/ai-helper-closures.ts` 的 `LEGACY_CLOSURES`），回归判据见
`tests/unit/ai-helper-reverse-legacy-closures.test.ts`。

## 边界（不要当认证读）

- 只覆盖 5 个 demo 与「闭包 def 在块代码区之前」这一生成器布局；不证明任意旧代码可用。
- 反解析只支持 Python；JS 输入直接返回「形态不支持」，本审计不涉及 JS。
- 如果以后要让旧 SamplerZ 代码可完整反解析，方向是把该闭包工厂调用认成 primitive，
  而不是往 `closure-names.json` 补名字（别名只解决「旧闭包被当成 procedure」这一类）。
- **别名移除条件**：只有在确认旧版本生成代码彻底不再需要兼容（例如 v3 停止支持 v2.x 工作区）后，
  才能删 `scripts/ai-helper-closures.ts` 的 `LEGACY_CLOSURES`；删除时同步删本目录 fixture 与
  `tests/unit/ai-helper-reverse-legacy-closures.test.ts`，不要只删名单而不删判据。
- 副作用：用户自定义函数若恰好叫这 5 个名字，会被当内嵌实现跳过（与旧版本行为一致）。
