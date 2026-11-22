# PROPOSAL-C3-TABLE-LIMIT：>64 项且有初值的非标准表要不要落块

- 状态：**待 owner 裁决**（只读取证已完成；未改 `src/`、`docs/`、`tests/`、`RESULTS.md`、`C-ASSEMBLER-SLICE.md`，未提交）
- 日期：2026-11-20
- 线索：`RESULTS.md:6718`（§99.4 下一步候选一）；§92/§98 的边界都写着「`MAX_LIST_ITEMS` 是 Python 路共用的数，不单为 C 放开」
- 取证材料：`.gate-logs/proposal-table/`（样本、读数 JSON、生成代码、V1 模拟、画布尺寸测量）

## 0. 结论

**推荐 C2：把「>64 项、初值全为整数字面量」的非标准表落成既有 `data_int_list` 块；不放开 `MAX_LIST_ITEMS`，不塞 `sbox`，不新增块。**

一句话口径：**64 仍然是「单个列表字面量」的上限，不是「C 数据表」的上限。** 超过 64 项的表不再当成一张更高的列表块，而是当成一件数据资产，交给产品里已经存在、已经有表格/CSV 编辑器、生成器已经输出扁平列表的 `data_int_list`。

三条关键读数（本机实跑，详见 §3）：

1. **现状确实不可运行**：65/176/256 项有初值的局部与全局表、以及 16×16 嵌套写法，都只留一条 `local-table` / `global-table` 诊断；生成代码里是 `t = None` / `T = None`，`python3` 实跑 `TypeError: 'NoneType' object is not subscriptable`。
2. **既有载体已经够用**：`data_int_list` 装 65/176/256 项时块高都是 **27 px**（`lists_create_with` 装 176 项是 **4402 px**）；生成器输出 `[3, 10, …]` 扁平列表；模拟落地后 V1 全绿，`python3` 实跑返回 `3`。
3. **另外三条路都被实测数字挡住**：B 的 176/256 项列表块是 4402/6402 px；C1 的 `sbox` 只能装 0..255 的字节表且语义是 S 盒；D 的 `[0]*N` + N 条 `setIndex` 是 708 块，并把 V1 的 `assignments` / `indexReads` 各顶高 176。

> 注：本提案的「C1 parity」指 `tests/unit/ai-helper-reverse-c-parity.test.ts` 里 TS 解析器与 `p3/lib/c-parse.mjs` 原型逐字段相等；「V1」指 `compareParity` 的 C AST 构造计数 ↔ 工作区块计数。两者不是一回事，下面分开写。

---

## 1. 口径与术语

- **表**：带 `arraySize`、带 `init`（`initlist`）的数组声明；局部（函数体内）与全局（`static const`）都算。
- **非标准表**：凡不满足「256 项且与 `SBOX_PRESETS` 任一表逐字节相同」的表（65/176/非 256 项，或 256 项但不匹配）。标准表已由 C3.4 落 `sbox` 预设，不在本提案的争议范围。
- **「落块」**：表数据进入工作区，用户能在画布上看到、点开、编辑，生成器能按表数据出代码；不是「留一个变量名 + 一条诊断」。
- **64**：`src/services/ai-helper/reverse/ast/ir-shared.ts:146` 的 `MAX_LIST_ITEMS`。它是 Python 路列表字面量与推导式静态展开共用的产品阈值，不是 Blockly 的硬限制（§2.4）。

---

## 2. 现状取证（逐条 `文件:行`）

### 2.1 `MAX_LIST_ITEMS` 的全部消费者

| 处 | 事实 | 行 |
|---|---|---|
| 定义（AST 路） | `export const MAX_LIST_ITEMS = 64;` | `src/services/ai-helper/reverse/ast/ir-shared.ts:146`；同文件 `:61-68` 的注释直接说 176 项字面量「让画布没法看」 |
| C 线·局部有初值表 | `init.elements.length > MAX_LIST_ITEMS` → 记 `local-table`，整表不落块 | `src/services/ai-helper/reverse/c/ir-decl.ts:62-71` |
| C 线·全局有初值表 | 同判据 → 记 `global-table`，表数据不落块 | `src/services/ai-helper/reverse/c/ir.ts:139-148` |
| C 线·局部无初值数组 | `decl.arraySize > MAX_LIST_ITEMS` → `[0] * N`（`lists_repeat`）；**这不是「有初值表」分支，但共用同一个数字** | `src/services/ai-helper/reverse/c/ir-decl.ts:83-108` |
| C 线·标准表例外 | 256 项、逐字节等于预设 → `sbox` 预设块；在超上限判断之前 | `src/services/ai-helper/reverse/c/ir-decl.ts:25-45`、`:56-61`；`src/services/ai-helper/reverse/c/ir.ts:133-138` |
| Python AST 路·列表/元组字面量 | 项数 >64 → 报「列表过长」 | `src/services/ai-helper/reverse/ast/ir-expr.ts:104-105` |
| Python AST 路·推导式静态展开 | 展开项数 >64 → 报 `compTooLong` | `src/services/ai-helper/reverse/ast/ir-comprehension.ts:203` |
| Python 模板路·同一条推导式 | 另一个同名常量（重复定义） | `src/services/ai-helper/reverse/core/comprehension.ts:38`、`:175` |
| 文案 | `compTooLong` 把 64 写死在句子里 | `src/services/ai-helper/reverse/diagnostics.ts:31` |
| 块模型/生成器 | **没有消费者**：`src/blocks` 与 `src/generators` 里没有任何 `MAX_LIST_ITEMS` 或等价的 64 项上限；`src/blocks/list-bridge.ts:125-129` 只做类型桥接 | 全目录 grep，见 §8 |

