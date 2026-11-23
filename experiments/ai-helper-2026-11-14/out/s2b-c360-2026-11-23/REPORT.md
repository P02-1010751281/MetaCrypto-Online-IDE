# S2b C3.60：带符号 / 带后缀的浮点宏体（2026-11-23）

## 0. 结论

对象式宏体是**一个完整的浮点字面量**（可带正负号，可带 `f` / `F` / `l` / `L` 后缀）时，宏展开层按原文替换，
解析层因此产出与直接书写**同一条** `float-literal` 诊断（`code` / `kind` / 文案逐字相同，行号指向宏调用行）。

- `#define NEG -2.5`、`#define POS +2.5`、`#define F 2.5f`、`#define E 1e3` 现在都不再留成未定义变量。
- 只改 `macros.ts` 的对象式宏可替换判据；`lexer.ts` / `parser.ts` / `types.ts` 一行未动。
- C 线套件 55 文件 / 417 例全绿（基线 §145 为 55 / 407，本片 +10 例，文件数不变）。
- 整数宏（`N 5`、`BIG 123456789012345`）、多 token 表达式宏（`(2.5)`、`2.5 + 1`）、函数式宏
  （`FN(x) 2.5`）、带空格的 `- 2.5` 与非法宏体（`1e`、`2.5 xyz`）行为不变。

## 1. 做法

| 层 | 落点 | 内容 |
|---|---|---|
| 判据 | `src/services/ai-helper/reverse/c/macros.ts:46-64`（`isFloatLiteralBody`） | 复用 `lex`：宏体切出的非 `eof` token 要么是 1 个 `floatnum` 且 `value === body`，要么是「`+` / `-` 标点 + `floatnum`」且两者拼接**正好等于**原文。`-2.5` 在词法层是两个 token（`-` 与 `2.5`），这里在宏展开层拼回原文再判定，**不改 lexer 的 token 边界** |
| 接入 | `src/services/ai-helper/reverse/c/macros.ts:236-239` | 把原来「无后缀单 token」的内联判定换成 `isFloatLiteralBody`，仍在 `LITERAL_BODY_RE`（整数）之后；命中即 `out += literal` 并记入 `expanded`，后续诊断由解析层按 `float-num` 生成 |
| 后缀 | 同上 | 旧判据的 `!/[fFlL]$/` 排除删除：后缀是 `floatnum` token 的一部分（`2.5f` / `2.5L` / `.5F` 均整段切出），替换后解析层文案自然带出后缀 |
| 符号 | 同上 | 替换文本就是宏体原文（`-2.5`），解析层按 C 的一元运算符处理：诊断文案是常量原文 `2.5`，与直接写 `return -2.5;` 完全一致（见 §2 的「直接书写」列） |
| 单测 | `tests/unit/ai-helper-reverse-c-macro-float.test.ts` | 原 C3.59 describe 保留并把 `2.5f` / `2.5L` / `-2.5` 从「不改变宏体」移入阳性；新增 C3.60 describe：8 种写法 ×「展开文本 + 宏诊断 = 直接书写诊断 + 文案」、面板同源、整数大数、函数式宏、样本差分 |
| 样本 | `tests/fixtures/ai-helper-reverse-c/c360/{sample.c,driver.c}` | 四个浮点宏 + `N 5` + `BIG 123456789012345`；未受影响的整数函数 `plain(3, 4)` 供 gcc 与生成 Python 做值比较 |
| 文档 | `docs/guides/AI-HELPER.md` / `.en.md` | C3.59 那句改为「单个浮点字面量（可带正负号与 `f` / `F` / `l` / `L` 后缀）……符号按 C 的一元运算符处理，文案带常量原文」，中英各一句 |

## 2. 阳性对照（宏体 → 展开文本 → 诊断）

`source(body)` = `#define R ${body}\nint f(void) { return R; }`；`direct(body)` = `int f(void) { return ${body}; }`。
全部用例断言：宏只有 **1 条** `float-literal`（`kind: unsupported`，`line: 2`），且 `macro[0].message === direct[0].message`。

