# Falcon v1.2 — 全算法索引

标准原文提取参考：[00-Standard-Source.md](./00-Standard-Source.md)。

来源: Falcon: Fast-Fourier Lattice-based Compact Signatures over NTRU — Specification v1.2
      https://falcon-sign.info/falcon.pdf      (2020-10-01)
      本地 PDF: [Falcon-spec-v1.2.pdf](./Falcon-spec-v1.2.pdf)
      SHA-256: `f887f3f9f367c664fb36639a830bf24390f19b3505abeac2e2c076fd1ad6c6f3`

> **边界（必读）**：本目录承载的是 **Falcon 提交版规格 v1.2**，不是 FIPS 206 / FN-DSA 定稿。
> 截至 2026-11-26，NIST 的 `fips/206/ipd`、`fips/206/draft`、`fips/206/final` 三个地址均返回 404，
> PQC 项目页也未出现 FIPS 206 字样。因此本目录**只能**支撑「实现 Falcon v1.2」这一表述，
> 不能写成「FIPS 206 合规」或「FN-DSA 已实现」。
>
> 仓库当前有**二十六个 Falcon 积木**：`falcon_hash_to_point`（Algorithm 3，SHAKE-256 拒绝采样）、
> `falcon_base_sampler`（Algorithm 12，RCDT 计数采样）、`falcon_approx_exp` / `falcon_ber_exp`
> （Algorithm 13 / 14，定点指数近似与拒绝判定）、`falcon_samplerz`（Algorithm 15，`SamplerZ`，
> 用原文 Table 3.2 的 16 组已知答案向量在两侧逐条比对通过）、`falcon_compress` / `falcon_decompress`
> （Algorithm 17 / 18，位串编码与逆运算，含三条唯一性检查）、`falcon_verify`（Algorithm 16，接受/拒绝判定）、`falcon_splitfft`/`falcon_mergefft`（Algorithm 1/2，FFT 域的拆分与合并）、`falcon_ldl`/`falcon_ffldl`（Algorithm 8/9，LDL⋆ 分解与 Falcon 树）、`falcon_reduce`（Algorithm 7，NTRU 解规约）、`falcon_ntrugen`（Algorithm 5）、`falcon_ffsampling`（Algorithm 11）、`falcon_keygen`/`falcon_gram`（Algorithm 4 的第 1、2–4、9–10 行；第 5–7 行由 `falcon_ffldl` 与 `falcon_ffsampling` 完成）、`falcon_sign`（Algorithm 10）、`falcon_fft`/`falcon_invfft`（§3.5，系数域 ↔ FFT 域），
> 以及五个**基础设施块**（不对应规范条目，只为其上的算法块提供载体）：`falcon_stream_new`/`falcon_samplerz_stream`/`falcon_stream_position`（带游标的随机字节流，供多次采样共享一条流）与 `falcon_bigpoly_from_intlist`/`falcon_bigpoly_to_intlist`（任意精度整数多项式载体，供 NTRU 系数规模使用）。Algorithm 1–18 的条目已全部有对应积木；
> `gauss_pmf` 只算概率、不抽样，不是 Falcon 采样实现。
> 本目录同时承载原文证据层与拆分条目，条目状态以「项目状态」列为准。

## 参数集（原文 §3.13 Table 3.3）

| 参数 | Falcon-512 | Falcon-1024 |
|---|---|---|
| 目标 NIST 等级 | I | V |
| 环次数 `n` | 512 | 1024 |
| 模数 `q` | 12289 | 12289 |
| 标准差 `σ` | 165.736 617 183 | 168.388 571 447 |
| `σ_min` | 1.277 833 697 | 1.298 280 334 |
| `σ_max` | 1.8205 | 1.8205 |
| 签名平方范数上限 `⌊β²⌋` | 34 034 726 | 70 265 242 |
| 公钥字节数 | 897 | 1 793 |
| 签名字节数 `sbytelen` | 666 | 1 280 |

## 算法索引