结论：64 是**反翻译映射层的产品阈值**，不是块能力上限。它现在同时承担「≤64 用列表字面量、>64 放弃」的开关；本提案只改「>64 之后发生什么」，不需要拆这个数。

### 2.2 `lists_repeat` 块与双生成器

| 处 | 事实 |
|---|---|
| 块定义 | Blockly 13.2.0 原生 JSON 定义：输入 `ITEM`（值）、`NUM`（Number），输出 `Array`（`node_modules/blockly/blocks_compressed.js:127`） |
| Python 生成 | `[ITEM] * NUM`（`node_modules/blockly/python_compressed.js:142`） |
| JS 生成 | `listsRepeat(ITEM, NUM)`，函数体是 `for (i=0;i<n;i++) array[i]=value`（`node_modules/blockly/javascript_compressed.js:183`） |
| C 映射 | `{ kind: 'listRepeat', item: 0, count: N }` → `lists_repeat`（`src/services/ai-helper/reverse/ast/expr-blocks.ts:140-150`） |
| 实测 | 局部 `uint8_t t[176];` → `t = [0] * 176`（Python）/ `listsRepeat(0, 176)`（JS），`python3` 实跑返回 `0` |

### 2.3 `sbox` 块的能力

| 字段/行为 | 含义 | 行 |
|---|---|---|
| `ROW` / `COL` | `FieldNumber(1, 32)`；`extraState` 里以字符串保存（`getFieldValue` 的返回值）；网格尺寸，`updateShape` 把 `gridData` 补/截到 `row*col`（补 `'00'`） | `src/blocks/sbox/sbox.ts:97-100`、`:156-168`、`:251-267` |
| `OUTPUT_FORMAT` | `'1d'` 输出扁平 `[0x63, …]`；`'2d'` 输出按行嵌套 `[[…], …]` | `src/blocks/sbox/sbox.ts:66-69`；`src/generators/python/sbox/sbox.ts:19-29` |
| `preset` | 可选 `aes` / `sm4` / `zuc_s0` / `zuc_s1`；`loadExtraState` 在**没有 `data`** 时按预设填 16×16 网格；下拉选择预设时也会填 | `src/blocks/sbox/sbox.ts:70-94`、`:171-191` |
| `data` | `gridData.join(',')`，即逗号分隔的十六进制字节串（1–2 位）；`saveExtraState` 只要 `gridData` 非空就写；`loadExtraState` 有 `data` 时优先于预设 | `src/blocks/sbox/sbox.ts:156-168`、`:171-191` |
| 生成器取数 | 两个生成器都直接读块实例上的 `gridData`，按 `ROW×COL` 循环拼 `0x${val}`；不读 `extraState` | `src/generators/python/sbox/sbox.ts:1-30`；`src/generators/javascript/sbox/sbox.ts:1-30` |
| 输出类型 | `TYPE_SBOX`（`setOutput(true, TYPE_SBOX)`） | `src/blocks/sbox/sbox.ts:122` |
| 任意 256 项？ | **块本身支持**：实测直接装入 `row=16,col=16,output_format='1d',data=<256 个任意字节>`，保存后 `data` 仍是 256 项，生成 256 个 `0x..`。也实测 176 项（`16×11`）机械可用。 | §3.5 |
| 边界 | 值必须是 0..255 的十六进制字节；`sbox_sub` 还要求至少 256 项；语义是「S 盒」，不是通用数据表 | `src/blocks/sbox/sbox.ts:43-51`、`:351-371` |

C3.4 只在**与预设逐字节相同**时落 `sbox`，这是有意的：`RESULTS.md:5814` 明确写「任意 256 项字节表不会被强行塞进 `sbox` 块（那会把不是 S 盒的表标成 S 盒）」。

### 2.4 `lists_create_with` 的 mutator 上限

- Blockly 13.2.0 的 `lists_create_with` 没有硬上限：`domToMutation` 只是 `parseInt(items, 10)`，`loadExtraState` 直接 `itemCount_ = state.itemCount`，`updateShape_` 只按 `itemCount_` 增删 `ADD<n>` 输入（`node_modules/blockly/blocks_compressed.js:130-135`）。
- 实测程序化装入 **176 项 / 300 项**：分别得到 176 / 300 个 `ADD<n>` 输入，生成器输出 176 / 300 个字面量，载入不报错。
- UI 路径的代价不是「上限」而是「逐项」：默认 3 项，mutator 里每加一项要拖/放一个 `lists_create_with_item`；176 项要 173 次增项操作，256 项要 253 次。没有批量粘贴入口。
- 画布高度（默认渲染器、jsdom 实测，单位是 Blockly 像素）：64 项 **1602 px**、176 项 **4402 px**、256 项 **6402 px**、1024 项 **25602 px**；`sbox` 16×16 只有 **53 px**。

### 2.5 既有 `data_int_list` 块（本提案的关键发现）

