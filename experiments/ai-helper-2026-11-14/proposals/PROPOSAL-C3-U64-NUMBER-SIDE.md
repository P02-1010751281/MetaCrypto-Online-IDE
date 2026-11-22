# 裁定提案：`bit_expr_infix` 的 `=` 里 Number 侧怎么读

> 状态：**已裁定 A（2026-11-21）**，落地与门禁读数见 RESULTS §115。
> 本文记录取证与两选项；裁定后按 A 落地——生成器不改，只把口径钉进 tooltip、文档与测试。
> 结论先行：**推荐 A（保持现状，32 位无符号零扩展）**，理由见 §5。

## 1. 问题在哪一行

`bit_expr_infix` 的 `OP=EQ` 时两个输入都可以接 `U64`，生成器把两侧都归一到 64 位再比较：

| 语言 | 文件 | 现状 |
|---|---|---|
| Python | `src/generators/python/bit/expression.ts:36-45` | U64 侧 `(x & 0xFFFFFFFFFFFFFFFF)`；Number 侧 `crypto_to_uint32(x)` → 零扩展 |
| JavaScript | `src/generators/javascript/bit/expression.ts:23-31` | U64 侧 `BigInt.asUintN(64, x)`；Number 侧 `BigInt(Number(x) >>> 0)` |

这里的 `Number` 是块模型的 32 位数值域：同一张画布上，位运算族的 `bit_operation`、`bit_not32` 与
`bit_expr_infix` 的 XOR/AND/OR 分支都先按 `& 0xFFFFFFFF` 归一（实测走 `crypto_to_uint32` / `>>> 0`）；
`u64_from_u32` 是文档化的零扩展桥、`i64_from_i32` 是符号扩展桥。
文档口径已经写明这条（`docs/blocks/bitwise-logic.md:27` 与 `.en.md` 的对应句：the `Number` side
zero-extended from the 32-bit unsigned domain），单测已钉住边界三例
（`tests/unit/bitwise-u64-compare.test.ts`：`2^53`、`2^64−1`、`0`）。

问题只有一句话：**一个裸 `Number` 落到 U64 槽位时，它代表「uint32_t」还是「int / 数学整数」？**
块模型不给 Number 记符号性，所以这只能是一条约定，不是能从代码推出来的事实。

### 1.1 这个约定只在哪些入口生效（逐处实测，不是推断）

全仓扫过「Number 进 64 位归一」的入口，逐处核对连接检查与可达性：

| 入口 | 输入 check | 裸 Number 能落进去吗 | 归一方式 |
|---|---|---|---|
| `bit_expr_infix` `OP=EQ` 的 A / B | `[Number, U64]` | **能** | 32 位零扩展（本提案的对象） |
| `u64_compare` / `i64_compare` 的 A / B | `U64` / `I64` | 不能 | — |
| `u64_operation` / `u64_not` / `u64_store.VALUE` | `U64` | 不能 | — |
| `u64_from_u32.A` | `Number` | 能 | 32 位零扩展（文档化的桥，A 的定义） |
| `i64_from_i32.A` | `Number` | 能 | 32 位符号扩展（文档化的桥；int32 范围内与 B 同值） |
| `variables_get` → 任一 `=` 的 Number 侧 | `null`（无 check） | 能（既有边界） | 同 A，见 §3 实测 |
| 序列化载入不匹配的 check | — | **不能**（实测一例：`u64_compare.A` 接 `math_number`） | — |

序列化那条的实测行为不是「静默连上」而是**载入直接抛错**（原文见 `.gate-logs/c334/serialization.txt`，
`Blockly.serialization.workspaces.load`）：`could not connect its output connection to its parent,
because: Connection checks failed. Output Connection of "math_number" block expected Number, found U64`。
所以「手改 JSON 塞进去」不属于可达路径，不必在裁定里考虑。

结论：**真正需要裁定的只有 `bit_expr_infix` 的 `=` 一处**；`u64_from_u32` 与 `i64_from_i32` 已经
把「无符号零扩展 / 有符号符号扩展」两种读法各做成显式块，模型里没有第三种读法。

## 2. C 的地面真值（gcc 16.2.1 实跑）

样本 `.gate-logs/c334/probe.c`（`gcc -std=c11 -Wall -Wextra`，无警告）：

```c
uint64_t x = 0;
int i = -1;
uint32_t u = 4294967295u;
unsigned long long big = 1099511627776ull;
printf("%llu\n", (unsigned long long)(uint64_t)(int32_t)i);  // 18446744073709551615
printf("%llu\n", (unsigned long long)(uint64_t)u);           // 4294967295
printf("%llu\n", (unsigned long long)(uint64_t)big);         // 1099511627776
printf("%d\n", x == (uint64_t)big);                          // 0
printf("%d\n", x == (uint64_t)(-1));                         // 0
```

读法：C 里 **int → uint64_t 是按值取模 2^64**（-1 变 2^64−1），**uint32_t → uint64_t 才是零扩展**
（0xFFFFFFFF 还是 0xFFFFFFFF）。所以：

