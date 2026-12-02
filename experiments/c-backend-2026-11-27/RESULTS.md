# C 后端切片 0：值模型可行性实测

日期：2026-11-27
范围：只验证「Blockly → C」的值模型能不能成立，不写产品生成器。
产物目录：`experiments/c-backend-2026-11-27/proto/`

## 1. 要回答的问题

上一轮结论：全量 C 后端可做（真 bignum 只需 23/261 块）。但**工作量不是主要风险**，
风险在三处语义：

1. 变长 `Bytes` / `IntList` 的长度从哪来（块契约里没有 length 字段）；
2. 表达式块的产物在 C 里没有 GC，生命周期怎么管；
3. 256 bit 以内整数能否用原生类型表达。

本切片用 SHA-256（`demos/SHA256-Atomic-Hash.json`）做最小闭环：真实工作区 → 生成器
→ C 代码 → `gcc` 编译 → 与 `tests.json` 登记的 stdout 比对。

选它的理由：该 demo 只用到 3 种块（`data_value` / `hash_sha256_pad` /
`hash_sha256_compress`），不含 BigInt，是能覆盖「变长 Bytes + 定长字数组」的最短路径。

## 2. 值模型

```c
typedef struct { uint8_t  *ptr; size_t len; } cc_bytes;   /* Blockly Bytes   */
typedef struct { uint32_t *ptr; size_t len; } cc_words;   /* 定长字数组      */
```

三条规矩：

1. **长度随值走**，不写进块契约、不由接收方猜。
2. **所有分配走 arena**，在生成代码的入口开、出口统一释放。这样表达式块可以自由
   返回新容器，不需要调用方记得释放，也不会返回栈指针。
3. **失败大声失败**：`cc_fail` 直接 `exit(1)`，不静默截断、不返回部分结果
   （与现有 JS/Python 生成器的 `throw` 口径一致）。

## 3. 实测结果

### 3.1 手写运行时通过官方向量

```
gcc -std=c11 -O2 -Wall -Wextra -Wpedantic   → rc=0，零警告
./cc_proto
ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad
```

与 `demos/tests.json` 登记的 `expect` 逐字相同。

### 3.2 长度边界对照（这是真正的考验）

只过一条「abc」可能是巧合，所以单测 `% 64 = 55 / 56 / 0` 三处最容易写错的边界，
并用 Python `hashlib` 独立算一遍对照：

| 用例 | C 原型输出 | `hashlib` | 一致 |
|---|---|---|---|
| `"abc"`（FIPS 180-4 B.1） | `ba7816bf…15ad` | 同 | 是 |
| 56 字节（B.2，`len%64==56`，必须多占一块） | `248d6a61…06c1` | 同 | 是 |
| 55 字节（`len%64==55`，恰好补满一块） | `9f4390f8…4318` | 同 | 是 |
| 空消息（仍产生一个完整块） | `e3b0c442…b855` | 同 | 是 |
| 64 字节（正好一块，pad 后两块） | `ffe054fe…68eb` | 同 | 是 |

五条全对。**长度语义这一关过了**：长度随值走之后，C 侧不需要从块契约里查 length。

### 3.3 生成器真的能输出这段代码

手写代码不算证据，所以另写了原型生成器 `cgen-proto.mjs`，直接读
`demos/SHA256-Atomic-Hash.json`：

```
node cgen-proto.mjs ../../../demos/SHA256-Atomic-Hash.json
[用到的运行时函数] cc_sha256_pad, cc_sha256_compress

cc_words digest = cc_sha256_compress(&arena,
    cc_words_make(&arena, (const uint32_t[]){0x6a09e667u,…,0x5be0cd19u}, 8),
    cc_sha256_pad(&arena, cc_bytes_make(&arena, (const uint8_t[]){0x61u,0x62u,0x63u}, 3)));
```

编译运行结果与 3.1 相同。**从工作区到官方向量，整条链路通了。**

## 4. 本切片暴露的真问题（比 bignum 更早挡路）

### 4.1 `data_value` 是「任意表达式直通口」，C 接不住

现有 JS/Python 生成器对这一块是**原样透传**：

```ts
// src/generators/python/index.ts:52-62
const raw = block.getFieldValue('NUM');
if (!isNaN(value) && String(value) === raw.trim()) return [value.toString(), order];
return [raw, Order.ATOMIC];   // ← 用户填什么就吐什么
```

实测 61 个 demo 里 638 处 `data_value` 的取值分布：

| 形态 | 数量 | C 侧能否直接承接 |
|---|---:|---|
| 纯整数 | 455 | 能 |
| 数组字面量 `[0x61,…]` | 133 | 能（但要按接收槽位决定 `uint8_t[]` / `uint32_t[]`） |
| 任意表达式（多为浮点） | 32 | 能（浮点可映射到 `double`，见 §4.3），但需生成器识别字面量形态 |
| 字符串字面量 | 17 | 能（需按 Bytes 语义转 UTF-8） |
| 纯十六进制标量 | 1 | 能 |