| 处 | 事实 | 行 |
|---|---|---|
| 块定义 | 「整数列表 / 多维矩阵字面量」；`shape` 是元数据，数据扁平存储；`setOutput(true, TYPE_INT_LIST)` | `src/blocks/data/int-list.ts:1-13`、`:58-91` |
| 编辑器 | 与 `sbox` 共用 `grid-editor`：查看表格、导入 CSV、导出 CSV；`shape` 支持 `4` / `4,4` / `3,3,3` | `src/blocks/data/int-list.ts:63-74`、`:119-172` |
| 序列化 | `saveExtraState` 返回 `{ shape, data }`；`loadExtraState` 按 shape 补/截单元格，并校验每个值是十进制整数 | `src/blocks/data/int-list.ts:174-195` |
| 上限 | `MAX_CELLS = 65536`；多秩每维 ≤4096；`shapeSize` 超界返回 0 | `src/constants/grid-shape.ts:14-46` |
| 双生成器 | Python / JS 都输出 `[v0, v1, …]` 扁平列表；不按 shape 嵌套 | `src/generators/python/index.ts:39-44`；`src/generators/javascript/index.ts:39-44` |
| 产品面 | 已在工具箱「数据」类目；已在 `BLOCK-IO-CONTRACT.json` 登记（`docs/blocks/BLOCK-IO-CONTRACT.json:2124`） | `src/utils/toolbox-config.ts:53` |
| 实测 | 65/176/256 项块高都是 **27 px**；生成 `[3, 10, …]`；模拟落地后 V1 全绿、`python3`/`node` 实跑返回 `3` | §3.4 |

这直接改变了题目里的选项空间：**「新增数据表块」不是必须的，产品里已经有一个专为「最长 14 671 个元素」设计的 `data_int_list`**（`src/blocks/data/int-list.ts:4-6` 的注释与 `grid-shape.ts:10-25` 的实测记录）。

### 2.6 顺手发现的两处既有账面问题（与本提案相关，但不是本提案引入）

1. **局部标准 `sbox` 的 V1 账面漏了一条**：局部分支 `if (sbox) { out.push(sbox); continue; }` 没有 `stats.declInits += 1`（`src/services/ai-helper/reverse/c/ir-decl.ts:56-61`），全局分支有（`src/services/ai-helper/reverse/c/ir.ts:133-138`）。实测：函数内放一张 AES 表，`compareParity` → `ok=false`，`assignments` 行 `c=0 / derived=1`。现有 `ai-helper-reverse-c-sbox.test.ts` 只断言「落了 `sbox` 块」，没有跑 V1，所以这条一直没红。
2. **全局无初值数组完全没有诊断**：`globalToIr` 在 `arraySize != null && init == null` 时直接 `return []`（`src/services/ai-helper/reverse/c/ir.ts:128-160`），不落块也不记诊断。实测 `static uint8_t T[65];` 只有 `#include` 一条诊断，生成 `T = None`；C 的静态存储期数组是零初始化的，这里既不落块也不说明。局部无初值至少有 `uninit-array` 的 `semantic-drift`。

这两条都会在 C2 落地时被踩到：任何「表落块」都要在局部/全局两条分支各加一次 `declInits`；全局无初值是否顺手补，建议另开一格（§7）。

---

## 3. 实测现状（本机实跑）

样本与脚本都在 `.gate-logs/proposal-table/`；读数在 `readings.json`、`parity.json`、`dumps.json`，生成代码在 `code/`。

### 3.1 主读数

| # | 用例 | 落块 | 诊断（表相关） | 生成代码（表赋值） | `python3` 实跑 |
|---|---|---|---|---|---|
| 1 | 局部 `uint8_t t[64] = {…}` | `lists_create_with` ×1 + 64 个列表项 `math_number`（另有 1 个下标 0） | 无 | `t = [3, 10, …]`（64 项） | `f()` → `3` |
| 2 | 局部 `uint8_t t[65] = {…}` | **无表块**（只剩过程/读下标块） | `局部表 t 有 65 项（列表块上限 64），不落块` | `t = None` | **TypeError** |
| 3 | 局部 `uint8_t t[176] = {…}` | 同上 | `局部表 t 有 176 项（列表块上限 64），不落块` | `t = None` | **TypeError** |
| 4 | 局部 `uint8_t t[256] = {…}`（非标准） | 同上 | `局部表 t 有 256 项（列表块上限 64），不落块` | `t = None` | **TypeError** |
| 5 | 全局 `static const uint8_t T[65/176/256] = {…}` | 无表块 | `全局表 T 有 N 项（列表块上限 64），表数据不落块` | `T = None` | **TypeError** |
| 6 | 局部 `uint8_t T[16][16] = {{…}}`（非标准 256） | 无表块 | `局部表 T 有 256 项（列表块上限 64），不落块` | `T = None` | **TypeError** |
| 7 | 全局 `static const uint8_t T[16][16] = {{…}}` | 无表块 | `全局表 T 有 256 项（列表块上限 64），表数据不落块` | `T = None` | **TypeError** |
| 8 | 局部 `uint8_t t[65]` / `t[176]`（无初值） | `lists_repeat` ×1 | `局部数组 t[N] 在 C 里未初始化，块模型按全 0 初值生成`（`semantic-drift`） | `t = [0] * 65` / `[0] * 176` | `f()` → `0` |
| 9 | 全局 `static uint8_t T[65]`（无初值） | **无表块、无诊断** | 只有 `#include` | `T = None` | **TypeError** |
| 10 | 全局 AES `sbox[256]`（标准表） | `sbox` ×1（`preset=aes`） | 无表诊断 | `sbox = [0x63, 0x7c, …]`（256 项） | 可运行 |
| 11 | 直接装任意 256 字节到 `sbox`（非预设） | `sbox` ×1（`data` 256 项） | 无 | 256 个 `0x..` | 块可存/可生成 |
| 12 | 程序化 `lists_create_with` 176 / 300 项 | 加载成功 | 无 | 176 / 300 个 `ADD<n>`，生成 176 / 300 项 | 未执行（仅块能力） |

