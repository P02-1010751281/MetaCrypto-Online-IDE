# Algorithm 2 — mergefft（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 原语 / 函数 |
| 标准定位 | Falcon Specification v1.2 §3.6，Algorithm 2 `mergefft` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L1198) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 1198 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 已实现（`falcon_mergefft`） |

## 标准定义

本页只承载 Algorithm 2 的独立定义；其依赖的参数、采样器、编码约定和安全性论证仍按 Falcon v1.2 对应章节解释，不能用项目教学参数反推原文参数。

## 原文定位与引用

该条目从 [Falcon v1.2 原文提取稿](./00-Standard-Source.md#L1198) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。

## 原文摘录

> 以下为 source 中 Algorithm 2 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。

```text
Algorithm 2 mergefft(f0 , f1 )
Require: FFT(f0 ) = (f0 (ζ ′ ))ζ ′ and FFT(f1 ) = (f1 (ζ ′ ))ζ ′ for some f0 , f1 ∈ Q[x]/(ϕ′ )
Ensure: FFT(f ) = (f (ζ))ζ for some f ∈ Q[x]/(ϕ)
Format: All polynomials are in FFT representation.
 1: for ζ such that ϕ(ζ) = 0 do                                                                ▷ See eq. (3.19)
          ′
 2:     ζ ←ζ    2

 3:     f (ζ) ← f0 (ζ ′ ) + ζf1 (ζ ′ )
 4: return FFT(f )



Similarly to split, it is often relevant from an efficiently standpoint to perform merge in the FFT repre-
sentation. This is done in mergefft (algorithm 2).
It is immediate that split and merge are inverses of each other, and equivalently splitfft and mergefft
are inverses of each other. Just as for splitfft, readers familiar with the Fourier transform can observe that
mergefft is a step of the fast Fourier transform: it is the reconstruction step which from two small FFT’s
computes a larger FFT.


Relationship with the FFT. There is no requirement on the order in which the values f (ζ) (resp.
f0 (ζ ′ ), resp. f1 (ζ ′ )) are to be stored, and the choice of this order is left to the implementer. It is however
recommended to use a unique order convention for the FFT, invFFT, splitfft and mergefft operators.
Since the FFT and invFFT need to implemented anyway, this unique convention can be achieved e.g. by
implementing splitfft as part of invFFT, and mergefft as part of the FFT.
The intricate relationships between the split and merge operators, their counterparts in the FFT repre-
sentation and the (inverse) fast Fourier transform are illustrated in the commutative diagram of fig. 3.2.
```

## 公式或伪代码

以下保留 source 提取稿中的算法标题、输入/输出和伪代码；分页造成的空白/字形异常以 PDF 为准。

```text
Algorithm 2 mergefft(f0 , f1 )
Require: FFT(f0 ) = (f0 (ζ ′ ))ζ ′ and FFT(f1 ) = (f1 (ζ ′ ))ζ ′ for some f0 , f1 ∈ Q[x]/(ϕ′ )
Ensure: FFT(f ) = (f (ζ))ζ for some f ∈ Q[x]/(ϕ)
Format: All polynomials are in FFT representation.
 1: for ζ such that ϕ(ζ) = 0 do                                                                ▷ See eq. (3.19)
          ′
 2:     ζ ←ζ    2

 3:     f (ζ) ← f0 (ζ ′ ) + ζf1 (ζ ′ )
 4: return FFT(f )



Similarly to split, it is often relevant from an efficiently standpoint to perform merge in the FFT repre-
sentation. This is done in mergefft (algorithm 2).
It is immediate that split and merge are inverses of each other, and equivalently splitfft and mergefft
are inverses of each other. Just as for splitfft, readers familiar with the Fourier transform can observe that
mergefft is a step of the fast Fourier transform: it is the reconstruction step which from two small FFT’s
computes a larger FFT.


Relationship with the FFT. There is no requirement on the order in which the values f (ζ) (resp.
f0 (ζ ′ ), resp. f1 (ζ ′ )) are to be stored, and the choice of this order is left to the implementer. It is however
recommended to use a unique order convention for the FFT, invFFT, splitfft and mergefft operators.
Since the FFT and invFFT need to implemented anyway, this unique convention can be achieved e.g. by
implementing splitfft as part of invFFT, and mergefft as part of the FFT.
The intricate relationships between the split and merge operators, their counterparts in the FFT repre-
sentation and the (inverse) fast Fourier transform are illustrated in the commutative diagram of fig. 3.2.
```

## 输入与输出

以算法正文中的输入/输出约定为准；`q = 12289`、`n = 512/1024`、`σ`/`σ′` 与定点精度必须绑定所选参数集（Falcon-512 / Falcon-1024 / Falcon-padded）。返回布尔值或错误码时，其语义也属于接口边界。

## 项目映射

已实现：`falcon_mergefft`（`PARTS`（`FftPoly`，4n 中后 2n 的布局即 `[FFT(f0) | FFT(f1)]`）→ `FftPoly`）。按原文 `f(ζ) ← f0(ζ′) + ζ·f1(ζ′)` 逐点重建，是 `splitfft` 的逆运算。

## 核验与缺项

- 原文覆盖：已独立定位到 source 对应行。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分“标准算法”“项目映射”和“未实现”。
- 向量核验：与 `splitfft` 同一测试文件：往返恒等与反向恒等式均实跑。原文没有 mergefft 的向量，故不是标准 KAT。
- 边界：同 `splitfft`：跨语言为数值等价而非逐位相等；与 `ldl.ts` 的根路径不同，不能逐位组合。
