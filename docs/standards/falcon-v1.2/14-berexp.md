# Algorithm 14 — BerExp（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 原语 / 函数 |
| 标准定位 | Falcon Specification v1.2 §3.9.3，Algorithm 14 `BerExp` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L1846) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 1846 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 已实现（`falcon_ber_exp`） |

## 标准定义

本页只承载 Algorithm 14 的独立定义；其依赖的参数、采样器、编码约定和安全性论证仍按 Falcon v1.2 对应章节解释，不能用项目教学参数反推原文参数。

## 原文定位与引用

该条目从 [Falcon v1.2 原文提取稿](./00-Standard-Source.md#L1846) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。

## 原文摘录

> 以下为 source 中 Algorithm 14 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。

```text
Algorithm 14 BerExp(x, ccs)
Require: Floating point values x, ccs ≥ 0
Ensure: A single bit, equal to 1 with probability ≈ ccs · exp(−x)
  1: s ← ⌊x/ ln(2)⌋     ▷ Compute the unique decomposition x = 2s · r, with (r, s) ∈ [0, ln 2) × Z+
  2: r ← x − s · ln(2)
  3: s ← min(s, 63)
  4: z ← (2 · ApproxExp(r, ccs) − 1) >> s           ▷ z ≈ 264−s · ccs · exp(−r) = 264 · ccs · exp(−x)
  5: i ← 64
  6: do
  7:     i←i−8
  8:     w ← UniformBits(8) − ((z >> i) & 0xFF)
  9: while ((w = 0) and (i > 0))                  ▷ This loop does not need to be done in constant-time
 10: return Jw < 0K                               ▷ Return 1 with probability 2−64 · z ≈ ccs · exp(−x)
```

## 公式或伪代码

以下保留 source 提取稿中的算法标题、输入/输出和伪代码；分页造成的空白/字形异常以 PDF 为准。

```text
Algorithm 14 BerExp(x, ccs)
Require: Floating point values x, ccs ≥ 0
Ensure: A single bit, equal to 1 with probability ≈ ccs · exp(−x)
  1: s ← ⌊x/ ln(2)⌋     ▷ Compute the unique decomposition x = 2s · r, with (r, s) ∈ [0, ln 2) × Z+
  2: r ← x − s · ln(2)
  3: s ← min(s, 63)
  4: z ← (2 · ApproxExp(r, ccs) − 1) >> s           ▷ z ≈ 264−s · ccs · exp(−r) = 264 · ccs · exp(−x)
  5: i ← 64
  6: do
  7:     i←i−8
  8:     w ← UniformBits(8) − ((z >> i) & 0xFF)
  9: while ((w = 0) and (i > 0))                  ▷ This loop does not need to be done in constant-time
 10: return Jw < 0K                               ▷ Return 1 with probability 2−64 · z ≈ ccs · exp(−x)
```

## 输入与输出

以算法正文中的输入/输出约定为准；`q = 12289`、`n = 512/1024`、`σ`/`σ′` 与定点精度必须绑定所选参数集（Falcon-512 / Falcon-1024 / Falcon-padded）。返回布尔值或错误码时，其语义也属于接口边界。

## 项目映射

已实现：`falcon_ber_exp`（`X`（`Number`）、`CCS`（`Number`）、`RANDOMBYTES`（`Bytes`）→ `Number`（0 或 1））。按原文逐字节比较 `ApproxExp(x, ccs)` 与随机字节流：高位相等才继续消费下一个字节，因此每轮消耗的字节数依赖比较结果，不能用固定长度一次性读取。`s = ⌊x/ln2⌋` 封顶 63。随机字节不足时两侧抛错。

## 核验与缺项

- 原文覆盖：已独立定位到 source 对应行。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分“标准算法”“项目映射”和“未实现”。
- 向量核验：原文没有 BerExp 的独立向量。`tests/unit/falcon-berexp-contract.test.ts` 的 13 组期望值由独立 Python 参考实现算出后写死，按「前缀与 z 相同、靠后面字节定 0/1」设计，含 `s=0`、`s=1`、`s` 封顶 63（`x=100`）与 `ccs=0` 的回绕边界。这**不是**标准 KAT。
- 边界：`ccs=0` 时原文的 `2·0 − 1` 在 64 位无符号承载下回绕成全 1，实际几乎必返 1；这是原文该分支的真实行为，不是笔误，已写用例锁定。