那 32 个浮点全部来自 `demos/procedures/` 下的 Falcon 采样器 demo
（`falcon_samplerz`），是 `-91.90471153063714` 这种高精度小数。

**此处的初判已被 §4.3 的实测推翻**：C 的 `double` 能逐位复现这 16 组 KAT，
浮点不是障碍。C 侧真正的约束是整数宽度（需要 `__int128`），见 §4.3。

`data_value` 缺数值类型语义这一条仍然成立——只是后果不是「浮点算错」，
而是「生成器无法判断该吐哪种字面量」。

### 4.2 期望类型必须反向传播，JS/Python 没有这一步

`hash_sha256_compress` 的 `V` 要 8 个 `uint32_t`，`W` 要 64 字节。同样一段
`[0x61,0x62,0x63]`，落到 `W` 是 `cc_bytes`、落到 `V` 是 `cc_words`。

JS/Python 里这不是问题：`[0x61,0x62,0x63]` 在两种语言里都是合法字面量，接收方
自己解释。C 里必须由调用块先声明期望形状，再让值块生成对应容器
（原型里的 `valueToCode(block, name, expectedShape)`）。

**这是第三种目标语言的本质增量**，不是移植工作量。它也说明：**块类型标签细分
不只是学术洁癖，C 后端直接依赖它**——现在 `IntList` 同时承载「8×32 位字」与
「模 q 多项式系数」，C 侧无法从标签本身决定落成 `uint32_t[]` 还是别的。

### 4.3 更正：浮点不是跨语言障碍（推翻我上一轮的说法）

上一轮我写「C 侧若落成 `double` 会静默改变取样结果」，据此建议 C 后端拒绝浮点。
**那句是错的**，本轮实测推翻了它。

`proto/falcon_float.c` 逐条复刻 `src/generators/{python,javascript}/falcon/blocks.ts`
的 `falconSamplerZ`，输入取自 `demos/procedures/` 那条 demo 的 16 组
(mu, sigma, randombytes)，判据是 `tests.json` 登记的 16 个期望整数：

```
16/16
```

稳健性：`gcc -O0/-O1/-O2/-O3/-Os` 与 `clang -O2` 全部 16/16。

#### 结论

**Python `float`、JS `Number`、C `double` 三者对这套算法给出同一结果。**
Falcon 的采样里确有浮点（`1/(2σ²)`、`σmin/σ`、`x·2^63`），但它们都落在
binary64 的精确范围内。跨语言不等价的是**整数**，不是浮点。

#### 真正卡住的四处（都是整数，不是浮点）

排查过程本身是证据：四次修正里没有一次是因为浮点。

| 症状 | 根因 | 正解 |
|---|---|---|
| 0/16 全错 | `u = UniformBits(72)` 用了 `uint64_t`，高位截断 | 用 `u128`（RCDT[0] 有 71 位） |
| 10/16 | `y` 在 Python/JS 里是无上限整数，我用有符号 `i128` 累积会变负 | 按 `uint64` 回绕 |
| 仍 10/16 | `berExp` 的 `range(56,-8,-8)` 实际只到 0，C 写成 `i>=-8` 多跑一轮且 `z>>-8` 是 UB | 改 `i>=0` |
| 仍 10/16 | `x` 可 >1（case 1 实测 1.268），`floor(x·2^63)` 超过 `2^63`，`(int64_t)` 转换溢出是 UB | 用 `u128` 承载 |

修正顺序：0/16 → 10/16 → 16/16。**没有一处是浮点精度问题。**

#### 对方案的修正

「C 后端拒绝浮点」这条建议**撤回**。它会把 1/61 的 demo 判死，却没解决真问题。

C 侧原本需要 `__int128`（GCC/Clang 有，MSVC 没有）。**这一条也已消除**，见 §4.4。

### 4.4 消除 `__int128`：纯标准 C11 的代价有多大

`__int128` 是编译器扩展：`-Wpedantic` 下告警，MSVC 根本没有。既然要求「纯标准库、
不引入外部依赖」，就不该把扩展当成地基。本轮把它去掉，用纯标准 C11 重做。

#### 先测清真实需求，而不是照着「需要 128 位」去写大整数

用探针在 16 组输入上统计实际位宽：

| 量 | 实测 |
|---|---|
| `\|z\|` 最大 | 5,715,140,053,296,158,720（**63 位**，`int64_t` 足够） |
| `y` 最大值 | 始终为正，最小观测 221,494,860,176 |
| `y` 是否变负 | 否 |

所以唯一真正需要 >64 位的是两步 `(z·y)>>63` 的 **64×64 高位**，即 mulhi。
**不需要通用大整数，也不需要 128 位类型**。

#### 实现：约 30 行 mulhi + 一组 {hi,lo}

- `cc_wide.h` 的 `cc_mulhi_u64`：把两个 64 位乘数拆成 32 位两半，
  用四个 32×32→64 的精确积拼回高 64 位。全程 `uint64_t`。
