# Algorithm 11 — ffSampling（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 原语 / 函数 |
| 标准定位 | Falcon Specification v1.2 §3.9.2，Algorithm 11 `ffSampling` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L1704) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 1704 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 已实现（`falcon_ffsampling`） |

## 标准定义

本页只承载 Algorithm 11 的独立定义；其依赖的参数、采样器、编码约定和安全性论证仍按 Falcon v1.2 对应章节解释，不能用项目教学参数反推原文参数。

## 原文定位与引用

该条目从 [Falcon v1.2 原文提取稿](./00-Standard-Source.md#L1704) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。

## 原文摘录

> 以下为 source 中 Algorithm 11 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。

```text
Algorithm 11 ffSampling n (t, T)
Require: t = (t0 , t1 ) ∈ FFT (Q[x]/(xn + 1))2 , a Falcon tree T
Ensure: z = (z0 , z1 ) ∈ FFT (Z[x]/(xn + 1))2
Format: All polynomials are in FFT representation.
 1: if n = 1 then
 2:     σ ′ ← T.value                                       ▷ It is always the case that σ ′ ∈ [σmin , σmax ]
 3:     z0 ← SamplerZ(t0 , σ ′ )         ▷ Since n = 1, ti = invFFT(ti ) ∈ Q and zi = invFFT(zi ) ∈ Z
                                ′
 4:     z1 ← SamplerZ(t1 , σ )
 5:     return z = (z0 , z1 )
 6: (ℓ, T0 , T1 ) ← (T.value, T.leftchild, T.rightchild)
                                                                                      (                  )2
 7: t1 ← splitfft(t1 )                                                ▷ t0 , t1 ∈ FFT Q[x]/(xn/2 + 1)
 8: z1 ← ffSampling n/2 (t1 , T1 )                                 ▷ First recursive call to ffSampling n/2
                                                                                            (                )2
 9: z1 ← mergefft(z1 )                                                     ▷ z0 , z1 ∈ FFT Z[x]/(xn/2 + 1)
10: t′0 ← t0 + (t1 − z1 ) ⊙ ℓ
11: t0 ← splitfft(t′0 )
12: z0 ← ffSampling n/2 (t0 , T0 )                                 ▷ Second recursive call to ffSampling n/2
13: z0 ← mergefft(z0 )
14: return z = (z0 , z1 )
```

## 公式或伪代码

以下保留 source 提取稿中的算法标题、输入/输出和伪代码；分页造成的空白/字形异常以 PDF 为准。

```text
Algorithm 11 ffSampling n (t, T)
Require: t = (t0 , t1 ) ∈ FFT (Q[x]/(xn + 1))2 , a Falcon tree T
Ensure: z = (z0 , z1 ) ∈ FFT (Z[x]/(xn + 1))2
Format: All polynomials are in FFT representation.
 1: if n = 1 then
 2:     σ ′ ← T.value                                       ▷ It is always the case that σ ′ ∈ [σmin , σmax ]
 3:     z0 ← SamplerZ(t0 , σ ′ )         ▷ Since n = 1, ti = invFFT(ti ) ∈ Q and zi = invFFT(zi ) ∈ Z
                                ′
 4:     z1 ← SamplerZ(t1 , σ )
 5:     return z = (z0 , z1 )
 6: (ℓ, T0 , T1 ) ← (T.value, T.leftchild, T.rightchild)
                                                                                      (                  )2
 7: t1 ← splitfft(t1 )                                                ▷ t0 , t1 ∈ FFT Q[x]/(xn/2 + 1)
 8: z1 ← ffSampling n/2 (t1 , T1 )                                 ▷ First recursive call to ffSampling n/2
                                                                                            (                )2
 9: z1 ← mergefft(z1 )                                                     ▷ z0 , z1 ∈ FFT Z[x]/(xn/2 + 1)
10: t′0 ← t0 + (t1 − z1 ) ⊙ ℓ
11: t0 ← splitfft(t′0 )
12: z0 ← ffSampling n/2 (t0 , T0 )                                 ▷ Second recursive call to ffSampling n/2
13: z0 ← mergefft(z0 )
14: return z = (z0 , z1 )
```

## 输入与输出

以算法正文中的输入/输出约定为准；`q = 12289`、`n = 512/1024`、`σ`/`σ′` 与定点精度必须绑定所选参数集（Falcon-512 / Falcon-1024 / Falcon-padded）。返回布尔值或错误码时，其语义也属于接口边界。

## 项目映射

对应积木 `falcon_ffsampling`：`FftPoly × FftPoly × FftPoly × Number × RandomStream → FftPoly`，输出 `[z0 | z1]`；树是未归一化的 LDL 树，入口按 Keygen 第 6–7 行做 `leaf ← σ/√leaf`。

`σ′` 的范围检查按 Table 3.3 分档：n = 512 取 `[1.277833697, 1.8205]`，n = 1024 取 `[1.298280334, 1.8205]`（`σmax` 两档相同）。此前把 512 的 `σmin` 写死到所有度数，n = 1024 上比标准宽 0.02，会放进标准认为越界的叶子。

第 10 行的 `⊙` 是**FFT 表示下的逐点复数乘法**，不是实分量逐项相乘：节点值 `ℓ = g10/g00` 带虚部，写成 `a[i] + (b[i] − zR[i])·ℓ[i]` 会丢掉交叉项。
这个错误很隐蔽——n = 4 的 `‖s‖²` 只差 0.9 倍（宽松的界盖得住），误差却沿着递归深度累积：实测 n = 8/16/…/256 的 `‖s‖² ÷ (2nσ²)` 从 1.3 涨到 21.8，n = 512 时 `‖s‖²` 被抬到 `⌊β²⌋` 的 30 倍以上，签名永远过不了范数判据。改成复数乘法后，n = 4…256 的同一比值回到 0.74–1.44，n = 512 的 `Sign → Verify` 用标准界 `⌊β²⌋ = 34034726` 通过（`tests/unit/falcon-sign-512.test.ts`）。

## 核验与缺项

- 原文覆盖：Algorithm 11 已独立定位到 source 第 1704 行。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分"标准算法""项目映射"和"未实现"。
- 向量核验：原文没有该算法的 KAT；判据见 `tests/unit/falcon-ffsampling-contract.test.ts`。
