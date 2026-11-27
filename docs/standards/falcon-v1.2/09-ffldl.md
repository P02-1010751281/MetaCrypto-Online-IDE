# Algorithm 9 — ﬀLDL⋆（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 原语 / 函数 |
| 标准定位 | Falcon Specification v1.2 §3.8.3，Algorithm 9 `ﬀLDL⋆` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L1590) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 1590 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 未实现（仓库内无对应积木） |

## 标准定义

本页只承载 Algorithm 9 的独立定义；其依赖的参数、采样器、编码约定和安全性论证仍按 Falcon v1.2 对应章节解释，不能用项目教学参数反推原文参数。

## 原文定位与引用

该条目从 [Falcon v1.2 原文提取稿](./00-Standard-Source.md#L1590) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。

## 原文摘录

> 以下为 source 中 Algorithm 9 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。

```text
Algorithm 9 ﬀLDL⋆ (G)
Require: A full-rank Gram matrix G ∈ FFT (Q[x]/(xn + 1))2×2
Ensure: A binary tree T
Format: All polynomials are in FFT representation.               [          ]        [               ]
                                                                    1    0               D       0
  1: (L, D) ← LDL (G)
                        ⋆                                                                  00
                                                         ▷L =                 ,D =
                                                                   L10 1                  0 D11
  2: T.value ← L10
  3: if (n = 2) then
  4:      T.leftchild ← D00
  5:      T.rightchild ← D11
  6:      return T
  7: else                                                                        (                   )
  8:      d00 , d01 ← splitfft(D00 )                               ▷ dij ∈ FFT Q[x]/(xn/2 + 1)
  9:      d10 , d11[← splitfft(D
                               ] 11 )  [          ]
                     d00 d01             d10 d11
 10:      G0 ←                  , G1 ←              ▷ Since D00 , D11 are self-adjoint, (3.30) applies
                     d⋆01 d00            d⋆11 d10
 11:      T.leftchild ← ﬀLDL⋆ (G0 )                                                 ▷ Recursive calls
 12:      T.rightchild ← ﬀLDL⋆ (G1 )
 13:      return T




                                                 37
```

## 公式或伪代码

以下保留 source 提取稿中的算法标题、输入/输出和伪代码；分页造成的空白/字形异常以 PDF 为准。

```text
Algorithm 9 ﬀLDL⋆ (G)
Require: A full-rank Gram matrix G ∈ FFT (Q[x]/(xn + 1))2×2
Ensure: A binary tree T
Format: All polynomials are in FFT representation.               [          ]        [               ]
                                                                    1    0               D       0
  1: (L, D) ← LDL (G)
                        ⋆                                                                  00
                                                         ▷L =                 ,D =
                                                                   L10 1                  0 D11
  2: T.value ← L10
  3: if (n = 2) then
  4:      T.leftchild ← D00
  5:      T.rightchild ← D11
  6:      return T
  7: else                                                                        (                   )
  8:      d00 , d01 ← splitfft(D00 )                               ▷ dij ∈ FFT Q[x]/(xn/2 + 1)
  9:      d10 , d11[← splitfft(D
                               ] 11 )  [          ]
                     d00 d01             d10 d11
 10:      G0 ←                  , G1 ←              ▷ Since D00 , D11 are self-adjoint, (3.30) applies
                     d⋆01 d00            d⋆11 d10
 11:      T.leftchild ← ﬀLDL⋆ (G0 )                                                 ▷ Recursive calls
 12:      T.rightchild ← ﬀLDL⋆ (G1 )
 13:      return T




                                                 37
```

## 输入与输出

以算法正文中的输入/输出约定为准；`q = 12289`、`n = 512/1024`、`σ`/`σ′` 与定点精度必须绑定所选参数集（Falcon-512 / Falcon-1024 / Falcon-padded）。返回布尔值或错误码时，其语义也属于接口边界。

## 项目映射

无对应积木。

## 核验与缺项

- 原文覆盖：Algorithm 9 已独立定位到 source 第 1590 行。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分"标准算法""项目映射"和"未实现"。
- 向量核验：本算法当前无项目实现，故无向量核验；引用原文给出的 KAT 前须先在仓库内落地。
