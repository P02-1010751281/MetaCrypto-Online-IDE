# Algorithm 5 — NTRUGen（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 原语 / 函数 |
| 标准定位 | Falcon Specification v1.2 §3.8.2，Algorithm 5 `NTRUGen` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L1430) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 1430 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 已实现（`falcon_ntrugen`） |

## 标准定义

本页只承载 Algorithm 5 的独立定义；其依赖的参数、采样器、编码约定和安全性论证仍按 Falcon v1.2 对应章节解释，不能用项目教学参数反推原文参数。

## 原文定位与引用

该条目从 [Falcon v1.2 原文提取稿](./00-Standard-Source.md#L1430) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。

## 原文摘录

> 以下为 source 中 Algorithm 5 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。

```text
Algorithm 5 NTRUGen(ϕ, q)
Require: A monic polynomial ϕ ∈ Z[x] of degree n, a modulus q
Ensure: Polynomials√
                      f, g, F, G
                                                                                                   √
 1: σ{f,g} ← 1.17 q/2n                             ▷ σ{f,g} is chosen so that E[∥(f, g)∥] = 1.17 q
 2: for i from 0 to n − 1 do
 3:      fi ← DZ,σ{f,g} ,0                                                           ▷ See also (3.29)
 4:      gi ← DZ,σ{f,g} ,0
          ∑
 5: f ← i fi xi                                                                             ▷ f ∈ Z[x]/(ϕ)
          ∑
 6: g ← i gi xi                                                                             ▷ g ∈ Z[x]/(ϕ)
 7: if NTT(f ) contains 0 as a coefficient then                          ▷ Check that f is invertible mod q
 8:     restart {             (                   ) }
                                  qf ⋆       qg ⋆
 9: γ ← max ∥(g, −f )∥ , f f ⋆ +gg⋆ , f f ⋆ +gg⋆                          ▷ Using (3.9) with (3.8) or (3.10)
                 √
10: if γ > 1.17 q then                                                    ▷ Check that γ = ∥B∥GS is short
11:     restart
12: F, G ← NTRUSolven,q (f, g)                        ▷ Computing F, G such that f G − gF = q mod ϕ
13: if (F, G) = ⊥ then
14:     restart
15: return f, g, F, G


One way to sample z ← Dσ{f,g} (lines 5 and 6) is to perform:
                                           
                     4096/n
                       ∑                   z ← SamplerZ(0, σ ∗ ),
                                              i
                z=            zi ,   where  ∗          √                                            (3.29)
                       i=1                   σ = 1.17 ·   q
                                                            ≈ 1.43300980528773
                                                            8192

This
   √ exploits the fact the sum of k Gaussians of standard deviation σ ∗ is a Gaussian of standard deviation
σ ∗ k. Here σ ∗ is chosen so that σ ∗ ≤ σmax , see Section 3.9.3. Note that the reference code currently
implements a similar idea, but with a σ ∗ > σmax for which we sample using a precomputed table.

                                                     34
Solving the NTRU equation (3.15)

We now explain how to solve (3.15). As mentioned in Section 3.8.1, we repeatedly use the field norm N
to map f, g to a smaller ring Z[x]/(xn/2 + 1), until we reach the ring Z. Solving (3.15) then amounts to
computing an extended GCD over Z, which is simple. We then use the multiplicative properties of the
field norm to repeatedly lift the solutions up to Z[x]/(xn + 1), at which point we have solved (3.15).
```

## 公式或伪代码

以下保留 source 提取稿中的算法标题、输入/输出和伪代码；分页造成的空白/字形异常以 PDF 为准。

```text
Algorithm 5 NTRUGen(ϕ, q)
Require: A monic polynomial ϕ ∈ Z[x] of degree n, a modulus q
Ensure: Polynomials√
                      f, g, F, G
                                                                                                   √
 1: σ{f,g} ← 1.17 q/2n                             ▷ σ{f,g} is chosen so that E[∥(f, g)∥] = 1.17 q
 2: for i from 0 to n − 1 do
 3:      fi ← DZ,σ{f,g} ,0                                                           ▷ See also (3.29)
 4:      gi ← DZ,σ{f,g} ,0
          ∑
 5: f ← i fi xi                                                                             ▷ f ∈ Z[x]/(ϕ)
          ∑
 6: g ← i gi xi                                                                             ▷ g ∈ Z[x]/(ϕ)
 7: if NTT(f ) contains 0 as a coefficient then                          ▷ Check that f is invertible mod q
 8:     restart {             (                   ) }
                                  qf ⋆       qg ⋆
 9: γ ← max ∥(g, −f )∥ , f f ⋆ +gg⋆ , f f ⋆ +gg⋆                          ▷ Using (3.9) with (3.8) or (3.10)
                 √
10: if γ > 1.17 q then                                                    ▷ Check that γ = ∥B∥GS is short
11:     restart
12: F, G ← NTRUSolven,q (f, g)                        ▷ Computing F, G such that f G − gF = q mod ϕ
13: if (F, G) = ⊥ then
14:     restart
15: return f, g, F, G


One way to sample z ← Dσ{f,g} (lines 5 and 6) is to perform:
                                           
                     4096/n
                       ∑                   z ← SamplerZ(0, σ ∗ ),
                                              i
                z=            zi ,   where  ∗          √                                            (3.29)
                       i=1                   σ = 1.17 ·   q
                                                            ≈ 1.43300980528773
                                                            8192

This
   √ exploits the fact the sum of k Gaussians of standard deviation σ ∗ is a Gaussian of standard deviation
σ ∗ k. Here σ ∗ is chosen so that σ ∗ ≤ σmax , see Section 3.9.3. Note that the reference code currently
implements a similar idea, but with a σ ∗ > σmax for which we sample using a precomputed table.

                                                     34
Solving the NTRU equation (3.15)

We now explain how to solve (3.15). As mentioned in Section 3.8.1, we repeatedly use the field norm N
to map f, g to a smaller ring Z[x]/(xn/2 + 1), until we reach the ring Z. Solving (3.15) then amounts to
computing an extended GCD over Z, which is simple. We then use the multiplicative properties of the
field norm to repeatedly lift the solutions up to Z[x]/(xn + 1), at which point we have solved (3.15).
```

## 输入与输出

以算法正文中的输入/输出约定为准；`q = 12289`、`n = 512/1024`、`σ`/`σ′` 与定点精度必须绑定所选参数集（Falcon-512 / Falcon-1024 / Falcon-padded）。返回布尔值或错误码时，其语义也属于接口边界。

## 项目映射

对应积木 `falcon_ntrugen`：`Number × Number × RandomStream → BigPoly`，输出 `[f | g | F | G]`；第 7/10/13 行三处 restart 按原文重试（原文只说 restart，不设上限；实现上限 512 轮，超限抛错）。

第 7–11 行的过滤按 §4.4.2「Filtering」落地，其中两处口径要写清：

- **奇偶过滤**：§4.4.2 要求 `Res(f, φ)` 与 `Res(g, φ)` 均为奇——`GF(2)` 上 `x^n+1 = (x+1)^n`，所以它等价于「斜对 `φ` 的结果式为奇」→「`f(1) ≠ 0`」→「系数和为奇」。缺这一步时，参考实现的塔式求解器直接失败（实测同为奇偶的样本它才返回 `F,G`），而我们的精确求解器虽然能解出另一组解，代价是 `(F,G)` 偏大、树叶子 `σ′` 越界。现在两个采样都按此过滤，偶数即重采。
- **`γ` 取 `∥B∥_GS`，不是逐项取最大**：原文 (3.28) 把 `∥(g,−f)∥`、`∥qf/(ff⋆+gg⋆)∥`、`∥qg/(ff⋆+gg⋆)∥` 放在一个 `max` 里，但同一句称 `γ = ∥B∥_GS`。GSO 第二行的分量由 `fG − gF = q` 给出，其范数平方是两项之**和**（`a2/n + b2/n`）。按逐项 max 实现会放进条件数差的 `(f,g)`：实测 6 把这样的密钥 `a2+b2` 落在 17.4k–21.8k（界 16.8k），叶子 `σ′` 有 2–35/512 越界；参考实现的 6 把钥匙全部 < 16.8k、0 越界。改成求和后，自产密钥 6/6 的 `σ′` 落在 `[1.28, 1.75]`。
- §4.4.2 三条过滤合起来单轮通过率约 2%（奇偶 1/4 × GSO 界约 1/10 × 可逆性 0.96），所以 `n = 512` 一次密钥生成平均要几十轮、消耗数 MB 随机流；`tests/unit/falcon-ntrugen-contract.test.ts` 因此把流调到 40 MB。

## 核验与缺项

- 原文覆盖：Algorithm 5 已独立定位到 source 第 1430 行。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分"标准算法""项目映射"和"未实现"。
- 向量核验：原文没有该算法的 KAT；判据见 `tests/unit/falcon-ntrugen-contract.test.ts`。
