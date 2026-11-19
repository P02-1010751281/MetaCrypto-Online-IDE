# C 语句级组装器（C 线 = 裁决里的「候选 C」）切片方案（2026-11-19 深夜）

> 结论先说：**不需要新块**。C→工作区缺的不是块，而是「C AST → IR」这一层——
> 产品里已经有 `irToWorkspace(IrModule)`（`src/services/ai-helper/reverse/ast/blocks.ts:219`），
> Python 路的 IR 词汇表（算术/位运算/比较/调用/下标/切片/constrain）恰好覆盖 C 样本用到的运算。
> 所以这一线的工程量在**解析器进产品**与**映射规则**，不在积木设计。

## 0. 今天的事实（都有读数）

| 事实 | 证据 |
|---|---|
| C 子集解析器已存在，且在 V1 上跑通 | `p3/lib/c-parse.mjs`（1217 行，零依赖）；`KeyExpansion` 的 V1 读数：`for=2 if=1 assignments=28 indexR=47 indexW=21 binaryOps=45`（`p3/out/blocked-kokke-keyexpansion.json`） |
| 它现在只在 `experiments/` 里，不在产品构建里 | 该文件是 `.mjs` 脚本，`src/` 下无 C 解析器 |
| IR 与组装器在产品里、且语言无关 | `reverse/ast/ir-shared.ts`（`IrExpr` / `IrStmt`）、`reverse/ast/blocks.ts:219` `irToWorkspace` |
| 阻断原因不是「缺块」 | 阻断记录原文：`no whole-function block for KeyExpansion + V2 has no statement-level workspace builder` |

## 1. 方案：三段，逐段可验收

| 段 | 内容 | 落点 | 验收 |
|---|---|---|---|
| **C1 解析器进产品** | 把 `c-parse.mjs` 的子集按产品约定改成 TS（或重写成同子集的更小实现），输出 C AST | `src/services/ai-helper/reverse/c/`（新目录，≤500 行/文件，超了按表达式/语句拆） | 对 5 份样本 AST 的函数/语句/表达式计数与 `.mjs` 版**逐项相等**（同一份输入、两套实现对比） |
| **C2 C AST → IR** | 语句：`compound / for / if / return / expression`；表达式：算术、位、比较、调用（含已知原语索引）、下标、强制转换（记 `semantic-drift`） | `reverse/c/ir.ts` + `reverse/c/ir-expr.ts` | V1：构造计数逐项相等；V4：每条不支持的构造都有行号诊断 |
| **C3 接进 B 面板** | `reverseCodeAuto` 识别 C/C++（扩展名或 `#include`/函数体特征）后走 C 路；判 JS 的短路逻辑不动 | `src/services/ai-helper/reverse/index.ts`、面板文案 | 真浏览器：粘贴 `KeyExpansion` → 解析出 N 块、诊断逐条、载入画布不抛 |

## 2. 首个竖向切片：`KeyExpansion`

- 输入：`p3/samples/kokke-keyexpansion.c`（tiny-AES-c，sha256 已钉死在样本清单）
- 目标读数：**工作区可生成、可载入**；V1 的 6 项结构计数与 C 侧相等（`for=2 if=1 assigns=28 indexR=47 indexW=21`）；
  V4 逐条带行号（窄类型截断与预处理行各算一类 `semantic-drift`/`unsupported`，口径沿用 P3-SCOPE §4）
- **不做**的读数：V3（gcc 编译差分）。owner 2026-11-19 已裁纯 web：V3 只作为维护者本机 Node harness
  （`p3/run-p3.mjs`），不进产品运行路径；切片验收只到 V1/V2/V4，并在记录里写明「V3 未测」

## 3. 判据怎么咬（复用 P3-SCOPE §4，不改判据）

| 判据 | 本切片怎么用 | 失败长什么样 |
|---|---|---|
| V1 结构保真 | C 侧构造计数 vs 工作区的构造计数（同 §41.1 口径） | 少一个 `for` / 少一次下标读：静默丢构造 |
| V2 再生有效 | 生成的 workspace 用产品载入器载入 + 生成代码可编译 | 载入抛错 / 生成代码语法错 |
| V4 诊断完备 | 不支持的构造逐条带行号；`unsupported` 与 `semantic-drift` 分开 | 有构造被吞；诊断无行号 |
| V5 阴性对照 | 故意改坏一条映射（如 `^` 落成 `BIT_OR`），V1 必须红 | 仍然绿 → 判据没牙 |

## 4. 成本与风险（按证据估，不按直觉）

- **解析器移植**是最大一块：`.mjs` 1217 行里约一半是错误路径与行号维护；移植时保留行为比「重写更好看的解析器」更省。
- **窄类型截断**：C 的 `uint8_t` 赋值会隐式截断，块模型的 `IntList` 没有宽度——这是**语义漂移**，
  必须报 `semantic-drift` 而不是假装等价（P3-SCOPE §4 已定这条口径）。
- **指针与 struct**：解析器明确不支持（`*p` / `&x` / `.` / `->`），本切片也不做；`KeyExpansion`
  的签名里恰好有指针形参——按「整函数吸收」的既有口径处理，函数体内不出现解引用即可。
- **CSP 与体积**：纯 TS 解析器不进 wasm，不碰 CSP；但会进主 chunk，需要按入口预算（65,536 字节）
  实测后决定是否动态 import。

## 5. 复跑

```bash
# C 侧基线（维护者本机；V3 需要 gcc）
node experiments/ai-helper-2026-11-14/p3/run-p3.mjs --stage v2

# 产品侧（切片落地后）
npx vitest run tests/unit/ai-helper-reverse-c-*.test.ts
npm run verify:all
```

## 6. 明确不做

- 不在浏览器里编译 C（owner 纯 web 裁决）；V3 永远是维护者本机跑的一次性取证。
- 不做「任意 C 程序都能翻」的承诺：子集由 `c-parse.mjs` 的声明清单钉死，超出即逐条诊断。
- 不新增块类型：本切片只验证 `irToWorkspace` 能不能吃 C 侧的 IR。若某构造确实无块可承接
  （例如按位运算被强制 32 位），走已有的缺块回流 channel 1，不临时造块。
