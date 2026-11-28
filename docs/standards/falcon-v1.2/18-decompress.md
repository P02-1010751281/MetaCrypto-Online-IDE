# Algorithm 18 — Decompress（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 解码 |
| 标准定位 | Falcon Specification v1.2 §3.11.3，Algorithm 18 `Decompress` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L2071) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 2071 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 已实现（`falcon_decompress`） |

## 标准定义

本页只承载 Algorithm 18 的独立定义；其依赖的参数、采样器、编码约定和安全性论证仍按 Falcon v1.2 对应章节解释，不能用项目教学参数反推原文参数。

## 原文定位与引用

该条目从 [Falcon v1.2 原文提取稿](./00-Standard-Source.md#L2071) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。

## 原文摘录

> 以下为 source 中 Algorithm 18 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。

```text
Algorithm 18 Decompress(str, slen)
Ensure: A bitstring str = (str[i])i=0,...,slen−1 , a bitlength slen
                                 ∑
Require: A polynomial s = si xi ∈ Z[x], or ⊥
  1: if |str| ̸= slen then                                                         ▷ Enforce fixed bitlength
  2:      return ⊥
  3: for i from 0 to (n − 1) do
                 ∑
  4:      si′ ← 6j=0 26−j · str[1 + j]                                    ▷ We recover the lowest bits of |si |.
  5:      k←0                                                            ▷ We recover the highest bits of |si |.
  6:      while str[8 + k] = 0 do
  7:           k ←k+1
  8:      si ← (−1)str[0] · (s′i + 27 k)                                                 ▷ We recompute si .
  9:      if (si = 0) and (str[0] = 1) then                             ▷ Enforce unique encoding if si = 0
 10:           return ⊥
 11:      str ← str[9 + k . . . ℓ − 1]                            ▷ We remove the bits of str that encore si .
 12: if (str ̸= 0|str| ) then                                                     ▷ Enforce trailing bits at 0
 13:      return ⊥
                   ∑
 14: return s = n−1   i=0 si x
                               i




with these conventions:
        • The leftmost bit is 0, and the fourth bit from the left is 1 (in previous versions of Falcon, these
          bits may had have different values).
        • Bits cc are 01 or 10 to specify the encoding method for s. Encoding 01 uses the compression
          algorithm described in Section 3.11.2; encoding 10 is alternate uncompressed encoding in which
          each coefficient of s is encoded over a fixed number of bits.
        • Bits nnnn encode a value ℓ such that the Falcon degree is n = 2ℓ . ℓ must be in the allowed range
          (1 to 10).
Following the header byte are the nonce string r (40 bytes), then the encoding of s itself.
Signatures are then normally padded with zeros up to the prescribed length (sbytelen). Verifiers may also
support unpadded signatures, which do not have a fixed size, but are (on average) slightly shorter than
padded signatures. Partial padding is not valid: if the signature has padding bytes, then all padding bytes
must be zero, and the total padded length must be equal to sbytelen.
When using the alternate uncompressed format (cc is 10 in the header byte), all elements of s are encoded
over exactly 12 bits each (signed big-endian encoding, using two’s complement for negative integers; the
valid range is −2047 to +2047, the value −2048 being forbidden)2 . This uncompressed format yields
larger signatures and is meant to support the uncommon situations in which signature values and signed
messages are secret: uncompressed signatures can be decoded and encoded with constant-time imple-
mentations that do not leak information through timing-based side channels.
    2
      In some reduced versions of Falcon, with degree 16 or less, fewer bits may be used. These reduced versions do not offer
any security and are used only for research and tests.


                                                             48
```

## 公式或伪代码

以下保留 source 提取稿中的算法标题、输入/输出和伪代码；分页造成的空白/字形异常以 PDF 为准。

```text
Algorithm 18 Decompress(str, slen)
Ensure: A bitstring str = (str[i])i=0,...,slen−1 , a bitlength slen
                                 ∑
Require: A polynomial s = si xi ∈ Z[x], or ⊥
  1: if |str| ̸= slen then                                                         ▷ Enforce fixed bitlength
  2:      return ⊥
  3: for i from 0 to (n − 1) do
                 ∑
  4:      si′ ← 6j=0 26−j · str[1 + j]                                    ▷ We recover the lowest bits of |si |.
  5:      k←0                                                            ▷ We recover the highest bits of |si |.
  6:      while str[8 + k] = 0 do
  7:           k ←k+1
  8:      si ← (−1)str[0] · (s′i + 27 k)                                                 ▷ We recompute si .
  9:      if (si = 0) and (str[0] = 1) then                             ▷ Enforce unique encoding if si = 0
 10:           return ⊥
 11:      str ← str[9 + k . . . ℓ − 1]                            ▷ We remove the bits of str that encore si .
 12: if (str ̸= 0|str| ) then                                                     ▷ Enforce trailing bits at 0
 13:      return ⊥
                   ∑
 14: return s = n−1   i=0 si x
                               i




with these conventions:
        • The leftmost bit is 0, and the fourth bit from the left is 1 (in previous versions of Falcon, these
          bits may had have different values).
        • Bits cc are 01 or 10 to specify the encoding method for s. Encoding 01 uses the compression
          algorithm described in Section 3.11.2; encoding 10 is alternate uncompressed encoding in which
          each coefficient of s is encoded over a fixed number of bits.
        • Bits nnnn encode a value ℓ such that the Falcon degree is n = 2ℓ . ℓ must be in the allowed range
          (1 to 10).
Following the header byte are the nonce string r (40 bytes), then the encoding of s itself.
Signatures are then normally padded with zeros up to the prescribed length (sbytelen). Verifiers may also
support unpadded signatures, which do not have a fixed size, but are (on average) slightly shorter than
padded signatures. Partial padding is not valid: if the signature has padding bytes, then all padding bytes
must be zero, and the total padded length must be equal to sbytelen.
When using the alternate uncompressed format (cc is 10 in the header byte), all elements of s are encoded
over exactly 12 bits each (signed big-endian encoding, using two’s complement for negative integers; the
valid range is −2047 to +2047, the value −2048 being forbidden)2 . This uncompressed format yields
larger signatures and is meant to support the uncommon situations in which signature values and signed
messages are secret: uncompressed signatures can be decoded and encoded with constant-time imple-
mentations that do not leak information through timing-based side channels.
    2
      In some reduced versions of Falcon, with degree 16 or less, fewer bits may be used. These reduced versions do not offer
any security and are used only for research and tests.


                                                             48
```

## 输入与输出

以算法正文中的输入/输出约定为准；`q = 12289`、`n = 512/1024`、`σ`/`σ′` 与定点精度必须绑定所选参数集（Falcon-512 / Falcon-1024 / Falcon-padded）。返回布尔值或错误码时，其语义也属于接口边界。

## 项目映射

无对应积木。

## 核验与缺项

- 原文覆盖：Algorithm 18 已独立定位到 source 第 2071 行。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分"标准算法""项目映射"和"未实现"。
- 向量核验：本算法当前无项目实现，故无向量核验；引用原文给出的 KAT 前须先在仓库内落地。