| 宏体 | 展开后的第 2 行 | 诊断文案 | 直接书写的诊断文案 |
|---|---|---|---|
| `-2.5` | `int f(void) { return -2.5; }` | `浮点字面量 2.5 不在子集` | 同左（`-` 是一元运算符，常量原文是 `2.5`） |
| `+2.5` | `int f(void) { return +2.5; }` | `浮点字面量 2.5 不在子集` | 同左 |
| `2.5f` | `int f(void) { return 2.5f; }` | `浮点字面量 2.5f 不在子集` | 同左 |
| `2.5L` | `int f(void) { return 2.5L; }` | `浮点字面量 2.5L 不在子集` | 同左 |
| `1e3` | `int f(void) { return 1e3; }` | `浮点字面量 1e3 不在子集` | 同左 |
| `-1.5e-3f` | `int f(void) { return -1.5e-3f; }` | `浮点字面量 1.5e-3f 不在子集` | 同左 |
| `.5F` | `int f(void) { return .5F; }` | `浮点字面量 .5F 不在子集` | 同左 |
| `-0x1p3` | `int f(void) { return -0x1p3; }` | `浮点字面量 0x1p3 不在子集` | 同左 |

面板同源：`cSourceToWorkspace(source('-2.5'))` 的 `state.diagnostics` 为 1 条
`{ reason: 'unsupported', detail: '浮点字面量 2.5 不在子集' }`。

## 3. 阴性对照

| 用例 | 断言 | 结果 |
|---|---|---|
| `#define N 5` | 展开为 `return 5;`，`parseC` 诊断 `[]` | 通过 |
| `#define BIG 123456789012345` | 展开为 `return 123456789012345;`，诊断 `[]`（整数宏行为不变） | 通过 |
| `#define EXPR (2.5)` | 不展开（`return R;`），不误伤 | 通过 |
| `#define FN(x) 2.5` | 定义处 `parseC('#define FN(x) 2.5\n')` 诊断 `[]`；调用 `FN(1)` 展开为 `return 2.5;` 并只有 1 条 `float-literal`（line 2） | 通过 |
| `2.5 + 1` / `(2.5)` / `- 2.5` / `1e` / `2.5 xyz` | 均不展开（保留 `R`） | 通过 |

`- 2.5`（符号与字面量之间带空格）刻意不认：它是「一元运算符 + 常量」的表达式，不是单个浮点字面量，
保留为变量名交回原判据，见 §5。

## 4. 命令与真实输出

### 4.1 本片单测

```text
$ TMPDIR=$PWD/.tmp-build/c360 npx vitest run tests/unit/ai-helper-reverse-c-macro-float.test.ts
 Test Files  1 passed (1)
      Tests  23 passed (23)
```

（C3.59 为 13 例，本片 +10 例。）

### 4.2 C 线全套

```text
$ TMPDIR=$PWD/.tmp-build/c360 npx vitest run tests/unit/ai-helper-reverse-c-*.test.ts
 Test Files  55 passed (55)
      Tests  417 passed (417)
```

（任务给的上限基线：55 文件 / 407 例；本片 0 个新测试文件、+10 例。）

### 4.3 gcc 差分（只比较未受影响的整数函数 `plain`）

```text
$ gcc --version | head -1
gcc (GCC) 16.2.1 20260810
$ gcc -std=c11 -O1 tests/fixtures/ai-helper-reverse-c/c360/sample.c \
      tests/fixtures/ai-helper-reverse-c/c360/driver.c -o .tmp-build/c360/c360-check
GCC_RC=0
$ ./.tmp-build/c360/c360-check
7
RUN_RC=0
```

同一份样本经 `cSourceToWorkspace` 载入、`pythonGenerator` 生成后，`python3 -c "<code>\nprint(plain(3, 4))"`
输出 `7`（由 §4.1 的 `样本经面板载入生成 Python，与 gcc 驱动一致` 一例断言）：**gcc 与生成 Python 在 `plain(3, 4)` 上同值**。
生成代码里不出现 `2.5`（浮点表达式所在语句按 unsupported 丢弃，不静默改值）。