- 选「零扩展」= 把 Number 当作 `uint32_t`；
- 选「按数值展宽」= 把 Number 当作 `int`（C 里裸字面量的默认类型），顺手也就把 `2^40` 这类
  超出 32 位但仍在 double 精确范围内的字面量读成它写下的值。

两条都是合法的 C 语义，只是对应不同的声明类型。`math_number` 没有声明类型，所以这是产品口径问题。

## 3. 现状矩阵（真生成器实跑，Python 与 JavaScript 逐行同值）

跑法：临时 vitest 探针用真实 `@/blocks` + 双生成器生成表达式，Python 走 `python3 -c`、JS 走 `new Function`。
矩阵如下（A 列是真生成器实跑；B 列是同一批用例在「按数值展宽」下的结果，JS 侧按
`BigInt.asUintN(64, BigInt(Math.trunc(Number(text))))`、Python 侧按 `int(float(text)) & 2^64−1`
各自实算——两侧逐行相同，见 `.gate-logs/c334/option-b.txt`）：

| 用例 | 现状 A | 选项 B |
|---|---|---|
| `u64(2^40) == number(2^40)` | false | **true** |
| `u64(0) == number(2^40)` | true | **false** |
| `u64(2^32) == number(2^32)` | false | **true** |
| `u64(0) == number(2^32)` | true | **false** |
| `u64(2^32−1) == number(−1)` | true | **false** |
| `u64(2^64−1) == number(−1)` | false | **true** |
| `u64(0) == number(2^64−1)` | true | true（double 把 2^64−1 舍成 2^64，取模仍是 0） |
| `u64(2^53) == number(2^53)` | false | **true** |
| `u64(2^53+1) == number(2^53+1)` | false | false（double 舍成 2^53，修不了） |
| `u64(2^32−1) == number(2^32−1)` | true | true |
| `u64(2^40) == (1048576 × 1048576)`（计算型操作数，不是字面量） | false | true |
| `u64(0) == x`，`x` 是无类型变量槽里的 `u64(2^64−1)` | true | **见 §4.B 的不可解问题** |

表里 12 行的 A 列都是真生成器双语言实跑（`.gate-logs/c334/matrix.txt`、`probe2.txt`）；
计算型那行证明规则不是「字面量特判」——`crypto_to_uint32` 对运行时值同样先过 float 再取低 32 位，
这也正是 A 在计算型操作数上仍能双语言一致的原因。

两种语言在 A 下逐行一致（含计算型与变量槽两行），这点本身是现状的资产：没有哪条路径要靠语言差异解释。

顺带实测的一个**相邻但不同**的洞：原生 `logic_compare` 的输入 check 是 `null`，U64 能直接接，
它不做任何归一（Python 生成 `18446744073709551615 == 18446744073709552000`、JS 生成同名 BigInt 比较，
见 `.gate-logs/c334/logic-compare.txt`）。两语言结论一致，但 `math_number` 侧本来就已被 double 舍入，
所以它是「字面量精度」问题，不是本提案的 Number 侧语义问题；见 §4.1。

## 4. 两个选项的成本

### A. 保持 32 位无符号零扩展（现状）

- 代码改动：**0**；测试已有三例钉住，文档已写明。
- 代价：`math_number` 侧 ≥ 2^32 的字面量落低 32 位（`2^40` → 0），负数按 0xFFFFFFFF 读。
  这与「Number 是 32 位域」的模型口径一致——同一张画布上 `bit_operation(2^40, …)` 也是 0。
- 精确通道已经存在：超过 32 位的常量用 `u64_number`（原文进块、不经 float），C 路反翻译对
  `uint64_t` 字面量也正是落这一块。

### B. 按数值展宽 + 模拟 double

- JavaScript 侧便宜：现有 `crypto_to_uint64`（`src/generators/javascript/int64/blocks.ts:18-31`）
  做的就是这件事（`BigInt.asUintN(64, BigInt(Math.trunc(n)))`，非有限数 → 0），Number 侧改调它即可。
- Python 侧要**新写一个归一 helper**：实测 `math_number` 的文本在 Python 生成器里已经按 double 写死
  （`18446744073709551615` 生成 `18446744073709552000`），所以字面量这一档不必再模拟；但**计算型**
  操作数在 Python 里是精确 int、在 JS 里是 double（实测计算得出的 `2^53+1`：JS 是
  `9007199254740992`、Python 是 `9007199254740993`，见 `.gate-logs/c334/option-b.txt`），仍要经
  `float()` 才对齐——这正是现状 `crypto_to_uint32` 的做法。字符串输入、`""`、`"Infinity"`、
  `float(10**400)` 的溢出都要一并处理，是一处新的、以后要长期跟 JS 对齐的语义面。
