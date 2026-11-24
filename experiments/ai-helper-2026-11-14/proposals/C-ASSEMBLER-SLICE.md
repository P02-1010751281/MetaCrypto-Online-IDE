# C 语句级组装器（C 线 = 裁决里的「候选 C」）切片方案（2026-11-19 深夜）

> 结论先说：**不需要新块**。C→工作区缺的不是块，而是「C AST → IR」这一层——
> 产品里已经有 `irToWorkspace(IrModule)`（`src/services/ai-helper/reverse/ast/blocks.ts:219`），
> Python 路的 IR 词汇表（算术/位运算/比较/调用/下标/切片/constrain）恰好覆盖 C 样本用到的运算。
> 所以这一线的工程量在**解析器进产品**与**映射规则**，不在积木设计。

## 0. 今天的事实（都有读数）

> 本节是 2026-11-19 立项时的现场快照。其中「它现在只在 `experiments/` 里」已不成立——C1 已把
> 解析器移进产品（`src/services/ai-helper/reverse/c/`），见第 1 节的落地记录与下方切片表。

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
**落地记录（2026-11-19 深夜）**：C1 已完成——解析器移植进 `src/services/ai-helper/reverse/c/`
（四层继承拆分，单文件 ≤500 行），`tests/unit/ai-helper-reverse-c-parity.test.ts` 用 6 份样本与
`.mjs` 原型做逐字段比对（8 例全过）；读数与全量门禁见 RESULTS §79。
**C2 已完成**：C AST → IR 映射（`c/ir*.ts`）与 V1 判据（`c/parity.ts`）落地，KeyExpansion 的
六项结构与 C 侧相等、V2/V4/V5 均有单测；共享 IR 只增量加了 `setIndex` → `lists_setIndex`。
读数与边界见 RESULTS §80。
**C3 已完成**（2026-11-19 深夜）：`language.ts` 加 C 判别，`reverseCodeAuto` 先分流到
`c/workspace.ts`（parseC → cToIr → irToWorkspace），面板显示 C 路径读数 / 逐条带行号诊断 /
失败原因；真浏览器里粘 KeyExpansion 得 234 块、13 条诊断、载入后状态栏同数、生成代码可读。
读数与边界见 RESULTS §81。
**C3.1 已完成**（2026-11-19 深夜，接 §81）：解析器三级错误恢复（语句 → 函数体 → 顶层声明），
一元 `*`/`&` 改为消费操作数。kokke-shiftrows 不再整份失败（1 函数 / 1 个过程签名 / 17 条逐行
指针诊断），kokke-mixcolumns 保留 xtime 的 28 块；合成样本证明坏语句只丢一条、陌生类型只跳过
一段。读数与边界见 RESULTS §82。下一步候选（已落地，见下条 C3.2）：函数式宏展开
（KeyExpansion 的 getSBoxValue）。
**C3.2 已完成**（2026-11-20 凌晨，接 §82）：函数式宏按 C 预处理语义展开（`c/macros.ts` 新增），
KeyExpansion 的 4 条 `getSBoxValue` 赋值由「整条丢弃」变成下标写 + 下标读块（工作区块
234 → 266、诊断 13 → 9）；`parseC` 默认不展开，C1 parity 与 `.mjs` 原型的逐字段比对不回退。
读数与边界见 RESULTS §83。下一步候选（已落地，见下条 C3.3）：对象式宏的取值口径。
**C3.3 已完成**（2026-11-20 上午，接 §83）：对象式宏只替换「单个整数字面量」的取值
（`#define Nk 4` → `4`），表达式 / 标识符 / 浮点宏体保留变量名；KeyExpansion 的生成代码由
`for i in range(0, Nk)` 变成 `for i in range(0, 4)`，变量表去掉 Nk/Nb/Nr，块数 266 与诊断 9
不变；`parseC` 默认仍不展开（C1 parity 口径不变）。读数与边界见 RESULTS §84。
**C3.4 已完成**（2026-11-20 上午，接 §84）：256 项字节表与已登记标准表**逐字节相同**时落成
一个 `sbox` 预设块（16×16、1D 输出），不再整表丢弃。KeyExpansion 块 266 → 268、诊断 9 → 8，
生成代码出现 `sbox = [0x63, …]`；`bing-sm4-sbox` 落 `sm4` 预设、诊断 2 → 1。判据只有字节相等：
改一个字节 / 非整数 / 长度不是 256 就维持原口径（列表上限诊断），`MAX_LIST_ITEMS` 不动。
读数与边界见 RESULTS §85。
**C3.5 已完成**（2026-11-20 上午，接 §85）：`uint8_t* p` / `const uint8_t* p` 这类单级指针形参
按「一维可写列表」承接（块模型 `int_list`，生成 `list[int]`），同时把 C 的整数除法落成
`floor(a / b)`（原来 `Rcon[i / Nk]` 生成浮点下标，运行必抛）。KeyExpansion 块 268 → 269
（多一层 `math_round`）、诊断 8 条不变（指针参数那条去掉、换一条 `int-division`），
生成代码第一次**跑出官方向量**：176 字节轮密钥与 FIPS 197 A.1、上游 C 源 `gcc` 实跑的结果
逐字节相同。`parseC` 未动（C1 parity 与 P3 落盘基线不回退），指针那条诊断在入口层过滤。
读数与边界见 RESULTS §86。
**C3.6 已完成**（2026-11-20 上午，接 §86）：`uint8_t s[16]` / `const uint8_t rk[16]` 这类**定长一维
数组形参**与指针形参统一成同一套「缓冲区 = 一维可写列表」（`int_list`，生成 `list[int]`）。
多维 `b[2][2]` 与不定长 `a[]` 仍回落 `bytes` 并各留一条 `unsupported`；`CParam` 不加维度字段
（C1 parity 与 P3 基线不动），多维识别放在映射层按诊断行号做。六份样本的块数与诊断数全部不变，
变的是形参类型；`jia-aes-round` 的生成代码跑出 FIPS 197 附录 B 第 1 轮的 SubBytes / ShiftRows /
AddRoundKey 三个中间态，`mix_columns` 因 `(uint8_t)` 窄化未建模仍差一步。同一片还修掉一个既有缺陷：
call 块的 `renameProcedure` 把 Blockly 的改名广播 `(旧名, 新名)` 当成形参数组，定义块载入时会把
函数名写进已载好调用块的 `arguments_`（`xtime` 的 4 个调用点在画布上变成 9 个假形参，生成代码不受
影响）；现在只处理旧名等于本块调用目标的那次广播。读数与边界见 RESULTS §87。
**C3.7 已完成**（2026-11-20 上午，接 §87）：显式窄化转换 `(uint8_t)` / `(uint16_t)` 落成
**按位与掩码**块（`x & 0xFF` / `x & 0xFFFF`），值语义与 C 的截断逐值相同（含负值）。有符号窄化
（`int8_t` / `int16_t` / `char`）需要符号扩展、32 位类型不改变位宽，两者都保留原来的
`semantic-drift`；`parseC` 一字未动（C1 parity 与 P3 基线不动），过滤按精确文案在入口层做。
`jia-aes-round` 块 188 → 190、诊断 7 → 6，`mix_columns` 与 `aes_round` 整轮都对上 FIPS 197 附录 B
第 1 轮（gcc 16.2.1 实跑同值），§87 里「mix_columns 仍差一步」由本片闭合。同一片还修掉一个既有
缺陷：Python 侧位运算块（`bit_operation` / `bit_expr_infix` / `bit_not32`）一律返回 `Order.ATOMIC`，
返回码最外层却是 `&` / `^` / `>>`，父块乘法按「原子」不加括号，`(x >> 7) * 0x1b` 生成
`x >> (7 & 31) * 27`（Python 里 = `x >> 189`，值恒为 0）；现在按最外层算符返回真实优先级。
读数与边界见 RESULTS §88。
**C3.8 已完成**（2026-11-20 上午，接 §88）：无符号窄类型的**隐式截断**（`uint8_t t = <算术表达式>`、
`t = …`、`s[i] = …`）落成按位与掩码块。判据仍只有「声明类型是 `uint8_t` / `uint16_t` 且右值是
算术表达式」这一条：解析层照旧记 `implicit-narrowing`，入口打开 `maskNarrowing` 时把右值包一层
合成 `cast`（复用 §88 的 `cast → 位与掩码`），并按「这一行真落了掩码块」认领诊断。
`jia-aes-round` 块 190 → 200、诊断 6 → 3（剩 #include / 局部数组未初始化 / 整除），KeyExpansion
269 → 279、诊断 8 → 3，`yi-aes-ecb` 167 → 173、15 → 12；`kokke-mixcolumns` 的 12 条不变——那 5 条
的语句仍因指针运算整条丢弃。这一版正是靠它发现「按文案一刀切过滤」会把「没落块」读成「已承接」，
于是过滤改成按 `maskedLines` 取证。读数与边界见 RESULTS §89。
**C3.9 已完成**（2026-11-20 上午，接 §89）：窄目标的**复合赋值**（`t ^= x`、`s[i] ^= v`）与
**窄返回口**（`uint8_t f()` 的 `return <算术表达式>`）落成按位与掩码块。C 里 `t op= x` 等价于
`t = (T)(t op x)`，窄返回类型的返回值同样按声明宽度截断，而块模型只算 32 位。判据沿用「无符号
窄类型 + 右值是算术表达式」：解析层照旧记 `implicit-narrowing`（两条新文案），入口打开
`maskNarrowing` 时把复合赋值脱糖成 `t = (T)(t op x)`、把返回式包一层合成 `cast`，映射层仍只有
`cast → 位与掩码` 一条路径。`jia-aes-round` 块 200 → 202（第 37 行 `s[i] ^= rk[i]`）、
`kokke-mixcolumns` 28 → 30（`xtime` 返回口），两份诊断数不变（新漂移都被 `maskedLines` 认领；
mixcolumns 的 5 条 `Tm = …` 仍因指针运算整条丢弃而保留）。值语义在这一片上第一次被真正修正：
`xtime(0xff)` 由 485 回到 229（gcc 16.2.1 同值），`jia` 的 MixColumns 与整轮向量不变。C1 parity
的双实现比对同步补了 `.mjs` 原型的同两条判据（`checkCompoundNarrowing` / `checkReturnNarrowing`），
6 份样本的 AST / 计数 / 调用点 / 诊断仍逐字段相等。读数与边界见 RESULTS §90。
**C3.10 已完成**（2026-11-20 中午，接 §90）：**二维数组**（`T a[H][W]`、`typedef T A[H][W]`、
以及指向这种缓冲区的形参 `A* p`）按 C 的**行主序**摊平成一维列表——`a[r][c]` 就是 `a[r*W + c]`，
两个下标都是字面量时直接折成一个数，`(*p)[r][c]` 同样摊平；非字面量维度与取一整行的单下标
仍按原口径诊断（三维及以上在 C3.16 也放开，见下）。`kokke-shiftrows` 1 块 / 17 条诊断 → **81 / 1**，`kokke-mixcolumns`
30 / 12 → **208 / 1**，其余四份样本读数逐份不变；两份生成代码都跑出 FIPS 197 附录 B 第 1 轮的
ShiftRows / MixColumns，与 gcc 16.2.1 实跑同值。摊平只在工作区入口打开（`flattenMultiDim`），
`parseC` 默认口径与 `.mjs` 原型仍逐字段相等（C1 parity 8/8 未动，本片没有改原型）；C3.6 的
「多维 `[2][2]` 形参回落 `bytes`」由本片改口径为摊平后的 `int_list`。读数与边界见 RESULTS §91。
**C3.11 已完成**（2026-11-20 中午，接 §91）：**多翻译单元**——本地 `#include "x.c"` 按 C 预处理
语义并成一份文本再进解析器（双引号才并、系统头永不并、成环 / 重复 / >8 层各一条诊断），
诊断行号按「合并行 → 原文件行」映回、被包含文件的诊断带文件名；同一片把**超过 64 项的定长
数组**改用 `[0] * N`（原生 `lists_repeat`）合成零初值——不并包含时 `rk[176]` 仍是「超上限不
落块」，生成代码在 `expand_key` 第一句就抛，两件事缺一不可。`yi-aes-ecb` + `jia-aes-round`
从 12 条诊断（8 条「调用没定义」）变成 **6 条**、398 块 / 8 函数，生成代码跑出 AES-128 ECB
`69c4e0d8…`（= gcc 16.2.1 实跑 = FIPS 197 附录 C.1）。`parseC` 与 `.mjs` 原型一行未改
（C1 parity 8/8）。读数与边界见 RESULTS §92。

**C3.12 已完成**（2026-11-20 下午，接 §92）：**单入口也能给附带文件**——「从文件开始」判定为
代码且正文里有双引号 `#include` 时多一行「附带 .c 文件」，选过的随路由载荷带进 B 面板，到那里
不必再选一次；读取（每份 ≤2 MB、一次 ≤8 个，超限与读失败**按名**报）与判据（`hasLocalInclude`）
是两个入口共用的一段代码。只动面板与载荷：`parseC`、合并层、IR、落块一行未改。真浏览器从
单入口一次选完 → B 面零重复选择 → 398 块 / 6 条诊断 → 生成代码跑出 AES-128 ECB `69c4e0d8…`。
读数与边界见 RESULTS §93。

**C3.13 已完成**（2026-11-20 下午，接 §93）：**包含行判据与重复包含语义**——`#include "x.c"`
之后的空白与**同一行内闭合**的行尾注释（`// …`、`/* … */`）不再挡合并；面板「要不要露出附带
文件」与合并层改用同一个 `parseLocalIncludeLine`（不再一条宽松正则对一条严格正则）；重复包含
只并一次，并在每个重复处提示「C 里会重复展开，通常报重复定义」（gcc 实测 `error: 'SBOX'重定义`）。
行尾注释形态经 gcc 16.2.1 真编真跑与生成代码同值 `69c4e0d8…`；`parseC` 与解析层一行未动。
读数与边界见 RESULTS §94。

