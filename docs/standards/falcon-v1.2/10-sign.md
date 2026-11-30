# Algorithm 10 — Sign（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 组合 / 流程 |
| 标准定位 | Falcon Specification v1.2 §3.9.1，Algorithm 10 `Sign` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L1673) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 1673 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 已实现（`falcon_sign`） |

## 标准定义

本页只承载 Algorithm 10 的独立定义；其依赖的参数、采样器、编码约定和安全性论证仍按 Falcon v1.2 对应章节解释，不能用项目教学参数反推原文参数。

## 原文定位与引用

该条目从 [Falcon v1.2 原文提取稿](./00-Standard-Source.md#L1673) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。

## 原文摘录

> 以下为 source 中 Algorithm 10 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。

```text
Algorithm 10 Sign (m, sk, ⌊β 2 ⌋)
Require: A message m, a secret key sk, a bound ⌊β 2 ⌋
Ensure: A signature sig of m
  1: r ← {0, 1}320 uniformly
  2: c ← HashToPoint(r∥m,
          (                   q, n)                     )
  3: t ← − 1q FFT(c) ⊙ FFT(F ), 1q FFT(c) ⊙ FFT(f )                        ▷ t = (FFT(c), FFT(0)) · B̂−1
  4: do
  5:     do
  6:          z ← ffSamplingn (t, T)
  7:          s = (t − z)B̂       ▷ At this point, s follows a Gaussian distribution: s ∼ D(c,0)+Λ(B),σ,0
  8:     while ∥s∥ > ⌊β ⌋
                     2    2
                                   ▷ Since s is in FFT representation, one may use (3.8) to compute ∥s∥2
  9:     (s1 , s2 ) ← invFFT(s)                                               ▷ s1 + s2 h = c mod (ϕ, q)
 10:     s ← Compress(s2 , 8 · sbytelen − 328) ▷ Remove 1 byte for the header, and 40 bytes for r
 11: while (s = ⊥)
 12: return sig = (r, s)
```

## 公式或伪代码

以下保留 source 提取稿中的算法标题、输入/输出和伪代码；分页造成的空白/字形异常以 PDF 为准。

```text
Algorithm 10 Sign (m, sk, ⌊β 2 ⌋)
Require: A message m, a secret key sk, a bound ⌊β 2 ⌋
Ensure: A signature sig of m
  1: r ← {0, 1}320 uniformly
  2: c ← HashToPoint(r∥m,
          (                   q, n)                     )
  3: t ← − 1q FFT(c) ⊙ FFT(F ), 1q FFT(c) ⊙ FFT(f )                        ▷ t = (FFT(c), FFT(0)) · B̂−1
  4: do
  5:     do
  6:          z ← ffSamplingn (t, T)
  7:          s = (t − z)B̂       ▷ At this point, s follows a Gaussian distribution: s ∼ D(c,0)+Λ(B),σ,0
  8:     while ∥s∥ > ⌊β ⌋
                     2    2
                                   ▷ Since s is in FFT representation, one may use (3.8) to compute ∥s∥2
  9:     (s1 , s2 ) ← invFFT(s)                                               ▷ s1 + s2 h = c mod (ϕ, q)
 10:     s ← Compress(s2 , 8 · sbytelen − 328) ▷ Remove 1 byte for the header, and 40 bytes for r
 11: while (s = ⊥)
 12: return sig = (r, s)
```

## 输入与输出

以算法正文中的输入/输出约定为准；`q = 12289`、`n = 512/1024`、`σ`/`σ′` 与定点精度必须绑定所选参数集（Falcon-512 / Falcon-1024 / Falcon-padded）。返回布尔值或错误码时，其语义也属于接口边界。

## 项目映射

`falcon_sign` 覆盖 Algorithm 10 的 1、3–12 行；第 2 行调 `falcon_hash_to_point`，
第 6 行调 `falcon_ffsampling`，第 9 行调 `falcon_invfft`，第 10 行调 `falcon_compress`。
输出为 1 字节头（`0x30 | log2(n)`）+ 40 字节 nonce + `slen/8` 字节压缩串，
与 `falcon_verify` 的解析口径一致（verify 从尾部字节数反推 `slen`）。

范数判据（第 8 行）在系数域算：先 `invFFT`，再对整数系数逐项平方，与 `falcon_verify`
同口径；`s = (t − z)B̂` 的两半就是 `(s1, s2)`，不再二次减 `c` 或取负。

## 核验与缺项

- 原文覆盖：Algorithm 10 已独立定位到 source 第 1673 行。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分"标准算法""项目映射"和"未实现"。
- 向量核验：`tests/unit/falcon-sign-contract.test.ts` 用 n=4 走完整链路——签名结构、
  JavaScript 与 Python 两侧产出的签名都能被 `falcon_verify` 接受、同流同签名、
  篡改压缩串后拒绝、`⌊β²⌋ = 0` 时重试耗尽抛错、`slen % 8 ≠ 0` 抛错。无外部 KAT。
- 已知边界（2026-11-29 定位，未修）：第 8 行的范数判据在 n=512 上永远不满足。实测 `‖s‖² ≈ 1.0e9`，
  而 `⌊β²⌋ = 34034726`；n=4 实测 `1.6e5`，与「真实系数范数 × n²」吻合（n=4 的 16 倍落在测试当时
  用的宽松界 1e6 内，所以没有暴露）。已排除密钥材料：同一把密钥的树叶子 `σ′` 全部在范围内
  （见 `04-keygen.md`），`invFFT(t·B̂)` 与 `c` 逐系数相同（差 0），`z` 与 `t` 的最大幅值同量级
  （n=512：t 1.83e5 / z 1.83e5）。因此可疑处在 `(t−z)·B̂` 到系数域这一步的归一化，或
  `ffSampling` 输出 `z` 与 `t` 的尺度约定；`falcon_verify` 用同一口径重算，所以 n=4 的
  sign→verify 互验自洽、掩盖了比例错误。修好之前 `falcon_sign` 只在 n=4 这类小度数上可用。