补充：16×16 嵌套写法在产品入口 `cSourceToWorkspace` 下会先按 `flattenMultiDim` 摊平成 256 项，再撞上同一条 `>64` 分支；它不是另一条诊断，是同一个 `local-table` / `global-table`。默认 `parseC`（不开摊平）下嵌套初值会报 `nested-initializer`，但入口层不按默认口径走。

### 3.2 生成代码与运行证据

- 局部 176 项（现状）：`.gate-logs/proposal-table/code/local-176.py`
  ```python
  t = None

  def f():
      return t[0]
  ```
  `python3 -c "exec(open(...).read()); print(f())"` → `TypeError: 'NoneType' object is not subscriptable`。
- 全局 176 项（现状）：`.gate-logs/proposal-table/code/global-176.py`，同样 `T = None` → TypeError。
- 局部 64 项：`.gate-logs/proposal-table/code/local-64.py` → `f()` = `3`。
- 局部 176 项无初值：`.gate-logs/proposal-table/code/local-176-noinit.py` → `t = [0] * 176`，`f()` = `0`。

### 3.3 模拟落地：三种载体的 V1 与运行

用「保留原 C 源，在工作区里补一个赋值块，并把 `mapping.declInits` +1」的方式模拟；这是 V1 归一的真实条件，不是改源码。

| 载体 | 65 局部/全局 | 176 局部/全局 | 256 局部/全局 | 运行 |
|---|---|---|---|---|
| `lists_create_with`（B） | V1 ok | V1 ok | V1 ok | 未跑（块高 4402/6402） |
| `sbox` + `data`（C1） | 不适用（非 256） | 机械可装（16×11），语义不成立 | V1 ok（需 `declInits`） | 未跑 |
| `data_int_list`（C2） | V1 ok | V1 ok | V1 ok | `python3` / `node` 均返回 `3` |

C2 的实测（`option-c-data-list.test.ts`）：65/176/256 × 局部/全局六组，`parityOk=true`、`badRows=[]`；Python 894 字符（176 项）/ JS 906 字符；`f()` / `g()` 都返回 `3`。`data_int_list` 与 `lists_getIndex` 的连接检查也通过（`CONNECT data_int_list->lists_getIndex true`）。

### 3.4 画布读数

| 载体 | 项数 | 块高 | 备注 |
|---|---:|---:|---|
| `lists_create_with` | 64 | 1602 px | 已接近两屏 |
| `lists_create_with` | 176 | 4402 px | ≈4.9 个 900 px 视口 |
| `lists_create_with` | 256 | 6402 px | ≈7.1 个视口 |
| `sbox`（16×16） | 256 | 53 px | 预设/网格 |
| `data_int_list` | 65 / 176 / 256 | 27 px | 高度与项数无关 |

测量环境是 jsdom + Blockly 默认渲染器；行高与真浏览器可能差几个像素，但 176 项与 27 px 的量级差不受影响。

### 3.5 `sbox` 的任意数据实测

- 直接装入 `{row:16,col:16,output_format:'1d',data:<256 个任意 hex>}`：保存后 `extraState.data` 仍是 256 项，Python 生成 256 个 `0x..`。
- 176 项（`row:16,col:11,data:<176 个>`）：生成 176 个 `0x..`，长度 1209 字符。
- 结论：`sbox` **不是「只能预设」**；它支持任意 256（乃至 32×32=1024）字节表，但值域是字节、语义是 S 盒。

### 3.6 复现命令

```bash
npx vitest run --config .gate-logs/proposal-table/vitest.config.ts   # 本目录 12 个探针文件
python3 -c "exec(open('.gate-logs/proposal-table/code/local-176.py').read()); print(f())"
python3 -c "exec(open('.gate-logs/proposal-table/code/option-c-local-176.py').read()); print(f())"
```

（没有跑全量测试、没有 `npm run build`、没有改 `src/`。`npx vitest run --config .gate-logs/...` 只跑本目录的探针。）

---

## 4. 方案对比

先给一张总表；每案的六项要求（能落什么、不能落什么、判据、阴性对照、落点与代价、C1/V1）在 4.1–4.6 逐条展开。

| 案 | 一句话 | 画布 | 是否新增块 | 能否运行 | V1 |
|---|---|---|---|---|---|
| A 维持 | 继续不落块 | 无 | 否 | **否**（`t=None`） | 中性；局部标准 sbox 仍红 |
| B 放开上限 | >64 落更高的 `lists_create_with` | 4402/6402 px | 否 | 是 | 中性（需 `declInits`） |
| C1 复用 sbox | 任意 256 字节落 `sbox` `data` | 53 px | 否 | 是（仅字节表） | 中性（需补局部 `declInits`） |
| **C2 复用 data_int_list** | **>64 整数字面量表落数据表块** | **27 px** | **否** | **是** | **中性（需 `declInits`）** |
| C3 新增数据表块 | 新块承载任意数据 | 新块 | 是 | 是 | 中性（若一值块） |
| D repeat+setIndex | `[0]*N` 后逐项赋值 | 708 块/176 项 | 否 | 是 | **红**（+176/+176） |

### 4.1 A：维持不落块

