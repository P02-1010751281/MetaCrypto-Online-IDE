# Algorithm 6 — NTRUSolven（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 原语 / 函数 |
| 标准定位 | Falcon Specification v1.2 §3.8.2，Algorithm 6 `NTRUSolven` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L1479) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 1479 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 已实现（`falcon_ntrusolve`） |

## 标准定义

本页只承载 Algorithm 6 的独立定义；其依赖的参数、采样器、编码约定和安全性论证仍按 Falcon v1.2 对应章节解释，不能用项目教学参数反推原文参数。

## 原文定位与引用

该条目从 [Falcon v1.2 原文提取稿](./00-Standard-Source.md#L1479) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。

## 原文摘录

> 以下为 source 中 Algorithm 6 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。

```text
Algorithm 6 NTRUSolven,q (f, g)
Require: f, g ∈ Z[x]/(xn + 1) with n a power of two
Ensure: Polynomials F, G such that (3.15) is verified
  1: if n = 1 then
  2:      Compute u, v ∈ Z such that uf − vg = gcd(f, g)                    ▷ Using the extended GCD
  3:      if gcd(f, g) ̸= 1 then
  4:           abort and return ⊥
  5:      (F, G) ← (vq, uq)
  6:      return (F, G)
  7: else
  8:      f ′ ← N(f )                                          ▷ f ′ , g ′ , F ′ , G′ ∈ Z[x]/(xn/2 + 1)
  9:      g ′ ← N(g)                                        ▷ N as defined in either (3.25) or (3.26)
 10:      (F ′ , G′ ) ← NTRUSolven/2,q (f ′ , g ′ )                                      ▷ Recursive call
                     ′ 2
 11:      F ← F (x )g(−x)                                                     ▷ F, G ∈ Z[x]/(xn + 1)
                     ′ 2
 12:      G ← G (x )f (−x)
 13:      Reduce(f, g, F, G)                             ▷ (F, G) is reduced with respect to (f, g)
 14: return (F, G)


NTRUSolve uses Reduce (algorithm 7) as a subroutine to reduce the size of the solutions F, G. The
                                                                             ⌉ Given vectors u, v ∈ Z ,
principle of Reduce is a simple generalization of textbook vectors’ reduction.                         k
                                                                     ⌊
reducing u with respect to v is done by simply performing u ← u − ⟨u,v⟩⟨v,v⟩
                                                                              v. Reduce does the same by
replacing Zk by (Z[x]/(ϕ))2 , u by (F, G) and v by (f, g). A detailed explanation of the mathematical
and algorithmic principles underlying NTRUSolve can be found in [PP19].
```

## 公式或伪代码

以下保留 source 提取稿中的算法标题、输入/输出和伪代码；分页造成的空白/字形异常以 PDF 为准。

```text
Algorithm 6 NTRUSolven,q (f, g)
Require: f, g ∈ Z[x]/(xn + 1) with n a power of two
Ensure: Polynomials F, G such that (3.15) is verified
  1: if n = 1 then
  2:      Compute u, v ∈ Z such that uf − vg = gcd(f, g)                    ▷ Using the extended GCD
  3:      if gcd(f, g) ̸= 1 then
  4:           abort and return ⊥
  5:      (F, G) ← (vq, uq)
  6:      return (F, G)
  7: else
  8:      f ′ ← N(f )                                          ▷ f ′ , g ′ , F ′ , G′ ∈ Z[x]/(xn/2 + 1)
  9:      g ′ ← N(g)                                        ▷ N as defined in either (3.25) or (3.26)
 10:      (F ′ , G′ ) ← NTRUSolven/2,q (f ′ , g ′ )                                      ▷ Recursive call
                     ′ 2
 11:      F ← F (x )g(−x)                                                     ▷ F, G ∈ Z[x]/(xn + 1)
                     ′ 2
 12:      G ← G (x )f (−x)
 13:      Reduce(f, g, F, G)                             ▷ (F, G) is reduced with respect to (f, g)
 14: return (F, G)


NTRUSolve uses Reduce (algorithm 7) as a subroutine to reduce the size of the solutions F, G. The
                                                                             ⌉ Given vectors u, v ∈ Z ,
principle of Reduce is a simple generalization of textbook vectors’ reduction.                         k
                                                                     ⌊
reducing u with respect to v is done by simply performing u ← u − ⟨u,v⟩⟨v,v⟩
                                                                              v. Reduce does the same by
replacing Zk by (Z[x]/(ϕ))2 , u by (F, G) and v by (f, g). A detailed explanation of the mathematical
and algorithmic principles underlying NTRUSolve can be found in [PP19].
```

## 输入与输出

以算法正文中的输入/输出约定为准；`q = 12289`、`n = 512/1024`、`σ`/`σ′` 与定点精度必须绑定所选参数集（Falcon-512 / Falcon-1024 / Falcon-padded）。返回布尔值或错误码时，其语义也属于接口边界。

## 项目映射

已实现：`falcon_ntrusolve`（`f`/`g` 为 `BigPoly`、`q` 为 `Number` → `BigPoly`，输出长度 `2n` 的 `[F | G]`）。按原文逐行：域范数式 (3.25) 逐层减半环次数，底层 `n = 1` 用扩展欧几里得解 `u·f − v·g = gcd`，再按 `F = F′(x²)g(−x)`、`G = G′(x²)f(−x)` 升维搬回，每层用 `Reduce` 收小；系数全程任意精度，底层 `gcd ≠ 1` 抛错。

## 核验与缺项

- 原文覆盖：Algorithm 6 已独立定位到 source 第 1479 行。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分"标准算法""项目映射"和"未实现"。
- 判据：原文无测试向量，但式 (3.15) `f·G − g·F = q` 可逐系数验证，`falcon-ntrusolve-contract.test.ts` 直接断言该残差（n=2/4/8/16 与 512/1024 双语言），另有 `gcd ≠ 1` 与 `n = 3` 的失败用例。
- 缺项：只覆盖 Algorithm 6；上游 `NTRUGen`/`Keygen` 仍未实现，实测也只到教学规模实例。
