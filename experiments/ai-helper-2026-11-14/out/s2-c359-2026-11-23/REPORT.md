# C3.59：对象式宏体浮点字面量（2026-11-23）

## 病因

对象式宏只替换整数字面量或可求值的整数常量表达式，`#define R 2.5` 因此保留为标识符，不能进入解析器已有的 `floatnum` 分支，无法报告 `float-literal`。

## 分层做法

| 层 | 落点 | 内容 |
|---|---|---|
| 宏判据 | `src/services/ai-helper/reverse/c/macros.ts` | 复用 `lex`，仅当整个去边空白的宏体恰为一个无后缀 `floatnum` token 时原文替换；词法错误沿原判据回退 |
| 词法 / 解析 / 文案 | `lexer.ts` / `parser-postfix.ts` / `syntax.ts` | 不修改；替换文本走已有 `floatLiteralMessage`，与直接字面量同源 |
| IR / 落块 | 不修改 | 浮点仍为 unsupported，不假装承接其值 |
| 面板 | `cSourceToWorkspace` 既有入口 | 沿用解析诊断，测试核对 `reason` 与 `detail` |
| 文档 | 中英文 AI Helper 指南 | 各补一句无后缀对象式浮点宏的诊断行为 |

## 判据与实跑证据

| 判据 / 命令 | 实际输出或断言 |
|---|---|
| `npx vitest run tests/unit/ai-helper-reverse-c-macro-float.test.ts` | 1 文件、13 例通过；整数宏零诊断；`2.5` 宏与直接字面量消息相等；`.5`、`1e3`、`0x1p3`；多 token、符号、后缀、函数式宏阴性；面板 reason/detail 同源 |
| `gcc -std=c11 -O1 tests/fixtures/ai-helper-reverse-c/c359/sample.c tests/fixtures/ai-helper-reverse-c/c359/driver.c -o /tmp/ciphercat-c359-s2b && /tmp/ciphercat-c359-s2b` | `7`，退出码 0 |
| 上述新增测试中的 `cSourceToWorkspace` → Blockly 序列化载入 → `pythonGenerator.workspaceToCode` → `python3 -c` | `plain(3, 4)` 的断言输出 `7`；同一样本浮点宏诊断存在。该测试经面板使用的服务入口，并非真实浏览器操作 |
| `npx vitest run tests/unit/ai-helper-reverse-c-*.test.ts` | 收尾复跑：`Test Files 55 passed (55)`、`Tests 407 passed (407)`，`VITEST_EXIT=0`，包含新增 13 例 |
| `npx eslint src/services/ai-helper/reverse/c tests/unit` | 退出码 0，0 error / 0 warning |
| `npx vue-tsc --noEmit` | 并行修改中的缺失导入修复后收尾复跑：无错误输出，`TSC_EXIT=0` |
| `wc -l src/services/ai-helper/reverse/c/macros.ts src/services/ai-helper/reverse/c/parser.ts src/services/ai-helper/reverse/c/types.ts tests/unit/ai-helper-reverse-c-macro-float.test.ts` | 322 / 252 / 16 / 60 行；现场 parser/types 已拆分，与 §142 的旧读数不同，未修改二者 |

## 边界与下一步

- 这是诊断而非浮点运算支持：样本中只对未受影响的整数函数 `plain` 做 gcc / Python 值比较，不声称浮点函数等价。
- 函数式宏、多 token 宏、带符号宏体与带后缀浮点宏保留既有行为；浮点后缀支持若需扩面，应另立切片。
- 判据沿用现有词法器而非验证完整 C 标准的浮点语法；例如 C3.58 已记录的十六进制无指数形式仍只是词法层判定，不声称其为合法 C。
- 未操作真实浏览器；上面的面板证据是入口服务、Blockly 载入和生成器的自动化验证。
