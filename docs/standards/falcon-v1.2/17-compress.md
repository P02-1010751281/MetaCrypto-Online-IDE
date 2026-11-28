# Algorithm 17 — Compress（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 编码 |
| 标准定位 | Falcon Specification v1.2 §3.11.2，Algorithm 17 `Compress` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L2034) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 2034 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 已实现（`falcon_compress`） |

## 标准定义

本页只承载 Algorithm 17 的独立定义；其依赖的参数、采样器、编码约定和安全性论证仍按 Falcon v1.2 对应章节解释，不能用项目教学参数反推原文参数。

## 原文定位与引用

该条目从 [Falcon v1.2 原文提取稿](./00-Standard-Source.md#L2034) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。

## 原文摘录

> 以下为 source 中 Algorithm 17 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。

```text
Algorithm 17 Compress(s, slen)
                                 ∑
Require: A polynomial s = si xi ∈ Z[x] of degree < n, a string bitlength slen
Ensure: A compressed representation str of s of slen bits, or ⊥
  1: str ← {}                                                                         ▷ str is the empty string
  2: for i from 0 to n − 1 do                          ▷ At each step, str ← (str∥stri ), where stri encodes si
  3:      str ← (str∥b), where b = 1 if si < 0, b = 0 otherwise                         ▷ Encode the sign of si
  4:      str ← (str∥b6 b5 . . . b0 ), where bj = (|si | >> j) & 0x1 ▷ Encode in binary the low bits of |si |
  5:      k ← |si | >> 7
  6:      str ← (str∥0k 1)                                              ▷ Encode in unary the high bits of |si |
  7: if (|str| > slen) then
  8:      str ← ⊥                                                                    ▷ Abort if str is too long
  9: else
 10:      str ← (str∥0slen−|str| )                                                        ▷ Pad str to slen bits
 11: return str

The corresponding decompression algorithm is given in Decompress (algorithm 18). For any polynomial
s ∈ Z[x] such that Compress(s, slen) ̸= ⊥, it holds that Decompress(Compress(s, slen), slen) = s.
We now enforce unique encodings: a polynomial s should have at most one valid encoding str. This is
done via three additional checks in Decompress:
    1. only accept bitstrings of length slen = 8 · sbytelen − 328 (see lines 1 and 2);
   2. only accept 000000001 – and not 100000001 – as a valid encoding of the coefficient 0 (see lines 9
      and 10);
   3. force the last bits of str to be 0 (see lines 12 and 13).
```

## 公式或伪代码

以下保留 source 提取稿中的算法标题、输入/输出和伪代码；分页造成的空白/字形异常以 PDF 为准。

```text
Algorithm 17 Compress(s, slen)
                                 ∑
Require: A polynomial s = si xi ∈ Z[x] of degree < n, a string bitlength slen
Ensure: A compressed representation str of s of slen bits, or ⊥
  1: str ← {}                                                                         ▷ str is the empty string
  2: for i from 0 to n − 1 do                          ▷ At each step, str ← (str∥stri ), where stri encodes si
  3:      str ← (str∥b), where b = 1 if si < 0, b = 0 otherwise                         ▷ Encode the sign of si
  4:      str ← (str∥b6 b5 . . . b0 ), where bj = (|si | >> j) & 0x1 ▷ Encode in binary the low bits of |si |
  5:      k ← |si | >> 7
  6:      str ← (str∥0k 1)                                              ▷ Encode in unary the high bits of |si |
  7: if (|str| > slen) then
  8:      str ← ⊥                                                                    ▷ Abort if str is too long
  9: else
 10:      str ← (str∥0slen−|str| )                                                        ▷ Pad str to slen bits
 11: return str

The corresponding decompression algorithm is given in Decompress (algorithm 18). For any polynomial
s ∈ Z[x] such that Compress(s, slen) ̸= ⊥, it holds that Decompress(Compress(s, slen), slen) = s.
We now enforce unique encodings: a polynomial s should have at most one valid encoding str. This is
done via three additional checks in Decompress:
    1. only accept bitstrings of length slen = 8 · sbytelen − 328 (see lines 1 and 2);
   2. only accept 000000001 – and not 100000001 – as a valid encoding of the coefficient 0 (see lines 9
      and 10);
   3. force the last bits of str to be 0 (see lines 12 and 13).
```

## 输入与输出

以算法正文中的输入/输出约定为准；`q = 12289`、`n = 512/1024`、`σ`/`σ′` 与定点精度必须绑定所选参数集（Falcon-512 / Falcon-1024 / Falcon-padded）。返回布尔值或错误码时，其语义也属于接口边界。

## 项目映射

无对应积木。

## 核验与缺项

- 原文覆盖：Algorithm 17 已独立定位到 source 第 2034 行。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分"标准算法""项目映射"和"未实现"。
- 向量核验：本算法当前无项目实现，故无向量核验；引用原文给出的 KAT 前须先在仓库内落地。
