# PROPOSAL-C3-64BIT：C 线 64 位整数口径裁决提案

- 状态：待 owner 裁决（只读取证已完成，未改 `src/`、`docs/`、`tests/`、`RESULTS.md`、`C-ASSEMBLER-SLICE.md`）
- 日期：2026-11-20
- 线索：`RESULTS.md` §98 下一步候选三；`C-ASSEMBLER-SLICE.md` 第 150 行的 C3.17 段与第 175 行的表格行；§96 边界第 1 条（`RESULTS.md:6531`）已把「64 位类型的操作数不在本线口径里」写成边界
- 取证材料：`.gate-logs/proposal-64bit/`（样本、探针、生成代码、四方读数、`report.json`）

## 0. 结论

**推荐方案 A：继续按 32 位承接，在入口层按声明类型逐处记 `semantic-drift`。**

三条关键读数（本机实跑，口径见第 2 节）：

1. **现状零诊断**：`uint64_t` 样本 7 个函数落成 40 个块，面板只有 2 条诊断（`#include <stdint.h>` 未展开、`(uint32_t)` 转换），**没有一条与 64 位有关**。
2. **值已经算错**：`uint64_t x = 0x123456789abc; return x >> 32;`，gcc 16.2.1 给 `4660`，生成代码给 `1450744508`；`int64_t s = -8; return s >> 1;` gcc 给 `-4`，生成代码给 `2147483644`。
3. **V1 判据看不见它**：同一份样本 `compareParity` 15 行全 `ok`（含 `binop >>` 2/2），因为 V1 只数构造种类，不数位宽与值。

## 1. 现状取证（逐条 `文件:行`）

### 1.1 类型集合

| 处 | 事实 | 行 |
|---|---|---|
| `TYPE_KEYWORDS` | 含 `uint64_t` / `int64_t`（还有 `size_t`、`uintptr_t`） | `reverse/c/syntax.ts:9-13`（64 位在 `:11`） |
| `NARROW_TYPES` | **不含**任何 64 位类型：只有 `uint8_t`/`int8_t`/`char`/`unsigned char`/`uint16_t`/`int16_t`/`short` | `syntax.ts:37-39` |
| `NARROW_CAST_MASKS` | 只有 `uint8_t`→`255`、`uint16_t`→`65535` | `syntax.ts:54-57` |
| `CAST_TYPES` | 含 `uint64_t` / `int64_t`（因此 `(uint64_t)x` 会被认成强制转换） | `syntax.ts:41-44` |
| 64 位专用判据 | **不存在**：全目录 grep `BigInt` 零命中，没有任何「位宽 / 64」的判据集合或函数 | `reverse/c/*.ts` |

### 1.2 数字字面量

| 处 | 事实 | 行 |
|---|---|---|
| 词法 | 十六进制分支只吃 `[0-9a-fA-F]`，随后整段吞掉 `[uUlL]` 后缀；`num` token 保留源码原文 | `reverse/c/lexer.ts:54-64`（后缀 `:62`） |
| 解析 | `parseInt(t.value.slice(2), 16)` / `parseInt(t.value, 10)` → JS `number`；后缀靠 `parseInt` 在首个非法字符处停止而「自动」丢掉 | `reverse/c/parser.ts:235-241` |
| 精度 | 没有 `Number.isSafeInteger` 判据，超 2^53 静默取最近 double；`CExpr` 同时保留 `value: number` 与 `text: 原文` | `reverse/c/types.ts:28-34` |
| 出口 | `math_number` 的字段 `NUM` 是字符串（`reverse/ast/block-ctx.ts:43-45`），但 Blockly 的 Python 生成器先 `Number(getFieldValue("NUM"))` 再 `String()`，原文精确也保不住 | `node_modules/blockly/python_compressed.js:51-52` |

实测：`0xFFFFFFFFFFFFFFFFULL`、`18446744073709551615ULL`、`0x10000000000000000ULL` 三个字面量在服务层都读成同一个数 `18446744073709552000`（见 2.3）。

### 1.3 运算与位运算映射

