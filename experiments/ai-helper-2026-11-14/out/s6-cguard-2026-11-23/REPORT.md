# S7 · C3.61 五类「不支持构造」诊断完备性取证

日期：2026-11-23
任务：task-2（S7）
范围：`src/services/ai-helper/reverse/c/`、`tests/fixtures/ai-helper-reverse-c/c361/`、
`tests/unit/ai-helper-reverse-c-c361-unsupported.test.ts`、本报告目录。
基线：C 线 55 文件 / 417 例（任务给定，本轮实测复核一致）。

## 0. 结论（先行）

1. **没有静默吞，也没有行号错。** 五类样本各跑 `parseC`（子集口径）与
   `cSourceToWorkspace`（工作区入口），每一类的构造要么带行号的诊断、要么真的落成列表读写块。
2. **子集口径五类全有诊断**：`pointer` / `multi-dim-array` / `aggregate-type` /
   `member-access` 的 code 与行号逐条对得上（见 §1 对照表）。
3. **工作区口径 3/5 仍诊断，2/5 已被后续切片承接**：
   - 解引用 `*p`、标量取址 `&x`、多级指针 `**` —— 仍逐条诊断，函数体/语句被丢弃时用户能被告知；
   - 多维数组 `b[2][2]` —— C3.10 / C3.16 已按行主序摊平，38 块，生成 Python 跑出 `10` = gcc；
   - struct 成员访问 `.` / `->` —— C3.38 / C3.43 已按字段顺序摊平，20 块，生成 Python 跑出 `3` = gcc。
   这两类不是「静默吞」，是真承接；用户侧文档 `docs/guides/AI-HELPER.md` 与 `.en.md`
   已经写成「支持」，与实际一致。
4. **切片文档有一句过期**：`experiments/ai-helper-2026-11-14/proposals/C-ASSEMBLER-SLICE.md`
   §4「指针、数组与 struct」（第 313–315 行）仍写「多维数组（`b[2][2]`）、struct 成员访问
   （`.` / `->`）仍不支持并逐条诊断」。这句在 C3.10/C3.16/C3.38/C3.43 落地后已不成立
   （**只对子集默认口径成立，对工作区入口不成立**）。该文件不在本任务写范围，未改；由 lead
   决定是否同步。
5. **源码零改动**：没有需要补的诊断，`src/services/ai-helper/reverse/c/` 未改一个字节；
   变异只为证明单测会红，还原后 sha256 与变异前逐字节相同（见 §4）。

## 1. 承诺 vs 实测对照表

「子集口径」= `parseC(source)` 默认选项（C1 parity / P3 落盘基线，切片文档那句话的对象）。
「工作区口径」= `cSourceToWorkspace(source)`（入口打开 `flattenMultiDim` / `flattenStructs` /
`expandMacros` 等，用户实际看到的那条路）。

| # | 类别 | 切片文档承诺 | 子集口径实测（code@行 / 条数） | 工作区口径实测（诊断 / 块数） | 判定 |
|---|---|---|---|---|---|
| 1 | 解引用 `*p` | 不支持并逐条诊断 | `pointer@3`「不支持指针运算 *」；另 `pointer@2` 是单级指针形参（入口按已承接过滤） | 诊断 `line 3 不支持指针运算 *`；1 块（只剩签名，函数体丢弃但有告知） | **成立** |
| 2 | 取址 `&x`（标量操作数） | 不支持并逐条诊断 | `pointer@6`「不支持指针运算 &」；`pointer@2` 同上 | 诊断 `line 6 不支持指针运算 &`；3 块 | **成立**（仅标量取址；列表型 `&st` / `&a[i]` 已由 C3.43 承接） |
| 3 | 多级指针 `**` | 不支持并逐条诊断 | `pointer@2`「不支持多级指针参数」+ `pointer@3`「不支持指针运算 *」 | 诊断 `line 2 不支持多级指针参数`、`line 3 不支持指针运算 *`；1 块 | **成立** |
| 4 | 多维数组 `b[2][2]` | 不支持并逐条诊断 | `multi-dim-array@3`「不支持多维数组」 | 无「不支持多维数组」诊断（仅一条局部数组零初值 drift）；**38 块**，`python3 dims_sum()=10` = gcc `10` | **承诺过期**：C3.10/C3.16 已承接 |
| 5 | struct 成员访问 `.` / `->` | 不支持并逐条诊断 | `aggregate-type@2`「不支持 struct 声明」+ `member-access@9/@10/@11` | 无「不支持结构体成员访问」诊断（仅一条局部数组零初值 drift）；**20 块**，`python3 member_sum()=3` = gcc `3` | **承诺过期**：C3.38/C3.43 已承接 |