| 项 | 内容 |
|---|---|
| 能落什么 | ≤64 项有初值表仍 `lists_create_with`；标准 256 表仍 `sbox`；>64 无初值局部仍 `[0]*N`；其余不变 |
| 不能落什么 | 任何 >64 项有初值的非标准表（65/176/256，局部/全局/嵌套） |
| 判据 | 现有 `init.elements.length > MAX_LIST_ITEMS` → 诊断并 `continue`（`ir-decl.ts:62-71`、`ir.ts:139-148`） |
| 阴性对照 | 64 项必须仍落列表；65 项必须不落；标准 256 必须仍落 `sbox`；无初值必须仍 `[0]*N` |
| 落点与代价 | 零代码；代价是用户拿到「可载入、可编译、不可运行」的产物，诊断只说「不落块」，没说运行会炸；表无法在画布上查看/编辑 |
| C1 / V1 | C1 无影响；V1 对目标表中性，但局部标准 `sbox` 的既有 V1 红点仍在（§2.6） |

### 4.2 B：只对 C 线放开上限（例如 256）

| 项 | 内容 |
|---|---|
| 能落什么 | 65..N 项有初值表（含表达式初值）落成一个 `lists_create_with`；生成器天然支持 |
| 不能落什么 | >N 项；画布可读性；表的「数据资产」形态；>N 仍诊断 |
| 判据 | `> MAX_LIST_ITEMS && <= C_LIMIT` → `lists_create_with`；必须把共用数字拆成 `MAX_PY_LIST_ITEMS=64` 与 `MAX_C_TABLE_ITEMS=N`（否则 Python 路也变），并让无初值分支继续用 64 |
| 阴性对照 | >N 仍诊断；Python 列表 >64 仍拒绝；>64 无初值仍 `[0]*N`；标准 256 仍 `sbox` |
| 落点与代价 | 拆常量（`ir-shared.ts:146`、`core/comprehension.ts:38` 两处定义 + `diagnostics.ts:31` 文案 + C 两处 + 无初值分支）、改测试断言；画布 176=4402 px / 256=6402 px，176 项要 173 次 mutator 操作 |
| C1 / V1 | C1 无影响；V1 中性（模拟 +1 `variables_set` / +1 `declInits` 全绿）。但这是**两条路口径不一致**：同一个 100 项列表字面量，Python 路拒绝、C 路放行；无初值分支又还停在 64，等于 C 内部也有两个阈值 |

不推荐理由：它把「表」硬塞进「列表字面量」，用画布高度换功能；实测 176 项已经是 4.9 个视口，违反 `ir-shared.ts:61-68` 自己写的「画布没法看」。而且 C2 已有更合适的载体，B 被支配。

### 4.3 C1：复用 `sbox` 块（任意 256 字节表）

| 项 | 内容 |
|---|---|
| 能落什么 | 256 项、每项 0..255 的字节表 → `sbox`，`data` 写 256 个 hex，`output_format='1d'`；生成 256 项扁平列表；块高 53 px |
| 不能落什么 | 65/176 等非 256 长度；值 >255 / 负数 / 浮点；>1024；没有 `shape` 语义；把非 S 盒的表标成 S 盒；`sbox_sub` 的 256 项语义 |
| 判据 | 恰好 256 项、每项整数字面量 0..255 → `sbox`（`sboxAssignFrom` 扩展为带 `data`）；否则原诊断 |
| 阴性对照 | 255/257 项、任一值 256/-1/浮点 → 不落 `sbox`；标准预设仍走 `preset`；176 项即使机械能装 16×11 也按策略拒绝 |
| 落点与代价 | `ir-decl.ts` 的 `matchedSboxPreset` / `sboxAssignFrom`；`ir-shared.ts` 的 `sboxTable` 加 `data`；`expr-blocks.ts:151-158` 传 `data`；不改块/生成器。语义决策成本大于代码成本：与 `RESULTS.md:5814` 的「不把任意表塞 S 盒」直接冲突 |
| C1 / V1 | C1 无影响；V1 中性（模拟 +1 `variables_set` / +1 `declInits` 全绿），但局部分支必须先补 `declInits`，否则 `assignments` 红 |

不推荐理由：它只解决「256 字节」这一类，且用错误的语义标签；65/176 仍坏，uint32/uint64 表仍坏。C2 用中性载体覆盖同一类且更多，C1 被支配（除了「标准预设」这一命名便利，而那部分已由 C3.4 保留）。

### 4.4 C2：复用既有 `data_int_list`（推荐）

| 项 | 内容 |
|---|---|
| 能落什么 | >64 项、初值全为整数字面量的表（65/176/256/…，最多 65 536 格）→ 一个 `data_int_list`；局部、全局、16×16 嵌套（`arrayDims` 给 `16x16`）都行；生成扁平列表；块高 27 px；可点开表格、CSV 导入导出 |
| 不能落什么 | 含表达式/宏名/浮点/字符串的初值（如 `{ 1, 2+3 }`）；>65 536 格；多秩时任一维 >4096；JS 侧超过 2^53 的整数（见 §7）；`static const` 的只读语义（生成的是普通列表） |
| 判据 | `elements.length > MAX_LIST_ITEMS` 且每个元素是整数字面量（`num`，或 `-num`）且 `shapeSize` 非 0 且 `≤ MAX_CELLS` → `intList`；`shape = arrayDims ?? [size]`；否则保留原诊断 |
| 阴性对照 | 64 项 → `lists_create_with`（不变）；65 项含一个表达式 → 不落 `data_int_list`；65 537 项 → 不落；标准 AES 256 → `sbox`（不落数据表）；176 项无初值 → `[0]*N`；局部/全局同判据 |
| 落点与代价 | `ir-shared.ts` 新增纯增量 `intList` 节点；`expr-blocks.ts` 新增一个 case → `data_int_list` 的 `{shape,data}`；`ir-decl.ts` / `ir.ts` 两条 `>64` 分支改为「能转数据表就转，否则原诊断」，并各加 `declInits += 1`；新增单测 + V1 断言。**不改 `src/blocks`、不改双生成器、不改契约/文档/块计数**；约一个 C 线切片 |
| C1 / V1 | C1 无影响（`parseC` 不动）；V1 中性：一个 `variables_set` +1、`declInits` +1 抵消，实测 65/176/256 × 局部/全局六组全绿；局部标准 `sbox` 的既有漏账顺手补上 |