**C3.14 已完成**（2026-11-20 下午，接 §94）：**三元表达式落「条件」块**——`cond ? a : b` 经
`ifexp` 落 Blockly 自带的 `logic_ternary`（IF/THEN/ELSE），只求值被选中的一支，与 C 一致；
链式三元落嵌套 IF。分支里有翻不出来的构造时整条丢弃并留诊断；窄目标（声明 / 赋值 / 返回口）
的右值是三元时接进 C3.8 的无符号掩码路径，漂移仍按「那一行真落了掩码块」认领。`parseC` 默认
口径不动（`ternaryExpr` 只在工作区入口打开，`.mjs` 原型只同步了一句文案）。自撰样本经
gcc 16.2.1 真编真跑与生成代码同值 `34 12 | 44 188 | 1 2 3`；真浏览器 42 块 / 1 条诊断。
读数与边界见 RESULTS §95。

**C3.15 已完成**（2026-11-20 下午，接 §95）：**位取反落 32 位按位取反块**——`~x` 落
`bit_not32`（两个生成器都在产品里，缺的只是 C 到 IR 这一段），按 32 位无符号位型承接：
位型与 C 的 int 取反相同，`x & ~0x0F`、`~x & 0xF0`、`~x >> 3`、`~(x >> 3)`、`~~x` 逐值相同。
逐处记一条 `semantic-drift` 说明唯一的差异面（把结果当有符号数用）；`uint8_t` 声明 / 赋值 /
返回口的右值是 `~x` 时接 C3.8 的掩码路径。`parseC` 与 `.mjs` 原型一行未动（`~` 本来就是
`un('~')` 节点，本片只加映射）。自撰样本经 gcc 16.2.1 真编真跑与生成代码同值
`ffffffff ed fffffff0 00000055 1fffffff fffffffd 000000a5`；真浏览器 40 块 / 9 条诊断。
读数与边界见 RESULTS §96。

**C3.16 已完成**（2026-11-20 下午，接 §96）：**多维数组按行主序摊平（任意维）**——把 C3.10 的
「恰好两维」放宽到任意维：`T a[H][W][D]` / `typedef T A[H][W][D]` / `A* p` 形参都摊平成
`H*W*D` 个连续元素，`a[i][j][k]` 落成 `a[i*W*D + j*D + k]`（全常量下标折成一个数，stride 为 1
时省掉乘法）；非字面量维度、摊平后的总长度超过 32 位整数、少一个下标仍按原口径诊断。三维样本
`16 38 3 3 3` 与 gcc 16.2.1 实跑同值；`kokke-mixcolumns` 读数逐项不变（208 块 / 1 条诊断）。
读数与边界见 RESULTS §97。

**C3.17 已完成**（2026-11-20 下午，接 §97）：**嵌套花括号初始值按行主序摊平**——`T a[H][W] =
{{1, 2, 3}, {4, 5, 6}}` 这类写法原先在解析层撞上 `{` 就报「语句解析中断」、整条声明被丢掉；
现在花括号与维度逐层对齐后摊平（缺省按 C 规则补 0、多余按 C 规则丢弃，末层 `{x}` 的多余花括号
剥掉），16×16 嵌套 AES S 盒摊平后仍落 `sbox` 预设块；混合省略、花括号过深、一维数组套花括号
各留一条诊断且初值不落块。样本经 gcc 16.2.1 实编实跑与生成代码同值
`99 22 8 80 38 42 138`；真浏览器 116 块 / 5 函数 / 2 条诊断。读数与边界见 RESULTS §98。

**C3.18 已完成**（2026-11-20 下午，接 §98）：**指针局部变量按别名承接**——`uint8_t *p = buf;`
落成 `p = buf`（同一个列表），`p[i]` 的读写落回原缓冲区、传给形参的别名同样写回调用方；
没有初值、取址、指针运算、多级指针与二维目标（C 里类型不符）仍按原口径记 `pointer`。样本经
gcc 16.2.1 实编实跑与生成代码同值 `9 5 44 17`；同一份样本的旧口径（`.mjs` 原型）有 5 条
pointer 诊断（4 条局部），新口径只剩形参那条。读数与边界见 RESULTS §99。

**C3.19 已完成**（2026-11-20 晚，接 §99）：**>64 项大表落既有 `data_int_list`**——不放开
`MAX_LIST_ITEMS`、不复用 `sbox`、不新增块；元素按原文 `BigInt` 取精确十进制（`0xFFFFFFFFFFFFFFFF`
不再丢精度），`uint8_t` / `uint16_t` 元素按声明宽度取模（`{300}` → 44），有符号窄类型超范围保留
原值并逐表一条漂移；`shape` 取声明维度（`176` / `16,16`）。顺带收口三处旧账：全局无初值数组按
C 的零初始化落 `[0] * N`（不记漂移）、局部 `sbox` 分支补 `declInits`、C3.4/C3.11 两条「大表不落块」
边界改写。样本经 gcc 16.2.1 实跑同值 `217 49 199 18446744073709551615`；真浏览器 24 块 / 5 函数。
读数与边界见 RESULTS §100。

**C3.20 已完成**（2026-11-20 晚，接 §100）：**64 位整数传值块族**——新增 `u64_number` /
`i64_number` / `u64_operation` / `i64_operation` / `u64_not` / `i64_not` / `u64_compare` /
`i64_compare` 与六个显式转换块（`u64_from_u32` / `u32_from_u64` / `i64_from_i32` /
`i32_from_i64` / `u64_from_i64` / `i64_from_u64`），共 14 块。位宽与有无符号进连接检查
（`U64` / `I64` 独立类型标签），32↔64 只能经显式转换块；Python 侧按 64 位掩码归一、有符号
除法向零截断，JavaScript 侧走 BigInt（`BigInt.asUintN` / `asIntN`）；字面量按十进制或
`0x` 原文进出，不经 `Number`。这是 owner 选定的 B 案（承接 64 位）的第一片：块模型与双生成器
先落地，C 线接线留给下一片。读数与边界见 RESULTS §101。

**C3.21 已完成**（2026-11-20 晚，接 §101）：**C 路按声明类型承接 64 位**——`uint64_t` /
`int64_t` 的局部变量、形参与返回口落 C3.20 的 64 位块；宽度不匹配处只插显式转换块（无符号
零扩展 / 有符号符号扩展 / 取低 32 位 / 位型重解释），表达式的 64 位性自底向上由声明推出；
字面量按源码原文精确换算（`0xFFFFFFFFFFFFFFFFULL` → `18446744073709551615`，不经 `Number`）。
`long` / `size_t` / `unsigned long long` 不自动套用；64 位循环变量的循环边界按 32 位承接并逐循环
提示；64 位值用在 `if` / `while` / `&&` / `||` / `!` 时落 `≠ 0` 的 64 位比较，不先截到 32 位。
样本经 gcc 16.2.1 与生成代码 `python3` 逐项同值（含 2^64 回绕、有符号右移 / 除法 / 取模、无符号
比较与 `~`、64 位元素数组读写）。读数与边界见 RESULTS §102。

**C3.22 已完成**（2026-11-20 晚，接 §102）：**64 位字节加载/存储块族**——新增 `u64_load`（`BYTES`
`IntList` + `OFFSET` `Number` + `ORDER` 字节序 → `U64`）与 `u64_store`（同上再加 `VALUE` `U64`，原位
写回 8 个字节）两块，落在既有 `src/blocks/int64` 族内、不新开工具箱类目（仍 17 个）。Python 侧全程
`int`（逐字节 `>> 8k & 0xFF`），JavaScript 侧 BigInt 移位后 `Number(...)` 写回；越界不建模，与既有
列表块同口径；`VALUE` 只收 `U64`，`math_number` 接不进来。同一轮还把**布尔结果块**的 U64 输入口
开在 `bit_expr_infix` 的 `=` 分支上（值运算通道仍只走显式转换块，理由与 §101 否 `WIDTH` 字段一致），
读数见 RESULTS §104。样本经 gcc 16.2.1 参考程序与真浏览器生成代码 `python3` 逐值相同。

**C3.23 已完成**（2026-11-20 晚，接 §104）：**按声明的 LP64 承接 `long` / `size_t`**——目标 ABI 写成
显式常量 `C_TARGET_ABI = 'lp64'`（口径不是保证，不做自动探测、无开关），`long` / `unsigned long` /
`long long` / `unsigned long long` / `size_t` / `ssize_t` / `ptrdiff_t` / `intptr_t` / `uintptr_t`（含
`typedef` 与 `unsigned long int` 这类多词写法）进入 64 位判据；靠 ABI 假设才成立的那几类首次用到时
逐翻译单元一条说明，`uint64_t` / `long long` 不触发。算术转换照 C 的常用算术转换走（`long +
unsigned int` 是 64 位有符号、`unsigned long + long` 是 64 位无符号）。样本经 gcc 16.2.1 与生成代码
`python3` 逐值相同（16 个读数）。读数与边界见 RESULTS §105。

**C3.24 已完成**（2026-11-20 晚，三轮，接 §105）：**多词类型转换**——解析层的转换判据原先只认单
token 且词表很小，`(unsigned long)x` / `(long long)x` / `(uintptr_t)x` 会在 `(` 处走成括号表达式、
在第二个词上报语法错误，**整条函数体被丢弃**（`procedures_defreturn` 退化成 `noreturn` + `# TODO`）。
第一轮把判据改成「扫一个类型名序列」：限定符跳过、`TYPE_KEYWORDS` 累加、`typedef` **标量**别名换基
础类型，扫出的序列必须紧跟 `)`；归一后交回既有判据（`wideOfType` / `sign32OfType` /
`NARROW_CAST_MASKS`），不新增第二套类型表，并删掉只列 14 个单词类型的 `CAST_TYPES`。第二轮用 32 个
拼写的矩阵把同一承诺里的另外两个语法洞闭合：整数类型名按 C 的标准词序归一（`short unsigned int` →
`unsigned short`、`long int` → `long`，非法组合原样返回不猜），`TYPE_KEYWORDS` 补 `ssize_t` /
`ptrdiff_t` / `intptr_t`（此前直接写会让整条函数在声明层被拒）。`(unsigned char)` /
`(unsigned short)` 与 `(uint8_t)` / `(uint16_t)` 落同一张掩码表（255 / 65535）；第三轮把同一套归一用在**隐式**
窄化口：声明初始化与复合赋值也按归一后的类型名查表——`unsigned short t = a + 1` / `t += 1` 从此落 65535
掩码（此前既不落掩码也不提示，70001 / 65536 直接交出去），`short int` / `signed short` 转成「有提示、无掩码」；有符号窄化与 `_Bool`
归一的差异仍不建模、保留面板漂移（实测 `(short)70000` gcc 4464 / 块模型 70000、`(_Bool)5` gcc 1 /
块模型 5）；`(void)` / `(float)` / `(double)` 与数组别名仍在子集外（函数照旧被诊断挡住）。样本经
gcc 16.2.1 与真浏览器生成代码 `python3` 逐值相同（10 + 7 个读数）。读数与边界见 RESULTS §106。

**C3.25 已完成**（2026-11-21 上午，接 §106 候选三）：**有符号窄化落块**——`(int8_t)` / `(short)` /
`(char)` 与 `int8_t t = …` / `t += 1` / 窄返回口此前统一「透明传递 + 漂移」，`(short)70000` 给 70000
（gcc 4464）、`int8_t t = a + 1`（a = 200）给 201（gcc −55）。这一片把 gcc 的实现语义写成既有 32 位块：
`((x & 掩码) ^ 符号位) − 符号位`（8 位 255 / 128，16 位 65535 / 32768），三处合成运算计入 `synthBinops`，
显式 cast 与隐式窄化共用同一张 `SIGNED_NARROW_CASTS` 表、同一套认领证据。`_Bool` 的 0/1 归一、
32 位类型与 `(uint8_t*)` 指针转换仍在子集外。样本经 gcc 16.2.1 与真浏览器生成代码 `python3` 逐值相同
（八读数）。读数与边界见 RESULTS §107；同轮修掉浏览器验收发现的旧 S 盒字段名迁移误改函数名。