| 处 | 事实 | 行 |
|---|---|---|
| 算术/位运算 | `+ - * / % & \| ^ << >>` 一律映射成 IR 二元节点，**IR 不带任何位宽或符号信息** | `reverse/c/ir-expr.ts:18-21`；比较 `:23-25` |
| 表达式→块 | `BIT_AND/OR/XOR/SHL/SHR` 全部落 `bit_operation` 一个块 | `reverse/ast/expr-blocks.ts:14-20`、`:67-78` |
| 位运算生成器 | 两个操作数先过 `crypto_to_uint32`；移位量是 `(b & 31)`；左移结果再 `& 0xFFFFFFFF`；右移结果不掩码但左操作数已被掩成 32 位 | `src/generators/python/bit/operation.ts:27-40` |
| 掩码函数 | `return int(number) & 0xFFFFFFFF` | `src/generators/python/bit/uint32.ts:30` |
| 取反 | `(~a32) & 0xFFFFFFFF` | `src/generators/python/bit/not.ts:7` |
| 位表达式 | AND/OR/XOR 同样两侧套 `crypto_to_uint32` | `src/generators/python/bit/expression.ts:18-22` |
| 算术块 | `+ - * / %` **不掩码**：Python 支是无界大整数，所以「值不溢出、且没有 32 位位运算介入」时逐值等于 C；一旦超过 2^64 就不再回绕 | 实测见 2.1 `bumped` 行 |

### 1.4 形参、返回口与转换

| 处 | 事实 | 行 |
|---|---|---|
| 形参形状 | 只按 `isPointer` / `arraySize` 决定 `int_list` 还是 `bytes`：**标量形参一律 `bytes`**，`uint64_t v` 生成 `def low_byte(v: bytes)` | `reverse/c/ir.ts:100-108` |
| 返回类型 | 只用于窄化判据 `returnType = spec.baseType`；`uint64_t` 不在 `NARROW_TYPES`，因此返回口零诊断 | `reverse/c/parser-decl.ts:145-147`、`:451-475` |
| 显式转换 | 任何 `CAST_TYPES` 都记一条 `narrowCastMessage`，文案是「截断语义……（按 32 位整数）」——对 `(uint64_t)a` 这种**加宽**是错向描述 | `reverse/c/parser.ts:132-147` |
| 入口过滤 | 只认领 `uint8_t`/`uint16_t` 的掩码文案 | `reverse/c/workspace.ts:26-40` |

### 1.5 已有的「安全整数」纪律没走 C 路

`src/generators/python/safe-int.ts:7`（`PY_MAX_SAFE_INTEGER = 9007199254740991`）与 `:15-21`（`require_safe_integers`）已经存在，但只被 PQC 助手与 `numtheory/poly-mul.ts` 调用；C 路的算术、比较、字面量都不经过它。

### 1.6 V1 判据看不见位宽

`reverse/c/counts.ts:48-58` 只按构造种类计数（`bin`/`cast`/`call`/`index`…），`reverse/c/parity.ts:154+` 的 `compareParity` 只比这些计数。实测对 64 位样本 15 行全 `ok`——**V1 全绿不等于 64 位算对**。

## 2. 实测（本机实跑）

### 2.1 主样本（`.gate-logs/proposal-64bit/sample64.c`，7 个函数）

编译与对拍：`gcc -std=c11 -O0 -Wall -Wextra -o .gate-logs/proposal-64bit/sample64 .gate-logs/proposal-64bit/sample64.c .gate-logs/proposal-64bit/driver.c`（gcc 16.2.1；`cmp_neg` 一条 `-Wsign-compare` 警告）。

