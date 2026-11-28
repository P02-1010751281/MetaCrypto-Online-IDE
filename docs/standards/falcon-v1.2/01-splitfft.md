# Algorithm 1 — splitfft（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 原语 / 函数 |
| 标准定位 | Falcon Specification v1.2 §3.6，Algorithm 1 `splitfft` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L1185) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 1185 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 已实现（`falcon_splitfft`） |

## 标准定义

本页只承载 Algorithm 1 的独立定义；其依赖的参数、采样器、编码约定和安全性论证仍按 Falcon v1.2 对应章节解释，不能用项目教学参数反推原文参数。

## 原文定位与引用

该条目从 [Falcon v1.2 原文提取稿](./00-Standard-Source.md#L1185) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。

## 原文摘录

> 以下为 source 中 Algorithm 1 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。

```text
Algorithm 1 splitfft(FFT(f ))
Require: FFT(f ) = (f (ζ))ζ for some f ∈ Q[x]/(ϕ)
Ensure: FFT(f0 ) = (f0 (ζ ′ ))ζ ′ and FFT(f1 ) = (f1 (ζ ′ ))ζ ′ for some f0 , f1 ∈ Q[x]/(ϕ′ )
Format: All polynomials are in FFT representation.
 1: for ζ such that ϕ(ζ) = 0 and Im(ζ) > 0 do                              ▷ See eq. (3.19) with 0 ≤ k < n/2
          ′
 2:     ζ ←ζ      2

 3:     f0 (ζ ′ ) ← 12 [f (ζ) + f (−ζ)]
 4:     f1 (ζ ′ ) ← 2ζ1 [f (ζ) − f (−ζ)]
 5: return (FFT(f0 ), FFT(f1 ))
```

## 公式或伪代码

以下保留 source 提取稿中的算法标题、输入/输出和伪代码；分页造成的空白/字形异常以 PDF 为准。

```text
Algorithm 1 splitfft(FFT(f ))
Require: FFT(f ) = (f (ζ))ζ for some f ∈ Q[x]/(ϕ)
Ensure: FFT(f0 ) = (f0 (ζ ′ ))ζ ′ and FFT(f1 ) = (f1 (ζ ′ ))ζ ′ for some f0 , f1 ∈ Q[x]/(ϕ′ )
Format: All polynomials are in FFT representation.
 1: for ζ such that ϕ(ζ) = 0 and Im(ζ) > 0 do                              ▷ See eq. (3.19) with 0 ≤ k < n/2
          ′
 2:     ζ ←ζ      2

 3:     f0 (ζ ′ ) ← 12 [f (ζ) + f (−ζ)]
 4:     f1 (ζ ′ ) ← 2ζ1 [f (ζ) − f (−ζ)]
 5: return (FFT(f0 ), FFT(f1 ))
```

## 输入与输出

以算法正文中的输入/输出约定为准；`q = 12289`、`n = 512/1024`、`σ`/`σ′` 与定点精度必须绑定所选参数集（Falcon-512 / Falcon-1024 / Falcon-padded）。返回布尔值或错误码时，其语义也属于接口边界。

## 项目映射

已实现：`falcon_splitfft`（`FFT`（`FftPoly`）→ `FftPoly`，长度与输入相同：前半 `FFT(f0)`、后半 `FFT(f1)`）。按原文 eq. (3.19) 取 `ζ_k = exp(i(2k+1)π/n)`、k=0..n−1 的存储次序；`splitfft` 把下标 k 与 k+m 配对，因为 `ζ_{k+m} = −ζ_k`。这个配对约定是本块与 `ffLDL⋆`/`ffSampling` 唯一的跨块契约。

## 核验与缺项

- 原文覆盖：已独立定位到 source 对应行。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分“标准算法”“项目映射”和“未实现”。
- 向量核验：原文没有 splitfft 的向量。`tests/unit/falcon-fft-contract.test.ts` 六例：往返恒等（`mergefft(splitfft(x)) == x`）、**原文核心恒等式**（`splitfft(FFT(f))` 与独立 Python 参考实现直接按 eq. 3.19/3.20 算出的 `(FFT(f0), FFT(f1))` 对比，n=4 最大绝对差 2.22e-16、n=8 为 3.11e-15）、非法输入。**跨语言是数值等价（≤8ε·scale，实测最坏 1.50ε·scale）而非逐位相等**，原因是 V8 与 CPython 的 libm 在部分角度差 1 ulp（实测 cos 71 处、sin 68 处）；经裁决不采用手写三角核。
- 边界：与 `ffLDL⋆`（`ldl.ts`）的根路径不同：本块用 `cos/sin` 直接求值（精度约 1.6e-16），`ldl.ts` 用半角递推 + Newton（跨语言可逐位相等，精度约 1e-12）。两块**不能逐位组合**——若将来要把树与 `mergefft` 输出拼在一起做逐位比较，必须先统一根路径。
