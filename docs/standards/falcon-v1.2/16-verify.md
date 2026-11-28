# Algorithm 16 — Verify（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 组合 / 验证 |
| 标准定位 | Falcon Specification v1.2 §3.10.2，Algorithm 16 `Verify` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L1964) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 1964 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 已实现（`falcon_verify`） |

## 标准定义

本页只承载 Algorithm 16 的独立定义；其依赖的参数、采样器、编码约定和安全性论证仍按 Falcon v1.2 对应章节解释，不能用项目教学参数反推原文参数。

## 原文定位与引用

该条目从 [Falcon v1.2 原文提取稿](./00-Standard-Source.md#L1964) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。

## 原文摘录

> 以下为 source 中 Algorithm 16 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。

```text
Algorithm 16 Verify (m, sig, pk, ⌊β 2 ⌋)
Require: A message m, a signature sig = (r, s), a public key pk = h ∈ Zq [x]/(ϕ), a bound ⌊β 2 ⌋
Ensure: Accept or reject
 1: c ← HashToPoint(r∥m, q, n)
 2: s2 ← Decompress(s, 8 · sbytelen − 328)
 3: if (s2 = ⊥) then
 4:      reject                                                             ▷ Reject invalid encodings
                                                                                        ⌈     ⌉     ⌊ ⌋
 5: s1 ← c − s2 h mod q                             ▷ s1 should be normalized between − 2q and 2q
 6: if ∥(s1 , s2 )∥2 ≤ ⌊β 2 ⌋ then
 7:      accept
 8: else
 9:      reject                                                   ▷ Reject signatures that are too long



Computation of s1 can be performed entirely in Zq [x]/(ϕ); the resulting values should then be normal-
ized to the ⌈−q/2⌉ to ⌊q/2⌋ range. In order to avoid computing a square root, the squared norm can be
computed, using only integer operations, and then compared to ⌊β 2 ⌋.

                                                      45
```

## 公式或伪代码

以下保留 source 提取稿中的算法标题、输入/输出和伪代码；分页造成的空白/字形异常以 PDF 为准。

```text
Algorithm 16 Verify (m, sig, pk, ⌊β 2 ⌋)
Require: A message m, a signature sig = (r, s), a public key pk = h ∈ Zq [x]/(ϕ), a bound ⌊β 2 ⌋
Ensure: Accept or reject
 1: c ← HashToPoint(r∥m, q, n)
 2: s2 ← Decompress(s, 8 · sbytelen − 328)
 3: if (s2 = ⊥) then
 4:      reject                                                             ▷ Reject invalid encodings
                                                                                        ⌈     ⌉     ⌊ ⌋
 5: s1 ← c − s2 h mod q                             ▷ s1 should be normalized between − 2q and 2q
 6: if ∥(s1 , s2 )∥2 ≤ ⌊β 2 ⌋ then
 7:      accept
 8: else
 9:      reject                                                   ▷ Reject signatures that are too long



Computation of s1 can be performed entirely in Zq [x]/(ϕ); the resulting values should then be normal-
ized to the ⌈−q/2⌉ to ⌊q/2⌋ range. In order to avoid computing a square root, the squared norm can be
computed, using only integer operations, and then compared to ⌊β 2 ⌋.

                                                      45
```

## 输入与输出

以算法正文中的输入/输出约定为准；`q = 12289`、`n = 512/1024`、`σ`/`σ′` 与定点精度必须绑定所选参数集（Falcon-512 / Falcon-1024 / Falcon-padded）。返回布尔值或错误码时，其语义也属于接口边界。

## 项目映射

已实现：`falcon_verify`（`MSG`(String|Bytes)、`SIG`(Bytes)、`PK`(IntList)、`BOUND`、`Q`、`N` → `Boolean`）。复用同族的 `falcon_hash_to_point` 与 `falcon_decompress`，negacyclic 乘法与归一化各自成函数，两侧逐句对应。

签名结构按原文：1 字节头 + 40 字节 nonce `r` + 压缩的 `s`。原文第 2 步的 `slen = 8·sbytelen − 328` 里，`sbytelen` 是**整个签名**的字节长，展开即 `8·(sbytelen − 41)`，正好是尾部 `s` 段字节数 × 8；实现据此由尾部长度推 `slen`。

参数取值来自 Table 3.3：`q = 12289`；`n = 512` 时 `⌊β²⌋ = 34034726`、`sbytelen = 666`；`n = 1024` 时 `⌊β²⌋ = 70265242`、`sbytelen = 1280`。

## 核验与缺项

- 原文覆盖：Algorithm 16 已独立定位到 source 第 1964 行。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分“标准算法”“项目映射”和“未实现”。
- 向量核验：原文没有 Verify 的已知答案向量。`tests/unit/falcon-verify-contract.test.ts` 的接受向量由独立 Python 参考实现按原文公式构造（小 `n=8` 实例，可手算核对），并配五条拒绝路径；另有把 `bound` 放大到 1e15 的对照，用来区分「`⊥` 拒」与「范数超界拒」。这**不是**标准 KAT。
- 边界：负零编码（`1 0000000 1`）被拒走的是 `Decompress` 的 `⊥` 分支，由上述对照钉住；`negacyclic` 回绕取正（即误用普通卷积）会先在使用例上变红。
- 未证明：真实签名的接受率与安全界、常量时间、`Keygen`/`Sign`（仍未实现）。