| # | C 构造 | gcc 16.2.1 | 生成代码（节选） | `python3` 实跑 | 一致 |
|---|---|---|---|---|---|
| 1 | `uint64_t x = 0x123456789abc; return x;` | `20015998343868` | `x = 20015998343868` / `return x` | `20015998343868` | ✅（值 < 2^53，侥幸精确） |
| 2 | `return x >> 32;` | `4660` | `return crypto_to_uint32(x) >> (crypto_to_uint32(32) & 31)` | `1450744508` | ❌ 移位量被 `&31` 成 0，左操作数被掩成低 32 位 |
| 3 | `x = x + 1; return x;` | `20015998343869` | `x = x + 1` | `20015998343869` | ✅（算术不掩码；但越过 2^64 不会回绕） |
| 4 | `uint64_t` 返回口（1/2/3 三个函数都是） | 与各自函数同值 | `def pack():` 无返回类型注解、无截断逻辑 | 与 1/2/3 同值 | ⚠️ 零诊断：返回口不在 `NARROW_TYPES` 判据里，等于默认承接 |
| 5 | `uint64_t x = 0xFFFFFFFFFFFFFFFFULL; return x > -1;` | `0`（`-1` 转 uint64 等于 x） | `x = 18446744073709552000` / `return x > -1` | `1` | ❌ 字面量精度 + 无符号语义两处都丢 |
| 6 | `uint32_t low_byte(uint64_t v) { return (uint32_t)(v & 0xFF); }` | `188` | `def low_byte(v: bytes) -> int:` / `return crypto_to_uint32(v) & crypto_to_uint32(255)` | `188` | ✅ 值对；但**标量形参被标成 `bytes`**，且 `(uint32_t)` 本身没掩码（掩码来自 `& 0xFF`） |
| 7 | `uint64_t y = 18446744073709551615ULL; return y;` | `18446744073709551615` | `y = 18446744073709552000` | `18446744073709552000` | ❌ 字面量精度丢失（差 385） |
| 8 | `int64_t s = -8; return s >> 1;` | `-4` | `return crypto_to_uint32(s) >> (crypto_to_uint32(1) & 31)` | `2147483644` | ❌ 有符号右移按无符号 32 位承接 |

服务层读数（`report.json` → `service`）：`functions=7`、`topLevel=0`、诊断 2 条（`L1 预处理行未展开`、`L30 显式转换 (uint32_t)`）；块直方图 `procedures_defreturn 7 / variables_set 7 / math_number 11 / variables_get 8 / bit_operation 3 / math_arithmetic 1 / logic_compare 1 / math_single 2`（合计 40）。

### 2.2 非精确宽度类型（`.gate-logs/proposal-64bit/sample64-long.c`）

本机 ABI 是 LP64（`gcc -dM -E -` 实测 `__SIZEOF_LONG__ 8`、`__SIZEOF_POINTER__ 8`、`__LP64__ 1`）。

| 构造 | gcc | 生成代码 | `python3` | 一致 |
|---|---|---|---|---|
| `long v = 0x123456789abc; return v >> 32;` | `4660` | `crypto_to_uint32(v) >> (crypto_to_uint32(32) & 31)` | `1450744508` | ❌ |
| `size_t s = 0xFFFFFFFFFFFFFFFFULL; return s;` | `18446744073709551615` | `s = 18446744073709552000` | `18446744073709552000` | ❌ |
| `unsigned long long u = 0xFFFFFFFFFFFFFFFFULL; return u >> 1;` | `9223372036854775807` | `crypto_to_uint32(u) >> (crypto_to_uint32(1) & 31)` | `0`（低 32 位全 0） | ❌ |

这一组**同样零诊断**（只有两条 `#include`）：缺口不止 `uint64_t`/`int64_t`，`long`/`size_t`/`unsigned long long` 在本机 LP64 下一样静默。

### 2.3 字面量精度（服务层 `parseC` 直读）

| 源码 | `CExpr.value` | `Number.isSafeInteger` |
|---|---|---|
| `0x123456789abcULL` | `20015998343868` | ✅ |
| `0xFFFFFFFFFFFFFFFFULL` | `18446744073709552000` | ❌ |
| `18446744073709551615ULL` | `18446744073709552000` | ❌ |
| `0x10000000000000000ULL`（2^64） | `18446744073709552000` | ❌（与 2^64-1 撞成同一个数） |

### 2.4 判据可行性（A 案落点）

只用「遍历 AST」就能列全 64 位类型点，不需要改解析器：对主样本枚举到 **12 处**（5 个返回口、6 个局部声明、1 个形参），见 `report.json` → `wideSites`。`typedef` 别名也会被 `parseDeclSpec` 换成基础类型（`parser-spec.ts:60-66`），所以 `typedef uint64_t word_t;` 的形参/返回类型读出来就是 `uint64_t`（实测 `fn:alias_wide:ret=uint64_t;params=a:uint64_t`）。

