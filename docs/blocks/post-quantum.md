# 后量子密码块参考 (ML-KEM + ML-DSA)

## 文档定位与证据入口

本页是[积木块总览](INDEX.md)的后量子密码分类详情页。这里的“后量子”按密码体制分类，不把采样、哈希、NTT、多项式和编码等公共构件误写成独立方案。

| 入口 | 内容 |
|------|------|
| 标准原文与结构化条目 | [FIPS 203 ML-KEM](../standards/fips203-ML-KEM/)、[FIPS 204 ML-DSA](../standards/fips204-ML-DSA/)、[FIPS 205 SLH-DSA](../standards/fips205-SLH-DSA/)、[McEliece/Goppa 参考](../standards/mceliece-goppa/)、[标准覆盖矩阵](../standards/COVERAGE.md) |
| 实现 | 工具箱中的后量子积木与对应代码生成器 |
| 示例工作区 | [Demo 指南](../guides/DEMO.md)、ML-KEM / ML-DSA / SLH-DSA / FORS / Goppa 工作区 |
| 边界 | 公共原语、选定参数和教学链分别标记；不宣称全部参数族、完整认证实现、抗侧信道或正式后量子安全证明 |

> SLH-DSA/FORS 当前工作区中的哈希基结构仅用于教学演示，尚非 FIPS 205 兼容实现；缺口见 [FIPS 205 说明](../standards/fips205-SLH-DSA/README.md)。


## FIPS 204 ML-DSA 签名

| 块 | 层 | 连接 | 输入→输出 | 说明 |
|----|----|------|----------|------|
| `mldsa_sign` | 1 | value(→) | Bytes&Bytes→Bytes | ML-DSA-44 签名（FIPS 204）：sk 2560B + msg → 签名 2420B（确定性，rnd=0 空 ctx）；仓库回归取官方 ACVP ML-DSA-44 确定性用例（tgId=1 的 tcId 5、8，共 2 例），非完整 ACVP 验证或认证 |
| `mldsa_verify` | 1 | value(→) | Bytes&Bytes&Bytes→Boolean | ML-DSA-44 验签：pk 1312B + msg + sig → true/false |

## FIPS 203 编码/压缩 (§4.2.1)

| 块 | 层 | 连接 | 输入→输出 | 说明 |
|----|----|------|----------|----------|
| `pq_bytes_to_bits` | 1 | value(→) | Bytes→Bits | Alg 4；按每字节最低有效位优先展开；输入元素须为 0–255 的整数值 |
| `pq_bits_to_bytes` | 1 | value(→) | Bits→Bytes | Alg 3；按每字节最低有效位优先打包；比特数须为 8 的倍数且元素只能为 0 或 1 |
| `pq_byte_encode` | 1 | value(→) | IntList→Bytes | Alg 5 |
| `pq_byte_decode` | 1 | value(→) | Bytes→IntList | Alg 6 |
| `pq_compress` | 1 | value(→) | IntList→IntList | §4.2.1；`d=1..11` 为标准范围，`d=12` 是项目扩展 |
| `pq_decompress` | 1 | value(→) | IntList→IntList | §4.2.1；`d=1..11` 为标准范围，`d=12` 是项目扩展 |
| `pq_byte_concat` | 1 | value(→) | Bytes&Bytes→Bytes | — |
| `pq_bytes_slice` | 1 | value(→) | Bytes&Number&Number→Bytes | 取 `[start, end)` 区间 |
| `pq_seed_with_nonce` | 1 | value(→) | Bytes&Number→Bytes | 把单字节 nonce 拼到 seed 之后 |

`pq_compress` 与 `pq_decompress` 都处理整数列表，不是字节编码块。FIPS 203 §4.2.1 的参数范围为 `1≤d<12`；当前额外提供的 `d=12` 仅为项目数学扩展，不属于该标准压缩算法的参数集，不能据此宣称符合性。

## 后量子采样原语

| 块 | 层 | 连接 | 输入→输出 | 说明 |
|----|----|------|----------|----------|
| `pq_sample_ntt` | 1 | value(→) | Bytes→IntList | q=3329 对应 FIPS 203 Alg 7；q=8380417 对应 FIPS 204 Alg 30；实现固定吸收 768 字节，仍需对照完整采样规范核验 |
| `pq_sample_poly_cbd` | 1 | value(→) | Bytes→IntList | q=3329、η∈{2,3} 对应 FIPS 203 Alg 8；q=8380417 不是 ML-KEM 标准参数组合 |

## Falcon 采样（Falcon Specification v1.2）

