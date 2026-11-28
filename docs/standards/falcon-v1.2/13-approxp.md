# Algorithm 13 — ApproxExp（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 原语 / 函数 |
| 标准定位 | Falcon Specification v1.2 §3.9.3，Algorithm 13 `ApproxExp` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L1818) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 1818 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 已实现（`falcon_approx_exp`） |

## 标准定义

本页只承载 Algorithm 13 的独立定义；其依赖的参数、采样器、编码约定和安全性论证仍按 Falcon v1.2 对应章节解释，不能用项目教学参数反推原文参数。

## 原文定位与引用

该条目从 [Falcon v1.2 原文提取稿](./00-Standard-Source.md#L1818) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。

## 原文摘录

> 以下为 source 中 Algorithm 13 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。

```text
Algorithm 13 ApproxExp(x, ccs)
Require: Floating-point values x ∈ [0, ln(2)] and ccs ∈ [0, 1]
Ensure: An integral approximation of 263 · ccs · exp(−x)
 1: C    = [0x00000004741183A3,0x00000036548CFC06,0x0000024FDCBF140A,0x0000171D939DE045,
    0x0000D00CF58F6F84, 0x000680681CF796E3, 0x002D82D8305B0FEA, 0x011111110E066FD0,
    0x0555555555070F00, 0x155555555581FF00, 0x400000000002B400, 0x7FFFFFFFFFFF4800,
    0x8000000000000000]
 2: y ← C[0]                                  ▷ y and z remain in {0, ..., 263 − 1} the whole algorithm.
 3: z ← ⌊263 · x⌋
 4: for 1 = 1, . . . , 12 do
 5:     y ← C[u] − (z · y) >> 63               ▷ (z · y) fits in 126 bits, but we only need the top 63 bits
 6: z ← ⌊263 · ccs⌋
 7: y ← (z · y) >> 63
 8: return y


Given inputs x, ccs ≥ 0, BerExp (algorithm 14) returns a single bit 1 with probability ≈ ccs · exp(−x).


SamplerZ. Finally, SamplerZ (algorithm 15) use the previous algorithms as subroutines and, given
inputs µ, σ ′ in a certain range, outputs an integer z ∼ DZ,σ′ ,µ in an isochronous manner.


Known Answer Tests (KAT). To help the proper implementation of SamplerZ (algorithm 15) and
its subroutines, Table 3.2 provides test vectors. Let σmin = 1.277 833 697 (the value of σmin for Falcon-
512). Each line of Table 3.2 provides a tuple (µ, σ ′ , randombytes, z) such that when replacing internal

                                                   42
```

## 公式或伪代码

以下保留 source 提取稿中的算法标题、输入/输出和伪代码；分页造成的空白/字形异常以 PDF 为准。

```text
Algorithm 13 ApproxExp(x, ccs)
Require: Floating-point values x ∈ [0, ln(2)] and ccs ∈ [0, 1]
Ensure: An integral approximation of 263 · ccs · exp(−x)
 1: C    = [0x00000004741183A3,0x00000036548CFC06,0x0000024FDCBF140A,0x0000171D939DE045,
    0x0000D00CF58F6F84, 0x000680681CF796E3, 0x002D82D8305B0FEA, 0x011111110E066FD0,
    0x0555555555070F00, 0x155555555581FF00, 0x400000000002B400, 0x7FFFFFFFFFFF4800,
    0x8000000000000000]
 2: y ← C[0]                                  ▷ y and z remain in {0, ..., 263 − 1} the whole algorithm.
 3: z ← ⌊263 · x⌋
 4: for 1 = 1, . . . , 12 do
 5:     y ← C[u] − (z · y) >> 63               ▷ (z · y) fits in 126 bits, but we only need the top 63 bits
 6: z ← ⌊263 · ccs⌋
 7: y ← (z · y) >> 63
 8: return y


Given inputs x, ccs ≥ 0, BerExp (algorithm 14) returns a single bit 1 with probability ≈ ccs · exp(−x).


SamplerZ. Finally, SamplerZ (algorithm 15) use the previous algorithms as subroutines and, given
inputs µ, σ ′ in a certain range, outputs an integer z ∼ DZ,σ′ ,µ in an isochronous manner.


Known Answer Tests (KAT). To help the proper implementation of SamplerZ (algorithm 15) and
its subroutines, Table 3.2 provides test vectors. Let σmin = 1.277 833 697 (the value of σmin for Falcon-
512). Each line of Table 3.2 provides a tuple (µ, σ ′ , randombytes, z) such that when replacing internal

                                                   42
```

## 输入与输出

以算法正文中的输入/输出约定为准；`q = 12289`、`n = 512/1024`、`σ`/`σ′` 与定点精度必须绑定所选参数集（Falcon-512 / Falcon-1024 / Falcon-padded）。返回布尔值或错误码时，其语义也属于接口边界。

## 项目映射

已实现：`falcon_approx_exp`（`X`（`Number`）、`CCS`（`Number`）→ `U64`）。多项式求值按原文用整数运算：`z = ⌊2^63·x⌋`，12 轮 `y ← C[u] − ((z·y) >> 63)`，末轮再乘 `⌊2^63·ccs⌋` 并右移 63 位。输出是 64 位无符号整数，故用 `U64` 而非 `Number`——`x=0, ccs=1` 时结果恰为 2^63，double 只有 53 位有效位表示不了。

## 核验与缺项

- 原文覆盖：已独立定位到 source 对应行。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分“标准算法”“项目映射”和“未实现”。
- 向量核验：原文没有 ApproxExp 的独立向量。`tests/unit/falcon-berexp-contract.test.ts` 的 8 组期望值由独立 Python 参考实现（标准库整数运算 + C 表写死）算出后写死，覆盖 `x=0`、`x=ln2`、`ccs=0`/`0.25`/`0.5`/`0.9`/`1` 与中间值。这**不是**标准 KAT。
- 边界：与 `falcon_samplerz` 闭包内的同名 helper 口径不同：闭包把 BerExp 需要的 ×2 折叠进 `ccs` 一步（2^64 尺度），本块按原文 Algorithm 13 返回 2^63 尺度、×2 留在 BerExp 的 `2·ApproxExp − 1`。两者在约 8% 的采样点上相差 1。采样器的 16 组 KAT 仍全部通过，故未改动该闭包。