同时确认阴性面：`uint32_t` / `char` / `short` 不产生 64 位判据可用的信号——`char`/`short` 走的是既有窄化文案（`返回：char 的返回值在 C 里按声明宽度截断，块模型按 32 位整数`），方向与 64 位相反，不能复用同一句话。

### 2.5 V1 parity

`compareParity` 对主样本 15 行全 `ok`（`functions 7/7`、`returns 7/7`、`compares 1/1`、`binaryOps 5/5`、`binop >> 2/2`、`binop & 1/1`）。结论：**V1 既不会因新诊断变化，也永远发现不了这类错误**。

## 3. 三个口径方案

三个方案的共同前提：块模型只有 32 位整数（`bit_operation`/`bit_not32`/`rotate` 全是 32 位，`uint32.ts:30`），且 `parseC` 的 C1 parity 基线不动。

### 方案 A：继续按 32 位承接，入口层按声明类型逐处 `semantic-drift`

| 项 | 内容 |
|---|---|
| 能表达 | 现在能落块的一切照旧（40 块不变、生成代码不变）；新增每条 64 位类型点一条漂移说明 |
| 不能表达 | 位运算的 32 位掩码（`>>32`→`>>0`、`&`/`\|`/`^` 高位丢失）、>2^53 字面量精度、有符号右移与负数比较、超过 2^64 的溢出回绕、64 位形参被标成 `bytes` |
| 判据 | 声明类型 ∈ `{uint64_t, int64_t}`（精确宽度类型）；命中点：全局/局部声明、形参、函数返回口。只看声明，不看值，也不看表达式（AST 里表达式没有类型） |
| 阴性对照 | ① `uint32_t`/`int32_t`/`char`/`short` 不触发（实测已确认）；② `uint64_t` 数组只记声明一条、不按元素记；③ 右侧是窄化算术时仍由既有 `implicit-narrowing` 记一条，不重复；④ `typedef uint32_t half_t` 不得触发（别名已解析成 `uint32_t`）；⑤ `parseC` 默认口径输出逐字段不变 |
| 落点 | 只改 `reverse/c/workspace.ts`：新增约 40 行 AST 遍历（已在探针里跑通），把 64 位点并进 `state.diagnostics`；判据集合放 `syntax.ts`（纯增量常量）或 workspace 内 |
| 代价 | **生成器 0 改动**；**C1 parity 0 影响**（诊断在入口层，不进 AST，`.mjs` 原型不必改）；**V1 计数 0 影响**（不落新块、不改构造计数）；需同步 `docs/guides/AI-HELPER.md` 与 `.en.md` 一句话边界，并按切片流程记 RESULTS 与 C-ASSEMBLER-SLICE |
| 残余风险 | 面板仍可运行出错误值；漂移条数等于类型点数（主样本 12 条），噪声偏高 |

### 方案 B：承接 64 位

| 项 | 内容 |
|---|---|
| 能表达 | 64 位字面量、移位 ≥32、算术回绕、比较、返回与形参全部逐值等于 C |
| 不能表达 | 128 位、`__int128`、可变宽度（`long` 的 ABI 依实现）仍要另行裁决 |
| 判据 | 必须给变量/形参/返回带宽度标签，且表达式要有类型推导（当前 AST 的表达式没有类型） |
| 阴性对照 | 32 位样本生成代码逐字节不变（这是本方案最硬的门槛，需要生成器级快照） |
| 落点 | 词法/解析（字面量走 BigInt 或保留原文不经过 `Number`，`parser.ts:235-241` 与 `blockly` 的 `Number(getFieldValue('NUM'))` 两处都要改）；新字面量块或改 `math_number` 生成器；`bit_operation` 的 `&31`、`<<` 的 `&0xFFFFFFFF`、`uint32.ts:30` 的掩码；算术溢出回绕；比较的有符号/无符号；`ir.ts:100-108` 的 `paramTypes`；**Python 与 JS 两支生成器**（JS 必须用 BigInt，生成代码风格会变）；IR 增宽度字段 → 动 C1 parity 基线 |
| 代价 | 动块模型 + 双生成器 + 重新打包（按项目约定「新块类型必须构建期改 `src/blocks` 与双生成器并重新打包」）；C1 parity 需要新样本与新基线；V1 要为新增的 64 位运算块增加合成折算；本机实跑显示现有 32 位块（`bit_not32`、`rotate`、`bit_operation`）全部要区分宽度或分叉 |
| 结论 | 不是一片能做完，且与「32 位整数块模型」这条产品口径正面冲突；只适合作为独立的 sel 线重做 |

