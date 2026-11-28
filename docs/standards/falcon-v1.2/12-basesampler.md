# Algorithm 12 — BaseSampler（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 原语 / 函数 |
| 标准定位 | Falcon Specification v1.2 §3.9.3，Algorithm 12 `BaseSampler` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L1784) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 1784 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 已实现（`falcon_base_sampler`） |

## 标准定义

本页只承载 Algorithm 12 的独立定义；其依赖的参数、采样器、编码约定和安全性论证仍按 Falcon v1.2 对应章节解释，不能用项目教学参数反推原文参数。

## 原文定位与引用

该条目从 [Falcon v1.2 原文提取稿](./00-Standard-Source.md#L1784) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。

## 原文摘录

> 以下为 source 中 Algorithm 12 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。

```text
Algorithm 12 BaseSampler()
Require: -
Ensure: An integer z0 ∈ {0, . . . , 18} such that z ∼ χ                ▷ χ is uniquely defined by (3.33)
 1: u ← UniformBits(72)                                                                     ▷ See (3.32)
 2: z0 ← 0
 3: for i = 0, . . . , 17 do
 4:      z0 ← z0 + Ju < RCDT[i]K                      ▷ Note that one should use RCDT, not pdt or cdt
 5: return z0




BerExp and ApproxExp. BerExp (algorithm 14) and its subroutine ApproxExp (algorithm 13) serve
to perform rejection sampling. Let C be the following list of 64-bit numbers (in hexadecimal form):

                                                   41
   C =[0x00000004741183A3, 0x00000036548CFC06, 0x0000024FDCBF140A, 0x0000171D939DE045,
         0x0000D00CF58F6F84, 0x000680681CF796E3, 0x002D82D8305B0FEA, 0x011111110E066FD0,
         0x0555555555070F00, 0x155555555581FF00, 0x400000000002B400, 0x7FFFFFFFFFFF4800,
         0x8000000000000000].

Let f ∈ R[x] be the polynomial defined as:

                                                     ∑
                                                     12
                                    f (x) = 2−63 ·         C[i] · x12−i .
                                                     i=0

f (−x) serves as a very good approximation of exp(−x) over [0, ln(2)], see [ZSS20]. This is leveraged by
ApproxExp (algorithm 13) to compute integral approximations of 263 · ccs · exp(−x) for x in a certain
range. Note that the intermediate variables y, z in ApproxExp are always in the range {0, ..., 263 − 1},
with one exception: if x = 0, then at the end of the for loop (lines 4 and 5) we have y = 263 . This makes
it easy to represent x, y using, for example, the C type uint64_t.
```

## 公式或伪代码

以下保留 source 提取稿中的算法标题、输入/输出和伪代码；分页造成的空白/字形异常以 PDF 为准。

```text
Algorithm 12 BaseSampler()
Require: -
Ensure: An integer z0 ∈ {0, . . . , 18} such that z ∼ χ                ▷ χ is uniquely defined by (3.33)
 1: u ← UniformBits(72)                                                                     ▷ See (3.32)
 2: z0 ← 0
 3: for i = 0, . . . , 17 do
 4:      z0 ← z0 + Ju < RCDT[i]K                      ▷ Note that one should use RCDT, not pdt or cdt
 5: return z0




BerExp and ApproxExp. BerExp (algorithm 14) and its subroutine ApproxExp (algorithm 13) serve
to perform rejection sampling. Let C be the following list of 64-bit numbers (in hexadecimal form):

                                                   41
   C =[0x00000004741183A3, 0x00000036548CFC06, 0x0000024FDCBF140A, 0x0000171D939DE045,
         0x0000D00CF58F6F84, 0x000680681CF796E3, 0x002D82D8305B0FEA, 0x011111110E066FD0,
         0x0555555555070F00, 0x155555555581FF00, 0x400000000002B400, 0x7FFFFFFFFFFF4800,
         0x8000000000000000].

Let f ∈ R[x] be the polynomial defined as:

                                                     ∑
                                                     12
                                    f (x) = 2−63 ·         C[i] · x12−i .
                                                     i=0

f (−x) serves as a very good approximation of exp(−x) over [0, ln(2)], see [ZSS20]. This is leveraged by
ApproxExp (algorithm 13) to compute integral approximations of 263 · ccs · exp(−x) for x in a certain
range. Note that the intermediate variables y, z in ApproxExp are always in the range {0, ..., 263 − 1},
with one exception: if x = 0, then at the end of the for loop (lines 4 and 5) we have y = 263 . This makes
it easy to represent x, y using, for example, the C type uint64_t.
```

## 输入与输出

以算法正文中的输入/输出约定为准；`q = 12289`、`n = 512/1024`、`σ`/`σ′` 与定点精度必须绑定所选参数集（Falcon-512 / Falcon-1024 / Falcon-padded）。返回布尔值或错误码时，其语义也属于接口边界。

## 项目映射

已实现：`falcon_base_sampler`（`RANDOMBYTES`（`Bytes`，9 字节 = 72 位）→ `Number`）。75 例中 18 次 `Ju < RCDT[i]K` 计数直接得到 z₀；随机字节是显式输入，块内部不生成随机数。72 位装配与比较用 `BigInt`（JS）/ 原生 `int`（Python）；长度不是 9 字节时两侧抛错。

## 核验与缺项

- 原文覆盖：已独立定位到 source 对应行。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分“标准算法”“项目映射”和“未实现”。
- 表值来源：RCDT 取自原文 Table 3.1（第 5 列），并与 `falcon_samplerz` 闭包内已通过 16 组 KAT 的同名表逐项核对一致。
- 向量核验：原文没有 BaseSampler 的单测向量。`tests/unit/falcon-basesampler-contract.test.ts` 的期望值由独立 Python 参考实现按原文公式算出后写死，并另用「u = RCDT[i]、RCDT[i] ± 1 → i/i+1/i」的 54 组表边界输入把「严格小于」钉死。这**不是**标准 KAT。
- 边界：未证明：`UniformBits(72)` 的字节序在原文未规定（本实现取大端，与 `falcon_samplerz` 闭包一致）；若日后引入官方 BaseSampler 向量，须先确认其字节序。
