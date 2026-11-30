# Algorithm 7 — Reduce（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 原语 / 函数 |
| 标准定位 | Falcon Specification v1.2 §3.8.2，Algorithm 7 `Reduce` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L1509) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 1509 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 已实现（`falcon_reduce`） |

## 标准定义

本页只承载 Algorithm 7 的独立定义；其依赖的参数、采样器、编码约定和安全性论证仍按 Falcon v1.2 对应章节解释，不能用项目教学参数反推原文参数。

## 原文定位与引用

该条目从 [Falcon v1.2 原文提取稿](./00-Standard-Source.md#L1509) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。

## 原文摘录

> 以下为 source 中 Algorithm 7 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。

```text
Algorithm 7 Reduce(f, g, F, G)
Require: Polynomials f, g, F, G ∈ Z[x]/(ϕ)
Ensure: (F, G) is reduced with respect to (f, g)
 1: do        ⌊ ⋆         ⌉
                        ⋆                                            ⋆      ⋆
 2:     k ← Ff ff ⋆+Gg
                   +gg ⋆                                     ▷ Ff ff ⋆+Gg
                                                                       +gg ⋆
                                                                              ∈ Q[x]/(ϕ) and k ∈ Z[x]/(ϕ)
 3:     F ← F − kf
 4:     G ← G − kg
 5: while k ̸= 0            ▷ Multiple iterations may be needed, e.g. if k is computed in small precision.




                                                   35
```

## 公式或伪代码

以下保留 source 提取稿中的算法标题、输入/输出和伪代码；分页造成的空白/字形异常以 PDF 为准。

```text
Algorithm 7 Reduce(f, g, F, G)
Require: Polynomials f, g, F, G ∈ Z[x]/(ϕ)
Ensure: (F, G) is reduced with respect to (f, g)
 1: do        ⌊ ⋆         ⌉
                        ⋆                                            ⋆      ⋆
 2:     k ← Ff ff ⋆+Gg
                   +gg ⋆                                     ▷ Ff ff ⋆+Gg
                                                                       +gg ⋆
                                                                              ∈ Q[x]/(ϕ) and k ∈ Z[x]/(ϕ)
 3:     F ← F − kf
 4:     G ← G − kg
 5: while k ̸= 0            ▷ Multiple iterations may be needed, e.g. if k is computed in small precision.




                                                   35
```

## 输入与输出

以算法正文中的输入/输出约定为准；`q = 12289`、`n = 512/1024`、`σ`/`σ′` 与定点精度必须绑定所选参数集（Falcon-512 / Falcon-1024 / Falcon-padded）。返回布尔值或错误码时，其语义也属于接口边界。

## 项目映射

已实现：`falcon_reduce`（`F`/`G`/`f`/`g` 四个 `BigPoly` → `BigPoly`，输出长度 `2n`，前半为规约后 `F`、后半为规约后 `G`）。块上端口顺序是 `F, G, f, g`（把被规约对象放在前面），与原文签名 `Reduce(f, g, F, G)` 的顺序不同，tooltip 里写明了这一点。

实现要点：

- 伴随按式 (3.6) 落地：`adj[0] = a[0]`、`adj[i] = −a[n−i]`（`i ≥ 1`）。
- **`den = f·f⋆ + g·g⋆` 不是常数多项式**（实测 n=512 时 511 个非常数项里有 508 个非零），所以 `k` 必须做 `Q[x]/(x^n+1)` 里的**多项式求逆**，不能写成「逐系数除以 `den[0]`」。这是本算法最容易做错的一处：写成逐系数除法时 `fG − gF` 不变量仍然看着「差不多」，但范数会爆炸。
- 求逆用 Q[x] 上的扩展欧几里得，跟踪的是 **`f` 的系数**（`r = s·mod + t·f` 里的 `t`），不是模数的系数。
- 舍入为 round-half-away-from-zero（正数 `⌊x + 1/2⌋`、负数对称），两语言逐字同式；不用 `Math.round` 或 Python `round()`（后者是银行家舍入，会在 `.5` 上分叉）。
- 循环上限 4096 轮，超限抛错而不是挂住。64 轮不够：塔的最深层（n=4 一类）会拿到系数大到 1e200 的未规约 `(F,G)`，而 Babai 每轮只削掉约两位十进制（近奇异方向上 `k` 的条件数差），实测需要上百轮才收敛。
- `fast` 路径把浮点 `k` 取整回整数时必须**四舍五入**，不能截断低位。截断让 `k` 的每个系数系统性偏小（平均 −0.5），而 `k·(f,g)` 的误差方向固定、逐轮一致累加，实测把 `(F,G)` 抬到约 2 倍长度（n=512：max 215/rms 52 对参考实现的 84/rms 27）。改成四舍五入后，同一组 `(f,g)` 上本块与参考实现的 `(F,G)` **逐系数相同**。

### 两种模式：精度用在哪一步要分开看

块上有 `MODE` 字段，默认 `exact`。**`k` 的精度**与**减法的精度**是两件事，规格只对后者有硬要求：

- 原文 Algorithm 7 第 5 行自带注释：`while k ≠ 0 ▷ Multiple iterations may be needed, e.g. if k is computed in small precision.` ——`k` 允许用低精度算，靠迭代收尾。
- 原文 §4.4 则要求：`kf` 与 `kg` 的减法「this operation must be exact, and is performed on the integer values, not the floating-point approximations」。

| | `exact`（默认） | `fast` |
|---|---|---|
| `k` 的求法 | 精确有理数：`Python fractions.Fraction`、JS 自建 `BigInt` 分子/分母并约分；`ff⋆+gg⋆` 在 `Q[x]/(x^n+1)` 上用扩展欧几里得求逆 | 按 §4.4 式 (4.6) 在 FFT 域用 double 求，取整回系数域 |
| 终止判据 | `k = 0`（`k` 精确，一轮即到） | 最大幅值不再下降（§4.4「applied repeatedly as long as it works」） |
| 减法精度 | 精确整数 | **同为精确整数**（规格硬要求） |
| 跨语言 | **逐位相等**（`tests/unit/falcon-reduce-contract.test.ts` 断言） | **不保证**：`k` 走 `cos`/`sin`，V8 与 CPython 的 libm 在该角度集上可差 1 ulp |
| 代价 | 瓶颈是 `Q[x]` 求逆，实测占 84–100% | 瓶颈转为 `k·f` 的整数乘法 |

`fast` 路径不承诺跨语言逐位相等，这不是放弃判据，而是把两种判据分给两条路径：`exact` 证明两语言实现一致，`fast` 证明规格真正要求的性质（不变量、范数、幅值下降、幂等）。两组用例分别在 `falcon-reduce-contract.test.ts` 与 `falcon-reduce-fast.test.ts`。

## 核验与缺项

- 原文覆盖：Algorithm 7 已独立定位到 source 第 1509 行；§4.4「Babai's Reduction」在第 2564 行。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分「标准算法」「项目映射」和「未实现」。
- 向量核验：原文没有 Reduce 的测试向量。`tests/unit/falcon-reduce-contract.test.ts` 用两条可脱离 NTRUSolve 独立成立的判据：`f·G − g·F` 在 `Z[x]/(x^n+1)` 中**逐系数完全不变**（k 算错必然破裂），以及规约后 `‖(F,G)‖²` 严格下降。另有固定点幂等、独立 Python 参考实现对拍、`10^40` 级大系数跨语言逐位相等。
- `fast` 路径另有一组契约（`tests/unit/falcon-reduce-fast.test.ts`）：不变量、幅值严格下降、与 `exact` 同量级（位宽差 ≤2）、幂等、不可逆与长度不一致时双侧拒绝；
  标准度数 n=512 与 n=1024 单独覆盖不变量、幅值下降与跨语言差异上界。
- **`fast` 的跨语言差异（2026-11-30 实测）**：n=512 与 n=1024 的标准度数实例上，JavaScript 与 Python 的规约结果
  逐系数相同（差 0 个）。但这不是可断言性质：`k` 由 FFT 与 libm 的 `cos`/`sin` 算出，V8 与 CPython 在 508 个 Falcon
  角度中有 18/17 处差 1 ulp，只有当 `k` 落在 `.5` 取整边界时才会翻转。因此门禁只卡「差异 ≤4 个系数」的上界
  （整段实现分叉会被抓出，个别取整翻转不会造成偶发红），逐位相等的保证留给 `exact` 路径。
- **`exact` 与标准度数的搭配要分开看**：把 n=512/1024 加进那组「与 `exact` 同量级」的用例会让该用例跑成分钟级——
  `exact` 走精确有理数，代价随 n 增长（n=64 时 JS 已超 240 s）。标准度数只跑 `fast`。
- 收敛实测：`exact` 在 n=4/8/16 为 1 轮收敛；`fast` 在 200 bit 输入下 4–21 轮收敛到 9–12 bit（与规格「每轮约减 30 bit」一致）。
- **`exact` 的规模边界**：`Q[x]` 求逆的代价随 n 急剧增长。实测生成代码 n=16 约 0.2 s、n=32 约 7 s（JS）/ 0.6 s（Python）、n=64 时 JS 超过 240 s 未完成。n≤32 可用于教学与小块验证，**不能**声称支撑 n=512 的 Keygen。
- **`fast` 已接入 RNS/NTT**：规格 §4.4「At high degree (i.e. low recursion depth), RNS and NTT are used」，实现落在 `src/generators/{javascript,python}/falcon/rns.ts`，`k·f` 与 `k·g` 由它完成。素数约束取自规格而非自定：`pj < 2^31`、`pj = 1 mod 2048`（2048 = 2×1024 覆盖最大度数，故同一张 40 素数表对所有 n ≤ 1024 通用）、从 2^31 向下取。是否走 RNS 只看结构条件（n 是 2 的幂、4 ≤ n ≤ 1024、位宽能被表容量覆盖），不设度数阈值；条件不成立时回落到朴素 O(n²)，两条路径结果逐位相同，判据是 `falcon-reduce-fast.test.ts` 直接调用生成代码里的 RNS 乘法、与测试侧朴素乘法在 n=64/512、200 bit 系数下逐位对拍，另有非 2 的幂（n=6）的阴性对照。实测 `k·f`：n=512 朴素 14.2 ms → RNS 5.5 ms（2.57×），n=1024 58.2 ms → 10.9 ms（5.33×）。
- 类型边界：本块的系数是 `BigPoly`（任意精度整数），与 `IntList` 之间只有显式转换块 `falcon_bigpoly_from_intlist` / `falcon_bigpoly_to_intlist`；降回时越界抛错，不静默截断。
