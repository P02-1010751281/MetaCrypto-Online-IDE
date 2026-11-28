# Algorithm 8 — LDL⋆（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 原语 / 函数 |
| 标准定位 | Falcon Specification v1.2 §3.8.3，Algorithm 8 `LDL⋆` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L1573) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 1573 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 已实现（`falcon_ldl`） |

## 标准定义

本页只承载 Algorithm 8 的独立定义；其依赖的参数、采样器、编码约定和安全性论证仍按 Falcon v1.2 对应章节解释，不能用项目教学参数反推原文参数。

## 原文定位与引用

该条目从 [Falcon v1.2 原文提取稿](./00-Standard-Source.md#L1573) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。

## 原文摘录

> 以下为 source 中 Algorithm 8 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。

```text
Algorithm 8 LDL⋆ (G)
Require: A full-rank self-adjoint matrix G = (Gij ) ∈ FFT(Q[x]/(ϕ))2×2
Ensure: The LDL⋆ decomposition G = LDL⋆ over FFT(Q[x]/(ϕ))
Format: All polynomials are in FFT representation.
 1: D00 ← G00
 2: L10 ← G10 /G00
 3: D11 ← [ G11 − L]10 ⊙ L10[⊙ G00
                             ⋆
                                           ]
             1 0                 D00 0
 4: L ←               ,D ←
            L10 1                 0 D11
 5: return (L, D)
```

## 公式或伪代码

以下保留 source 提取稿中的算法标题、输入/输出和伪代码；分页造成的空白/字形异常以 PDF 为准。

```text
Algorithm 8 LDL⋆ (G)
Require: A full-rank self-adjoint matrix G = (Gij ) ∈ FFT(Q[x]/(ϕ))2×2
Ensure: The LDL⋆ decomposition G = LDL⋆ over FFT(Q[x]/(ϕ))
Format: All polynomials are in FFT representation.
 1: D00 ← G00
 2: L10 ← G10 /G00
 3: D11 ← [ G11 − L]10 ⊙ L10[⊙ G00
                             ⋆
                                           ]
             1 0                 D00 0
 4: L ←               ,D ←
            L10 1                 0 D11
 5: return (L, D)
```

## 输入与输出

以算法正文中的输入/输出约定为准；`q = 12289`、`n = 512/1024`、`σ`/`σ′` 与定点精度必须绑定所选参数集（Falcon-512 / Falcon-1024 / Falcon-padded）。返回布尔值或错误码时，其语义也属于接口边界。

## 项目映射

已实现：`falcon_ldl`（`G00`/`G10`/`G11` 各 `FftPoly` → `FftPoly`，布局 `[L10 2n | D00 2n | D11 2n]`，共 6n）。按原文 `L10 = G10/G00`、`D11 = G11 − L10⊙L10⋆⊙G00` 逐点计算；`G00` 某点为 0 时抛错而不返回 NaN（分解在该点无定义）。

## 核验与缺项

- 原文覆盖：Algorithm 8 已独立定位到 source 第 1573 行。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分“标准算法”“项目映射”和“未实现”。
- 向量核验：原文没有 LDL⋆ 的向量。`tests/unit/falcon-ldl-contract.test.ts` 九例：**恒等式 `G = L·D·L⋆`** 逐点残差 <1e-13、对独立 Python 参考实现（`complex`/`cmath` 求根，与实现的半角递推是两条路径）<1e-12、正定性、非法输入。
- 边界：跨语言**逐位相等**（按 IEEE-754 位模式比较，n=2…1024 实测 0 处位差），因为根用半角递推 + 3 轮 Newton 而非 `cos/sin`。代价是相对误差约 1e-12，精度低于 `fft.ts` 的 `cos/sin` 路径（约 1.6e-16）。两者的根路径不同，**不能逐位组合**。
- 未证明：`Reduce`（Algorithm 7）未实现，故 `LDL⋆` 尚未接入密钥生成链；不证明常量时间。
