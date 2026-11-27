# Algorithm 15 — SamplerZ（Falcon v1.2）

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 原语 / 函数 |
| 标准定位 | Falcon Specification v1.2 §3.9.3，Algorithm 15 `SamplerZ` |
| 原文证据 | [Falcon v1.2 source](./00-Standard-Source.md#L1860) · [PDF](./Falcon-spec-v1.2.pdf) |
| 原文位置 | `00-Standard-Source.md` 第 1860 行起；PDF 物理页以 PDF 视觉版式核对 |
| 项目状态 | 已实现（`falcon_samplerz`） |

## 标准定义

本页只承载 Algorithm 15 的独立定义；其依赖的参数、采样器、编码约定和安全性论证仍按 Falcon v1.2 对应章节解释，不能用项目教学参数反推原文参数。

## 原文定位与引用

该条目从 [Falcon v1.2 原文提取稿](./00-Standard-Source.md#L1860) 拆出。完整正文、公式、脚注和上下文回到 source 及同目录 PDF 核验。

## 原文摘录

> 以下为 source 中 Algorithm 15 的完整原文算法块；仅移除了 PDF 分页标记和页眉页码。

```text
Algorithm 15 SamplerZ(µ, σ ′ )
Require: Floating-point values µ, σ ′ ∈ R such that σ ′ ∈ [σmin , σmax ]
Ensure: An integer z ∈ Z sampled from a distribution very close to DZ,µ,σ′
 1: r ← µ − ⌊µ⌋                                                                   ▷ r must be in [0, 1)
 2: ccs ← σmin /σ ′                  ▷ ccs helps to make the algorithm running time independent of σ ′
 3: while (1) do
 4:     z0 ← BaseSampler()
 5:     b ← UniformBits(8) & 0x1
 6:     z ← b + (2 · b − 1)z0
                     2     z2
 7:     x ← (z−r)
               2σ ′2
                       − 2σ20
                           max
 8:     if (BerExp(x, ccs) = 1) then
 9:         return z + ⌊µ⌋


calls to UniformBits() with reading bytes from randombytes (acting as a random bytestring):

                                             SamplerZ(µ, σ ′ ) → z                               (3.34)

For readability, Table 3.2 splits randombytes according to each iteration of SamplerZ. As an exam-
ple, line 1 of Table 3.2 indicates that for µ = −91.90471153063714, σ ′ = 1.7037990414754918,
randombytes = 0fc5442ff043d66e91d1eacac64ea5450a22941edc6c and z = −92 , the equation
(3.34) is verified when running SamplerZ with randomness randombytes. In addition, SamplerZ it-
erates twice before terminating. More precisely, randombytes is used as follows:

                   0fc5442ff043d66e91|d1|ea | cac64ea5450a22941e|dc|6c
                   |              {z                 } |                {z         }
                               Iteration 1                           Iteration 2

At each iteration, the first 9 random bytes are used by BaseSampler, the next one by line 5 and the last
one(s) by BerExp. Note that at each call, BerExp has a probability 218 of using more than 1 random byte;

                                                      43
this is rare, but happens. This is illustrated by line 9 of Table 3.2, which contain an example for which
one iteration of BerExp uses 2 random bytes.
For further testing, this submission package contains more extensive and detailed test vectors. See:
     Supporting_Documentation/additional/test-vector-sampler-falcon{512,1024}.txt



                     Table 3.2: Test vectors for SamplerZ (σmin = 1.277 833 697)

       Center µ                   Standard deviation σ ′      randombytes              Output z
1     -91.90471153063714          1.7037990414754918          0fc5442ff043d66e91d1ea       -92
                                                              cac64ea5450a22941edc6c
2     -8.322564895434937          1.7037990414754918          f4da0f8d8444d1a77265c2        -8
                                                              ef6f98bbbb4bee7db8d9b3
3     -19.096516109216804         1.7035823083824078          db47f6d7fb9b19f25c36d6       -20
                                                              b9334d477a8bc0be68145d
4     -11.335543982423326         1.7035823083824078          ae41b4f5209665c74d00dc       -12
                                                              c1a8168a7bb516b3190cb4
                                                              2c1ded26cd52aed770eca7
                                                              dd334e0547bcc3c163ce0b
5     7.9386734193997555          1.6984647769450156          31054166c1012780c603ae          8
                                                              9b833cec73f2f41ca5807c
                                                              c89c92158834632f9b1555
6     -28.990850086867255         1.6984647769450156          737e9d68a50a06dbbc6477       -30
7     -9.071257914091655          1.6980782114808988          a98ddd14bf0bf22061d632       -10
8     -43.88754568839566          1.6980782114808988          3cbf6818a68f7ab9991514       -41
9     -58.17435547946095          1.7010983419195522          6f8633f5bfa5d26848668e       -61
                                                              3d5ddd46958e97630410587c
10    -43.58664906684732          1.7010983419195522          272bc6c25f5c5ee53f83c4       -46
                                                              3a361fbc7cc91dc783e20a
11    -34.70565203313315          1.7009387219711465          45443c59574c2c3b07e2e1       -34
                                                              d9071e6d133dbe32754b0a
12    -44.36009577368896          1.7009387219711465          6ac116ed60c258e2cbaeab       -44
                                                              728c4823e6da36e18d08da
                                                              5d0cc104e21cc7fd1f5ca8
                                                              d9dbb675266c928448059e
13    -21.783037079346236         1.6958406126012802          68163bc1e2cbf3e18e7426       -23
14    -39.68827784633828          1.6958406126012802          d6a1b51d76222a705a0259       -40
15    -18.488607061056847         1.6955259305261838          f0523bfaa8a394bf4ea5c1       -22
                                                              0f842366fde286d6a30803
16    -48.39610939101591          1.6955259305261838          87bd87e63374cee62127fc       -50
                                                              6931104aab64f136a0485b


                                                   44
```

## 公式或伪代码

以下保留 source 提取稿中的算法标题、输入/输出和伪代码；分页造成的空白/字形异常以 PDF 为准。

```text
Algorithm 15 SamplerZ(µ, σ ′ )
Require: Floating-point values µ, σ ′ ∈ R such that σ ′ ∈ [σmin , σmax ]
Ensure: An integer z ∈ Z sampled from a distribution very close to DZ,µ,σ′
 1: r ← µ − ⌊µ⌋                                                                   ▷ r must be in [0, 1)
 2: ccs ← σmin /σ ′                  ▷ ccs helps to make the algorithm running time independent of σ ′
 3: while (1) do
 4:     z0 ← BaseSampler()
 5:     b ← UniformBits(8) & 0x1
 6:     z ← b + (2 · b − 1)z0
                     2     z2
 7:     x ← (z−r)
               2σ ′2
                       − 2σ20
                           max
 8:     if (BerExp(x, ccs) = 1) then
 9:         return z + ⌊µ⌋


calls to UniformBits() with reading bytes from randombytes (acting as a random bytestring):

                                             SamplerZ(µ, σ ′ ) → z                               (3.34)

For readability, Table 3.2 splits randombytes according to each iteration of SamplerZ. As an exam-
ple, line 1 of Table 3.2 indicates that for µ = −91.90471153063714, σ ′ = 1.7037990414754918,
randombytes = 0fc5442ff043d66e91d1eacac64ea5450a22941edc6c and z = −92 , the equation
(3.34) is verified when running SamplerZ with randomness randombytes. In addition, SamplerZ it-
erates twice before terminating. More precisely, randombytes is used as follows:

                   0fc5442ff043d66e91|d1|ea | cac64ea5450a22941e|dc|6c
                   |              {z                 } |                {z         }
                               Iteration 1                           Iteration 2

At each iteration, the first 9 random bytes are used by BaseSampler, the next one by line 5 and the last
one(s) by BerExp. Note that at each call, BerExp has a probability 218 of using more than 1 random byte;

                                                      43
this is rare, but happens. This is illustrated by line 9 of Table 3.2, which contain an example for which
one iteration of BerExp uses 2 random bytes.
For further testing, this submission package contains more extensive and detailed test vectors. See:
     Supporting_Documentation/additional/test-vector-sampler-falcon{512,1024}.txt



                     Table 3.2: Test vectors for SamplerZ (σmin = 1.277 833 697)

       Center µ                   Standard deviation σ ′      randombytes              Output z
1     -91.90471153063714          1.7037990414754918          0fc5442ff043d66e91d1ea       -92
                                                              cac64ea5450a22941edc6c
2     -8.322564895434937          1.7037990414754918          f4da0f8d8444d1a77265c2        -8
                                                              ef6f98bbbb4bee7db8d9b3
3     -19.096516109216804         1.7035823083824078          db47f6d7fb9b19f25c36d6       -20
                                                              b9334d477a8bc0be68145d
4     -11.335543982423326         1.7035823083824078          ae41b4f5209665c74d00dc       -12
                                                              c1a8168a7bb516b3190cb4
                                                              2c1ded26cd52aed770eca7
                                                              dd334e0547bcc3c163ce0b
5     7.9386734193997555          1.6984647769450156          31054166c1012780c603ae          8
                                                              9b833cec73f2f41ca5807c
                                                              c89c92158834632f9b1555
6     -28.990850086867255         1.6984647769450156          737e9d68a50a06dbbc6477       -30
7     -9.071257914091655          1.6980782114808988          a98ddd14bf0bf22061d632       -10
8     -43.88754568839566          1.6980782114808988          3cbf6818a68f7ab9991514       -41
9     -58.17435547946095          1.7010983419195522          6f8633f5bfa5d26848668e       -61
                                                              3d5ddd46958e97630410587c
10    -43.58664906684732          1.7010983419195522          272bc6c25f5c5ee53f83c4       -46
                                                              3a361fbc7cc91dc783e20a
11    -34.70565203313315          1.7009387219711465          45443c59574c2c3b07e2e1       -34
                                                              d9071e6d133dbe32754b0a
12    -44.36009577368896          1.7009387219711465          6ac116ed60c258e2cbaeab       -44
                                                              728c4823e6da36e18d08da
                                                              5d0cc104e21cc7fd1f5ca8
                                                              d9dbb675266c928448059e
13    -21.783037079346236         1.6958406126012802          68163bc1e2cbf3e18e7426       -23
14    -39.68827784633828          1.6958406126012802          d6a1b51d76222a705a0259       -40
15    -18.488607061056847         1.6955259305261838          f0523bfaa8a394bf4ea5c1       -22
                                                              0f842366fde286d6a30803
16    -48.39610939101591          1.6955259305261838          87bd87e63374cee62127fc       -50
                                                              6931104aab64f136a0485b


                                                   44
```

## 输入与输出

以算法正文中的输入/输出约定为准；`q = 12289`、`n = 512/1024`、`σ`/`σ′` 与定点精度必须绑定所选参数集（Falcon-512 / Falcon-1024 / Falcon-padded）。返回布尔值或错误码时，其语义也属于接口边界。

## 项目映射

对应积木 `falcon_samplerz`（`src/blocks/falcon/blocks.ts`，JavaScript 与 Python 双生成器）。块把随机字节流作为显式输入，按原文顺序消费：每轮 9 字节给 BaseSampler、1 字节取符号位、BerExp 从最高字节开始逐字节比较（相等才继续消费）。`gauss_pmf` 只给出概率质量函数，不含本算法要求的拒绝采样，不是本算法的实现。

## 核验与缺项

- 原文覆盖：Algorithm 15 已独立定位到 source 第 1860 行。
- 结构核验：实现/教学块不得以同名替换标准算法；必须区分"标准算法""项目映射"和"未实现"。
- 向量核验：原文 Table 3.2 的 16 组 `(µ, σ′, randombytes, z)` 已落成 `demos/procedures/Falcon-SamplerZ.json`；`node dist-verify/verify-demo.js demos/procedures/Falcon-SamplerZ.json --exec` 在 Python 与 JavaScript 两侧 16/16 通过。
- 实现约定：拒绝采样指数取 `x = (z − r)²/(2σ′²) − z₀²/(2σmax²)`，第二项是 `z₀²`。PDF 文本层把下标丢掉后读作 `z²`，若按 `z²` 实现，`x` 会变负并使接受判决偏离官方向量；该约定由 16 组向量反证，不是推测。