| 块 | 层 | 连接 | 输入→输出 | 说明 |
|----|----|------|----------|----------|
| `falcon_base_sampler` | 1 | value(→) | Bytes→Number | Algorithm 12 `BaseSampler`：把 9 字节随机流按大端装配成 72 位 `u`，用原文 Table 3.1 的 `RCDT` 表做 `z₀ = Σ Ju < RCDT[i]K`（严格小于），输出 `0..18`。随机字节是显式输入 |
| `falcon_approx_exp` | 1 | value(→) | Number&Number→U64 | Algorithm 13 `ApproxExp`：定点计算 `⌊2^63·ccs·exp(−x)⌋`，`x ∈ [0, ln2]`、`ccs ∈ [0,1]`。输出是 64 位无符号整数（`x=0, ccs=1` 时恰为 2^63，超出 double 精度） |
| `falcon_ber_exp` | 1 | value(→) | Number&Number&Bytes→Number | Algorithm 14 `BerExp`：用 `ApproxExp` 结果与随机字节流逐字节比较，返回 1 的概率约为 `ccs·exp(−x)`。每轮消耗字节数依赖比较结果，故随机流必须是显式输入 |
| `falcon_samplerz` | 1 | value(→) | Number&Number&Bytes→Number | Algorithm 15 `SamplerZ`；σ′ 限定在 `[1.277833697, 1.8205]`；随机字节流作为显式输入，结果可与原文 Table 3.2 的 16 组已知答案向量逐条比对 |
| `falcon_splitfft` | 1 | value(→) | FftPoly→FftPoly | Algorithm 1 `splitfft`：FFT 域上的拆分。输出长度与输入相同，前半 `FFT(f0)`、后半 `FFT(f1)`；`ζ_k = exp(i(2k+1)π/n)`，下标 k 与 k+m 配对（`ζ_{k+m} = −ζ_k`） |
| `falcon_mergefft` | 1 | value(→) | FftPoly→FftPoly | Algorithm 2 `mergefft`：`splitfft` 的逆运算，按 `f(ζ) ← f0(ζ′) + ζ·f1(ζ′)` 逐点重建 |
| `falcon_ldl` | 1 | value(→) | FftPoly&FftPoly&FftPoly→FftPoly | Algorithm 8 `LDL⋆`：`L10 = G10/G00`、`D11 = G11 − L10⊙L10⋆⊙G00`；输出 `[L10 \| D00 \| D11]` 共 6n 个 double，`G00` 为 0 处抛错 |
| `falcon_ffldl` | 1 | value(→) | FftPoly&FftPoly&FftPoly→FftPoly | Algorithm 9 `ﬀLDL⋆`：递归 LDL 分解建树，先序展平 `n·(2·log₂n + 1)` 个 double；内部节点携带 `L10` 本身（原文 `T.value ← L10`）。**这是未归一化的 LDL 树**（Keygen 第 5 行）：叶子存 Gram 对角元，不是标准差；Keygen 第 6–7 步的 `σ/√leaf` 未做，故不能直接喂 `ffSampling` |
| `falcon_verify` | 1 | value(→) | String&Bytes&IntList&Number&Number&Number→Boolean | Algorithm 16 `Verify`：`HashToPoint(r‖m)` 得 `c`，从签名尾部解出 `s2`，在 `Zq[x]/(x^n+1)` 里算 `s1 = c − s2·h` 并归一化到 `⌈−q/2⌉…⌊q/2⌋`，再比较 `‖(s1,s2)‖²` 与 `⌊β²⌋`。签名结构为 1 字节头 + 40 字节 nonce + 压缩的 `s`；编码非法时返回 false 而非抛错 |
| `falcon_compress` | 1 | value(→) | IntList&Number&Number→Bytes | Algorithm 17 `Compress`：把次数 < n 的系数向量编码成 slen 位规范位串。每系数为「符号 1 位 + 低 7 位 + `\|s_i\|>>7` 个 0 加一个 1」；编码超出 slen 时返回 ⊥，不静默截断 |
| `falcon_decompress` | 1 | value(→) | Bytes&Number&Number→IntList | Algorithm 18 `Decompress`：`Compress` 的逆运算，并执行原文的三条唯一性检查——固定位长、拒绝 `1 0000000 1`（负零）、拒绝尾部非零填充；任一不满足返回 ⊥ |
| `falcon_hash_to_point` | 1 | value(→) | String&Number&Number→IntList&Bytes | Algorithm 3 `HashToPoint`：用 SHAKE-256 拒绝采样把消息映射成 n 个 `0..q−1` 的系数。每轮取 16 位、按 §3.7 的大端约定装配，仅当 `t < ⌊2^16/q⌋·q` 才收下 `t mod q`；`q` 限定 `[1, 65536]` |
| `falcon_reduce` | 1 | value(→) | BigPoly&BigPoly&BigPoly&BigPoly→BigPoly | Algorithm 7 `Reduce`：`k = ⌊(Ff⋆+Gg⋆)/(ff⋆+gg⋆)⌉`、`F ← F−kf`、`G ← G−kg` 直到 `k=0`。端口顺序 `F,G,f,g`（原文是 `Reduce(f,g,F,G)`，块上把被规约对象前置）；输出 `[F \| G]` 长度 2n。块上 `MODE` 字段选两条路径：`exact`（默认）用精确有理数算 `k`（分母不是常数，必须多项式求逆），两语言逐位相等，但瓶颈在求逆；`fast` 按规格 §4.4 用浮点 FFT 求 `k`、减法仍用精确整数，终止判据是最大幅值不再下降；`fast` 的 `k·f`/`k·g` 走 RNS + NTT（§4.4，多素数 `p < 2^31`、`p ≡ 1 mod 2048`，结构条件不成立时回落朴素 O(n²)，两路结果逐位相同）。两种模式都不承诺「`k` 用浮点就算得对」——规格只对减法要求精确 |
| `falcon_ntrusolve` | 1 | value(→) | BigPoly&BigPoly&Number→BigPoly | Algorithm 6 `NTRUSolve`：逐层取域范数把环次数减半到 `n=1`，用扩展欧几里得解 `u·f − v·g = gcd`，再按 `F = F′(x²)g(−x)`、`G = G′(x²)f(−x)` 升维搬回，每层用 `Reduce`（fast 路径）收小；输出 `[F \| G]` 长度 2n。底层 `gcd ≠ 1` 时按原文 abort 抛错；系数全程任意精度（原文自陈底层可达数千位） |
| `falcon_ntrugen` | 1 | value(→) | Number&Number&RandomStream→BigPoly | Algorithm 5 `NTRUGen`：式 (3.29) 每系数取 `4096/n` 次 `SamplerZ(0, σ*)` 之和，三处 restart 按原文重试；输出 `[f \| g \| F \| G]` 共 4n 个任意精度整数 |
| `falcon_ffsampling` | 1 | value(→) | FftPoly&FftPoly&FftPoly&Number&RandomStream→FftPoly | Algorithm 11 `ffSampling`：树来自 `falcon_ffldl`（未归一化），入口按 Keygen 第 6–7 行归一化叶子后递归采样；输出 `[z0 \| z1]` 共 4n 个 double |
| `falcon_keygen` | 1 | value(→) | Number&Number&RandomStream→BigPoly | Algorithm 4 第 1、9、10 行：调 `NTRUGen`，再用扩展欧几里得求 `h = g·f⁻¹ mod q`；输出 `[f \| g \| F \| G \| h]` 共 5n 个任意精度整数 |
| `falcon_gram` | 1 | value(→) | BigPoly&Number→FftPoly | Algorithm 4 第 2–4 行：对 `B = [[g, −f], [G, −F]]` 四个分量取 FFT，算 `G = B̂×B̂⋆`，输出 `[G00 \| G10 \| G11]` 共 6n 个 double；系数超 2^53 抛错 |
| `falcon_sign` | 1 | value(→) | String\|Bytes&BigPoly&FftPoly&Number&Number&Number&Number&Number&RandomStream→Bytes | Algorithm 10 `Sign`：40 字节 nonce → `HashToPoint` → `t` → `ffSampling` → `s=(t−z)B̂`；系数域核 `‖s‖² ≤ ⌊β²⌋`，`Compress` 失败换 nonce；输出 1 字节头 + nonce + 压缩 `s2` |
| `falcon_fft` | 1 | value(→) | IntList→FftPoly | §3.5 式 (3.18)/(3.19)：系数域 → FFT 域。用**递归 `mergefft`** 构造（不是直接 DFT 求和），与既有 `falcon_splitfft`/`falcon_mergefft` 结构一致、O(n log n)；n 须为 2 的幂 |
| `falcon_invfft` | 1 | value(→) | FftPoly→IntList | §3.5 的 `invFFT` 用**递归 `splitfft`** 构造。输出是**整数**：逐系数就近取整（`⌊x+1/2⌋`，两语言同式）。这不是「invFFT 天然返回整数」，而是把 §3.5 的逆变换与 §3.8.2 的取整合并了——下游 `Reduce` 要的就是整数 `k` |
| `falcon_stream_new` | 1 | value(→) | Bytes→RandomStream | 把字节包成**游标为 0 的可变流**，供多个采样块顺序消费。这是基础设施块，不对应规范条目：`ffSampling` 一次要调 `SamplerZ` 2n 次，必须共享一条流；用 `Bytes` 每次从 0 重读会**重复消费同一段随机数** |
| `falcon_samplerz_stream` | 1 | value(→) | Number&Number&RandomStream→Number | Algorithm 15 的流版本：RCDT/COEF 与 `falcon_samplerz` 逐项相同、拒绝采样逐行相同，唯一差别是从流游标取字节并推进。16 组 Table 3.2 向量与既有块结果严格相等 |
| `falcon_stream_position` | 1 | value(→) | RandomStream→Number | 返回当前游标（已消费字节数）。让「到底消费了多少字节」可核验，也可用于多次采样的拼接对账 |
| `falcon_bigpoly_from_intlist` | 1 | value(→) | IntList→BigPoly | 显式提升到任意精度整数多项式的**唯一入口**（不提供隐式提升）。元素必须是安全整数，否则抛错 |
| `falcon_bigpoly_to_intlist` | 1 | value(→) | BigPoly→IntList | 降回安全整数列表。任一系数超出 ±(2^53−1) 抛错（`RangeError` / `OverflowError`），**绝不静默截断或取模**——这是它存在的核心契约 |