补充（同一份 `member-access` 样本的默认口径）：`typedef` 被拒后，`pair p;` 还会多一条
`parse-error@8`（「期望 punct ;，实际 ident "p"」）。行号正确、不是静默，但属于恢复期噪声：
用户读到的是一句通用语法错误，而不是「这个类型是结构体别名，当前口径不承接」。
记为下一候选（§7），本轮不改。

逐条原始读数见 `logs/c361-workspace-evidence.log`。

## 2. 样本与 gcc 对照

样本目录：`tests/fixtures/ai-helper-reverse-c/c361/<类别>/{sample.c,driver.c}`，全部可编译。

| 类别 | sample.c 构造行 | gcc 16.2.1 实跑读数 |
|---|---|---|
| `deref` | 第 3 行 `return *p;` | `7 9` |
| `address-of` | 第 6 行 `addr_note(&x);` | `42` |
| `multilevel-pointer` | 第 2 行 `unsigned char **pp`、第 3 行 `**pp = value;` | `53` |
| `multidim` | 第 3 行 `unsigned char b[2][2];` | `10` |
| `member-access` | 第 2 行 `typedef struct {`、第 9–11 行 `p.a` / `p.b` | `3` |

命令（每个类别各跑一次）：

```
gcc -std=c11 -O1 tests/fixtures/ai-helper-reverse-c/c361/<类别>/sample.c \
    tests/fixtures/ai-helper-reverse-c/c361/<类别>/driver.c -o .tmp-build/c361-check \
  && ./.tmp-build/c361-check
```

完整输出见 `logs/c361-gcc.log`。

## 3. 阴性对照单测

文件：`tests/unit/ai-helper-reverse-c-c361-unsupported.test.ts`（125 行，11 例）。

- 第一组 5 例：子集口径逐类断言「诊断存在 + code 正确 + 行号正确」：
  - `pointer` / `不支持指针运算 *` → 行 `[3]`；
  - `pointer` / `不支持指针运算 &` → 行 `[6]`；
  - `pointer` / `不支持多级指针参数` → 行 `[2]`，`pointer` / `不支持指针运算 *` → 行 `[3]`；
  - `multi-dim-array` → 行 `[3]`，message `不支持多维数组`；
  - `aggregate-type` → 行 `[2]`，`member-access` → 行 `[9,10,11]`。
- 第二组 6 例：工作区口径不静默：
  - 解引用 / 标量取址 / 多级指针：断言 `(line, detail)` 精确在列；
  - 多维数组 / struct 成员访问：断言**没有**对应的「不支持」诊断，且块里确有
    `lists_setIndex` / `lists_getIndex`（防止「块没了又没诊断」的静默退化）；
  - 总断言「五类都不静默」：逐类检查 `诊断 || 构造落块`，任一侧退化即红。

基线 → 结果：**55 文件 / 417 例 → 56 文件 / 428 例**（+1 文件 / +11 例）。
（中途带 3 个临时探针跑出 58 文件 / 420 例，正好等于 55/417 + 3 探针文件/3 例，
可反推基线读数一致；探针已删除。）

## 4. 变异记录

目标：证明阴性对照真的会红，而不是恒绿。

