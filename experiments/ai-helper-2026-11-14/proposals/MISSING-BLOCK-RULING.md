# 缺块裁决：先补哪一块（2026-11-19 晚，接 RESULTS §76/§77）

> 本提案只做一件事：把三处「用户表达不了」的证据折成一张可裁决的清单，并给出推荐。
> 它不改任何块、不改收件箱状态——补块属维护者线，且会把块数从 224 往上推，牵动稿件四处数字。

## 0. 一句话结论

四处缺口里，**只有 `bytes_to_int_list` 是「一块解锁多处 A 线步骤」的选项**；B 线的
`pointer_param_ref` / `cpp_directive` 单独做**不产生任何 V3 读数**（V3 缺的是整函数块与语句级
组装器），建议与那个大件一起裁，不要先做半套。

## 1. 证据清单（都是本线已落盘的读数）

| 序 | 缺口 | 证据 | 今天的状态 |
|---|---|---|---|
| 1 | `pointer_param_ref`（C 指针形参） | 收件箱 `unsupported-pointer` **×3**：`kokke-keyexpansion:63` `static void KeyExpansion(uint8_t* RoundKey, const uint8_t* Key)` 等 | 9 条 ticket 中 3 条；`--check` PASS，全 `open` |
| 2 | `cpp_directive`（预处理行） | 收件箱 `unsupported-preprocessor` **×6**：`kokke-keyexpansion:12` `#include <stdint.h>` 等 | 9 条中 6 条；同一构造在两个语言侧都只能降级为注释 |
| 3 | `Bytes→IntList` 转换 | SP 800-38B 的 02-Subkeys：`L` 的产物是 `Bytes`，`cmac_double` 入口是 `IntList`，画布拒绝这次连接（RESULTS §55.3 原文）；CCM 的 Formatting 同因 | A 线 02-Subkeys 由「能搭」改判「部分（1/4 canvas）」 |
| 4 | 整函数块 + 语句级组装器 | `KeyExpansion`：V0 6/6、V1 完整解析、V2 `buildable=false`（5 类无候选块构造）、V3 不可达（13/14 向量）；C 侧单侧读数全等但 `differential:false`（RESULTS §58） | B 线 #9「阻断（可复跑）」，`--allow-blocked` 只在失败全有阻断记录时退 0 |

前两条是**机器生成**的 ticket（脚本按 `EXPECTED_BLOCKS` 填的期望签名，不是手编）；后两条是
判据跑出来的缺口，没有进 ticket——A 线的「不能搭」是判据产物，B 线的阻断有阻断记录。

## 2. 现有块核查（今天的事实，不是印象）

- `src/blocks/data/convert.ts` 里三个转换块是**旧式语句块**：`setCheck(null)`、语义是「把变量 X
  赋值成 Y」，不是类型化表达式；它们接不住「值槽位里要一个 IntList」这个需求。
- 全仓 grep `bytes_to_int_list` / `int_list_to_bytes` → **0 处**（块与生成器都没有）。
- 跨类型不是边角：契约里 `Bytes` 槽位 **239** 个、`IntList` **188** 个（TYPE-SYSTEM-ARRAY-MATRIX §1 E5），
  所以「L 是 Bytes、cmac_double 要 IntList」这类连接在 A 线会反复撞到。
- B2 的解析器只覆盖两种形态：「整函数被别名吸收」与「纯原语调用链」。指针形参与预处理行属于
  **第三种形态**（签名级构造），今天既没有块、也没有语句级组装器把它接起来。

## 3. 三个候选与真实代价