- RCDT 最多 72 位、`u` 也是 72 位（UniformBits(72)），用 `{hi, lo}` 两个
  `uint64_t` 承载；比较按 `hi` 优先、`lo` 次序。

#### 验证（两道，缺一不可）

**一、mulhi 本身的正确性**（`test_mulhi.c`，与 `__int128` 参照逐位比对）：

```
cc_mulhi_u64: 2200100 组，失败 0
```

含边界 100 组、随机 200 万组、高位全 1 对抗样本 20 万组。

**二、Falcon 16 组 KAT 端到端**，且全部加 `-pedantic-errors`（把扩展变成硬错误）：

| 配置 | 结果 |
|---|---|
| `gcc -pedantic-errors -O0/-O1/-O2/-O3/-Os` | 16/16 |
| `clang -pedantic-errors -O2` | 16/16 |
| `gcc -pedantic-errors -Wconversion` | 0 诊断 |

其余三个切片（SHA-256 官方向量、五条填充边界、生成路径）同样在
`-pedantic-errors` 下零诊断通过。

#### 结论

**纯标准 C11 可做，代价约 30 行。** 不再需要 `__int128`、不需要 bignum、
不需要任何外部库。这条要求（连同 Python/JS 侧）现已全线满足。

§4.4 之前 §4.3 里那句「C 侧需要 `__int128`，这一条待定」已由本节关闭。

## 5. 对「全量可做」判断的修正

| 上一轮结论 | 本切片修正 |
|---|---|
| 真 bignum 只需覆盖 23/261 块 | **仍然成立**，本切片未触及 |
| 主要风险是 bignum 的规模 | **偏了**。更早挡路的是 `data_value`（638 处）、类型期望传播，以及 C 侧整数宽度 |
| 长度语义是难点 | **已解**：长度随值走 + arena，五条边界实测通过 |
| 标签细分可与 C 后端解耦 | **不成立**。C 生成器直接依赖标签能区分容器形状 |

## 6. 复现

```bash
cd experiments/c-backend-2026-11-27/proto

# 3.1 运行时通过官方向量
gcc -std=c11 -O2 -Wall -Wextra -Wpedantic -o /tmp/cc_proto cc_rt.c main.c && /tmp/cc_proto

# 3.2 长度边界五条，与 hashlib 对照
gcc -std=c11 -O2 -Wall -Wextra -Wpedantic -o /tmp/cc_bounds cc_rt.c test_bounds.c && /tmp/cc_bounds

# 3.3 真实 demo 生成 → 编译 → 比对
node cgen-proto.mjs ../../../demos/SHA256-Atomic-Hash.json > gen_main.c 2>/dev/null
gcc -std=c11 -O2 -Wall -Wextra -Wpedantic -o /tmp/cc_gen cc_rt.c gen_main.c && /tmp/cc_gen

# 4.3/4.4 Falcon 16 组 KAT，纯标准 C11（-pedantic-errors 把扩展当错误）
gcc -std=c11 -pedantic-errors -Wall -Wextra -O2 -o /tmp/falcon_float falcon_float.c -lm && /tmp/falcon_float

# 4.4 mulhi 原语本身的正确性（与 __int128 参照逐位比对，仅测试用）
gcc -std=c11 -O2 -Wall -Wextra -o /tmp/test_mulhi test_mulhi.c && /tmp/test_mulhi
```

### 阴性对照（证明这套判据会失败，不是恒绿）

| 对照 | 输入 | 期望 | 实测 |
|---|---|---|---|
| ① 不支持的块 | `demos/AES-Atomic-Round.json` | 报错并点名块类型 | rc=1，`…不支持: aes_add_round_key, aes_mix_columns, aes_shift_rows, aes_sub_bytes, variables_get, variables_set` |
| ② 浮点字面量 | `proto/neg-float.json`（`-91.90471153063714` 接进 pad） | 报错并回显原值 | rc=1，`data_value 在 C 后端只接受数字数组字面量，收到: -91.90471153063714` |
| ③ 正路径回归 | `demos/SHA256-Atomic-Hash.json` | 生成 → 编译 → 官方向量 | rc=0，摘要逐字相同 |

**一处踩坑（已修）**：阴性对照最初两条都停在「工作区里找不到 `hash_sha256_compress` 作为输出点」，
因为原型先找 sink 块再遍历。那等于把真正的拒绝理由挡在另一条错误后面，对照证不到东西。
改成：找不到 sink 时先把工作区块类型全报出来并点名哪些不支持，才真正测到 ①②。

**另一处踩坑**：把 stderr（`[用到的运行时函数] …`）重定向进 `.c` 文件会让 `gcc` 报
`expected identifier or '(' before '[' token`——这是命令行写错，不是生成器缺陷。

## 7. 本切片没做的

1. 只覆盖 3 种块；其余 258 个 `forBlock` 未动。
2. 只跑单测式对照，没有接进 `scripts/verify-demo.ts` 的 harness。
3. 浮点口径未定（见 4.1），Falcon 那条 demo 明确不可生成。
4. 没有触碰 `src/` 下任何产品代码。
