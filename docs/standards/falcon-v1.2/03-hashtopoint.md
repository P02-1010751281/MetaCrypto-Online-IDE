# Algorithm 3 — HashToPoint（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 原语 / 函数 |
| 标准定位 | Falcon Specification v1.2 §3.7，Algorithm 3 `HashToPoint` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L1297) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 1297 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 已实现（`falcon_hash_to_point`） |

## 标准定义

本页只承载 Algorithm 3 的独立定义；其依赖的参数、采样器、编码约定和安全性论证仍按 Falcon v1.2 对应章节解释，不能用项目教学参数反推原文参数。

## 原文定位与引用

该条目从 [Falcon v1.2 原文提取稿](./00-Standard-Source.md#L1297) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。

## 原文摘录

> 以下为 source 中 Algorithm 3 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。

```text
Algorithm 3 HashToPoint(str, q, n)
Require: A string str, a modulus q ≤ 216 , a degree n ∈ N⋆
                            ∑n−1
Ensure: An polynomial c = i=0      ci xi in Zq [x]
  1: k ← ⌊2 /q⌋
              16

  2: ctx ← SHAKE-256-Init()
  3: SHAKE-256-Inject(ctx, str)
  4: i ← 0
  5: while i < n do
  6:     t ← SHAKE-256-Extract(ctx, 16)
  7:     if t < kq then
  8:          ci ← t mod q
  9:          i←i+1
 10: return c



Possible variants.
    • If q > 216 , then larger chunks can be extracted from SHAKE-256 at each step.
    • HashToPoint may be difficult to efficiently implement in a constant-time way; constant-timeness
      may be a desirable feature if the signed data is also secret.
       A variant which is easier to implement with constant-time code extracts 64 bits instead of 16 at
       step 6, and omits the conditional check of step 7. While the omission of the check means that

                                                      31
        some outputs are slightly more probable than others, a Rényi argument [BLL+ 15, Pre17] allows
        to claim that this variant is secure for the parameters set by NIST [NIS16].
Of course, any variant deviating from the procedure expressed in algorithm 3 implies that the same mes-
sage will hash to a different value, which breaks interoperability.
```

## 公式或伪代码

以下保留 source 提取稿中的算法标题、输入/输出和伪代码；分页造成的空白/字形异常以 PDF 为准。

```text
Algorithm 3 HashToPoint(str, q, n)
Require: A string str, a modulus q ≤ 216 , a degree n ∈ N⋆
                            ∑n−1
Ensure: An polynomial c = i=0      ci xi in Zq [x]
  1: k ← ⌊2 /q⌋
              16

  2: ctx ← SHAKE-256-Init()
  3: SHAKE-256-Inject(ctx, str)
  4: i ← 0
  5: while i < n do
  6:     t ← SHAKE-256-Extract(ctx, 16)
  7:     if t < kq then
  8:          ci ← t mod q
  9:          i←i+1
 10: return c



Possible variants.
    • If q > 216 , then larger chunks can be extracted from SHAKE-256 at each step.
    • HashToPoint may be difficult to efficiently implement in a constant-time way; constant-timeness
      may be a desirable feature if the signed data is also secret.
       A variant which is easier to implement with constant-time code extracts 64 bits instead of 16 at
       step 6, and omits the conditional check of step 7. While the omission of the check means that

                                                      31
        some outputs are slightly more probable than others, a Rényi argument [BLL+ 15, Pre17] allows
        to claim that this variant is secure for the parameters set by NIST [NIS16].
Of course, any variant deviating from the procedure expressed in algorithm 3 implies that the same mes-
sage will hash to a different value, which breaks interoperability.
```

## 输入与输出

以算法正文中的输入/输出约定为准；`q = 12289`、`n = 512/1024`、`σ`/`σ′` 与定点精度必须绑定所选参数集（Falcon-512 / Falcon-1024 / Falcon-padded）。返回布尔值或错误码时，其语义也属于接口边界。

## 项目映射

已实现：`falcon_hash_to_point`（`String|Bytes`、`q`、`n` → `IntList`）。SHAKE-256 由生成器内嵌的 Keccak 海绵（JavaScript）与 `hashlib.shake_256`（Python）提供，两侧共用 `pq_xof` 的 SHAKE 注册函数，避免各写一份海绵而分歧。位序按 §3.7 的大端约定（`t = (b0 << 8) | b1`）；`q` 限定在 `[1, 65536]`、`n` 为正整数，越界抛错而不返回可疑结果。

实现按「一次多取若干字节、不够翻倍重取」消费 XOF：SHAKE-256 的输出前缀一致，因此这与逐轮抽取等价，已收下的系数不会被更长的输出改写。

## 核验与缺项

- 原文覆盖：Algorithm 3 已独立定位到 source 第 1297 行。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分"标准算法""项目映射"和"未实现"。
- 向量核验：原文**没有**给出 HashToPoint 的已知答案向量。`tests/unit/falcon-hashtopoint-contract.test.ts` 的期望系数由 Python 标准库按原文规则**独立算出后写死**，并另做跨语言同值、前缀一致性与高拒绝率参数（`q = 40000`）对照。这只能证明与那套独立实现一致，**不是**标准 KAT。
- 未证明：常量时间（原文明确说本算法难以常量时间实现）；`q > 2^16` 的扩展变体；拒绝采样的输出分布统计性质。
