# Algorithm 9 — ﬀLDL⋆（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 原语 / 函数 |
| 标准定位 | Falcon Specification v1.2 §3.8.3，Algorithm 9 `ﬀLDL⋆` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L1590) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 1590 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 已实现（`falcon_ffldl`） |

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

已实现：`falcon_ffldl`（`G00`/`G10`/`G11`（各 `FftPoly`）→ `FftPoly`，先序展平长度 `n·(2·log₂n + 1)`）。内部节点（环次数 m>2）写 `L10` 的 `2m` 个数，再递归左、右；基例 m=2 写 `L10` 的 4 个数加 `D00`、`D11` 各 1 个数（共 6）。叶子数为 n、节点数为 n−1。原文 `Algorithm 9: 2: T.value ← L10` 说明树必须携带 `L10` 本身（它是 FFT 域向量，不是标量），否则无法喂 `ffSampling`。实测 n=8→56、n=512→9728、n=1024→21504。

## 未覆盖：归一化（Keygen 第 6–7 步）

本页只覆盖 Algorithm 9 的 `ﬀLDL⋆`，**不含**把 LDL 树变成 Falcon 树的归一化步骤。原文把它们分成两步：

| 步骤 | 原文位置 | 产出 | 项目状态 |
|---|---|---|---|
| 1. 算 LDL 树 | Keygen 第 5 行 `T ← ﬀLDL⋆(G)`（Algorithm 9） | 未归一化树，叶子是 `D00`/`D11` 的 Gram 对角元 | 已实现（`falcon_ffldl`） |
| 2. 归一化 | Keygen 第 6–7 行 `leaf.value ← σ/√leaf.value` | Falcon 树，叶子是标准差 `σ′ ∈ [σmin, σmax]` | **未实现** |

两处差异是实质的：

1. 本块基例写的 `D00`、`D11` 是 Gram 矩阵对角元（正实数，量级约 σ²）；`ffSampling`（Algorithm 11 第 2 行）要的 `σ′ = T.value` 必须是归一化后的标准差，原文要求 `σ′ ∈ [σmin, σmax]`（项目固定的 Falcon-512 取 `[1.277833697, 1.8205]`）。
2. 归一化只作用于**叶子**；内部节点的 `L10` 不受影响，可以原样复用。

因此把 `falcon_ffldl` 的输出直接接到将来的 `falcon_ffsampling` 会得到一个「把 Gram 对角元当标准差」的采样器——它不抛错，只采出错误分布。`ffSampling` 落地时必须先补这一步，或在它的输入处理里显式归一化。

## 核验与缺项

- 原文覆盖：已独立定位到 source 对应行。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分“标准算法”“项目映射”和“未实现”。
- 向量核验：原文没有 ﬀLDL⋆ 的向量。`tests/unit/falcon-ldl-contract.test.ts` 九例：结构（长度公式/叶子数/节点数/叶子为正）、对独立 Python 参考树的逐点比较（<1e-12）、非法输入。基例两根同值是**实测差 0**，但断言写成 `≤1e-12·scale` 的容差而非 `=== 0`——那是浮点偶然精确性，不是可依赖恒等式。
- 边界：虚部断言同样留容差（实测为 0，但不用 `=== 0`）。**与 `fft.ts` 的根路径不同**：本族用半角递推 + 3 轮 Newton，跨语言逐位相等（n=2…1024 实测 0 处位差）但相对误差约 1e-12；`fft.ts` 用 `cos/sin`，精度约 1.6e-16 但跨语言只有数值等价。两者不能逐位组合。
