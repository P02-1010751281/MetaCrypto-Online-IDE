# B 线分母：8 份公有领域单文件 C 实现

这个目录回答一个问题：**产品侧的反翻译管线（`cSourceToWorkspace`）拿到真实 C 代码，能转出多少？** 在它之前，`reverse/c/` 只有 57 个构造级单测与 6 份自选切片，9k 行代码给不出一个通过率。

## 取样口径

- 全部是**公有领域**实现（Unlicense / 作者声明的 restriction-free / public domain），原样保存、不改一行；
- 不做人工「转出/部分/拒绝」判定——诊断层已经分好类，人再记一遍只会引入口径漂移；
- `manifest.json` 的 `sha256` 是「跑的是哪一份」的唯一事实源，不符即拒绝跑分；
- `includes` 用 `{as, file}`：`as` 是源文件里 `#include "…"` 的**原样写法**，`file` 是本目录下的同名副本。用本地副本名当键会静默不展开（2026-12-01 实测踩过，会把「结构体在头文件里」算成「不认识的类型」）。

## 复现

```sh
npm run reverse:denominator
```

输出 `out.json`（逐文件读数 + 构造分档）。

## 读数（2026-12-01）

| 样本 | 行数 | 块 | 函数（落成/解析到） | 解析层 unsupported | 判据 |
|---|---|---|---|---|---|
| kokke-aes | 573 | 15 | 12/12 | 51 | partial |
| bconte-aes | 1096 | 27 | 24/24 | 171 | partial |
| bconte-sha256 | 159 | 5 | 4/4 | 20 | partial |
| bconte-sha1 | 150 | 4 | 4/4 | 20 | partial |
| bconte-md5 | 190 | 4 | 4/4 | 84 | partial |
| bconte-des | 270 | 13 | 5/5 | 27 | partial |
| bconte-blowfish | 270 | 2 | 0/0 | 48 | partial |
| tweetnacl | 810 | 54 | 39/39 | 117 | partial |
| **合计** | **3518** | **124** | **92/92** | **538** | **0 完整 / 8 部分** |

## 构造分布（按「挡住多少份文件」排序）

| 构造 | 挡住文件 | 次数 |
|---|---|---|
| `drift:implicit-narrowing`（语义漂移，不阻断） | 7/8 | 141 |
| `preprocessor/system-header`（`<stdlib.h>` 等，预期不展开） | 7/8 | 22 |
| `pointer` | 6/8 | 183 |
| `unsized-array`（`const BYTE data[]` 形参） | 6/8 | 99 |
| `parse-error/statement-break` | 4/8 | 5 |
| `macro-expand` | 3/8 | 100 |
| `parse-error/signature-break` | 3/8 | 50 |
| `parse-error/unknown-decl-type` | 3/8 | 28 |
| `aggregate-type` | 3/8 | 19 |
| `member-pointer-arith` | 3/8 | 12 |
| `multi-dim-array` | 2/8 | 15 |

完整表见 `out.json` 的 `codes`。

## 这份分母不能说明什么

- 它比的是「诊断分类」，**不是「转出的代码跑得对不对」**：工作区没有跑过官方向量。真要判正确性，得先经 `verify-demo` 生成 Python、再为每个函数签名手写向量驱动（P3 的 6 份切片为此写了 1,495 行脚本）。
- 8 份样本全是「教科书实现」，不含多文件工程、宏密集的嵌入式代码、平台相关类型；分布只能代表这一档代码。
- 样本量小（8），任何一档的排名都可能因为换一份样本而变；结论只用于排序切片优先级，不能当符合性结论。