- **变量槽这一档 B 无解**：同一个 Python int 可能来自 U64 字面量（本应精确）或 Number（本应经 double），
  Python 侧无法区分来源；而 JS 侧 `crypto_to_uint64` 对 BigInt 保精确、对 Number 已舍入，天然区分。
  实测 `u64(0) == x`（`x` 是变量槽里的 `u64(2^64−1)`）：A 是 true/true；B 的 JS 会给 false（BigInt 精确）、
  Python 给 true（`float` 舍成 2^64 → 0），跨语言分叉。要消除分叉只能让 JS 也把 BigInt 过一遍 Number，
  那等于把 64 位值在 `=` 里毁掉——比现状更糟。
- 矩阵里 10 行字面量用例 **7 行翻转**（`2^40`、`2^32`、`−1`、`2^53` 四类），另加计算型一行翻转；
  测试与文档要一起改。
- **修不掉的**：`2^53+1` 这类 >2^53 的字面量仍然不精确（double 舍入），所以 B 并没有给出「Number
  侧也能精确表示 64 位常量」的通道，精确通道依旧只有 `u64_number`。
- **新增一处模型内不一致**：同一个 `math_number(-1)` 在 `=`（U64 侧）里是 2^64−1，在
  `bit_operation` 里是 0xFFFFFFFF，在 `u64_from_u32` 里也是 0xFFFFFFFF。三处对同一个字面量给两个值，
  教学时要额外解释一句。
- 与 C 路反翻译的关系：反翻译按**声明**选桥（无符号零扩展 / 有符号符号扩展，见
  `src/services/ai-helper/reverse/c/ir-expr.ts:161-190` 的 `widen`），`(uint64_t)-1` 已经落
  2^64−1、`(uint64_t)u` 已经落 0xFFFFFFFF。所以 B 不会修反翻译（它本来就对），只会让**手搭**工作区
  在负数这一档更接近 C 的 `int` 默认。

### 4.1 本提案不覆盖的相邻缺口（避免被当成「一并解决」）

| 缺口 | 现状 | 为什么不在本提案里 |
|---|---|---|
| 原生 `logic_compare` 接 U64 | 输入 check 是 `null`，不做归一；`math_number` 侧本就被 double 舍入（实测两语言结论一致，`.gate-logs/c334/logic-compare.txt`） | 属「字面量精度 + 缺归一」，两个选项都不改它；要修是给它加 U64 分支，是另一片 |
| U64 经无类型变量槽 | 变量没有类型标签，`variables_get` 的 output check 是 `null`，64 位性在槽里丢失；两语言行为一致（实测 true/true） | 根治要给变量加类型标签，是类型系统主线（§104.5 候选二） |
| `u64_load` / `u64_store` 的 `OFFSET` | 是索引不是数值；Python 侧包一层 `exactInteger`、JS 侧直接用原值；越界本来就不建模 | 与本裁定无关（两边都不做 64 位归一）；越界与负偏移不在块模型口径里 |

### C（已否，只记录理由）

强制「Number 侧要经 `u64_from_u32` 才能接 U64 槽」：没有歧义，但 `x == 0` 这种最常见写法也要多一块，
等于把 §104 开放这个口的收益抵消掉。

## 5. 推荐 A 的理由

1. **零成本、零回归**：现状已双语言一致、已有测试与文档；B 要引入一个新的 Python 侧归一 helper，
   长期是漂移源。
2. **B 买不到它看起来要买的东西**：>2^53 仍然不精确，精确通道只有 `u64_number`；B 真正改变的只有
   `2^32..2^53` 与负数两档。
3. **模型内一致性比单点贴近 C 更要紧**：Number 是 32 位域这件事在几十个块上已经是既成口径，B 会在
   `=` 一处破例，而破例的解释成本比 `u64_number` 的使用成本高。
4. **B 在变量槽上无解**（§4.B 实测）：同一个 Python int 分不出来源，JS 侧 BigInt 与 Number 天然区分，
   B 会让 `u64(0) == x`（x 是变量里的 2^64−1）在 JS 给 false、Python 给 true。这不是实现细节能补的，
   是模型里没有类型标签的直接后果；而 A 在这条路径上两语言一致。
5. **反翻译不受影响**：C 路按声明选桥，`(uint64_t)-1` / `(uint64_t)u` 都已正确；手搭工作区里
   `x == -1` 这类写法在密码参考实现里很稀疏，真要写就用 `u64_number`。

如果裁定 A：落地动作只有两件小事——在 `docs/blocks/bitwise-logic.md` / `.en.md` 的口径句后补一句
「超过 32 位的常量请用 `u64_number`」，并把矩阵里 `2^40` / `2^32` / `−1` / 计算型四行补进
`bitwise-u64-compare.test.ts` 钉住；RESULTS 记一节收口。

如果裁定 B：按 §4 的范围落切片（双生成器 + 新 Python helper + 7 行字面量与 1 行计算型翻转 + 文档与
RESULTS），**并且要先解 §4.B 的变量槽分叉**，否则 `bitwise-u64-compare.test.ts` 最后一例（变量槽
两语言同值）会红。

## 6. 裁定记录

> 2026-11-21：owner 认可本文推荐并指示「做干净彻底」，按 **A** 落地。

落地清单、变异验证与门禁读数见 RESULTS §115；B 若将来重启，先解 §4.B 的变量槽分叉。