> Falcon 尚未成为 FIPS 206 定稿标准，仓库保存的是提交版规格 v1.2；Algorithm 1–18 的条目已全部有对应积木（`Keygen` 由 `falcon_keygen` + `falcon_gram` 加既有 `falcon_ffldl`/`falcon_ffsampling` 组合），另有 `fft`/`invfft`（§3.5，无编号算法）与五个基础设施块。`Keygen` 第 6–7 行的叶子归一化在 `falcon_ffsampling` 入口完成，并对 `σ′` 越界 fail-closed。`gauss_pmf` 只给出概率质量函数，不是这些块的前置替代。


## NTT / INTT 变换

| 块 | 层 | 连接 | 输入→输出 | 说明 |
|---|---|---|---|---|
| `pq_ntt` | 1 | value(→) | IntList→IntList | 固定 256 系数：q=3329 为 ML-KEM，q=8380417 为 ML-DSA，q=12289 为 256 点循环 NTT 教学分支 |
| `pq_intt` | 1 | value(→) | IntList→IntList | 逆变换；`n=256` 且输入 256 系数；q=12289 分支与教学 NTT 互逆 |
| `pq_ntt_mul` | 1 | value(→) | IntList&IntList→IntList | 两输入均需 256 项；q=3329 half-NTT，q=8380417 逐点乘 |
| `pq_ntt_butterfly` | 1 | value(→) | Number&Number&Number→IntList | 单次蝶形运算，输出两个结果系数；模数、CT/GS 为下拉 |