| **C2 C AST → IR** | 语句：`compound / for / if / return / expression`；表达式：算术、位、比较、调用（含已知原语索引）、下标、强制转换（记 `semantic-drift`） | `reverse/c/ir.ts` + `reverse/c/ir-expr.ts` | V1：构造计数逐项相等；V4：每条不支持的构造都有行号诊断 |
| **C3 接进 B 面板** | `reverseCodeAuto` 识别 C/C++（扩展名或 `#include`/函数体特征）后走 C 路；判 JS 的短路逻辑不动 | `src/services/ai-helper/reverse/index.ts`、面板文案 | 真浏览器：粘贴 `KeyExpansion` → 解析出 N 块、诊断逐条、载入画布不抛 |
| **C3.1 解析器错误恢复** | 三级边界：坏语句只丢一条 / 函数体读到 EOF 保留签名 / 顶层陌生类型只跳过一段；`*`、`&` 一元运算必须消费操作数 | `reverse/c/recover.ts`（新增）+ `parser*.ts` | 6 份样本读数不回退；合成样本证明三条恢复边界；真浏览器里 `shiftrows` 不再报语法错误 |
| **C3.2 函数式宏展开** | `#define f(x) …` 的调用点按预处理语义替换（形参原文代入、多行调用补回换行、`#define` 行整行跳过）；变参 / `#`/`##` / 跨行宏体 / 实参不符 / 递归只诊断不猜 | `reverse/c/macros.ts`（新增）+ `types.ts`/`index.ts`/`workspace.ts` | 单测 13 例；KeyExpansion 块 234 → 266、诊断 13 → 9；真浏览器 266 块、生成代码含 `sbox[(tempa[0])]` 且 `python3` 可编译 |
| **C3.3 对象式宏取值** | 只替换单个整数字面量的对象式宏（十进制/十六进制、可带符号），表达式/标识符宏体保留原名；与函数式宏共用 `expandMacros` 开关 | `reverse/c/macros.ts` | KeyExpansion 生成 `range(0, 4)` 与 `range(4, 4 * (10 + 1))`；变量表无 Nk/Nb/Nr；块 266 / 诊断 9 不变 |
| **C3.4 标准 S 盒表落块** | 256 项字节表与 `SBOX_PRESETS` 某张表逐字节相同时落一个 `sbox` 预设块（16×16、1D）；差一个字节 / 非整数 / 长度不符维持列表上限诊断，`MAX_LIST_ITEMS` 与 Python 路口径不动 | `reverse/c/ir.ts` + `reverse/ast/ir-shared.ts`/`expr-blocks.ts`（纯增量 `sboxTable` 节点） | 新单测 5 例（含改一个字节的阴性对照）；KeyExpansion 块 266 → 268、诊断 9 → 8、生成代码含 256 项 `sbox` 表且 `python3` 可编译；SM4 样本落 `sm4` 预设 |
| **C3.5 指针形参与整数除法** | 单级指针形参（`T*` / `const T*`）→ 一维可写列表 `int_list`（生成 `list[int]`）；C 的 `/` 落成 `floor(a / b)` 并逐处记 `semantic-drift`；多级指针、`*p`、`&x` 仍诊断 | `reverse/c/parser-decl.ts`/`workspace.ts`/`ir.ts`/`ir-expr.ts` + `reverse/ast/ir.ts`/`blocks.ts`/`ir-shared.ts`/`expr-blocks.ts`（纯增量 `floor` 节点） | 新单测 4 例；KeyExpansion 块 268 → 269、诊断 8 不变；生成代码在 `python3` 里跑出 176 字节轮密钥 = FIPS 197 A.1 = 上游 C 源 `gcc` 实跑；真浏览器 269 块、`with: RoundKey: int_list_ Key: int_list_` |
| **C3.7 显式窄化转换** | `(uint8_t)` / `(uint16_t)` → 按位与掩码块（`& 0xFF` / `& 0xFFFF`）；有符号窄化与 32 位类型仍记 `semantic-drift` 且不落块；`parseC` 不动，入口层按精确文案过滤已承接的那句 | `reverse/c/syntax.ts`（新增 `NARROW_CAST_MASKS` + `narrowCastMessage`）+ `reverse/c/ir-expr.ts`（`cast` → `binop BIT_AND`）+ `reverse/c/ir.ts`/`ir-ctx.ts`（掩码计入 `synthBinops`，V1 公式不变）+ `reverse/c/workspace.ts` + `src/generators/python/bit/{operation,expression,not}.ts`（优先级修复） | 新单测 8 例（含解析层不动、五种不受支持类型、隐式截断不加掩码、三个生成器的优先级回归）；`jia-aes-round` 块 188 → 190、诊断 7 → 6，其余五份样本读数不变；生成代码跑出 FIPS 197 附录 B 第 1 轮 SubBytes / ShiftRows / MixColumns / AddRoundKey 四个中间态，与 `gcc 16.2.1` 同值 |
| **C3.6 定长数组形参** | 定长一维数组形参 `T x[N]` / `const T x[N]` → `int_list`（与指针同一套「缓冲区 = 列表」）；多维 `[2][2]` 与不定长 `[]` 仍回落 `bytes` 并保留各自诊断；判据按「该行有没有多维诊断」，`parseC` 与 `CParam` 不动 | `reverse/c/ir.ts` + `reverse/c/ir-ctx.ts`（新增 `multiDimParamLines`）+ `reverse/ast/block-ctx.ts`/`blocks.ts`/`expr-blocks.ts`（call 块带形参类型）+ `src/blocks/procedure/blocks/call-blocks.ts`（改名广播修复） | 新单测 7 例（含调用点类型与改名广播回归）；六份样本块数 / 诊断数全部不变；`jia-aes-round` 生成代码跑出 FIPS 197 附录 B 第 1 轮 SubBytes / ShiftRows / AddRoundKey 三个中间态；`mix_columns` 仍差 `(uint8_t)` 窄化（既有诊断） |
| **C3.8 隐式窄化截断** | `uint8_t t = <算术表达式>` / `t = …` / `s[i] = …` → 按位与掩码块（`& 255` / `& 65535`）；有符号窄化仍记 `semantic-drift` 且不落块；`parseC` 默认不合成节点，入口 `maskNarrowing` 才包一层合成 cast；诊断按「该行真落了掩码块」（`maskedLines`）认领 | `reverse/c/syntax.ts`（`ImplicitNarrowSite` + `implicitNarrowingMessage`）+ `reverse/c/types.ts`（`maskNarrowing`）+ `reverse/c/parser-base.ts`/`parser-decl.ts`/`parser.ts`（合成 cast）+ `reverse/c/ir-ctx.ts`/`ir.ts`（`maskedLines`）+ `reverse/c/workspace.ts`（开启与按证据过滤） | 新单测 9 例（值语义含负值、有符号 / 32 位 / 非算术右值的阴性对照、解析层默认不动、按行证据过滤、V1 归一、KeyExpansion 与 `jia` 端到端）；`jia` 190 → 200 / 6 → 3、KeyExpansion 269 → 279 / 8 → 3、`yi` 167 → 173 / 15 → 12、`mixcolumns` 28 / 12 不变 |
| **C3.9 复合赋值与返回口** | 窄目标的 `t op= x` / `s[i] op= v` 脱糖成 `t = (T)(t op x)` 并按目标类型补掩码；窄返回类型的 `return <算术表达式>` 按返回类型补掩码（`& 255` / `& 65535`）；有符号窄化与非算术右值维持原口径；`parseC` 默认不脱糖、不合成 cast | `reverse/c/syntax.ts`（两个新 site 与两句文案）+ `reverse/c/parser-base.ts`/`parser-decl.ts`（`returnType`）+ `reverse/c/parser.ts`（复合赋值脱糖）+ `reverse/c/parser-stmt.ts`（返回口）+ `reverse/c/workspace.ts`（认领两句新文案）+ `experiments/ai-helper-2026-11-14/p3/lib/c-parse.mjs`（双实现同步） | 新单测 10 例（gcc 实跑值语义、解析层默认不动、两组阴性对照、按行证据、V1 归一、`jia` 端到端）；`jia` 200 → 202 / 诊断 3 不变、`mixcolumns` 28 → 30 / 12 不变，其余四份样本不变；`xtime(0xff)` 485 → 229 |
| **C3.10 二维数组摊平** | `T a[H][W]` / `typedef T A[H][W]` / `A* p` 形参按 C 行主序摊平成一维：`a[r][c]` → `a[r*W + c]`（字面量下标折成一个数），`(*p)[r][c]` 同样；三维及以上、非字面量维度、单下标仍诊断；`parseC` 默认不摊平（`flattenMultiDim` 只在入口开） | `reverse/c/types.ts`（`VarInfo.dims` / `CParam.arrayDims` / `ParseOptions.flattenMultiDim`）+ `reverse/c/parser-decl.ts`（`canFlattenDims`）+ `reverse/c/parser.ts`（`parsePostfix` / `flatIndex`）+ `reverse/c/ir-expr.ts`（`pointer-deref` / `nested-index` 兜底）+ `reverse/c/workspace.ts` | 新单测 7 例（gcc 16.2.1 同值、三维/非字面量/单下标三组阴性对照、默认口径不动、V1 归一）；`kokke-shiftrows` 1/17 → 81/1、`kokke-mixcolumns` 30/12 → 208/1，其余四份样本不变；真浏览器 81 / 208 块、生成代码可执行 |
| **C3.11 本地包含 + 大数组零初值** | `#include "a.c"` 按附带文件在解析前并成一份翻译单元（尖括号系统头永不并，成环 / 重复 / 层数过深各一条诊断，诊断行号映回原文件）；>64 项的定长数组用 `[0] * N` 合成零初值，≤64 项仍是字面量，全局大表仍不落块 | `reverse/c/includes.ts`（新增）+ `reverse/c/workspace.ts`（`CWorkspaceOptions` / `origin` 映像）+ `ast/ir-shared.ts`/`ast/expr-blocks.ts`（纯增量 `listRepeat` → `lists_repeat`）+ `reverse/c/ir.ts`/`ir-decl.ts`/`ir-ctx.ts`（拆分）+ `reverse/code-to-workspace.ts` + `CodeToWorkspaceDialog.vue` 与中英 locale | 新单测 8 例（gcc 同值、尖括号阴性、成环 / 重复 / 路径、大数组三档、V1 偏差不增加）；`yi` 173 → 177 块、合并 jia 后 398 块 / 6 条诊断；真浏览器 398 块、生成 6,876 字符、`python3` 跑出 `69c4e0d8…` |
| **C3.12 单入口带附带文件** | 单入口（「从文件开始」）在判定为代码且正文有 `#include "x.c"` 时多一行「附带 .c 文件」（多选、每份 ≤2 MB、一次 ≤8 个），选过的随路由载荷带进 B 面板、解析时原样作为 `cIncludes`；换主文件清空清单，用户仍可在 B 面改选 | `reverse/c/includes.ts`（导出 `hasLocalInclude`）+ `services/ai-helper/picked-files.ts`（新增）+ `IntakePanel.vue` + `editor/useIntakeRoute.ts`/`EditorSidePanels.vue` + `CodeToWorkspaceDialog.vue` 与中英 locale | 新单测 10 例；真浏览器从单入口一次选完 → B 面零重复选择 → 398 块 / 6 条诊断 → 生成代码跑出 `69c4e0d8…`；全量 145 文件 / 1580 例 |
| **C3.13 包含行判据与重复语义** | 包含行允许同一行内闭合的行尾注释（`//`、`/* */`）；面板露出与合并层共用 `parseLocalIncludeLine`；重复包含只并一次并逐处提示「C 里会重复展开，通常报重复定义」；跨行块注释与 `#include HDR` 仍不并 | `reverse/c/includes.ts`（`INCLUDE_LINE_RE` + `parseLocalIncludeLine` + 文案）+ 两个单测文件 | gcc 16.2.1：行尾注释形态编译运行同值 `69c4e0d8…`、重复包含 `error: 'SBOX'重定义`；服务层 `yi-trailing-comment` 398/6、`yi-duplicate-include` 398/7；真浏览器 398 块 / 7 条诊断 / 生成 6,876 字符同值 |
| **C3.14 三元表达式** | `cond ? a : b` → `logic_ternary`（IF/THEN/ELSE，只求值选中一支）；链式三元落嵌套 IF；分支不可翻时整条丢弃并留诊断；窄目标的右值是三元时按无符号宽补掩码、按 `maskedLines` 认领漂移；`parseC` 默认不动（`ternaryExpr` 只在入口开） | `reverse/c/types.ts`/`parser-base.ts`/`parser.ts`（节点）+ `reverse/c/counts.ts`（三支计数）+ `reverse/c/ir-expr.ts`（`ifexp`）+ `reverse/c/syntax.ts`/`parser-decl.ts`（`ternary` site）+ `reverse/c/workspace.ts`（开启与认领）+ `p3/lib/c-parse.mjs`（文案同步） | 新单测 6 例（gcc 16.2.1 同值 `34 12 \| 44 188 \| 1 2 3`、赋值/返回/while 三种位置、默认口径与子集外节点、分支不可翻、下标位置、V1 归一）；自撰样本 42 块 / 4 个 ternary / 1 条诊断；真浏览器 42 块 / 生成 2,071 字符同值；C 线 19 文件 / 136 例 |
| **C3.15 位取反** | `~x` → `bit_not32`（32 位按位取反）；按 32 位无符号位型承接，逐处记一条 `semantic-drift`（只在把结果当有符号数用时不同）；`uint8_t` 声明 / 赋值 / 返回口的右值是 `~x` 时接 C3.8 的掩码路径；`parseC` 与 `.mjs` 原型不动（解析层本来就是 `un('~')`） | `reverse/c/ir-expr.ts`（`bitnot`）+ `reverse/ast/ir-shared.ts`/`expr-blocks.ts`/`ir-comprehension.ts`（纯增量节点与遍历）+ `reverse/c/parser-decl.ts`（隐式窄化多认一类右值） | 新单测 7 例（gcc 16.2.1 同值、窄返回口掩码、一元优先级两种结构、有符号上下文差异、指针操作数阴性对照、默认口径不动、V1 归一）；自撰样本 40 块 / 8 个 `bit_not32` / 9 条诊断；真浏览器 40 块 / 生成 2,568 字符同值；C 线 20 文件 / 143 例 |
| **C3.16 多维数组摊平** | 把 C3.10 的两维判据放宽到任意维：`T a[H][W][D]` / `typedef` 别名 / `A* p` 形参都按行主序摊平，`a[i][j][k]` → `a[i*W*D + j*D + k]`（常量下标折成数，stride 为 1 省乘法）；非字面量维度、总长度超过 32 位整数、少一个下标仍诊断；默认口径不动（`flattenMultiDim` 只在入口开） | `reverse/c/syntax.ts`（`flatArrayLength`）+ `parser-spec.ts`（判据放宽 + 32 位上界）+ `parser-decl.ts`（四处声明路径统一）+ `parser.ts`（`flatBufferOf` / `flatIndex` / stride 折叠） + `ir-expr.ts` 文案 + `types.ts`/`workspace.ts` 注释 | 新单测 6 例（gcc 16.2.1 同值 `16 38 3 3 3`、typedef 与 `A* p`、四维含长度 1 的维度、非字面量 / 超界 / 少下标 / 多下标四组阴性对照、默认口径、V1 归一）；三维样本 26 → 102 块、15 → 2 条诊断；真浏览器 102 块 / 生成 2,076 字符同值；C 线 21 文件 / 149 例 |
| **C3.17 嵌套花括号初始值** | 花括号与声明维度逐层对齐的初始值按 C 行主序摊平（缺省补 0、多余丢弃、末层冗余 `{x}` 剥掉）；16×16 嵌套标准表摊平后仍落 `sbox`；混合省略 / 花括号过深 / 一维套花括号各一条诊断且初值不落块；`parseC` 默认不摊平 | `reverse/c/init-list.ts`（新增）+ `reverse/c/types.ts`（`InitGroup` / `initUnsupported`）+ `reverse/c/parser-decl.ts`（递归解析 + 摊平）+ `reverse/c/ir-decl.ts`/`ir.ts`（跳过不承接的初值） | 新单测 5 例（gcc 16.2.1 同值 `99 22 8 80 38 42 138`、16×16 S 盒、混合省略 / 过深 / 默认口径 / 一维套花括号四组阴性、V1 归一）；单函数样本 1 → 18 块；真浏览器 116 块 / 生成 3,745 字符同值；C 线 22 文件 / 154 例 |
| **C3.18 指针局部变量** | `T *p = 数组名;`（一级指针 + 初值是已知的一维列表/指针变量）按别名承接：`p = 数组名` 是同一个列表，`p[i]` 读写回原缓冲区；目标必须一维、别名类声明（`state_t *p`）不承接；没有初值 / 取址 / 指针运算 / 多级指针 / 二维目标仍诊断 | `reverse/c/parser-decl.ts`（指针判据 + 声明符层传星号）+ `reverse/c/parser-stmt.ts`（局部与 for 初始化）+ `reverse/c/types.ts`（`CDecl.pointerAlias`）+ `reverse/c/parser-init.ts`（新增，拆初值层守住 500 行） | 新单测 3 例（gcc 16.2.1 同值 `9 5 44 17`、六种阴性形态、V1 归一）；旧口径 5 条 pointer 诊断 → 1 条（形参）；服务层 76 块 / 5 函数；C 线 23 文件 / 157 例 |
| **C3.19 大表落 data_int_list** | >64 项、元素全是整数字面量的表落既有 `data_int_list`（数据不进画布、生成扁平列表）；元素按原文 `BigInt` 取精确十进制，`uint8_t`/`uint16_t` 取模、有符号窄类型超范围记漂移；全局无初值数组按 C 零初始化落 `[0] * N`（不记漂移）；不改 `MAX_LIST_ITEMS`、不复用 `sbox` | `reverse/c/init-values.ts`（新增）+ `reverse/ast/ir-shared.ts`（纯增量 `intList`）+ `reverse/ast/expr-blocks.ts` + `reverse/c/ir-decl.ts`/`ir.ts` + `reverse/c/ir-expr.ts`/`expr-blocks.ts`（>2^53 落 `data_value`） | 新单测 5 例（gcc 16.2.1 同值 `217 49 199 18446744073709551615`、16×16 嵌套、64/65 边界与非字面量、全局零初始化、V1 归一）；两条旧断言按新口径改写；C 线 24 文件 / 162 例 |
| **C3.20 64 位整数块族** | 位宽与有无符号进连接检查：`U64` / `I64` 独立类型标签，32↔64 只走显式转换块；无符号按 `[0,2^64)`、有符号按二补数回读，移位计数按 64 取模、有符号除法向零截断；字面量按十进制或 `0x` 原文精确进出 | `src/blocks/int64/`（新增）+ `src/generators/python/int64/`、`src/generators/javascript/int64/`（新增）+ `src/constants/block-types.ts`（`TYPE_U64` / `TYPE_I64`）+ `src/blocks/index.ts`、`src/utils/toolbox-config.ts` 与两处生成器入口 + 中英 locale | 新单测 9 例（gcc 16.2.1 对同一组表达式逐值相同；含「Number 接不进 64 位槽位」的连接检查阴性对照）；块 225 → 239、合并去重 251 → 265，契约与 `field-templates.json` 重生成；门禁读数见 RESULTS §101 |
| **C3.21 C 路承接 64 位** | 按声明类型判 64 位：`uint64_t` / `int64_t` 的局部、形参、返回口与调用实参落 64 位块；宽度不匹配处插显式转换块（零扩展 / 符号扩展 / 取低 32 位 / 位型重解释），字面量按原文精确换算；`long` / `size_t` / `unsigned long long` 不自动套用；64 位循环变量的循环边界按 32 位承接并逐循环提示 | `reverse/c/wide.ts`（新增：声明类型判据 + 表达式宽度推导）+ `reverse/c/ir-expr.ts`（宽度分派与转换）+ `reverse/c/ir-stmt.ts`（新增：从 `ir.ts` 拆出赋值层）+ `reverse/c/ir-decl.ts`/`ir.ts`/`ir-ctx.ts`/`workspace.ts` + `reverse/ast/ir-shared.ts`（纯增量 5 个节点）/`expr-blocks.ts` + `reverse/c/parity.ts`（64 位运算计入 V1） | 新单测 9 例（gcc 16.2.1 与生成代码逐项同值 28 个读数、四种转换、64 位元素数组读写、布尔语境不先截 32 位、同名不同作用域、`long`/`size_t` 阴性对照、`(uint64_t)` 漂移认领、V1 parity 全 ok）；C 线单测（`ai-helper-reverse-c-*`）20 文件 / 142 例；门禁读数见 RESULTS §102 |
| **C3.22 64 位字节加载/存储** | `u64_load` / `u64_store` 两块：`ORDER` 选 BE/LE，`BYTES` 是 `IntList`、`OFFSET` 是 `Number`、`VALUE` 是 `U64`；store 原位写回 8 个字节、越界不建模；不新开工具箱类目 | `src/blocks/int64/blocks.ts` + `src/generators/{python,javascript}/int64/blocks.ts` + 中英 locale + `docs/blocks/int64.md`/`.en.md`、`INDEX` 两页、`README.md`、`CONFORMANCE-INVENTORY.md` | 新单测 13 例（BE/LE 各一、offset 非零、0 与 `2^64−1`、`u64_from_u32` 回读、`i64_from_u64` 得 −1、JSON 往返、三组连接检查阴性）；块 239 → 241、合并去重 265 → 267；真浏览器导入工作区 42 块 / 生成 3,118 字符 / 与 gcc 参考 `diff` 为空；门禁读数见 RESULTS §103 |
| **C3.23 按声明的 LP64 承接 `long` / `size_t`** | 目标 ABI 显式声明为 LP64；`long` / `unsigned long` / `long long` / `unsigned long long` / `size_t` / `ssize_t` / `ptrdiff_t` / `intptr_t` / `uintptr_t` 纳入 64 位判据（`typedef` 与多词写法同判）；靠 ABI 假设的类型逐翻译单元一条说明，`uint64_t`/`long long` 不触发；算术转换按 C 的常用算术转换 | `reverse/c/wide.ts`（`C_TARGET_ABI` + 类型表 + `LP64_DEPENDENT` + `wideTypeOf`）、`reverse/c/ir-ctx.ts`（`abiAssumed`）、`reverse/c/ir.ts`/`ir-decl.ts`/`ir-expr.ts`（判据接线）、`docs/guides/AI-HELPER.md`/`.en.md` | 新单测 8 例（判据直测、`typedef`/多词、算术转换符号性、ABI 说明去重、gcc 差分 16 读数、32 位与 `sizeof` 阴性、V1 parity）；C 线 21 文件 / 150 例；真浏览器 86 块 / 14 函数 / 5 条诊断（含第 7 行 LP64 说明）/ 生成代码与 gcc 同值；门禁读数见 RESULTS §105 |
| **C3.24 多词类型转换** | 转换判据从「单个 token 的类型名」改成「类型名序列」，隐式窄化口同步改查归一后的类型名：多词写法（`unsigned long` / `long long` / `unsigned long int`）、限定符（`const`）与 `typedef` 标量别名（`uword`）都按声明同一套判据处理；整数类型名按 C 标准词序归一（`short unsigned int` → `unsigned short`，非法组合不猜），`ssize_t` / `ptrdiff_t` / `intptr_t` 可直接写；`(unsigned char)` / `(unsigned short)` 与 `(uint8_t)` / `(uint16_t)` 落同一张掩码表；有符号窄化与 `_Bool` 归一仍不建模（保留漂移）；`(void)` / `(float)` / `(double)` 与数组别名仍在子集外 | `reverse/c/parser.ts`（`matchCastType`）、`reverse/c/syntax.ts`（删 `CAST_TYPES`、加 `NON_INTEGRAL_TYPE_WORDS`、补三个类型名、扩 `NARROW_CAST_MASKS`）、`reverse/c/wide.ts`（`canonicalIntType` 词序归一）、`reverse/c/ir-expr.ts`（掩码按归一类型名查）、`docs/guides/AI-HELPER.md`/`.en.md` | 新单测 18 例（丢函数体修复、gcc 差分 10 读数、两种窄化掩码、`typedef`/多词/限定符等价、词序归一三组含非法组合阴性、`ssize_t` 族直接写、隐式窄化按归一类型落掩码、`short int`/`signed short` 有提示无掩码、单 token 路径逐字节不变、浮点与数组别名阴性、有符号窄化与 `bool` 差异值、32 位回绕反证、V1 parity、JSON 往返）；C 线 22 文件 / 168 例；真浏览器 42 块 / 7 函数 / 2 条诊断，生成代码 7 读数与 gcc 相同；门禁读数见 RESULTS §106 |
| **C3.25 有符号窄化落块** | 有符号窄化（`(int8_t)` / `(short)` / `(char)` 与隐式窄化口）落成 `((x & 掩码) ^ 符号位) − 符号位`：8 位 255 / 128、16 位 65535 / 32768，三个运算都是既有 32 位块；64 位源先按既有口径截到 32 位；`_Bool` 归一与 32 位类型仍不落块 | `reverse/c/syntax.ts`（`SIGNED_NARROW_CASTS` + `signedNarrowOf`）、`reverse/c/ir-expr.ts`（`signedNarrowCast`）、`reverse/c/ir-ctx.ts`/`ir.ts`（`signCasts` 计入 `synthBinops`）、`reverse/c/parser-decl.ts`/`parser.ts`（隐式口合成）、`reverse/c/workspace.ts`（认领集合扩到有符号）、`docs/guides/AI-HELPER.md`/`.en.md`；另修 `src/utils/migration/json-sbox.ts`（旧字段名迁移误改函数名） | 新单测 7 例 + 迁移回归 2 例（gcc 八读数、落块形状、漂移认领、`(int)`/`(_Bool)` 阴性、`(uint8_t)` 逐字节不变、V1 合成计数、JSON 往返）；C 线 23 文件 / 175 例；真浏览器 71 块 / 8 函数 / 2 条诊断，生成代码 8 读数与 gcc 相同；门禁读数见 RESULTS §107 |
| **C3.26 `_Bool` / `bool` 归一** | 布尔类型归一落成「与 0 比较 → 1/0」的条件块：显式转换、声明初始化、赋值、复合赋值、自增自减、`_Bool` 返回口、`_Bool` 形参（函数入口转换，生成代码被 C 之外的调用方直接调用也是 0/1）与 `_Bool` 数组元素（含字面量初值）走同一条规则；64 位源按 64 位比较（不先截 32 位）；`(int)` / 有符号窄化 / 无符号掩码的语义不变 | `reverse/c/ir-value.ts`（新增：`asNumber` / `boolFromIr` / `wideBoolTest` / `wideOpOf` 等纯 IR 工具）、`reverse/c/ir-expr.ts`（`boolCastIr` + cast 分支）、`reverse/c/ir-ctx.ts`/`ir.ts`（`returnBool` / `boolCastLines` / 形参入口）、`reverse/c/ir-decl.ts`/`ir-stmt.ts`/`init-values.ts`（各转换点）、`reverse/c/workspace.ts`（按证据认领）、`reverse/c/wide.ts`（`isBoolType`）、`docs/guides/AI-HELPER.md`/`.en.md` | 新单测 11 例（gcc 16.2.1 十八读数、落块形状、64 位源、漂移认领、形参入口、数组字面量与元素写回、`(int)`/有符号/无符号阴性、丢弃语句留漂移、`_Bool` 循环变量、V1 归一、JSON 往返）；C 线 29 文件 / 215 例；真浏览器读数见 RESULTS §108 |
| **C3.27 比较 / 逻辑结果当 int 值用** | C 里比较与逻辑运算的结果是 int 的 0/1，块模型的比较块输出 Boolean：值语境（返回口、声明初始化、赋值、数组元素、实参、算术 / 位运算 / 比较 / 下标 / 取负 / 取反的操作数、三元两支）统一收成 `1 / 0` 条件块；条件语境（`if` / `while` / `&&` / `\|\|` / `!` / 三元测试 / `_Bool` 归一）直连布尔口不多包一层；`(a < 3) + 2` 由「整份工作区载不进」变成 3 | `reverse/c/ir-expr.ts`（`cexprToIr` 增 `valueCtx` 判据与四处条件调用）、`reverse/c/ir-value.ts`（`signedNarrowCast` 迁入，守 500 行）、`docs/guides/AI-HELPER.md`/`.en.md` | 新单测 9 例（gcc 三十一读数、条件形状、载入回归、`_Bool` 不重复包、V1 归一、JSON 往返）；C 线 30 文件 / 224 例；真浏览器 160 块 / 2 条诊断 / 生成代码三十一读数与 gcc 相同，见 RESULTS §109 |
| **C3.28 手写 64 位加载 / 存储循环** | `for (int i = 0; i < 8; i++)` 形态的 8 字节加载 / 存储整段认成 `u64_load` / `u64_store`：BE 加载 `v = (v << 8) \| p[i]`、LE 加载 `v \|= (uint64_t)p[i] << (8 * i)`、BE / LE 存储 `p[i] = (uint8_t)(v >> …)`，支持 `p[off + i]` / `p[i + off]`；循环次数不是 8、累积变量没归零、元素不是 8 位、偏移读不出 32 位、体里多一条语句都不认；被吃掉的 cast 漂移登记认领 | `reverse/c/u64-access.ts`（新增识别器）、`ast/ir-shared.ts`（`int64load` / `int64store`）、`ast/expr-blocks.ts`、`ast/blocks.ts`、`reverse/c/ir.ts`（语句序列接线）、`docs/guides/AI-HELPER.md`/`.en.md` | 新单测 6 例（gcc 六行读数、形状、八条阴性、面板无假漂移、V1 归一、JSON 往返）；C 线 31 文件 / 230 例；真浏览器 54 块 / 3 条诊断 / 生成代码六行读数与 gcc 相同，见 RESULTS §110 |
| **C3.29 摊平的 8 条赋值形式** | 把循环写开的 8 条连续赋值整段认成 `u64_load` / `u64_store`：第 k 条必须正好搬 `p[k]`，位序由八条的位移一起判定（BE 递减 `56 - 8k`、LE 递增 `8k`，位移量做整数常量折叠），加载仍要求紧邻的 `uint64_t v = 0;`、存储的值必须是 `uint64_t`；只写七条、下标乱序、中间夹语句、元素不是 8 位、位移对不上都不认；被吃掉的 cast 漂移登记认领 | `reverse/c/u64-shared.ts`（新增：共用判据与常量折叠）、`reverse/c/u64-expanded.ts`（新增：摊平识别）、`reverse/c/u64-access.ts`（入口先试循环再试摊平、`absorbDropped` 记账）、`docs/guides/AI-HELPER.md`/`.en.md` | 新单测 6 例（gcc 四行读数、形状、八条阴性、面板无假漂移、V1 归一、JSON 往返）；C 线 32 文件 / 236 例；真浏览器 88 块 / 15 条诊断 / 生成代码四行读数与 gcc 相同，见 RESULTS §111 |
| **C3.30 32 位字节序加载 / 存储块族与识别** | 新增 `u32_load` / `u32_store` 两块（`ORDER` 选 BE/LE，`BYTES` 是 `IntList`、`OFFSET` 与 `VALUE` 是 `Number`，值域 `[0, 2^32)`）；C 路把 4 次循环与 4 条摊平赋值（含 `p[off + k]`）整段认成这两块，宽度按声明类型判（`uint32_t` / `unsigned int` 4 字节、`uint64_t` 族 8 字节），`int32_t` 等有符号类型不认；生成代码走 `crypto_load_u32_be` 一类 helper；32 位无符号标量形参注解改 `int` | `src/blocks/int32/`（新增）、`src/generators/{python,javascript}/int32/`（新增）、`src/blocks/index.ts`、`src/utils/toolbox-config.ts`、两处生成器入口、中英 locale、`reverse/c/{byte-shared,byte-expanded,byte-access}.ts`（由 u64-* 泛化而来）、`reverse/c/ir.ts`、`reverse/ast/{ir-shared,expr-blocks,blocks}.ts`、`docs/blocks/int32.md`/`.en.md`、`INDEX` 两页、`README.md`、`CONFORMANCE-INVENTORY.md`、`docs/guides/AI-HELPER.md`/`.en.md` | 新单测 11 + 7 例（双语言实跑、gcc 四行、形状、七条阴性、连接检查、V1 归一、JSON 往返）；块 241 → 243、合并去重 267 → 269，契约与三个索引重生成；真浏览器 88 块 / 13 条诊断 / 生成代码四行读数与 gcc 相同，见 RESULTS §112 |
| **C3.31 摊平写法带偏移** | `p[off + k]` 与 `p[k]` 同判：第 k 条的下标可在任一侧折算出 k，各条必须用同一个 `off`（忽略行号的结构比较），`off` 要读得出 32 位；每条换偏移、`size_t off` 不认 | `reverse/c/byte-shared.ts`（`indexSpec` / `shapeKey`）、`reverse/c/byte-expanded.ts`（偏移传递与一致性）、`reverse/c/byte-access.ts`（offset 槽）、`docs/guides/AI-HELPER.md`/`.en.md` | 64 位与 32 位各一条偏移正例、两条阴性；见 RESULTS §112 |
| **C3.32 标量形参注解统一为 `int`** | C 路非指针、非数组的形参注解一律落 `int`（`int` / `uint8_t` / `uint64_t` / `_Bool`……；C3.21 宽类型、C3.30 `uint32_t`、C3.26 `_Bool` 三条特例合并成一条）；指针 / 定长数组 / 摊平多维仍落 `int_list`，形状读不出来的数组（`a[]` / `b[n][2]`）仍回落 `bytes`（按解析诊断行号识别）；Python AST 路仍走默认 `bytes` | `reverse/c/ir.ts`（`functionToIr` 合并判据、删 `isU32Name` import、`cToIr` 接 `unsizedParamLines`）、`reverse/c/ir-ctx.ts`（新增 `unsizedParamLines`）、`docs/guides/AI-HELPER.md`/`.en.md`、5 个既有 C 测试的期望 | 新单测 6 例（七种标量声明、指针 / 定长数组 / 摊平多维 / 读不出形状的数组、生成签名、调用点标签、`python3` 四读数、Python AST 路不外溢）；C 线 34 文件 / 251 例；全量 166 文件 / 1,746 例；真浏览器 74 块 / 4 条诊断 / 画布标签 `x: int` / 生成代码六条签名命中，见 RESULTS §113 |
| **C3.33 16 位字节序加载 / 存储块族与识别** | 新增 `u16_load` / `u16_store` 两块（`ORDER` 选 BE/LE，`BYTES` 是 `IntList`、`OFFSET` 与 `VALUE` 是 `Number`，值域 `[0, 2^16)`）；C 路把 2 次循环与 2 条摊平赋值（含 `p[off + k]`）整段认成这两块，宽度按声明类型判（`uint16_t` / `unsigned short` 2 字节、`uint32_t` 4 字节、`uint64_t` 族 8 字节），`int16_t` / `short` 等有符号类型不认；16 位累积赋值上由 C3.8 合成的窄化 `cast` 先剥掉、吸收后按 `maskedLines` 认领 | `src/blocks/int16/`（新增）、`src/generators/{python,javascript}/int16/`（新增）、`src/blocks/index.ts`、`src/utils/toolbox-config.ts`、两处生成器入口、中英 locale、`reverse/c/{byte-shared,byte-expanded,byte-access}.ts`（宽度族扩到 2）、`reverse/ast/{ir-shared,expr-blocks,blocks}.ts`、`docs/blocks/int16.md`/`.en.md`、`INDEX` 两页、`README.md`、`CONFORMANCE-INVENTORY.md`、`docs/guides/AI-HELPER.md`/`.en.md` | 新单测 11 + 7 例（双语言实跑、gcc 四行、形状、七条阴性、连接检查、V1 归一、JSON 往返）；块 243 → 245、合并去重 269 → 271，契约与三个索引重生成；真浏览器 64 块 / 8 个 U16 块 / 4 条诊断 / 生成代码四行读数与 gcc 相同，见 RESULTS §114 |
| **C3.34 `typedef` 别名在局部声明位置** | 语句层与 `for` 头部的「声明起始」判据补上已登记的 `typedef` 别名：`u8 x = 1;` / `state_t buf;` / `for (u8 i = 0; …)` 与全局、形参同判；`parseDeclSpec` 与声明符层不动，别名与关键字写法生成同一批块 | `reverse/c/parser-stmt.ts`（新增 `startsDeclaration`，语句层与 `for` 头部两处调用点）、`docs/guides/AI-HELPER.md`/`.en.md` | 新单测 6 例（六个正例对 gcc 16.2.1 逐值、别名与关键字同判、二维摊平形状、局部未初始化数组 drift 仍记账、两条阴性）；C 子集 31 文件 / 235 例；变异去掉别名分支 4/6 红、还原后 sha256 不变；真浏览器 17/17 PASS（正例 44 块 / 0 条未识别，负例 1 条）；见 RESULTS §116 |
| **C3.35 条件位置的真值转换与无条件的 `for (;;)`** | 条件按 C 的「非零为真」承接：字面量条件折成 `logic_boolean`（`while (1)` → `while True:`），`Number` 输出的表达式（`math_number` / `bit_operation` 等）落 `≠ 0` 的 `logic_compare`，变量 / 下标 / 调用原样承接（这些块没有输出检查）；`for (;;)` 退回 while 时补布尔真值，循环体不再丢。修前 `while (1)` / `if (x & 1)` 载入工作区被连接检查拒绝（面板报「载入失败」）却零诊断 | `reverse/c/ir-expr.ts`（`boolIr` 重写、`NUMBER_VALUE_KINDS`、引 `isBooleanIr`）、`reverse/c/ir.ts`（`forToIr` 无条件） 、`docs/guides/AI-HELPER.md`/`.en.md` | 新单测 6 例（十个正例对 gcc 16.2.1 逐值 `5 5 7 2 6 7 5 6 2 3`、字面量折布尔块、`≠ 0` 包装含 JS 括号、变量条件不重复包裹、`for (;;)` 循环体保留、规范 for 回归）；C 子集 32 文件 / 241 例、全量 170 文件 / 1,778 例；变异两处（关掉包装 3/6 红、去掉 `for (;;)` 兜底 2/6 红）；真浏览器 16/16 PASS（42 块 / 1 条既有形态提示），见 RESULTS §117 |