| 候选 | 解锁什么 | 改动面 | 风险 | 成本 |
|---|---|---|---|---|
| **A. `bytes_to_int_list`**（表达式块：输入 `Bytes`、输出 `IntList`） | CMAC §6.1 的 K1/K2 分解、CCM Formatting、任何「字节串上做按位运算」的 A 线步骤 | 1 块 + 双生成器 + 注册链 + `BLOCK-IO-CONTRACT.json` + 单测 + 2 处文档 | 给类型系统开一条**显式**转换；必须做逐元素 0..255 校验，不能靠 `Uint8Array` 静默截断（记忆 8cb）。类型判据（`typecheck` 的「0 mismatch」）要把这条转换算成「已声明」而不是「unknown」 | 本线估半天（含门禁与真浏览器回归） |
| **B. `cpp_directive` + `pointer_param_ref`** | 收件箱 9 条 ticket 全部关掉 | 2 块 + 双生成器 + 注册 + 契约 + 文档 | `cpp_directive` 在任何生成语言里都只能降级成注释（C 原样、Py/JS 注释），它进的是**语法**不是语义；`pointer_param_ref` 只覆盖「形参是指针、函数体整段被吸收」这一形态（ticket 的 `codeShape` 已写明）。做完这两块，`KeyExpansion` 的 **V2 仍 buildable=false、V3 仍不可达**——ticket 关了，用户侧能力一点没变 | 2–3 天（含契约与文档联动） |
| **C. 整函数块 + 语句级组装器** | B 线第三种形态：#9 的 V2/V3、第三方带分支循环的体 | 大件：块 + IR 组装器 + 双生成器 + 判据 | owner 已裁纯 web，组装器必须在浏览器里跑；且它和 B 是否重叠要先定接口 | 以周计，应单独立项 |

**块数的连带成本（容易被低估）**：工作区当前 `FIELD_CHECK ok blocks=224`、`CLOSURE_CHECK ok names=226`；
稿件结构数字按 **222**（tag v2.0.0 口径，owner 2026-11-17 裁决）。每加一个块，工作区变 225/226，
稿件正文与表 1 的「222」要么改、要么维持「按发布树 222」的口径并写清差异——这是四源同改的活。

## 4. 推荐

1. **先做 A**（`bytes_to_int_list`）。理由：唯一「一块解锁多处 A 线步骤」的选项；不动 C 语法；
   不依赖别的大件；且它把「显式转换」这条类型规则真正落到块上（今天只有标注与静默强转）。
2. **B 与 C 一起裁**。单独做 B 只是把 ticket 状态刷绿，用户侧能力不变——那会让收件箱的
   `open` 计数说谎（数字下降 ≠ 缺口补上）。若裁「C 暂不做」，B 的两块也不该做。
3. **若都不做**：请明确说「A 线 §6.1/Formatting 停在『部分』」，我们就把它写进线的边界，
   不再当成待办挂着——挂着会反复被当成「快好了」。

**进展（2026-11-19 深夜，见 RESULTS §78）**：owner 裁「A+C」，候选 A 已落地——
`data_bytes_to_int_list` 上线（工作区 225 块；提案里写作 `bytes_to_int_list`，落地时按
`data_convert_*` 族的 `data_` 前缀定名），A 线 §6.1 的 `L → K1 → K2` 在双语言跑通，
与 RFC 4493 §4 逐字节相同；候选 B（pointer/preprocessor）与 C（整函数块+组装器）仍未裁。

## 5. 复跑（提案里的数字都能重算）

```bash
# 1) 收件箱现状（9 条 open，按标签分布）
AIVERIFY_ENTRY=scripts/ai-helper-inbox.ts AIVERIFY_OUTDIR=dist-verify/inbox \
  npx vite build --config vite.verify.config.ts
node dist-verify/inbox/ai-helper-inbox.js --check

# 2) 确认「没有 Bytes↔IntList 块」（应 0 命中）
grep -rn "bytes_to_int_list\|int_list_to_bytes" src/blocks src/generators

# 3) 契约里的槽位分布（Bytes 239 / IntList 188）见
#    proposals/TYPE-SYSTEM-ARRAY-MATRIX.md §1 E5 与 §7.4
```

## 6. 本提案不做的事

- 不改 `src/blocks` / `src/generators`（补块属维护者线；且牵动块数与稿件数字）。
- 不改收件箱里任何 ticket 的 `status`（裁决之后由维护者脚本或人工置 `accepted`/`rejected`）。
- 不碰 metacrypt_server：那个仓当前有 190 处未提交改动（MCLProver 线在跑），
  `sync-to-metacrypt.sh` 是整目录拷贝，此时同步会把别人未提交的块改动一起带过去。