推荐理由：它是唯一同时满足「块高 27 px」「生成代码精确」「不新增块」「不动 64 阈值」「局部/全局/嵌套一致」的载体。`data_int_list` 本来就是为「14 671 个元素的字面量」造的（`src/blocks/data/int-list.ts:4-6`），C 表只是它的第二个用户。

### 4.5 C3：新增「数据表」块

| 项 | 内容 |
|---|---|
| 能落什么 | 任意数值/表达式/字符串表，自定义编辑器与类型；理论上最通用 |
| 不能落什么 | 不新增块就什么都落不了；需要先定义类型、值域、编辑器和上限 |
| 判据 | 新块契约，尚未定义；不能拿现有 `MAX_LIST_ITEMS` 或 `IntList` 直接套 |
| 阴性对照 | 在块不存在前不适用；建成后才有 |
| 落点与代价 | `src/blocks/<新块>` + 注册 + 工具箱 + 双语 locale + 双生成器 + 序列化 + `BLOCK-IO-CONTRACT.json` + 双语块文档 + 单测/契约/计数/重新打包；块清单与文档计数会变；这是平台能力，不是 C 线切片 |
| C1 / V1 | C1 无影响；V1 若做成一个值块 + `declInits`，可以中性；但新块的类型/值域会引入新的 V1 归一问题 |

不推荐理由：`data_int_list` 已经覆盖「整数字面量表」这一实际类别，且已有表格/CSV/上限/契约；在 6 份样本里没有一张非标准 >64 表的前提下，新增块的面积/收益比最差。若将来要支持表达式初值或非整数表，再单独立项。

### 4.6 D：`lists_repeat` + 后续追加表达式

| 项 | 内容 |
|---|---|
| 能落什么 | 任意值：先 `[0]*N`，再 N 条 `lists_setIndex`；实测 176 项生成 176 条 `X[i] = value`，`python3` 跑出 `X[0]=3 / X[175]=204 / len=176` |
| 不能落什么 | 一个值块/一个声明；N 条语句；画布（708 块/176 项）；表达式的常量折叠；V1 归一 |
| 判据 | `N` 已知且每项能转成值 → `lists_repeat` + N 条 `setIndex`；但这不是「表落块」，是「表拆成 N 条赋值」 |
| 阴性对照 | 只有 `lists_repeat`（全同值）不得被当成表；缺一条 `setIndex` 必须红；N 不匹配必须红；生成代码必须跑出与 gcc 同值 |
| 落点与代价 | C 映射 + 现有块；176 项 **708 块**（1 repeat + 176×(setIndex+variables_get+2 math_number)），176 行代码；画布是一条 176 段的竖链 |
| C1 / V1 | C1 无影响；**V1 红**：实测 `assignments` `c=0 / derived=176`，`indexReads` `c=1 / derived=177`；要修得再加一个「表物化」计数器，不能只靠 `declInits` |

不推荐理由：它比 B 更费画布、比 C2 多 700 个块，还要为 V1 开新归一；只有「表必须保留表达式初值」这一种情况下才可能比 C2 有优势，而那种情况目前没有样本。

---

## 5. 推荐与产品口径理由

### 5.1 一条推荐

**C2：>64 项、初值全为整数字面量的非标准表，落 `data_int_list`；其余保持现有口径。**

具体分档：

1. 256 项且逐字节等于 `SBOX_PRESETS` → `sbox` 预设（C3.4，不变）。
2. `>64` 且初值全是整数字面量（允许一元负号）且 `≤65536` 格（多秩时每维还须 ≤4096）→ 一个 `data_int_list`（`shape` 取 `arrayDims` 或 `[size]`）。
3. `≤64` 有初值 → `lists_create_with`（不变；Python 路仍共用 64）。
4. `>64` 无初值局部 → `lists_repeat`（不变）。
5. 其余（含表达式/非整数/超 65536）→ 不落块 + 带行号诊断（文案改成说清「哪一类不支持」）。

### 5.2 为什么这是产品口径，不只是实现选择

1. **它决定「表」在画布上是什么**：是一叠数字块、一个 S 盒、还是一张可点开编辑的数据表。三者对用户是三种产品，不是三种代码写法。
2. **它决定 64 这个数字的含义**：64 继续是「列表字面量」的产品阈值，不是「数据表」的上限；若走 B，64 会被拆成 Python 64 / C N，等于承认两条路对同一个概念有不同口径。C2 不需要拆。
3. **它决定导入契约**：A 的「可载入、可编译」实际上不可运行；C2 让这一类表进入「可运行」；这是用户能感知的能力变化，必须由 owner 定，不能由映射层悄悄决定。
4. **它决定「什么算数据、什么算表达式」**：整数字面量表变成数据资产，`2+3`/宏名/浮点仍是诊断。这是产品边界，不是 parser 细节；也决定未来是否要做常量折叠。
5. **它复用既有产品政策**：`data_int_list` 的 65 536 格上限、`shape` 元数据、CSV 编辑、`IntList` 类型都是既成产品决定；选它等于接受这套政策，而不是新造一套。
6. **它决定 V1 的账面**：表一旦落成一个 `variables_set`，就必须在 `declInits` 里记账；这是「表是声明不是赋值」的产品语义在判据里的体现，不是可选优化。