| **C3.36 三元条件位置的真值转换** | 三元表达式的条件位（`logic_ternary` 的 IF，同样是 `Boolean` 口）改走 `boolIr`：字面量折 `logic_boolean`、`Number` 输出包 `≠ 0`、64 位走 `u64_compare` 族；分支值与链式三元的嵌套不动。修前 `(x & 1) ? …` / `1 ? …` / u64 条件零诊断却在载入画布时被连接检查拒绝 | `reverse/c/ir-expr.ts`（`wideTernaryToIr` 与 `plainExprToIr` 两处条件）、`docs/guides/AI-HELPER.md`/`.en.md` | 新单测 7 例（八形态对 gcc 16.2.1 逐值 `5 7 8 10 11 2 13 15`、字面量折布尔、`≠ 0` 包装含 JS 括号、变量条件不重复包裹、64 位不截到 32 位、阴性未定义调用、V1 归一）；C 子集 32 文件 / 248 例、全量 170 文件 / 1,785 例；变异还原 4/7 红且 sha256 不变；真浏览器 15/15 PASS（23 块 / 0 诊断），见 RESULTS §118 |
| **C3.37 条件编译的整数常量表达式与不整份放弃** | `#if` / `#elif` 按 C 的整数常量表达式求值：`defined`、整数 / 八进制 / 十六进制 / 字符常量、对象式宏名（宏体递归展开）、`?:` 与全部算术 / 位移 / 关系 / 相等 / 位 / 逻辑运算；求不出来的条件记一条 `unsupported`、该分支按假处理，后面的代码照常解析；孤立的 `#endif` / `#else` 与未闭合的 `#if` 同样只记诊断。修前 Kyber ref 的 `poly.c` / `polyvec.c` / `indcpa.c` 卡在 `#if (A != B/8)` 上整份失败（`error` + 零块），与「个别构造不再让整份解析失败」的文档承诺相反 | `reverse/c/preprocess.ts`（求值器重写、`PreprocessResult.diagnostics` 新增）、`reverse/c/index.ts`（诊断接入）、`docs/guides/AI-HELPER.md`/`.en.md` | 新单测 9 例（五组条件对 gcc 16.2.1 逐值 `1 3 5 7 9`、宏体递归、除零 / 位移越界 / 函数式宏降级、孤立指令与未闭合 `#if` 恢复、`elif` 链、V1 条件记录形状）；Kyber ref 8 个翻译单元修前 3 个整份失败 → 修后全部可解析（`indcpa.c` 5 块 / 4 函数 / 181 诊断）；C 子集 34 文件 / 259 例、全量 173 文件 / 1,801 例；变异两处（去掉 `* / %` 3/9 红、未知条件不记诊断 4/9 红）；见 RESULTS §120 |
| **C3.38 单字段数组结构体按其数组摊平** | `typedef struct { T field[N]; } name;` 这种单字段数组结构体按字段数组承接：`poly v;` 是长度 N 的列表，`v.field[i]` / `p->field[i]` 摊平成 `v[i]` / `p[i]`，整个字段当实参（`ntt(p->field)`）传的是同一个列表；字段长度可以是整数字面量或能求值的对象式宏。多字段 / 联合体 / 嵌套结构体字段（`poly vec[K]`）/ 结构体数组（`poly a[2]`）仍逐条诊断且不产出错误形状；按值传递结构体形参记语义漂移（C 传副本、块模型传同一列表）。修前 Kyber `poly.c` 1 块 / 0 函数 / 69 诊断、`polyvec.c` 0 块 | `reverse/c/parser-spec.ts`（结构体 typedef 解析与判据）、`parser-decl.ts` / `parser-param.ts`（声明符与形参的 `structName`、结构体数组拒绝；形参层拆出以守 500 行上限）、`parser.ts`（成员访问摊平与指针算术边界）、`parser-stmt.ts`、`parser-base.ts`（`arrayLengthOf` / `isTypeName`）、`preprocess.ts`（`evalIntegerExpression`）、`types.ts` / `index.ts` / `workspace.ts`、`docs/guides/AI-HELPER.md` / `.en.md` | 新单测 8 例（九份函数对 gcc 16.2.1 逐值 `4 100 -5536 13 4 100 7`、成员读写落列表下标、宏长度、四类阴性、成员形态边界、按值传递漂移、Kyber 式 256 项形态、默认口径）；Kyber `poly.c` 1 / 0 / 69 → 512 / 15 / 67、`polyvec.c` 0 / 0 / 46 → 0 / 0 / 31；C 子集 35 文件 / 267 例、全量 174 文件 / 1,809 例；变异三处（成员指针算术 1/8 红、多字段 1/8 红、不记录 `structName` 7/8 红）；真浏览器 120 块 / 9 函数 / 2 诊断、生成代码与 gcc 同值；见 RESULTS §121 |
| **C3.39 数组长度按整数常量表达式求值** | 全局 / 局部 / 形参 / `typedef` 别名的数组长度可以写成整数常量表达式：整数字面量、对象式宏与它们的算术 / 位移 / 位运算组合都折成一个具体长度（`uint8_t buf[ETA*N/4]` → 6、`r[2*N]` → 16），与 `#if` 同一套求值器；标识符必须是**已定义的对象式宏**（不沿用 `#if` 的「未定义按 0」，否则 `a[n]` 会静默造出零长度数组）；实参是变量、`sizeof`、函数式宏或宏体求不出来（除零 / 位移越界）时照旧一条 `nonliteral-array-size` 并回落 `bytes`。修前长度不给具体值时形参回落 `bytes`（Python 里不可写，写回调用方缓冲区的函数一跑就抛异常），而且回落按诊断行号认，同一行的标量形参被一起拖成 `bytes`；Kyber 合并单元里 `bytes` 形参 3 → 0 | `reverse/c/parser-base.ts`（`arrayLengthOf` 三档、`constExprText`、`identsAreMacros`）、`parser-decl.ts` / `parser-param.ts` / `parser-spec.ts`（三处长度改走同一入口）、`types.ts` / `workspace.ts`（`constArrayLengths` 默认关、入口打开）、`docs/guides/AI-HELPER.md` / `.en.md` | 新单测 5 例（四份函数对 gcc 16.2.1 逐值 `215 201 1515 496 13`、形参形状 `r: list[int], x: int`、长度折成 6 / 16、四类阴性、默认口径）；C 子集 36 文件 / 272 例、全量 175 文件 / 1,814 例；变异三处（关掉表达式求值 4/5 红、去掉标识符守卫 1/5 红、形参一处回退 2/5 红）；Kyber `cbd.c` 15 → 10、`poly.c` 62 → 60、合并单元 85 → 80；真浏览器 111 块 / 4 函数 / 3 诊断、生成代码与 gcc 同值；见 RESULTS §122 |
| **C3.40 值位置的对象式表达式宏折成数字** | 对象式宏体是整数常量表达式时（`#define BUFLEN (ETA * N / 4)`、`#define MONT (-1044)`、`#define SHIFT (1 << 4)`），值位置换成**求值后的数字**：`for (i = 0; i < BUFLEN; i++)` 是 `range(0, 6)`、`acc + MONT` 是 `acc + -1044`。换数字不换原文——原文替换要由这一层背优先级与括号。守卫比 `#if` 严格（未定义标识符不按 0 算）：宏体引用变量 / 成环 / 除零 / 函数式宏名当值用四类保留原名，不静默折成 0；同一份守卫顺带关掉 C3.39 长度位置「宏体引用变量时静默零长度」的洞。字面量仍原样换（保留十六进制写法）。修前 `BUFLEN` 不是变量、生成代码 `range(0, BUFLEN)` 一跑就 `TypeError` | `reverse/c/constant-expr.ts`（新文件：求值器从 `preprocess.ts` 拆出，加 `evalIntegerConstantExpression` + 递归守卫 `identsAreConstants`）、`macros.ts`（对象式宏分支求值换数字）、`parser-base.ts`（`arrayLengthOf` 改走严格求值器）、`index.ts`（求值器出口）、`docs/guides/AI-HELPER.md` / `.en.md` | 新单测 5 例（三份函数对 gcc 16.2.1 逐值 `75 -793 15`、宏名 0 残留、四类阴性、长度位置阴性、默认口径）；C3.2 宏单测拆成 2 例；C 子集 37 文件 / 278 例、全量 177 文件 / 1,825 例；变异三处（关掉值位置求值 4/19 红、去掉严格守卫 3/19 红、长度位置回退 3/19 红）；Kyber `ref/` 修前修后逐项相同（`poly.c` 16 / 15 / 88，合并单元 27 / 25 / 108——该实现没有表达式宏体）；真浏览器 50 块 / 3 函数 / 1 诊断、生成代码与 gcc 同值；见 RESULTS §123 |
| **C3.41 窄类型赋值的右值是变量 / 下标 / 调用 / 越界字面量** | C 里赋值到窄类型（`uint8_t` / `int8_t` / `uint16_t` / `int16_t` / `char` / `short`）总会发生一次转换：右值是变量、下标、调用、链式赋值或越界字面量时也按声明宽度补同一套掩码（`uint8_t a = 300` 是 44、`int8_t s = 200` 是 −56，与 gcc 逐值相同；有符号沿用 C3.25 的取低位 + 符号扩展）；右值的值域装得进目标（同类型 / 收宽 / `bool`、范围内字面量、本翻译单元里已知返回窄类型的调用）时不生成恒等掩码；32 位目标没有宽度转换，不动。新分支只在 `maskNarrowing` 打开时合成 cast、不记新漂移，C1 parity 与 P3 落盘基线逐字不动 | `reverse/c/syntax.ts`（`narrowRangeOf`）、`parser-base.ts`（`inferType` 上移 + `functionReturnTypes` + `call` 分支）、`parser-decl.ts`（`checkNarrowing` 两支 + `rhsNeedsConversion` + 原型/函数登记返回类型）、`parser.ts`（删私有 `inferType`）、`docs/guides/AI-HELPER.md` / `.en.md` | 新单测 4 例（六处窄化赋值对 gcc 16.2.1 逐值 `44 -25536 -56 4464 44 44`、修前 `300 40000 200 70000 300 300`、四类阴性、默认口径）；C3.7 / C3.9 / C3.11 与 intake 断言按新口径更新；C 子集 38 文件 / 282 例、全量 178 文件 / 1,829 例；变异三处（去掉新右值转换 5 红、去掉值域判据 16 红、不登记返回类型 4 红）；Kyber `poly.c` 520 → 524、`verify.c` 66 → 70、合并单元 976 → 980 / 1193 → 1197，诊断数不变；真浏览器 60 块 / 7 函数 / 1 诊断、生成代码与 gcc 同值；见 RESULTS §124 |
| **C3.42 实参到窄形参的转换补在实参上** | C 里实参进入函数前按**形参的声明类型**转换一次，修前块模型把实参原样传进去（`take8(300)` 在 gcc 里进函数时已是 44，生成代码仍是 300；`take16(70000)` 是 4464；`int8_t` 形参的 200 是 −56）。掩码包在调用块实参外面，复用 C3.41 的合成 `cast` 与 `rhsNeedsConversion`：同类型 / 收宽 / 范围内字面量 / 已知返回窄类型的调用不补恒等掩码，指针 / 数组 / 结构体形参跳过（承接同一个列表），形参签名读不到时不猜；有符号沿用 gcc 的取低位 + 符号扩展。只在 `maskNarrowing` 打开时合成、不记新漂移，默认口径逐字不动 | `reverse/c/parser-base.ts`（`functionParams` 形参表）、`parser-decl.ts`（`parseFunctionRest` 解析完形参即登记 + `rhsNeedsConversion` 改 protected）、`parser.ts`（`convertArguments` 与调用点接入）、`docs/guides/AI-HELPER.md` / `.en.md` | 新单测 4 例（九处调用对 gcc 16.2.1 逐值 `44 44 7 4464 -56 200 200 -1 5`、修前 `300 300 7 70000 200 200 200 -1 5`、五类阴性 + 签名读不到、默认口径）；C3.9 / C3.8 / C3.11 / intake 断言按新口径更新（jia 202 → 210 块、掩码 7 → 11、合并 398 → 406）；C 子集 40 文件 / 296 例、全量 179 文件 / 1,833 例；变异三处（去掉调用点 8 红、去掉值域判据 8 红、默认口径也合成 2 红）；Kyber 单文件读数不变、合并单元 980 → 986 / 1197 → 1203；真浏览器 55 块 / 14 函数 / 1 诊断、生成代码与 gcc 同值；见 RESULTS §125 |
| **C3.43 结构体数组 / 嵌套结构体 / 多字段结构体 + 取址与成员链** | C3.38 只承接单字段数组结构体；本片补三种布局：多字段按字段顺序摊平（`st.s[i]` → `st[i]`、`st.pos` → `st[25]`）、字段是结构体数组时按「列表的列表」（`polyvec`、`poly a[K]`、`polyvec a[K]` 三层）、单字段口径不变。取址 `&x` 只对列表型操作数承接（`&p->vec[i]` / `&a[i]` / `&state` 传同一个列表，标量取址仍诊断）；成员链 `p->vec[i].c[j]` → `p[i][j]`，下标节点带元素结构体标记；`typedef keccak_state xof_state;` 这类别名保留结构体身份；嵌套初值外层 `list`、内层 `listRepeat`（不能 `[inner] * K`）。默认口径（`flattenStructs` 关）仍 `aggregate-type` + 整段跳过 | `reverse/c/types.ts`（字段表/嵌套元信息）、`parser-spec.ts`（多字段与嵌套登记、别名身份）、`parser-decl.ts`（结构体数组声明）、`parser-param.ts`（结构体数组形参）、`parser.ts`（`&` 承接、成员链、下标标记）、`ir-expr.ts`（嵌套下标）、`ir-decl.ts`（任意层嵌套初值）、`docs/guides/AI-HELPER.md` / `.en.md` | 新单测 4 例（八份函数对 gcc 16.2.1 逐值 `60 36 52 13 13`、摊平形状、阴性、默认口径）；C3.38 阴性断言改写；C 路 41 文件 / 303 例、全量 180 文件 / 1,840 例；Kyber 同条件 A/B：`polyvec.c` 0/0/25 → 9/9/22、`indcpa.c` 5/4/146（32 处 `&`）→ 12/11/93（0）、`symmetric-shake.c` 2/2/39 → 3/3/21、`poly.c` 60 → 45（2 处标量数组子段取址仍诊断）；真浏览器 114 块 / 8 函数 / 2 诊断、生成代码与 gcc 同值；见 RESULTS §126 |
| **C3.44 `memcpy` 的定长字节拷贝** | `memcpy(目标, 源, 长度)` 在长度是正整数、两侧都是 8 位元素数组（`buf` 或 `buf + 偏移`）时落成「按下标逐个拷贝」的循环（`ctrl_range` + 原生 `lists_getIndex` / `lists_setIndex`，不新增块类型）。只认 8 位元素（元素更宽时 memcpy 拷的是字节、不是元素）；长度必须是字面量（对象式宏在入口层已按整数常量表达式求值）；越出声明长度记 `memcpy-bounds`；`&buf[i]`、成员访问与多级指针不认。合成循环变量逐条取新名（`i_memcpy` / `i_memcpy2`…），「循环里再 memcpy」时内层不覆盖外层变量；区间重叠是 C 的未定义行为，不建模也不提示 | `reverse/c/ir-stmt.ts`（`memcpyStmt` / `memcpyLoopVar` / `MEMCPY_BYTE_TYPES`）、`reverse/c/ir-ctx.ts`（`synthRanges` / `consumedCalls`）、`reverse/c/ir.ts`（透传）、`reverse/c/parity.ts`（for / loops / assignments / indexReads / indexWrites / calls / compares / binaryOps 与 `binop <` 行折算）、`docs/guides/AI-HELPER.md` / `.en.md` | 新单测 5 例（五份函数对 gcc 16.2.1 逐值 `1 5 36 12 13 9 13 100 6`、改写形态、V1 归一、五类阴性、变量撞名）；C 路 42 文件 / 308 例、全量 181 文件 / 1,845 例；Kyber 同条件 A/B：`indcpa.c` 67 → 64、`symmetric-shake.c` 12 → 10（5 条 memcpy 全吸收，生成代码 `py_compile` 全过、0 处残留 `memcpy(`）；真浏览器 116 块 / 5 函数 / 3 诊断、生成代码与 gcc 同值；见 RESULTS §127 |
| **C3.45 `memset` 的定长填充** | `memset(目标, 填充值, 长度)` 在填充值是 0–255 的整数字面量、目标是 8 位元素数组（`buf` 或 `buf + 偏移`）、长度是正整数时落成「按下标逐个写入」的循环（`ctrl_range` + 原生 `lists_setIndex`，不新增块类型）。长度单位是**字节**，元素更宽时不做宽度换算（`memset(uint64_t st[4], 0, 32)` 是 4 个零元素，不是 32 次写），逐条诊断；填充值是变量、`&buf[i]` 形态、越出声明长度、参数个数不是 3 同样逐条诊断。有符号 8 位元素（`int8_t` / `char`）上 `0xFF` 折成 −1（存的是字节，gcc 把 `char` 当有符号）；合成循环变量 `i_memset` / `i_memset2` 逐条取新名。本翻译单元自己定义了同名 `memcpy` / `memset` 时按普通调用走，不再截胡。V1 归一里 `memsetRanges` 与 `synthRanges` 分开计：`indexReads` 上前者只扣一次写、后者扣读 + 写各一次 | `reverse/c/ir-stmt.ts`（`memsetStmt` / `byteBufferIssue` / `synthLoopVar`）、`reverse/c/ir-ctx.ts` 与 `reverse/c/ir.ts`（`memsetRanges`）、`reverse/c/parity.ts`（折算）、`reverse/c/ir-global.ts`（新增，`globalToIr` 拆出以守住 500 行）、`docs/guides/AI-HELPER.md` / `.en.md` | 新单测 6 例（五份函数对 gcc 16.2.1 逐值 `9 515 181 1 8` 与整串读数、改写形态、V1 归一、六类阴性、同名函数不抢、变量撞名）；C 路 42 文件 / 304 例；真浏览器 133 块 / 5 函数 / 3 诊断、生成代码与 gcc 同值；见 RESULTS §128 |
| **C3.46 项目级入口的解析内核（多文件 → 一个项目）** | 一个项目 N 个源文件、两遍扫描：第一遍解析每个文件并收齐函数签名（名字 / 形参声明类型 / 返回类型），第二遍把**其余文件**的签名当外部符号喂进映射，跨文件调用落 procedure 调用块、实参按形参类型转换、64 位判定看返回类型；本文件定义优先，非 static 重名进项目级问题清单（只留第一份）；结果同时给出项目符号表 `symbols`——载入画布前必须交给 `setProjectSymbols`，否则调用块 NAME 下拉会把别的文件的函数静默回落成画布上第一个已定义过程。单文件入口不传外部符号，口径与诊断逐字不动；`.h` 走 `includes` 当上下文，只有 `.c` 产出 block 文件 | `reverse/c/workspace.ts`（`prepareSource` / `renderWorkspace` / `cProjectToWorkspaces` / `CProjectSymbol`）、`reverse/c/ir.ts`（`ExternalCFunction`）、`tests/fixtures/ai-helper-reverse-c/c346/project/` | 新单测 4 例（项目落块 + gcc 同值 375、单文件口径反例、重名问题清单、坏文件不拖垮其余）；Kyber `ref/` 11 个 `.c`：跨文件调用诊断 88 → 8（`sizeof` 4 + libc 4），87 块 / 82 函数；见 RESULTS §129 |
| **C3.47 多文件项目接上入口（解析 → 载入为本机项目）** | 「从文件开始」与面板都能把同一参考实现的多个 `.c` / `.h` 一起选进来；「按项目解析」给出逐文件读数（块 / 函数 / 诊断）与项目级问题，`.h` 只作上下文、每个 `.c` 生成一个 block 文件；「载入为项目」新建一条本机项目并打开（不覆盖当前画布）：一个源文件一个 block 文件、`main` 所在文件为入口（库样式退回第一个）、旧字段 `workspace` 写入口负载、来源标记 `kind=code-to-project`。载入前先 `extractProjectSymbols` 登记项目符号——否则调用块 NAME 下拉在反序列化时把别的文件的函数回落成画布上第一个过程（实测 `add_into` 变 `run`）；载入后补一次积木数刷新（Blockly 的载入不发 change，状态栏此前停在「块 0」）。单入口选过的 `.c` 随附带文件带过来，不必再选一遍 | `reverse/c/project-record.ts`、`ai-helper/useReversedProjectIntake.ts`、`ai-helper/ReversedProjectSummary.vue`、`ai-helper/CodeToWorkspaceDialog.vue`、`editor/useCodeToWorkspaceImport.ts`、`editor/useEditorFileActions.ts`、`App.vue`（净增 0 行）、`locale/ui-messages-{zh,en}.ts` | 新增 4 文件 14 例（落库形状、面板项目口径、壳层写库/导航/失败语义、载入符号与刷新含正负对照）；全量 187 文件 / 1,868 例通过 + 1 跳过；真浏览器：`main.c`+`arith.c`+`arith.h` → 2 个源文件 79 块 / 4 函数 / 3 诊断，载入为项目后画布 40 块、状态栏块 40 / 文件 2，重载仍在，项目级生成 3,431 字符与 `gcc` 实编实跑同为 375；见 RESULTS §130 |
| **C3.48 目录导入（项目内相对路径作为文件身份）** | 面板的「选择目录」用 `webkitdirectory` 选整个参考实现目录：只读 `.c` / `.h`（一次最多 64 个，超出的逐个报出来，`README` 与构建产物连正文都不读），文件身份是**项目内相对路径**——`src/a.c` 与 `test/a.c` 是两份文件，不再按文件名互相覆盖；block 文件名保留层级（`src/main.c.block.json`），`ProjectFileRecord.path` 记原相对路径，重开项目原样读回。本地 `#include "arith.h"` 先按**同目录**解析（`src/main.c` 拿到 `src/arith.h`），再全路径、最后按文件名兜底——与 C 的引号包含一致，也是 `u8` 这类 typedef 宽度对得上的前提（实测 `u8 wide = 300` 在 `unsigned char` 下截成 44） | `ai-helper/picked-files.ts`、`reverse/c/workspace.ts`、`reverse/c/includes.ts`、`reverse/c/project-record.ts`、`utils/projectFiles.ts`、`projects/ProjectStore.ts`、`ai-helper/useReversedProjectIntake.ts`、`ai-helper/CodeToWorkspaceDialog.vue`、`ai-helper/code-to-workspace-dialog.css`、`locale/ui-messages-{zh,en}.ts` | 新增 1 文件 12 例（读取层身份与上限、相对包含正负对照、落库层级与重开、面板目录口径）；全量 188 文件 / 1,880 例通过 + 1 跳过；真浏览器：目录选择 5 个 `.c`/`.h`（README 不读）→ 3 个源文件 87 块 / 5 函数 / 3 诊断，载入为项目后画布 46 块、状态栏块 46 / 文件 3，重载仍在，项目级生成 3,647 字符、三条 `# file: project/src/...` 横幅、`300 按位与 255`，`python3` 实跑 419 = `gcc -std=c11 -O1` 实编实跑 419；见 RESULTS §131 |
| **C3.49 目录导入接到「从文件开始」入口** | 入口面板新增「选择目录」（`webkitdirectory`）：只读 `.c` / `.h`（一次最多 64 个，超出的逐个报出来），主文件（名为 `main.*` 的源文件优先，其次路径最浅，最后字典序——展示口径，入口判据仍是 `main` 符号）进输入框，其余文件带相对路径随载荷进 B 面当项目文件，「按项目解析」不必再选；目录口径下不再单列「附带 .c 文件」一行。附带文件按相对路径命名后，单文件入口的 `#include "arith.h"` 仍按**同目录 → 全路径 → 同名**解析（包含表构造抽出 `resolveIncludeTable()`，`projectIncludes` 与新导出的 `includeMapFor()` 共用）；顺手修掉入口里两处**不存在的文案键**（此前面板直接显示键名） | `ai-helper/picked-files.ts`、`reverse/c/workspace.ts`、`ai-helper/IntakePanel.vue`、`ai-helper/useReversedProjectIntake.ts`、`locale/ui-messages-{zh,en}.ts`、`docs/guides/AI-HELPER{,.en}.md` | 新增 1 文件 10 例（C 文件角色、主文件口径、目录拆分、相对包含正负对照与老口径等价）；全量 189 文件 / 1,890 例通过 + 1 跳过；真浏览器：入口选目录读 5 个 `.c`/`.h`（README 不读）→ 主文件 `project/src/main.c`、判定代码 → B 面已带 4 个项目文件 → 3 个源文件 87 块 / 5 函数 / 3 诊断 → 载入项目后画布 46 块、状态栏块 46 / 文件 3 → 生成 3,647 字符、三条 `# file: project/src/…` 横幅，`python3` 419 = `gcc` 419；见 RESULTS §132 |
| **C3.50 目录清单里改指主文件** | 目录导入后的清单以圆片列出源文件，点另一份即改指主文件：输入框换成它的原文、其余文件（含原主文件）重新作为附带文件；头文件不列（不产出 block 文件），写错的路径退回默认口径（`main.*` → 最浅 → 字典序）。点当前这份是空操作，不洗掉输入框里改过的正文。改指只决定「输入框放谁 / 没有 `main` 时谁算第一个」，项目入口仍由 `main` 符号决定 | `ai-helper/picked-files.ts`（`splitDirectoryFiles` 可选主文件名）、`ai-helper/IntakePanel.vue`、`locale/ui-messages-{zh,en}.ts`、`docs/guides/AI-HELPER{,.en}.md` | 新增 3 例（换指、头文件与不存在路径退回默认、点自己与不点逐字相同）；全量 189 文件 / 1,893 例通过 + 1 跳过；真浏览器：默认 `project/src/main.c` → 点 `project/test/arith.c` 后 B 面主输入框是它、附带 4 个（含原主文件）、按项目解析仍 3 个源文件 87 块 / 5 函数 / 3 诊断、入口仍是 `src/main.c`、`python3` 419 = `gcc` 419；见 RESULTS §133 |
| **C3.51 `sizeof` 按静态已知宽度折叠** | `sizeof` 是编译期常量、不求值操作数，按操作数宽度折成整数字面量，三档：数组名（元素数 × 元素类型宽度，含摊平的结构体数组）、标量名（声明类型宽度）、单个 token 的内建整数类型名（`sizeof(uint8_t)`；`sizeof(long)` / `sizeof(size_t)` 复用 64 位判据那条 LP64 说明，每翻译单元一条）。指针形参 / 未定长数组不折（块模型里是列表，C 的 `sizeof(指针)` 是 8）；表达式操作数（`sizeof(buf[0])`）、宽度不可知的类型（结构体别名、浮点）各记一条诊断；多词类型名（`sizeof(unsigned int)`）当时仍卡在解析层（C3.52 承接）。C 侧把 `sizeof` 算一次调用，V1 归一的 `calls` 行按 `sizeofFolds` 折算 | `reverse/c/ir-expr.ts`（`sizeofToIr` / `foldWidth`）、`reverse/c/wide.ts`（`byteWidthOfType`；`sign32OfExpr` 认 `sizeof` 为无符号）、`reverse/c/ir.ts` / `ir-ctx.ts`（`sizeofFolds`）、`reverse/c/parity.ts`（`calls` 行）、`docs/guides/AI-HELPER{,.en}.md` | 新增 6 例（gcc 逐值 / 落盘 / V1 归一 / LP64 一条 + 无符号零扩展 / 五条阴性）；C 线 47 文件 / 334 例；Kyber `ref/` 项目口径诊断 296 → 288、`sizeof` 4 → 0、调用实参 25 → 21、块 4,978 → 5,003；真浏览器 80 块 / 4 函数 / 5 诊断（无 sizeof）、生成 2,034 字符、`python3` `147 15 15 1 8 8 24` = `gcc` 同读数；见 RESULTS §135 |
| **C3.52 `sizeof` 的操作数是多词类型名 / `typedef` 别名** | `sizeof(` 之后先按 C 的类型名语法试一次（与 `(unsigned long)` 同一套扫描）：命中就落成与 `sizeof(uint8_t)` 同一个 `call(sizeof, [ident(类型名)])` 形状，宽度仍由映射层的宽度表判（`unsigned int` / `short int` / `unsigned long long int` / `long int` / `unsigned char`，以及已登记的 `typedef` 标量别名 `uword` / `u8`）。首 token 是本作用域已登记的变量时按 C 的命名空间规则**变量优先**，仍按表达式走；指针（`sizeof(unsigned int *)`）在扫到 `*` 时停、浮点与 `void` 与未登记别名各记一条「宽度不可知，不猜」，都不编造宽度。开关 `sizeofTypeNames` **默认关**，C1 parity 基线（`.mjs` 原型）逐字段不变，只有工作区入口打开 | `ai-helper/reverse/c/parser.ts`（`matchSizeofTypeName`）、`parser-base.ts` / `types.ts`（`sizeofTypeNames` 选项）、`workspace.ts`（入口开启）、`wide.ts`（复用宽度表）、`docs/guides/AI-HELPER{,.en}.md` | 新增 6 例（gcc 逐值 / 落盘 / V1 归一 / 别名与多词同表 / 阴性三条 + 指针 / 默认口径回归）；C 线 48 文件 / 340 例；Kyber `ref/` 同 harness 关 / 开逐项相同（诊断 288、函数 82；4 处 sizeof 全是数组名，本片无增量）；真浏览器 50 块 / 4 函数 / 4 诊断（无 sizeof）、生成 1,907 字符、`python3` `14 10 1 2 12 10 19` = `gcc`；见 RESULTS §136 |
| **C3.53 文件展示名的 `..` 按项目根归一** | 项目记录可能来自导入的 JSON、旧导出或手工编辑。修前 `normalizeFileName` 只把 `..` 这一段丢掉：`src/../a.c` 显示成 `src/a.c`——把一份文件显示成另一份文件的路径，唯一名检查还会把它与真正的 `src/a.c` 判成重名（后者被改成 `-2`）。改为逐段归一：`.` 丢掉、`..` 回退一级、越过项目根就夹在根上；`normalizeProjectFiles` 读回走同一个函数。文件名的路径仍只用于展示与代码注释，不读磁盘 | `utils/projectFiles.ts`（`normalizeSegments`）、`tests/unit/ai-helper-reverse-c-project-dir.test.ts` | 新增 1 例 6 断言（回退 / 夹根 / `.` / 阴性不支持同值 / 记录读回）；真浏览器：文件栏把 `main.block.json` 改名成 `src/../renamed.c` → 显示 `renamed.c.block.json`、`pageErrors` 空；见 RESULTS §137 |
| **C3.54 `sizeof(结构体)` 按 C 的存储布局折叠** | 块模型里结构体是按字段顺序摊成的一条列表、没有填充槽，所以 `sizeof(结构体)` 不能拿「摊平元素数 × 首字段宽度」顶替（`uint8_t a[3]; uint32_t b;` 摊平 4 个元素、C 的 sizeof 是 8）。改为在**解析层**按 C 的存储布局折成整数字面量：字段按自身对齐补齐、结构体末尾按最大对齐取整，结构体数组再乘外层长度；类型名、变量、结构体数组三种写法都收。字段宽度读不出来（浮点字段）或超 32 位时记一条诊断，不折。默认口径（`sizeofTypeNames` 关）不动——`sizeof(poly)` 仍是普通调用 + 映射层「宽度不可知」，C1 parity 基线逐字不变 | `reverse/c/parser.ts`（`matchSizeofTypeName` / `foldStructSizeof`）、`reverse/c/parser-base.ts`（`structLayoutOf` / `scalarLayoutOf`）、`docs/guides/AI-HELPER{,.en}.md` | 新增 6 例（gcc 逐值 / 落盘 / V1 归一 / 布局口径 8·32·8·16·24·16 / 阴性 / 默认口径回归）；真浏览器：88 块 / 4 函数 / 11 诊断（无 sizeof）、生成 715 字符、`python3` `64 64 40 3` = `gcc`；见 RESULTS §138 |
| **C3.55 项目文件清单的入口一致性** | 修前 `normalizeProjectFiles` 原样抄 `isEntry`、入口交给 `pickEntryFileId` 静默兜底：记录里的 `entryFileId` 指向不存在的文件、多个文件都带入口标记、标记与入口 id 不一致时，入口被悄悄换成另一份（徽标与生成顺序跟着改指），重复 `fileId` 更让「写回哪一份」没有唯一答案。改为读记录时归一：按 `fileId` 去重（留第一份）→ 入口按「`entryFileId`（存在时）→ 首个标记 → 首个文件」解析 → 清单里恰好一份 `isEntry` 与解析结果一致；每处修复带回 `EntryRepair`（四种 kind + 涉及 id + 修完的入口），壳层载入时 `uiFormat` 提示一次；老记录（只有 workspace）仍是「单文件 + 入口」，不算修复 | `utils/projectFiles.ts`（`normalizeProject` / `EntryRepair`）、`composables/useProjectFiles.ts`、`components/editor/useEditorFileActions.ts`、`composables/locale/ui-messages-{zh,en}.ts` | 单测 11 + 2 例；真浏览器两条坏记录各一次提示、徽标落在唯一入口、`pageErrors` 空；见 RESULTS §139 |
| **C3.56 `sizeof` 的浮点宽度与含浮点字段的结构体布局** | 宽度表只登整数族时，`sizeof(float)` / `sizeof(double)` 与「字段是浮点」的结构体一律「宽度不可知」并整条丢块。改为把 `float` 4 / `double` 8 加进字节宽度表（只服务 `sizeof` 折叠与结构体布局，**不表示块模型承接浮点值**：`(float)` / `(double)` 转换仍诊断），`sizeof(` 的类型名扫描用 `matchCastType(allowFloat)` 放行浮点；结构体布局按字段自身宽度与对齐参与，无第二张表；`long double` 不入表（宽度与对齐按平台而异），指针仍扫到 `*` 就停 | `reverse/c/wide.ts`、`reverse/c/parser.ts`、`reverse/c/parser-base.ts`、`reverse/c/ir-expr.ts`（诊断文案）、`docs/guides/AI-HELPER{,.en}.md` | 新增 7 例（gcc 逐值 `52 52 24 5`、落盘、V1 归一、宽度 / 布局口径、阴性 `long double` / 指针 / 未知类型、默认口径回归）；C3.51 / C3.52 / C3.54 的阴性断言按新口径改写；真浏览器 66 块 / 4 函数 / 9 诊断（无 sizeof）、生成 624 字符、`python3` = `gcc`；见 RESULTS §140 |
| **C3.57 浮点值不在子集（声明层逐条漂移）** | C3.56 只把 `float` / `double` 的**字节宽度**登记进 `sizeof` 折叠与结构体布局；`float x;` / `float a[3]` / 浮点形参 / 浮点返回类型仍静默按 32 位整数承载，面板读起来像「已承接」。改为在**声明层**逐条记 `semantic-drift`：变量 / 数组 / 全局（`float-value`）、形参（`float-param`）、返回类型（`float-return`，只对有函数体的定义报，原型不报、原型 + 定义同文件也不重复报）、含浮点字段的结构体变量（含嵌套，按结构体报一次）；浮点字面量 `2.5` / `2.` / `1.5f` 单列 `float-literal`，不再误诊成「不支持结构体成员访问」并连带一条语法错误。`typedef float real;` 与 `sizeof(float)` 不报（前者不产生承载对象，后者是编译期字节数）；`(float)` / `(double)` 转换仍在子集外 | `reverse/c/syntax.ts`（两条文案）、`reverse/c/wide.ts`（`isFloatType`）、`reverse/c/parser-base.ts`（`structHasFloatFields`）、`reverse/c/parser-decl.ts`（`reportFloatStorage` + 形参 / 返回）、`reverse/c/parser.ts`（`float-literal`）、`docs/guides/AI-HELPER{,.en}.md` | 新增 `tests/unit/ai-helper-reverse-c-float-values.test.ts` **10 例**（逐条漂移与行号 / 文案 / 原型不报 / typedef 别名 / 结构体含浮点（末字段 + 嵌套）/ 阴性（`sizeof`、只写 typedef、全整数字段）/ 默认口径 / 只加诊断不改映射 / 字面量与后缀 / 面板同源 / 样本面 `python3` = `gcc` `7`）；真浏览器 13 块 / 3 函数 / 8 诊断、生成 356 字符、`python3` = `gcc`；见 RESULTS §141 |
| **C3.58 浮点字面量的全部写法与浮点转换** | C3.57 只认 `num . num` 一种写法；`1e3` / `1e-3` / `.5` / `0x1p3` 在词法层被拆成 `num` + `ident`，`(float)` / `(double)` 退回括号表达式，统一表现成「期望 `;`」的语法错误，一条转换还会丢掉整条语句。改为词法层新增 `floatnum` token 整段切出十进制 / 指数 / 前导小数点 / 十六进制浮点，解析层一条 `float-literal`（文案带源码原文）；`(float)` / `(double)` / `(long double)`（含限定符与 typedef 别名）一条 `float-cast`，操作数照常吃掉。整数扫描口径逐字不动，C3.57 的 `num .` 特判删除 | `reverse/c/lexer.ts`、`reverse/c/types.ts`（`floatnum`）、`reverse/c/parser.ts`（`parsePrimary` / `parseUnary` / `matchFloatCastType`）、`reverse/c/syntax.ts`（两条文案）、`docs/guides/AI-HELPER{,.en}.md` | 新增 `tests/unit/ai-helper-reverse-c-float-spellings.test.ts` **24 例**（13 种写法逐一原文 + 行号 / 三种浮点转换与限定符、typedef / 阴性（整数、`1e`、成员访问、`sizeof`、`(int)` 文案）/ 工作区不静默改值 / 面板同源）；C 线 52 文件 / 388 例；真浏览器 12 块 / 3 函数 / 18 诊断（无语法错误与成员访问）、生成 325 字符、`python3` = `gcc` `7`；见 RESULTS §142 |
| **C3.59 对象式宏体的浮点字面量** | `#define HALF 0.5` 原先按「浮点宏体保留为变量名」不展开，面板上是一个来历不明的未定义变量，而不是「这个值不在子集」。改 `macros.ts` 的可替换判据：复用 `lex`，宏体去边空后恰为一个**无后缀** `floatnum` token 时按原文替换，替换文本走已有的 `floatLiteralMessage`（与直接书写同源）；词法 / 解析 / IR 一律不动，浮点仍为 unsupported，不假装承接其值 | `reverse/c/macros.ts`、`docs/guides/AI-HELPER{,.en}.md` | 新增 `tests/unit/ai-helper-reverse-c-macro-float.test.ts` 13 例；C 线 55 文件 / 407 例（基线 §142 为 52/388）；`gcc` 实编样本 `7`；阴性：整数宏零诊断、`.5` / `1e3` / `0x1p3` 各一条、多 token 宏体与函数式宏不误伤、带后缀写法行为不变，面板 `reason` / `detail` 与解析层同源；见 RESULTS §145 |
| **C3.60 带符号 / 带后缀的浮点宏体** | C3.59 只放宽到「宏体恰为一个无后缀 `floatnum`」，`#define NEG -2.5` / `2.5f` / `1e3` 仍保留成变量名。新增 `isFloatLiteralBody`：接受「1 个 `floatnum` 且 `value === 原文`」或「`+` / `-` 标点 + `floatnum` 拼接**正好等于**原文」（`-2.5` 在词法层是两个 token，符号在 C 里是一元运算符，因此在宏展开层拼回原文）；`lexer.ts` / `parser.ts` / `types.ts` 一行未动；多 token（`2.5 + 1`、`(2.5)`）、符号与字面量间带空格（`- 2.5`）、非法宏体都返回 false，交回原判据，不猜 | `reverse/c/macros.ts`、`docs/guides/AI-HELPER{,.en}.md` | 同一测试文件 10 例（合计 23）；C 线 55 文件 / 417 例（基线 §145 为 55/407）；阳性 8 种写法（`-2.5` / `+2.5` / `2.5f` / `2.5L` / `1e3` / `-1.5e-3f` / `.5F` / `-0x1p3`）各 1 条 `float-literal` 且 `macro.message === direct.message`；阴性 `#define N 5` 零诊断、`- 2.5` / `1e` / `2.5 xyz` 不展开；`gcc` 同值 `7`；`eslint` 0/0；见 RESULTS §149 |
| **C3.61 五类「不支持」构造的诊断完备性** | §4 承诺「解引用 `*p`、取址 `&x`、多级指针 `**`、多维数组、struct 成员访问」都不静默吞构造，本轮逐类取证：5 组最小夹具 + 5 份可编译 driver，分别跑子集 `parseC`（默认选项）与工作区入口 `cSourceToWorkspace`。结论：子集口径五类各一条带 `code` 与行号的诊断；工作区口径 3/5 仍逐条诊断（`*p`、标量 `&x`、`**`），2/5 已被后续切片承接（多维数组 C3.10/C3.16 摊平 38 块跑出 `10`、成员访问 C3.38/C3.43 摊平 20 块跑出 `3`，均与 gcc 同值）。`src/services/ai-helper/reverse/c/` **零改动**，只补夹具、单测与文档漂移（§4 原句「仍不支持并逐条诊断」过期，改为分别陈述子集层与工作区口径） | `tests/fixtures/ai-helper-reverse-c/c361/`、`tests/unit/ai-helper-reverse-c-c361-unsupported.test.ts`、`proposals/C-ASSEMBLER-SLICE.md` §4 | 新增 11 例；C 线 56 文件 / 428 例（基线 55/417）；变异验证 M1 删「不支持指针运算」→ 6 failed / 5 passed、M2 删多级指针形参诊断 → 3 failed / 8 passed，均 `cp -p` 还原且 sha256 与变异前逐字节一致；`gcc` 差分 `multidim=10`、`member=3`；见 RESULTS §152 |
| **C3.62 `for` 规范步进收 `i = i + 1`** | 识别器原来只认 `i++` / `++i` / `i += 1`，等价的 `i = i + 1` 会退回 while 并记一条 `for 不是…` 漂移（§117.5 / §118.5 挂着的口径）。`stepOk` 增加一支：`=` 赋值、目标是循环变量、右值是 `i + 1` 或 `1 + i` 时算规范形态——C 里这三种写法每次迭代逐值相同，`for` 第三段只求值不取值。`i = i + 2` / `i = i * 2` 仍按非规范处理 | `reverse/c/ir.ts`（`stepOk`） | 新增 `tests/unit/ai-helper-reverse-c-for-step.test.ts` 4 例（两种写法落 `ctrl_range`、无漂移、读数 `3`；阴性 `i = i + 2` 与 `i = i * 2` 各 1 条漂移）；C 线 57 文件 / 432 例（基线 §152 为 56/428）；`eslint` 0/0、`vue-tsc` 0；见 RESULTS §168 |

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
- **指针、数组与 struct**：单级指针形参已由 C3.5、定长一维数组形参已由 C3.6 按「一维可写列表」
  承接（长度、越界、别名都不建模）。2026-11-23 取证（RESULTS §152）：**子集层**（`parseC`）的
  解引用 `*p`、取址 `&x`、多级指针 `**`、多维数组 `b[2][2]`、struct 成员访问（`.` / `->`）
  五类仍逐条诊断且行号正确；**工作区入口**（`cSourceToWorkspace`）里多维数组已由 C3.10 / C3.16、
  struct 成员访问已由 C3.38 / C3.43 真承接（生成代码与 gcc 同值：`dims_sum=10`、`member_sum=3`），
  其余三类仍只诊断。原句「多维数组、struct 成员访问仍不支持」已过期，本轮改正。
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

样本与 gcc 读数在 `tests/fixtures/ai-helper-reverse-c/<切片>/`（随版本控制，干净 clone 可直接跑）；
门禁日志、截图与编译出的 ELF 在 `.gate-logs/`（已 gitignore）。`ai-helper-reverse-c-load-gate`
会把每个样本真载入一次工作区，**映射出接不上的连接**在单测期就红，不用等浏览器。

## 6. 明确不做

- 不在浏览器里编译 C（owner 纯 web 裁决）；V3 永远是维护者本机跑的一次性取证。
- 不做「任意 C 程序都能翻」的承诺：子集由 `c-parse.mjs` 的声明清单钉死，超出即逐条诊断。
- 不新增块类型：本切片只验证 `irToWorkspace` 能不能吃 C 侧的 IR。若某构造确实无块可承接
  （例如按位运算被强制 32 位），走已有的缺块回流 channel 1，不临时造块。