| 变异 | 删除的诊断 | 结果 | 失败项 |
|---|---|---|---|
| M1 | `parser.ts:141` `this.diag.unsupported(t.line, 'pointer', \`不支持指针运算 ${t.value}\`);` | **6 failed / 5 passed** | 子集：解引用、取址、多级指针；工作区：解引用、多级指针；总断言「五类都不静默」 |
| M2 | `parser-param.ts:33` `this.diag.unsupported(starLine, 'pointer', '不支持多级指针参数');` | **3 failed / 8 passed** | 子集：多级指针；工作区：多级指针；总断言「五类都不静默」 |

M1 的失败信息（节选，完整见 `logs/c361-mutation-m1.log`）：

```
AssertionError: expected [] to deeply equal [ 3 ]        # 解引用子集
AssertionError: expected [] to deeply equal [ 6 ]        # 取址子集
AssertionError: expected [] to deeply equal [ 3 ]        # 多级指针的 * 子集
AssertionError: expected [] to deeply equal contain [ 3, '不支持指针运算 *' ]
AssertionError: expected { dir: 'deref', silent: true } to deeply equal { dir: 'deref', silent: false }
```

M2 的失败信息（节选，完整见 `logs/c361-mutation-m2.log`）：

```
AssertionError: expected [] to deeply equal [ 2 ]        # 多级指针形参子集
AssertionError: expected [ [ 3, '不支持指针运算 *' ], …(1) ] to deep equally contain [ 2, '不支持多级指针参数' ]
AssertionError: expected { dir: 'multilevel-pointer', …(1) } to deeply equal { dir: 'multilevel-pointer', …(1) }
```

还原证明（`cp -p` 备份回写，`cmp` 逐字节 + sha256）：

```
BEFORE parser.ts       98fe477b79800c9b1befbdd8368e81ce452609ccd84219b6e59093393845e15c
AFTER  parser.ts       98fe477b79800c9b1befbdd8368e81ce452609ccd84219b6e59093393845e15c
BEFORE parser-param.ts 477cdfd6ab9d6049943bb2c03e79bf2e767ac8d12170a3c19efdbf5ec31791dd
AFTER  parser-param.ts 477cdfd6ab9d6049943bb2c03e79bf2e767ac8d12170a3c19efdbf5ec31791dd
M1 restore cmp: identical
M2 restore cmp: identical
```

还原后复跑：**11 passed (11)**（`logs/c361-mutation-restored.log`）。
`git diff --stat src/services/ai-helper/reverse/c` 只看得到另一会话早已改动的 `macros.ts`，
`parser.ts` / `parser-param.ts` 无 diff。

## 5. 必须实跑的命令与真实输出

完整日志在 `logs/`，下面贴关键行。

### 5.1 `npx vitest run tests/unit/ai-helper-reverse-c-*.test.ts`

```
 Test Files  56 passed (56)
      Tests  428 passed (428)
```

### 5.2 gcc 对照（五类各一次）

```
deref => 7 9
address-of => 42
multilevel-pointer => 53
multidim => 10
member-access => 3
```

### 5.3 `npx eslint src/services/ai-helper/reverse/c tests/unit`

```
eslint rc=0
```

### 5.4 `npx vue-tsc --noEmit`

```
vue-tsc rc=0
```

### 5.5 `docs:index:check` 状态（只报告，不重建）

**红**：

```
DOC_INDEX_CHECK fail: Markdown 索引过期：语料 447 篇摘要 5a28c29dec0ccf61 ≠ 索引 447 篇 61cef324f7b435ee → npm run docs:index
```

不是本轮造成的：本任务没有改 `docs/**`，索引差异来自工作区里其它会话已修改的
`docs/guides/AI-HELPER{,.en}.md` 与 `docs/standards/*`（`git status` 可见）。
本报告的 Markdown 落在 `experiments/`，不进入 `docs/**` 语料。按任务要求未跑
`npm run docs:index`，由 lead 合并后统一重建。