### 5.3 需求证据（诚实说明）

`experiments/ai-helper-2026-11-14/p3/samples/` 只有 6 份 C 样本；其中 3 份有 256 项表（`bing-sm4-sbox.c`、`jia-aes-round.c`、`kokke-keyexpansion.c`），全部是已登记标准表、全部已被 C3.4 的 `sbox` 预设覆盖。**仓库内没有一份非标准 >64 项表的真实样本**。所以：

- 这条候选目前是**预防性**的，不是被某个样本逼出来的；
- 但 C2 的成本是「C 线映射 + 单测」，不改块/生成器/契约，收益是把一个已知不可运行的类别补上；建议做，但不必为它改平台面；
- 如果 owner 认为「没有样本就不做」，A 是可接受的保守解，但必须同时把诊断文案改成「该表未导入，生成代码不可运行」，否则用户会以为只是少了个块。

---

## 6. 若批准 C2：落地设计与验收

### 6.1 判据（伪代码）

```ts
// ir-decl.ts / ir.ts 共用一个 helper
function tableToIntList(elements: CExpr[], shape: number[] | undefined, line: number): IrExpr | null {
  if (elements.length <= MAX_LIST_ITEMS) return null;        // ≤64 仍走 lists_create_with
  const values: string[] = [];
  for (const element of elements) {
    const literal = integerLiteralText(element);             // num / -num；BigInt 处理 64 位
    if (literal === null) return null;                       // 含表达式/浮点 → 原诊断
    values.push(literal);
  }
  const dims = shape ?? [elements.length];
  if (!shapeSize(dims) || shapeSize(dims) > MAX_CELLS) return null;
  return { kind: 'intList', values, shape: dims, line };
}
```

- `integerLiteralText`：`num` 用十进制文本（十六进制用 `BigInt(text).toString(10)`，避免 `0xFFFFFFFFFFFFFFFF` 走 double 丢精度；`U`/`L` 后缀先剥掉）；`un('-')` 包一个 `num` 时加负号；其余返回 `null`。
- `shape`：`decl.arrayDims`（`flattenMultiDim` 打开时可用，`types.ts:152-153`）优先；否则 `[arraySize]`。`data_int_list` 的 `shape` 用 `x` 连接，如 `16x16`。
- 上限用 `shapeSize` / `MAX_CELLS` 判，不依赖块内 `loadExtraState` 的补/截（后者对程序化装入不设防）。

### 6.2 落点

| 层 | 文件 | 改动 |
|---|---|---|
| IR | `reverse/ast/ir-shared.ts` | 新增 `{ kind: 'intList'; values: string[]; shape: number[]; line?: number }`（纯增量，Python 路不产出） |
| 落块 | `reverse/ast/expr-blocks.ts` | `intList` → `{ type: 'data_int_list', extraState: { shape: shape.join('x'), data: values.join(',') } }` |
| C 局部 | `reverse/c/ir-decl.ts` | `>64` 有初值分支先试 `tableToIntList`；成功则 push assign 并 `stats.declInits += 1`；失败原诊断。顺便补局部 `sbox` 的 `declInits += 1` |
| C 全局 | `reverse/c/ir.ts` | 同上（`globalToIr`），保留 `stats.declInits += 1` |
| 文案 | `ir-decl.ts` / `ir.ts` | 失败时区分「含非整数字面量初值」与「超过数据表上限 65536」，不再统一说「列表块上限 64」 |
| 测试 | `tests/unit/ai-helper-reverse-c-table-limit.test.ts`（新） | 见 6.3 |

**不需要改**：`src/blocks/**`、`src/generators/**`、`docs/**`、`BLOCK-IO-CONTRACT.json`、工具计数；`data_int_list` 已注册、已入契约、已进工具箱。

### 6.3 验收（可逐条勾）

1. 65/176/256 项、局部/全局、全字面量 → 各有且仅有一个 `data_int_list`，生成 Python/JS 含 N 个值，`python3` 与 `node` 实跑返回首元素；块高 27 px。
2. `uint8_t T[16][16] = {{…}}` 非标准表 → 一个 `data_int_list`，`shape='16x16'`，生成扁平 256 项。
3. ≤64 项 → 仍是 `lists_create_with`（64 项用例逐字不变）。
4. 标准 AES 256 → 仍是 `sbox preset=aes`（不落数据表）。
5. >64 无初值局部 → 仍是 `[0]*N`；全局无初值行为不变（或另开一格，见 §7）。
6. 阴性对照：65 项含 `2+3` → 无 `data_int_list` + 诊断；65 537 项 → 无 + 诊断；255/257 项或含值 256 的表 → 不落 `sbox`（若同时扩展 C1 则按 C1 判据）。
7. V1：上述六组 `compareParity` 全绿；局部标准 `sbox` 的既有红点改为绿。
8. C1 parity：`ai-helper-reverse-c-parity.test.ts` 仍全过（`parseC` 未动；该文件现有两个用例：样本哈希与 KeyExpansion 的 V1 基线）。
9. C 线既有单测全过；`vue-tsc` / `eslint` 0；不改块/生成器，所以 `contract:check`、`verify:all` 的块计数不应变化。

### 6.4 待实测 / 待定