> q=12289 变换仅用于展示循环 NTT，不表示 NewHope 或其他标准算法；该教学参数没有对应的 NTT 域乘法块。

> 位/字节转换按标准域校验；JS 接受整数值并返回 `Uint8Array`，Python 接受整数及整数值浮点数并返回 `bytes`。整数值浮点数（如 `1.0`）在两种生成语言中按对应整数处理。


## FIPS 204 ML-DSA 签名原语（原子化，可拼装）

| 块 | 层 | 连接 | 输入→输出 | 说明 |
|----|----|------|----------|------|
| `pq_power2round` | 1 | value(→) | IntList→IntList | `Power2Round_d`，输入为 256 个 `[0,q)` 系数（q=8380417），d=13 固定；输出 r1 或 r0 向量（FIPS 204 Algorithm 35） |
| `pq_decompose` | 1 | value(→) | IntList→IntList | 输入为 256 个 `[0,q)` 系数（q=8380417）；`Decompose` 固定 γ₂=95232，输出 r1 或 r0 向量（Algorithm 36） |
| `pq_make_hint` | 1 | value(→) | IntList&IntList→IntList | 输入两个 256 项 `[0,q)` 系数向量（q=8380417）；逐项计算 0/1 hint（Algorithm 39） |
| `pq_use_hint` | 1 | value(→) | IntList&IntList→IntList | 输入 256 项 0/1 hint 向量和 256 项 `[0,q)` 系数向量（q=8380417），逐项重建高位部分（Algorithm 40） |
| `pq_sample_in_ball` | 1 | value(→) | Bytes→IntList | 输入 32 字节 seed；`SampleInBall`，固定 ML-DSA-44 的 τ=39（FIPS 204 Alg 29） |

> `pq_power2round`、`pq_decompose`、`pq_make_hint`、`pq_use_hint` 与 `pq_sample_in_ball` 复用 ML-DSA 签名/验签路径中的共享实现。现有直接断言以参数/拒绝边界和输出长度为主；尚未证明 `SampleInBall` 的 τ-稀疏性质或上述各原语的完整官方向量，不能视为完整 ML-DSA 符合性证明。

## 通用阈值辅助块（非 FIPS 算法）

| 块 | 层 | 连接 | 输入→输出 | 说明 |
|----|----|------|----------|------|
| `pq_rej_sample` | 1 | value(→) | Number&Number→Number | 若调用者提供的 `X < BOUND` 则返回 X，否则返回 -1；只做阈值判断，不生成样本或重试，不是 FIPS 204 `RejBoundedPoly`（Algorithm 31） |
