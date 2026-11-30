# Algorithm 4 — Keygen（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 组合 / 流程 |
| 标准定位 | Falcon Specification v1.2 §3.8.1，Algorithm 4 `Keygen` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L1385) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 1385 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 已实现（`falcon_keygen` + `falcon_gram`；第 5–7 行由 `falcon_ffldl`/`falcon_ffsampling` 完成） |

## 标准定义

本页只承载 Algorithm 4 的独立定义；其依赖的参数、采样器、编码约定和安全性论证仍按 Falcon v1.2 对应章节解释，不能用项目教学参数反推原文参数。

## 原文定位与引用

该条目从 [Falcon v1.2 原文提取稿](./00-Standard-Source.md#L1385) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。

## 原文摘录

> 以下为 source 中 Algorithm 4 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。

```text
Algorithm 4 Keygen(ϕ, q)
Require: A monic polynomial ϕ ∈ Z[x], a modulus q
Ensure: A secret key sk, a public key pk
            [ G ← NTRUGen(ϕ,
  1: f, g, F,            ]        q)                                   ▷ Solving the NTRU equation
               g −f
  2: B ←
              G −F
  3: B̂ ← FFT(B)                    ▷ Compute the FFT for each of the 4 components {g, −f, G, −F }
  4: G ← B̂ × B̂    ⋆

  5: T ← ﬀLDL (G)
                  ⋆
                                                                          ▷ Computing the LDL⋆ tree
  6: for each leaf leaf of T do                                                 ▷ Normalization step
                            √
  7:     leaf.value ← σ/ leaf.value
  8: sk ← (B̂, T)
  9: h ← gf −1 mod q
 10: pk ← h
 11: return sk, pk
```

## 公式或伪代码

以下保留 source 提取稿中的算法标题、输入/输出和伪代码；分页造成的空白/字形异常以 PDF 为准。

```text
Algorithm 4 Keygen(ϕ, q)
Require: A monic polynomial ϕ ∈ Z[x], a modulus q
Ensure: A secret key sk, a public key pk
            [ G ← NTRUGen(ϕ,
  1: f, g, F,            ]        q)                                   ▷ Solving the NTRU equation
               g −f
  2: B ←
              G −F
  3: B̂ ← FFT(B)                    ▷ Compute the FFT for each of the 4 components {g, −f, G, −F }
  4: G ← B̂ × B̂    ⋆

  5: T ← ﬀLDL (G)
                  ⋆
                                                                          ▷ Computing the LDL⋆ tree
  6: for each leaf leaf of T do                                                 ▷ Normalization step
                            √
  7:     leaf.value ← σ/ leaf.value
  8: sk ← (B̂, T)
  9: h ← gf −1 mod q
 10: pk ← h
 11: return sk, pk
```

## 输入与输出

以算法正文中的输入/输出约定为准；`q = 12289`、`n = 512/1024`、`σ`/`σ′` 与定点精度必须绑定所选参数集（Falcon-512 / Falcon-1024 / Falcon-padded）。返回布尔值或错误码时，其语义也属于接口边界。

## 项目映射

- 第 1 行 → `falcon_keygen`（内部调 `falcon_ntrugen`）；第 9–10 行 → 同块的扩展欧几里得求 `h = g·f⁻¹ mod q`，输出 `[f \| g \| F \| G \| h]`；
- 第 2–4 行 → `falcon_gram`（`[G00 \| G10 \| G11]`）；第 5 行 → `falcon_ffldl`；第 6–7 行 → `falcon_ffsampling` 入口。

## 核验与缺项

- 原文覆盖：Algorithm 4 已独立定位到 source 第 1385 行。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分"标准算法""项目映射"和"未实现"。
- 向量核验：`tests/unit/falcon-keygen-contract.test.ts` 覆盖式 (3.15)、`h·f ≡ g`、Gram 与独立 DFT 对照、叶子几何均值（n=2/4/512）。
- `σ′` 边界（2026-11-29 更新）：原文称 `σ′` 恒在 `[σmin, σmax]`。此前 n=512 的密钥动辄有 12–37/512 个叶子越界，根因不在树（把参考实现生成的密钥喂进本项目的 `falcon_gram → falcon_ffldl`，叶子全在范围内），而在密钥材料：`falcon_reduce` 的 `fast` 路径把浮点 `k` 截断取整（`(F,G)` 偏大约 2 倍，见 `07-reduce.md`），以及 `falcon_ntrugen` 缺 §4.4.2 的奇偶过滤与把 `γ` 写成逐项 `max`（见 `05-ntrugen.md`）。三处修好后自产 6 把 n=512 密钥的 `σ′` 全部落在 `[1.2795, 1.7469]`，越界 0/512，分布与参考实现一致。`falcon_ffsampling` 仍保持 fail-closed。
- 签名侧（2026-11-30 已修）：n=512 的 `falcon_sign` 此前算出的 `‖s‖²` 比真实系数范数大 30 倍以上，根因是 `falcon_ffsampling` 的 ⊙ 写成了实分量逐项相乘（见 `11-ffsampling.md`），不是密钥材料。修好后 `tests/unit/falcon-sign-standard.test.ts` 用标准界 `⌊β²⌋ = 34034726` 跑通 n=512 的 `Sign → Verify`。
- 随机流规模（2026-11-30 实测）：`falcon_keygen` 的拒绝采样很吃流——n=512 需要 **8–16 MB**
  （8 MB 在 1.1 s 内耗尽，16 MB 通过），连 n=4 教学度数也要 8 MB（2 MB、4 MB 均耗尽）；
  测试里给的 160 MB 只是富余量。因此演示层不能靠 `drbg_generate`（单次上限 64 KB）喂 keygen，
  改用 `pq_xof`（SHAKE-256，FIPS 202）从固定种子展开，见 `demos/procedures/Falcon-FullChain.json`。
- 随机流展开的速度不对称（2026-11-30 实测）：JavaScript 侧 `pq_xof` 是纯 JS Keccak，16 MB 需 **19.5 s**
  （约 0.8 MB/s）；Python 侧走 `hashlib`，同样 16 MB 只要 63 ms。两者输出逐字节相同。
  这条限制使标准度数的全链演示在 JS 里至少要 20 s，故演示工作区取 n=4 教学度数，
  标准度数仍由单测（生成代码执行）与 Falcon-1024 验签 Demo 覆盖。