- **>2^53 的 JS 精度**：`data_int_list` 生成器只是把字符串拼进 `[...]`；Python 任意精度，JS 是 Number。`uint64_t K[80]`（SHA-512 常量）这类表在 JS 侧会丢精度。是「只保证 ±2^53」还是给 JS 生成 BigInt（`...n`），属于独立的数值口径，**待实测/待 owner 定**。
- **常量表达式初值**：`{ 1, 2+3 }`、对象宏名、`sizeof` 等目前不在「整数字面量」判据里；是否做常量折叠，**待实测**（parser 是否已把对象宏展开、是否保留 `text`）。
- **字符字面量**：`'A'` 的 AST 形态与值域**待实测**；若不稳，先不纳入。
- **十六进制外观**：`data_int_list` 按十进制校验/生成；`0x63` 会变成 `99`。若要求生成代码保留 hex 外观，需要另定格式（`data_int_list` 现在的 `auditShape` 只认十进制）。**待 owner 定**。
- **元素自身的窄化截断**：`uint8_t t[65] = {300}` 在 C 里是 44，数据表会照字面量存 300——这是 C3.8「裸字面量不掩码」的既有口径，不是本片引入；若要一起修，需单独立项。**待实测/待定**。
- **`data_int_list` 在 256/65 项下的表格编辑性能**：块本身有 65 536 格上限与实测记录（`grid-shape.ts:10-25`），但 C 表场景的 CSV 导入/编辑未做真浏览器验收；**待实测**。
- **面板诊断文案/阻断**：当前面板是否把「表不落块」显示成阻断、是否允许继续 Load/Generate，未在真浏览器复核；**待实测**。
- **全局无初值数组**：C 静态存储期零初始化，现在无块无诊断（§2.6）；是否顺手补 `[0]*N`，**待 owner 定**。

---

## 7. 需要 owner 拍板的三件事

1. **是否批准 C2**（推荐）；若否，A 是否接受「表不导入 + 生成代码不可运行」并升级诊断文案。
2. **JS 的整数精度边界**：只承诺 ±2^53，还是为 `data_int_list` 增加 BigInt 生成；这会影响 `uint64_t` 表的可用性。
3. **是否顺手补全局无初值数组**：它与本提案同属「C 数组 → 块」的口径，但会扩大切片；建议单独一格，不在 C2 里夹带。

---

## 8. 复现与证据索引

| 文件 | 内容 |
|---|---|
| `.gate-logs/proposal-table/vitest.config.ts` | 只跑本目录探针的临时配置（根目录 alias 与仓库一致） |
| `.gate-logs/proposal-table/table-limit-readings.test.ts` | 65/176/256、局部/全局、嵌套、无初值、标准表、sbox 任意 256、`lists_create_with` 176/300 |
| `.gate-logs/proposal-table/parity-readings.test.ts` | 现状 / 模拟 `lists_create_with` / 模拟 `sbox` 的 V1 与代码 dump |
| `.gate-logs/proposal-table/option-c-data-list.test.ts` | C2 六组：V1、Python/JS 代码、运行、连接检查 |
| `.gate-logs/proposal-table/option-d.test.ts` / `option-d-parity.test.ts` | D 的 708 块、176 行代码、V1 红行 |
| `.gate-logs/proposal-table/render-measure.test.ts` | 列表块 64/176/256/1024 与 `sbox` 的块高 |
| `.gate-logs/proposal-table/data-int-list*.test.ts` | `data_int_list` 65/176/256 与 16×16 的块高/生成 |
| `.gate-logs/proposal-table/sbox-176.test.ts` | `sbox` 176 项机械可用 |
| `.gate-logs/proposal-table/local-sbox-parity.test.ts` | 局部标准 `sbox` 的 V1 红点（`assignments 1 vs 0`） |
| `.gate-logs/proposal-table/readings.json` / `parity.json` / `dumps.json` | 机器读数 |
| `.gate-logs/proposal-table/code/` | 生成代码（`local-64/176/256`、`global-176`、`option-c-*`、`option-d-176`） |

关键行号索引（以下路径省略 `src/services/ai-helper/reverse/`）：

- `MAX_LIST_ITEMS`：`ast/ir-shared.ts:146`；C 局部 `c/ir-decl.ts:62-71`；C 全局 `c/ir.ts:139-148`；C 无初值 `c/ir-decl.ts:83-108`；Python 字面量 `ast/ir-expr.ts:104-105`；Python 推导式 `ast/ir-comprehension.ts:203`；模板路 `core/comprehension.ts:38,175`；文案 `diagnostics.ts:31`。
- `lists_repeat`：`ast/expr-blocks.ts:140-150`；Blockly 定义/生成器 `node_modules/blockly/blocks_compressed.js:127`、`python_compressed.js:142`、`javascript_compressed.js:183`。
- `sbox`：`src/blocks/sbox/sbox.ts:63-151`（定义）、`:156-168`（save）、`:171-191`（load）、`:194-208`（mutation）、`:251-267`（shape）；生成器 `src/generators/python/sbox/sbox.ts:1-30`、`src/generators/javascript/sbox/sbox.ts:1-30`。
- `data_int_list`：`src/blocks/data/int-list.ts:58-91`（定义）、`:174-195`（序列化）；生成器 `src/generators/python/index.ts:39-44`、`src/generators/javascript/index.ts:39-44`；上限 `src/constants/grid-shape.ts:14-46`；工具箱 `src/utils/toolbox-config.ts:53`；契约 `docs/blocks/BLOCK-IO-CONTRACT.json:2124`。
- `lists_create_with` mutator：`node_modules/blockly/blocks_compressed.js:130-135`。
- 既有 V1 红点：`c/ir-decl.ts:56-61`（缺 `declInits`）vs `c/ir.ts:133-138`（有）；`RESULTS.md:5814`（不把任意表塞 `sbox`）；`RESULTS.md:6718`（本候选）。
