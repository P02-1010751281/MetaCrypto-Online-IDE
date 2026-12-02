# Algorithm 6 — NTRUSolven（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 原语 / 函数 |
| 标准定位 | Falcon Specification v1.2 §3.8.2，Algorithm 6 `NTRUSolven` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L1479) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 1479 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 已实现（`falcon_ntrusolve`） |

## 标准定义

本页只承载 Algorithm 6 的独立定义；其依赖的参数、采样器、编码约定和安全性论证仍按 Falcon v1.2 对应章节解释，不能用项目教学参数反推原文参数。

## 原文定位与引用

该条目从 [Falcon v1.2 原文提取稿](./00-Standard-Source.md#L1479) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。

## 原文摘录

> 以下为 source 中 Algorithm 6 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。

```text
Algorithm 6 NTRUSolven,q (f, g)
Require: f, g ∈ Z[x]/(xn + 1) with n a power of two
Ensure: Polynomials F, G such that (3.15) is verified
  1: if n = 1 then
  2:      Compute u, v ∈ Z such that uf − vg = gcd(f, g)                    ▷ Using the extended GCD
  3:      if gcd(f, g) ̸= 1 then
  4:           abort and return ⊥
  5:      (F, G) ← (vq, uq)
  6:      return (F, G)
  7: else
  8:      f ′ ← N(f )                                          ▷ f ′ , g ′ , F ′ , G′ ∈ Z[x]/(xn/2 + 1)
  9:      g ′ ← N(g)                                        ▷ N as defined in either (3.25) or (3.26)
 10:      (F ′ , G′ ) ← NTRUSolven/2,q (f ′ , g ′ )                                      ▷ Recursive call
                     ′ 2
 11:      F ← F (x )g(−x)                                                     ▷ F, G ∈ Z[x]/(xn + 1)
                     ′ 2
 12:      G ← G (x )f (−x)
 13:      Reduce(f, g, F, G)                             ▷ (F, G) is reduced with respect to (f, g)
 14: return (F, G)


NTRUSolve uses Reduce (algorithm 7) as a subroutine to reduce the size of the solutions F, G. The
                                                                             ⌉ Given vectors u, v ∈ Z ,
principle of Reduce is a simple generalization of textbook vectors’ reduction.                         k
                                                                     ⌊
reducing u with respect to v is done by simply performing u ← u − ⟨u,v⟩⟨v,v⟩
                                                                              v. Reduce does the same by
replacing Zk by (Z[x]/(ϕ))2 , u by (F, G) and v by (f, g). A detailed explanation of the mathematical
and algorithmic principles underlying NTRUSolve can be found in [PP19].
```

## 公式或伪代码

以下保留 source 提取稿中的算法标题、输入/输出和伪代码；分页造成的空白/字形异常以 PDF 为准。

```text
Algorithm 6 NTRUSolven,q (f, g)
Require: f, g ∈ Z[x]/(xn + 1) with n a power of two
Ensure: Polynomials F, G such that (3.15) is verified
  1: if n = 1 then
  2:      Compute u, v ∈ Z such that uf − vg = gcd(f, g)                    ▷ Using the extended GCD
  3:      if gcd(f, g) ̸= 1 then
  4:           abort and return ⊥
  5:      (F, G) ← (vq, uq)
  6:      return (F, G)
  7: else
  8:      f ′ ← N(f )                                          ▷ f ′ , g ′ , F ′ , G′ ∈ Z[x]/(xn/2 + 1)
  9:      g ′ ← N(g)                                        ▷ N as defined in either (3.25) or (3.26)
 10:      (F ′ , G′ ) ← NTRUSolven/2,q (f ′ , g ′ )                                      ▷ Recursive call
                     ′ 2
 11:      F ← F (x )g(−x)                                                     ▷ F, G ∈ Z[x]/(xn + 1)
                     ′ 2
 12:      G ← G (x )f (−x)
 13:      Reduce(f, g, F, G)                             ▷ (F, G) is reduced with respect to (f, g)
 14: return (F, G)


NTRUSolve uses Reduce (algorithm 7) as a subroutine to reduce the size of the solutions F, G. The
                                                                             ⌉ Given vectors u, v ∈ Z ,
principle of Reduce is a simple generalization of textbook vectors’ reduction.                         k
                                                                     ⌊
reducing u with respect to v is done by simply performing u ← u − ⟨u,v⟩⟨v,v⟩
                                                                              v. Reduce does the same by
replacing Zk by (Z[x]/(ϕ))2 , u by (F, G) and v by (f, g). A detailed explanation of the mathematical
and algorithmic principles underlying NTRUSolve can be found in [PP19].
```

## 输入与输出

以算法正文中的输入/输出约定为准；`q = 12289`、`n = 512/1024`、`σ`/`σ′` 与定点精度必须绑定所选参数集（Falcon-512 / Falcon-1024 / Falcon-padded）。返回布尔值或错误码时，其语义也属于接口边界。

## 项目映射

已实现：`falcon_ntrusolve`（`f`/`g` 为 `BigPoly`、`q` 为 `Number` → `BigPoly`）。与 `falcon_reduce` 的折中一致，一个输出口返回长度 `2n` 的一条 `BigPoly`：前 `n` 个系数是 `F`，后 `n` 个是 `G`。

实现要点：

- **塔式递归**：按原文第 8–10 行逐层把环次数减半，底层 `n = 1` 退化成整数扩展欧几里得，解 `u·f − v·g = gcd` 后返回 `(vq, uq)`。
- **域范数取式 (3.25)**：`N(f) = f0² − x·f1²`，其中 `f0`、`f1` 是偶数项与奇数项（`f(x) = f0(x²) + x·f1(x²)`）。`x·q` 在 `Z[x]/(x^{n/2}+1)` 中把末项折回首项并取负（`x^{n/2} = −1`）。原文同时给出等价的 (3.26) `N(f) = f(x)·f(−x)`，两条式子在本项目里只落一条，用恒等式验证而不是互相对照。
- **升维与搬移**：`F = F′(x²)·g(−x)`、`G = G′(x²)·f(−x)`——先按偶数位插零升维，再与取负奇数项后的 `g`/`f` 在 `Z[x]/(x^n+1)` 中相乘。
- **每层都 Reduce**：原文第 13 行要求的规约复用 `fast` 路径（`falcon_reduce` 的 `MODE = fast`，规格 §4.4 的近似规约），因此每层结束后 `(F, G)` 已被收小。
- **系数规模**：原文 §3.8.1 自陈递归底层「a few thousands of bits per coefficient」，所以输入输出都是 `BigPoly`，内部只用 `BigInt`（JavaScript）/ `int`（Python），没有一处转 `number`。
- **多项式乘法**：复用 `rns.ts` 的 RNS + NTT 负循环乘（结构条件不成立时回落到朴素 O(n²)），因此 n = 512/1024 也不至于退化成 O(n³)。
- **失败语义**：底层 `gcd(f, g) ≠ 1` 时按原文第 3–4 行 abort——本块没有 ⊥ 值，按同族约定抛错（JavaScript `RangeError`、Python `ValueError`），不返回部分结果；`n` 不是 2 的幂或 `q` 非正时同样抛错。
- `q` 作为参数进入，不绑定 12289；`q = 12289`、`n = 512/1024` 属于参数集选择（Falcon-512 / Falcon-1024），块本身不写死。

## 核验与缺项

- 原文覆盖：Algorithm 6 已独立定位到 source 第 1479 行；域范数式 (3.25)/(3.26) 在第 1268/1274 行；式 (3.15) 的 NTRU 方程在第 1337 行附近。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分「标准算法」「项目映射」和「未实现」。
- 判据：原文没有 NTRUSolve 的测试向量，但式 (3.15) `f·G − g·F = q` 本身是**可逐系数验证的恒等式**——递归、范数、升维、Reduce 任一处算错都会立刻破裂。`tests/unit/falcon-ntrusolve-contract.test.ts` 因此直接断言该残差（除常数项为 `q` 外全为 0），不引入外部期望值。
- 覆盖的实例族：`f = 1`（底层 `gcd(1, N(g)) = 1`）与 `g = 1`（`f` 非平凡，域范数真的被算到），n = 2/4/8/16；另有 n = 512/1024（Falcon 真实度数）的稀疏实例 `f = 1 + 2x`。
- 失败语义核验：底层 `gcd(f, g) = 2` 时两侧抛错；`n = 3`（非 2 的幂）时两侧抛错。
- 实测（本机，JavaScript 侧生成代码）：n = 32/64/128/256 分别约 5.2 / 6.0 / 12.0 / 24.9 ms；n = 512 约 27–34 ms；n = 1024 约 48–53 ms，恒等式全部成立，`(F, G)` 的最大幅值 8–13 bit。
- **缺项**：本块只覆盖 Algorithm 6 本身。上游的 `NTRUGen`（Algorithm 5，采样 `f, g`、算 `γ` 并判 `restart`）与 `Keygen`（Algorithm 4，把结果经 `ﬀLDL⋆` 变成 Falcon 树并归一化）仍未实现；因此不能据此声称「Keygen 已实现」，只能用解出的 `(f, g, F, G)` 单独验证 (3.15)。
- 规模边界：实测只跑到 n = 1024 的**教学规模实例**（`f` 稀疏或系数极小），不是真实 Falcon 参数下由高斯采样得到的 `f, g`；不能把「恒等式成立」外推成「真实密钥生成可用」。