### 方案 C：只承接 32 位能精确表达的部分，其余诊断

| 项 | 内容 |
|---|---|
| 能表达 | 64 位声明的初值/运算可静态证明落在 `[0, 2^32)` 时照常落块；其余记诊断并**不落该语句的块** |
| 不能表达 | 一切依赖运行时值域的情形（变量、循环累加、参数传入）——判据只能看字面量与常量折叠，覆盖不到 `x = y + 1` |
| 判据 | 类型命中 + 「初值字面量」或「常量折叠结果」超出 32 位 → `unsupported`，该声明/语句不落块；移位量 ≥32 同理 |
| 阴性对照 | `uint64_t i = 0;` 必须仍落块不诊断；`uint64_t x = 0x100000000;` 必须诊断且不落块；`x >> 32`（左操作数 64 位）必须诊断 |
| 落点 | 同 A，加字面量量级判据（`CExpr.text` 已保留原文，`types.ts:28-34`，可在入口层做，不必动 parser） |
| 代价 | 生成器 0 改动、parity 0 影响、V1 在「不落块」时会多出 `dropped` 足迹（既有机制，`ir.ts` 的 `dropped`）；但**会把今天算得对的代码也丢掉**（如 `uint64_t` 循环计数器），教学价值下降；且判据只覆盖字面量，`x = y + 1` 仍然静默错，等于把问题拆成两半 |
| 结论 | 判据不自洽：同一份代码里「能证」与「不能证」两条路并存，用户很难预期；除非 owner 明确要求「宁可少落块，不许可能算错」 |

## 4. 推荐：A

理由：

1. **它修的是本线唯一真正的缺口**：现在的问题不是「64 位没算对」（这是已知的产品边界），而是「算错了却不说」。A 让每个 64 位类型点在面板上有行号可查，且不新增任何语义承诺。
2. **代价与风险最低**：0 生成器改动、0 C1 parity 影响、0 V1 影响。落点只在一个入口文件里，探针已证明「纯 AST 遍历即可列全 12 处」。
3. **与既有切片同一把尺子**：`~`（§96）、整数除法、未初始化数组走的都是「落块 + 逐处 `semantic-drift`」，A 是这条口径的自然延伸，而不是新开一套纪律。
4. **C 会把今天正确的代码丢掉**：`uint64_t i` 这类计数器在 32 位内完全正确，C 的不落块判据无法区分它与真会溢出的用法，只会降低可读性。
5. **B 与块模型冲突**：需要同时改块模型、双生成器、parity 基线与 V1 折算，属于独立的 sel 线，不适合作为一个切片顺手做。

A 案落地时的三条硬要求（否则漂移会变成噪音或错向说明）：

1. **文案写具体后果，不写「按 32 位整数」**：现有窄化文案已经是「C 会按声明宽度截断，块模型按 32 位整数」，方向相反不能复用。建议写成「保留该声明与块，但 C 的 64 位值域在块模型里按 32 位承接：位运算（`& | ^ << >>`）只保留低 32 位、移位量按 `& 31` 折算、超过 2^53 的字面量与有符号比较不再逐值相同」。
2. **一类型点一条，去重**：按「声明 / 形参 / 返回口」三类各记一条（主样本 12 条）；同一行多个变量只记一次。
3. **不改 `parser.ts` 的 `narrowCastMessage`**：那是一句被 C1 parity 的文案基线钉住的字符串，改它会同时动 `.mjs` 原型与基线。`(uint64_t)` 的错向描述（说「截断」实际是加宽）留给「待 owner 定」处理，见 5.2。