| 条目 | 编号 | 所属章节 | 原文行 | 项目状态 |
|---|---|---|---|---|
| [splitfft（Falcon v1.2）](./01-splitfft.md) | 1 | §3.6 | [1185](./00-Standard-Source.md#L1185) | 已实现（`falcon_splitfft`） |
| [mergefft（Falcon v1.2）](./02-mergefft.md) | 2 | §3.6 | [1198](./00-Standard-Source.md#L1198) | 已实现（`falcon_mergefft`） |
| [HashToPoint（Falcon v1.2）](./03-hashtopoint.md) | 3 | §3.7 | [1297](./00-Standard-Source.md#L1297) | 已实现（`falcon_hash_to_point`） |
| [Keygen（Falcon v1.2）](./04-keygen.md) | 4 | §3.8.1 | [1385](./00-Standard-Source.md#L1385) | 已实现（`falcon_keygen` + `falcon_gram`） |
| [NTRUGen（Falcon v1.2）](./05-ntrugen.md) | 5 | §3.8.2 | [1430](./00-Standard-Source.md#L1430) | 已实现（`falcon_ntrugen`） |
| [NTRUSolven（Falcon v1.2）](./06-ntrusolve.md) | 6 | §3.8.2 | [1479](./00-Standard-Source.md#L1479) | 已实现（`falcon_ntrusolve`） |
| [Reduce（Falcon v1.2）](./07-reduce.md) | 7 | §3.8.2 | [1509](./00-Standard-Source.md#L1509) | 已实现（`falcon_reduce`） |
| [LDL⋆（Falcon v1.2）](./08-ldl.md) | 8 | §3.8.3 | [1573](./00-Standard-Source.md#L1573) | 已实现（`falcon_ldl`） |
| [ﬀLDL⋆（Falcon v1.2）](./09-ffldl.md) | 9 | §3.8.3 | [1590](./00-Standard-Source.md#L1590) | 已实现（`falcon_ffldl`） |
| [Sign（Falcon v1.2）](./10-sign.md) | 10 | §3.9.1 | [1673](./00-Standard-Source.md#L1673) | 已实现（`falcon_sign`） |
| [ffSampling（Falcon v1.2）](./11-ffsampling.md) | 11 | §3.9.2 | [1704](./00-Standard-Source.md#L1704) | 已实现（`falcon_ffsampling`） |
| [BaseSampler（Falcon v1.2）](./12-basesampler.md) | 12 | §3.9.3 | [1784](./00-Standard-Source.md#L1784) | 已实现（`falcon_base_sampler`） |
| [ApproxExp（Falcon v1.2）](./13-approxp.md) | 13 | §3.9.3 | [1818](./00-Standard-Source.md#L1818) | 已实现（`falcon_approx_exp`） |
| [BerExp（Falcon v1.2）](./14-berexp.md) | 14 | §3.9.3 | [1846](./00-Standard-Source.md#L1846) | 已实现（`falcon_ber_exp`） |
| [SamplerZ（Falcon v1.2）](./15-samplerz.md) | 15 | §3.9.3 | [1860](./00-Standard-Source.md#L1860) | 已实现（`falcon_samplerz`） |
| [Verify（Falcon v1.2）](./16-verify.md) | 16 | §3.10.2 | [1964](./00-Standard-Source.md#L1964) | 已实现（`falcon_verify`） |
| [Compress（Falcon v1.2）](./17-compress.md) | 17 | §3.11.2 | [2034](./00-Standard-Source.md#L2034) | 已实现（`falcon_compress`） |
| [Decompress（Falcon v1.2）](./18-decompress.md) | 18 | §3.11.3 | [2071](./00-Standard-Source.md#L2071) | 已实现（`falcon_decompress`） |

## 章节与条目对应

| 原文小节 | 条目 |
|---|---|
| §3.5 FFT and NTT | 无算法条目（§3.5 定义 FFT/NTT 表示；对应算法在 §3.6） |
| §3.6 Splitting and Merging | Algorithm 1 `splitfft`、Algorithm 2 `mergefft` |
| §3.7 Hashing | Algorithm 3 `HashToPoint` |
| §3.8.1–§3.8.3 Key Pair Generation | Algorithm 4–9（`Keygen`、`NTRUGen`、`NTRUSolve`、`Reduce`、`LDL⋆`、`ﬀLDL⋆`） |
| §3.9.1–§3.9.3 Signature Generation | Algorithm 10–15（`Sign`、`ffSampling`、`BaseSampler`、`ApproxExp`、`BerExp`、`SamplerZ`） |
| §3.10.2 Signature Verification | Algorithm 16 `Verify` |
| §3.11.2–§3.11.3 Encoding Formats | Algorithm 17 `Compress`、Algorithm 18 `Decompress` |

## 与项目的关系

- **原文证据**：本目录的 `00-Standard-Source.md` 是 PDF 的可搜索文本层，行号即条目里的 `#L` 锚点。
- **已实现 18 个**：`HashToPoint`（Algorithm 3）→ `falcon_hash_to_point`；`BaseSampler`（12）→ `falcon_base_sampler`；`ApproxExp`（13）/ `BerExp`（14）→ `falcon_approx_exp` / `falcon_ber_exp`；`SamplerZ`（15）→ `falcon_samplerz`，原文 Table 3.2 的 16 组向量在两侧逐条通过；`Compress` / `Decompress`（17 / 18）→ `falcon_compress` / `falcon_decompress`；`Verify`（16）→ `falcon_verify`；`splitfft`/`mergefft`（1/2）→ `falcon_splitfft`/`falcon_mergefft`；`LDL⋆`/`ﬀLDL⋆`（8/9）→ `falcon_ldl`/`falcon_ffldl`；`Reduce`（7）→ `falcon_reduce`；`NTRUSolve`（6）→ `falcon_ntrusolve`；`NTRUGen`（5）→ `falcon_ntrugen`；`ffSampling`（11）→ `falcon_ffsampling`；`Keygen`（4）→ `falcon_keygen` + `falcon_gram`（第 1、2–4、9–10 行，第 5–7 行复用既有块）；`Sign`（10）→ `falcon_sign`。另有 `falcon_fft`/`falcon_invfft`（§3.5，该节没有编号算法）与五个不对应规范条目的基础设施块（随机流三块、任意精度整数多项式两块）。Algorithm 1–18 已全部有对应积木，补块按「原文 → 条目 → 块 → 契约 → 双生成器 → 官方向量」推进。
- **唯一现成的官方向量表**：原文 §3.5 Table 3.2 给出 `SamplerZ`（Algorithm 15）的已知答案测试向量 `(µ, σ′, randombytes, z)`。Compress / Decompress 没有向量表，其证据是**按原文编码规则手推位串**再与 JavaScript、Python 两侧实现比对；HashToPoint、BaseSampler、ApproxExp、BerExp 同样没有向量表，期望值由 Python 标准库按原文规则**独立算出后写死**，再做跨语言同值对照。它们的判定强度都弱于已知答案向量，不能等同。
- **不要用教学参数反推原文参数**：`q=12289` 在 `pq_ntt`/`poly-mul` 里只是 n=256 的教学分支，与 Falcon 的 n=512/1024 不是同一对象。