### 4.4 lint / 类型

```text
$ TMPDIR=$PWD/.tmp-build/c360 npx eslint src/services/ai-helper/reverse/c tests/unit
ESLINT_RC=0        # 0 errors / 0 warnings，无输出

$ TMPDIR=$PWD/.tmp-build/c360 npx vue-tsc --noEmit
TSC_RC=0
```

### 4.5 文档索引（**收口项，未写**）

改两份指南后 `docs:index:check` 会因语料摘要变化而红：

```text
$ TMPDIR=$PWD/.tmp-build/c360 npm run docs:index:check
DOC_INDEX_CHECK fail: Markdown 索引过期：语料 447 篇摘要 61cef324f7b435ee ≠ 索引 447 篇 fa4b221a08ad3456 → npm run docs:index
DOCINDEX_RC=1
```

已实测：把本片那句换回 C3.59 原文后 `DOC_INDEX_CHECK ok（Markdown 语料摘要一致，副索引无更新）`，
即这份红是本片改指南引起的。`npm run docs:index` 会写 `src/services/ai-helper/doc-index.json` 与
`experiments/ai-helper-2026-11-14/out/doc-index.json`，两处都在本片写作用域之外（且当前已有他人未提交改动），
**留给 lead 收口时执行**；本片没有跑 `verify:all`、没有提交。

## 5. 边界

- **诊断 ≠ 承接**：浮点值仍不落块。字面量所在表达式产 `unsupported-expr`，语句被丢弃；函数签名与其余语句保留
  （样本里 `five` 的 `return 5`、`plain` 的 `a + b` 都在）。
- **差分只对整数函数**：`plain(3, 4)` 是样本里唯一做值比较的函数；不声称浮点函数（`negated` / `positive` /
  `suffixed` / `exponent`）与 gcc 等价。
- **符号不是常量的一部分**：C 里 `-2.5` 是「一元 `-` + 常量 `2.5`」，所以诊断文案带的是常量原文 `2.5`；
  宏诊断与直接书写逐字相同，但不含 `-` 号（要含符号就得改解析层的文案，那是本片禁区）。
- **带空格的 `- 2.5` 不展开**：它不是一个浮点字面量，保留为变量名（与 `2.5 + 1` 同一处理）。
- **文本替换的 token 粘贴边界**：宏体带符号时，`-NEG` 这类紧贴写法展开成 `--2.5`（`--` 是自减 token）。
  与既有整数宏（`-N` → `-5`、`- -N` → `--5`）同源，属文本替换层的既有口径，不在本片扩面。
- **十六进制浮点仍只按词法认**：`0x1p3` / `-0x1p3` 报一条 `float-literal`，不声称它是合法 C 的完整校验。
- **文件行数**：`macros.ts` 337 行、单测 123 行，均在 500 行内；`parser.ts` / `types.ts` 未改。
- **面板证据**：来自服务入口 + Blockly 载入 + 生成器的自动化路径，不是真实浏览器操作（沿用 §145.3 口径）。

## 6. 下一候选

1. 宏体是**浮点常量表达式**（`#define HALF (1.0 / 2.0)`、`#define E (1e3)`）：当前按「求不出来的整数常量表达式」
   保留为变量名。要覆盖需在宏展开层判定「整个体只由浮点字面量与运算符组成」，并决定换原文还是按 `unsupported` 丢整条。
2. 带空格的符号（`#define NEG - 2.5`）：需要把「一元运算符 + 单个字面量」也认成字面量，同时保持
   `2.5 + 1` 这类真表达式不误伤——建议与候选 1 合并成一条「宏体是纯浮点表达式」的判据。
3. §139.3 留下的 `workspace` 单文件字段与入口文件清单冲突时以哪份为准（仍待 owner 裁）。