## 6. 改了哪些文件（逐文件）

**新增（全部在允许路径内）**

- `tests/fixtures/ai-helper-reverse-c/c361/deref/{sample.c,driver.c}`（4 / 9 行）
- `tests/fixtures/ai-helper-reverse-c/c361/address-of/{sample.c,driver.c}`（7 / 15 行）
- `tests/fixtures/ai-helper-reverse-c/c361/multilevel-pointer/{sample.c,driver.c}`（4 / 11 行）
- `tests/fixtures/ai-helper-reverse-c/c361/multidim/{sample.c,driver.c}`（9 / 8 行）
- `tests/fixtures/ai-helper-reverse-c/c361/member-access/{sample.c,driver.c}`（12 / 8 行）
- `tests/unit/ai-helper-reverse-c-c361-unsupported.test.ts`（125 行，11 例）
- 本报告目录（`REPORT.md`、`commands.log`、`logs/*.log`）

**修改**

- 无。`src/services/ai-helper/reverse/c/` 零改动（§4 的 sha256 与 `git diff` 证明）。
- `docs/guides/AI-HELPER.md` / `.en.md` 未改：实测与文档一致，不需要改断言句。
  切片文档的过期句不在写范围，见 §0 第 4 条。

**未触碰**（任务点名的他人未提交改动）：`.gitignore`、`RULES.md`、`eslint.config.js`、
`.codestable/audits/2026-11-16-v2.0.0-freeze/README.md`、`组会报告-2026-11-19.md`。
未写 `RESULTS.md`，未跑 `verify:all` / `docs:index`，未 git 提交。

## 7. 剩余边界与下一候选

1. **文档口径**：`C-ASSEMBLER-SLICE.md` §4 第 313–315 行需要把「多维数组、struct 成员访问
   仍不支持」改成「子集默认口径仍不支持；工作区入口已由 C3.10/C3.16/C3.38/C3.43 承接」，
   或加交叉引用。这是本轮唯一需要 lead 处置的「承诺与实测不符」。
2. **`member-access` 默认口径的恢复期噪声**：`aggregate-type` 拒掉 typedef 后，`pair p;`
   落 `parse-error@8`。下一候选：对「已诊断为结构体别名的类型名」在使用处记一条
   `aggregate-type`（带别名与行号），而不是通用语法错误；判据仍在 `parser-decl.ts` /
   `parser-spec.ts`，不需要动 `parser.ts` 结构。
3. **工作区入口的 `&x` 边界**：标量 `&x` 与标量成员 `&st.a` 仍诊断；列表型
   `&st` / `&a[i]` / `&p->vec[i]` 已承接（C3.43）。本轮样本只锁了标量 `&x`，列表型由既有
   C3.43 单测守。
4. **解引用 `*p` 的边界**：只有「指向多维缓冲区的 `(*p)[i][j]`」被承接（C3.10/C3.16）；
   标量指针 `*p` 仍诊断。本轮 `deref` 样本锁的是标量指针，边界与文档一致。
5. **C 线全量套件**：56 文件 / 428 例全绿；本轮不新增块类型、不改 parser 结构。

## 8. 命令与日志索引

| 日志 | 内容 |
|---|---|
| `logs/c361-vitest.log` | C 线全量 56 文件 / 428 例 |
| `logs/c361-gcc.log` | 五类样本 gcc 实编实跑 |
| `logs/c361-eslint.log` | eslint rc=0 |
| `logs/c361-vue-tsc.log` | vue-tsc rc=0 |
| `logs/c361-workspace-evidence.log` | 五类 parseC / 工作区诊断 + 块数 + Python 同值 |
| `logs/c361-mutation-m1.log` | M1 变异 6 failed |
| `logs/c361-mutation-m2.log` | M2 变异 3 failed |
| `logs/c361-mutation-restored.log` | 还原后 11 passed |
| `logs/c361-docs-index-check.log` | docs:index:check 红（非本轮） |