## 5. 待实测与待 owner 定

### 5.1 待实测

1. **JS 生成器对位运算的处理**：本次只跑了 Python 支与 `python3`。JS 支（`src/generators/javascript/**`）的 32 位掩码行为未取证；方案 B 的前置评估需要它，A 案不需要（A 不加生成器改动）。
2. **C 线真实样本里是否出现 64 位**：`experiments/ai-helper-2026-11-14/p3/samples/` 的 6 份 C1 样本与 `demos/` 均无 `uint64_t`（grep 零命中），因此本次结论只来自自撰样本；若要评估 SHA-512 类参考实现的实际损失面，需要另找样本实测（未做）。
3. **`long` / `size_t` 在目标 ABI 下的宽度**：本机 gcc 是 LP64（实测），但产品跑在浏览器/Pyodide 里，目标 ABI 未在任何文档里声明；方案 A 因此只把 `uint64_t`/`int64_t` 放进判据，`long`/`size_t`/`uintptr_t` 暂不判（记口径缺口，待 owner 定目标 ABI 后再定）。

### 5.2 待 owner 定

1. **判据范围**：只判精确宽度类型（`uint64_t`/`int64_t`），还是把 `long`/`size_t`/`unsigned long long` 也按「LP64 下是 64 位」一起判（后者会让更多样本出漂移，但本机 gcc 实测它们确实静默错）。
2. **`(uint64_t)` 假「截断」文案**：解析层现文案对加宽是错向描述。改 `parser.ts` 会动 C1 parity 的文案比对（需同步 `.mjs` 原型与基线）；只在入口层按 `code === 'narrow-cast'` 改写显示则 parity 不动。两条都要 owner 选。
3. **64 位形参被标成 `bytes`** 是既有口径（所有标量形参都这样，`ir.ts:100-108`），本次不视为 64 位专属缺陷；是否要单独开一片修正标量形参类型，需 owner 定（会影响 Python 路的形参类型契约）。
4. **面板噪声上限**：A 案在主样本产生 12 条漂移。是否要限制为「同一函数内最多 N 条」，属产品口径，请 owner 定。

## 6. 复现与证据文件

```
# 1) gcc 对拍
gcc -std=c11 -O0 -Wall -Wextra -o .gate-logs/proposal-64bit/sample64 \
  .gate-logs/proposal-64bit/sample64.c .gate-logs/proposal-64bit/driver.c
./.gate-logs/proposal-64bit/sample64

# 2) 服务层 + 生成器 + python3 四方读数（只跑探针单文件）
npx vitest run --config .gate-logs/proposal-64bit/vitest.config.ts
```

| 文件 | 内容 |
|---|---|
| `.gate-logs/proposal-64bit/sample64.c` / `driver.c` | 主样本与打印驱动（7 个函数） |
| `.gate-logs/proposal-64bit/sample64-long.c` / `driver-long.c` | `long` / `size_t` / `unsigned long long` 样本 |
| `.gate-logs/proposal-64bit/probe64.test.ts` | 探针（5 个用例：四方读数、parity 与转换、类型点枚举、LP64 样本、typedef 别名） |
| `.gate-logs/proposal-64bit/vitest.config.ts` | 只跑探针的独立配置（不合并根配置，不动 `tests/`） |
| `.gate-logs/proposal-64bit/report.json` | 服务层诊断、块直方图、字面量精度、parity 行、`wideSites`、LP64 与 aliases 读数 |
| `.gate-logs/proposal-64bit/generated.py` | 主样本生成的 Python 全量代码 |

**流程说明（如实记录）**：探针第一次运行用了 `mergeConfig` 合并根配置，`include` 被并成了全量套件，因此意外跑了一次 `npx vitest run`（150 文件 / 1606 通过 1 跳过，rc=0，纯只读）。之后改为独立配置，只跑 `.gate-logs/proposal-64bit/probe64.test.ts`（1 文件 5 例）。本次未运行 `npm run build`、未改任何源码。
