# 数据类型规范

> 版本 v1.2 | 2026-11-27 | 所有块实现的类型参考标准

> 连接检查与运行时转换是两回事。下文的转换表只给出显式表达式，不表示 Blockly 允许不同类型直接连接；是否可连接以类型连接规则和积木端口声明为准。

## 一、类型总览

| Blockly 类型 | 常量 | 语义 | 值域 | 对应 Python | 对应 JavaScript |
|-------------|------|------|------|------------|----------------|
| `Bytes` | `TYPE_BYTES` | 字节序列 | `[0x00, 0xFF]` 每元素 | `bytes` / `bytearray` | `Uint8Array` |
| `IntList` | `TYPE_INT_LIST` | 整数列表 | 依上下文 | `list[int]` | `number[]` |
| `Bits` | `TYPE_BITS` | 比特数组 | `{0, 1}` 每元素 | `list[int]` | `number[]` |
| `Number` | `TYPE_NUMBER` | 数值标量；密码块按各自约束使用 | JavaScript binary64；Python int/float | `int` / `float` | `number` |
| `SBox` | `TYPE_SBOX` | S-box 查找表 | 二维 4×4 ~ 32×32 | `list[list[int]]` | `number[][]` |
| `Matrix` | `TYPE_MATRIX` | 矩阵（标签） | 二维 IntList | `list[list[int]]` | `number[][]` |
| `Vector` | `TYPE_VECTOR` | 向量（标签） | 一维 IntList | `list[int]` | `number[]` |
| `String` | `TYPE_STRING` | 文本 | Unicode 字符串 | `str` | `string` |
| `Boolean` | `TYPE_BOOLEAN` | 布尔值 | `True` / `False` | `bool` | `boolean` |
| `Array` | `TYPE_ARRAY` | 通用数组标签（当前原语端口未使用） | 依元素而定 | `list[Any]` | `Array<unknown>` |
| `U64` | `TYPE_U64` | 无符号 64 位整数 | `[0, 2^64)` | `int` | `bigint` |
| `I64` | `TYPE_I64` | 有符号 64 位整数 | `[−2^63, 2^63)` | `int` | `bigint` |
| `Words32` | `TYPE_WORDS32` | 8×uint32 状态字序列 | 长度 8，每元素 `[0, 2^32)` | `list[int]` | `number[]` |

这些名称是项目用于 Blockly 连接检查的类型标签，不会验证运行时值或自动转换数据。`String`、`Boolean` 分别用于若干文本/曲线参数和验证结果；`Array` 当前只保留为通用标签，未用于密码原语端口。具体密码原语的整数要求及取值范围，以该原语文档为准。

## 二、各类型详细规范

### 2.1 Bytes — 字节序列

```text
定义：有序字节序列，每个元素是 [0x00, 0xFF] 的无符号整数。
密码学语义：密钥、消息、密文、IV、哈希值、种子、填充后数据。
```

| 属性 | 值 |
|------|-----|
| 元素类型 | `uint8` (0-255) |
| 长度 | 任意正整数，可为 0 |
| Python 类型 | `bytes` (不可变) / `bytearray` (可变) |
| JavaScript 类型 | `Uint8Array` |
| 默认值 | `b""` / `new Uint8Array(0)` |
| 索引操作 | 0-based, `data[i]` 返回 int |
| 切片操作 | `data[start:end]` 返回新的 Bytes |

**显式转换写法：**以下是目标语言中的转换表达式；它们不会自动改变 Blockly 的连接检查。

| 从 | 到 | Python | JavaScript |
|----|----|--------|-----------|
| `Bytes` | `IntList` | `list(data)` | `Array.from(data)` |
| `Bytes` | `Bits` | `[(b>>j)&1 for b in data for j in range(8)]` | 展开为比特数组 |
| `Bytes` | `String(hex)` | `data.hex()` | `Array.from(data, b => b.toString(16).padStart(2,'0')).join('')` |
| `String(hex)` | `Bytes` | `bytes.fromhex(s)` | `Uint8Array.from(s.match(/.{2}/g), h => parseInt(h,16))` |
| `IntList` | `Bytes` | `bytes(lst)` (元素须 0-255) | `new Uint8Array(lst)` |
| `Bits` | `Bytes` | 每 8 位打包为 1 字节 | 同上 |
| `Number` | `Bytes` | `n.to_bytes((n.bit_length()+7)//8, 'big')` | `new Uint8Array([...])` 按需编码 |

**使用 Bytes 的典型块：**
`seed_bytes`(输出)、`pq_bytes_to_bits`(输入)、`hash_sha256_pad`(输出)、`pad_pkcs7`(输入/输出)、所有 hash 输出、`mode_*`(输入/输出)

---

### 2.2 IntList — 整数列表

```text
定义：有序整数列表。密码学中承载三种语义：
  1. 多项式系数：范围 [0, q-1], 长度 = 256 (Kyber)
  2. NTT 域元素：同上但代数结构不同
  3. 大数 limbs：每个元素 32-bit, 小端/大端序
```

| 属性 | 值 |
|------|-----|
| 元素类型 | `int` (0 ~ q-1 或 0 ~ 2^32-1) |
| 长度 | 任意 |
| Python 类型 | `list[int]` |
| JavaScript 类型 | `number[]` |
| 默认值 | `[]` |

**子类型的语义区分：**

| 子类 | 典型值域 | 典型长度 | 代表块 |
|------|---------|---------|--------|
| 多项式系数 (Z_q) | `[0, q-1]`, q=3329 (Kyber) 或 q=12289 (NewHope) | 256 | `pq_sample_ntt`, `pq_ntt` |
| NTT 域元素 | 同上 | 256 | `pq_ntt`(输出) |
| 大数 limbs | `[0, 2^32-1]`, 每元素 32-bit | 任意 | `bn_add`, `bn_mul` |
| 通用列表 | 任意 int | 任意 | `pq_poly_add` |

**⚠️ 关键：IntList 与 Bits 的区别**
两者在运行时都是 `number[]`，但 Bits 的元素**严格限制为 {0,1}**。Blockly 通过类型字符串 `'Bits'` vs `'IntList'` 来区分，生成器不感知这个区别（都生成 `number[]`）。

**转换规则：**

| 从 | 到 | Python | JavaScript |
|----|----|--------|-----------|
| `IntList` | `Bytes` | `bytes(lst)`（要求整数元素在 0-255 内；越界抛出 `ValueError`） | `new Uint8Array(lst)`（越界值按 256 取模，小数向 0 截断） |
| `IntList`（大数 limbs） | `Number` | `int.from_bytes(b''.join(x.to_bytes(4,'big') for x in limbs), 'big')` | limbs 合成大整数 |
| `Number` | `IntList`（大数 limbs） | `[(n>>(i*32))&0xFFFFFFFF for i in range(limbs)]` | 同上逻辑 |

Python `bytes(lst)` 与 JavaScript `Uint8Array.from(lst)` 的越界行为不同；需要一致、严格的输入时，应先显式验证每个元素是 0–255 的整数，再转换。

---

### 2.3 Bits — 比特数组

```text
定义：有序比特序列，每个元素严格为 0 或 1。
密码学语义：比特流、编码转换中间表示。
```

| 属性 | 值 |
|------|-----|
| 元素类型 | `0` 或 `1` |
| 长度 | 任意正整数 |
| Python 类型 | `list[int]` (元素严格 0/1) |
| JavaScript 类型 | `number[]` (元素严格 0/1) |
| 默认值 | `[]` |

**转换规则：**

| 从 | 到 | 方法 |
|----|----|------|
| `Bytes` | `Bits` | 每字节展开为 8 比特（小端序：bit j = (byte>>j)&1） |
| `Bits` | `Bytes` | 每 8 比特打包为 1 字节（Σ bit_j · 2^j） |
| `Bits` | `IntList` | 运行时容器可直接赋值；类型受限的端口不能直接连接，语义须另行确认 |
| `IntList` | `Bits` | 先检查每个元素是否为 0 或 1；类型受限的端口不能直接连接 |

**使用 Bits 的块：**
`pq_bytes_to_bits`(输出 → Bits)、`pq_bits_to_bytes`(输入 ← Bits)

---

### 2.4 Number — 数值标量

```text
定义：Blockly 数值标量；Python 可为 `int` 或 `float`，JavaScript 为 binary64 `number`。
密码学端口常要求整数；此标签本身不检查整数性或取值范围。整数用途包括长度、索引、模数、轮数和位偏移。
```

| 属性 | 值 |
|------|-----|
| Python 类型 | `int` / `float`；整数运算使用任意精度 `int` |
| JavaScript 类型 | `number` (binary64；安全整数范围为 [−(2^53−1), 2^53−1]) |
| Blockly 默认 | `0` |
| 密码学典型范围 | `[0, q-1]` (模数), `[1, 256]` (长度), `[0, 31]` (比特偏移) |

**⚠️ JavaScript 限制：**
普通位运算会先转换为 32-bit 有符号整数；只有需要 32-bit 无符号结果时才用 `>>> 0`。更宽整数应使用 `BigInt`。

**转换规则：**

| 从 | 到 | Python | JavaScript |
|----|----|--------|-----------|
| `Number` | `Bytes` | `n.to_bytes((n.bit_length()+7)//8, 'big')` | 手动构造 Uint8Array |
| `Number` | `IntList` (limbs) | 按 32-bit 拆分 | 同上 |
| `Bytes` | `Number` | `int.from_bytes(data, 'big')` | BigInt / 手动循环 |

---

### 2.5 SBox — S-box 查找表

```text
定义：二维字节矩阵，用于非线性替换。
通过 Blockly 变量系统管理，变量类型为 'SBox'。
```

| 属性 | 值 |
|------|-----|
| 维度 | `ROW × COL`, 默认 16×16 |
| 元素范围 | `[0x00, 0xFF]` |
| 表示格式 | 1D 或 2D |
| Python 类型 | `list[list[int]]` (2D) 或 `list[int]` (1D) |
| JavaScript 类型 | `number[][]` (2D) 或 `number[]` (1D) |

**SBox 操作：**
- `sbox`：定义/编辑 SBox
- `sbox_sub`：字节替换 `output = sbox[byte]`（32-bit 字拆为 4 字节分别查找）
- `sbox_variables_get/set`：变量系统存取

---

### 2.6 Matrix / Vector — 矩阵和向量标签

```text
定义：仅作为 Blockly 类型标签，没有独立的运行时表示。
Matrix：二维 IntList (number[][])
Vector：一维 IntList (number[])
```

| 属性 | Matrix | Vector |
|------|--------|--------|
| Python 类型 | `list[list[int]]` | `list[int]` |
| JS 类型 | `number[][]` | `number[]` |
| 典型使用 | ML-KEM 的 k×k 矩阵 A | ML-KEM 的 k 维向量 t̂, ŝ |

**⚠️ 不做通用矩阵原语块。** 密码学中的"矩阵乘法"不是标准线性代数，而是 NTT 域多项式运算组合。`Matrix` 标签仅用于防止类型混淆。

---

### 2.7 String / Boolean / Array — 通用及内置标签

| 类型 | 常见用途 | Python | JavaScript | 注意事项 |
|---|---|---|---|---|
| `String` | 标识文本、十六进制或曲线参数文本 | `str` | `string` | 不是 `Bytes`；需要编码时显式选择 UTF-8、十六进制等规则 |
| `Boolean` | 签名、解密等验证结果 | `bool` | `boolean` | 表示真假，不表示 0/1 字节 |
| `Array` | 通用数组类型标签 | `list[Any]` | `Array<unknown>` | 不表达元素类型或密码学结构；当前原语端口未使用 |

---

### 2.8 U64 / I64 / Words32 — 定宽整数与状态字序列

这三个标签都用于把位宽或字长**变成连接检查的一部分**。它们与 `Number`、`IntList` 的区别在于：`Number` 是 JavaScript binary64、`IntList` 是无界整数列表，两者都不携带位宽约束；需要 64 位整数或 32 位字序列时，必须走这几类端口。

#### U64 / I64

```text
定义：无符号/有符号 64 位整数。
密码学语义：64 位字装载/存储（字节序可选的 8 字节 ↔ 整数）、定宽 64 位算术与位运算、与其他位宽族之间的显式转换。
```

| 属性 | `U64` | `I64` |
|------|-------|-------|
| 值域 | `[0, 2^64)` | `[−2^63, 2^63)` |
| Python 类型 | 任意精度 `int` | 任意精度 `int` |
| JavaScript 类型 | `bigint` | `bigint` |
| 字面量口径 | 十进制或 `0x` 原文进出，不经 `Number` | 同左 |

**为什么不复用 `Number`：** JavaScript 的 `number` 只有 53 位有效位，无法表示 `2^64−1`；把 64 位值塞进 `Number` 会在生成代码里静默丢精度。位宽要参与连接检查，因此单独立标签。

**转换规则（全部为显式块，无隐式通道）：**

| 从 | 到 | 块 | 结果 |
|----|----|----|------|
| `Number`（按 32 位无符号规约） | `U64` | `u64_from_u32` | 先 `>>> 0` / `& 0xFFFFFFFF` 取 32 位无符号，再零扩展；32 位域内值不变 |
| `U64` | `Number` | `u32_from_u64` | 取低 32 位 |
| `Number`（按 32 位有符号规约） | `I64` | `i64_from_i32` | 先 `>> 0` / 二补数取 32 位有符号，再符号扩展；32 位域内值不变 |
| `I64` | `Number` | `i32_from_i64` | 取低 32 位后按二补数回读 |
| `I64` | `U64` | `u64_from_i64` | 按二补数重解释位模式 |
| `U64` | `I64` | `i64_from_u64` | 按二补数重解释位模式 |
| `IntList` + 偏移 | `U64` | `u64_load` | 从整数列表按偏移取出并合成 64 位值 |
| `U64` | `IntList` + 偏移 | `u64_store` | 把 64 位值写回整数列表 |

**使用 U64 / I64 的块：** 见 [`docs/blocks/int64.md`](../blocks/int64.md) 的完整块清单（含算术、位运算、比较与 `u64_not` / `i64_not`）。

#### Words32

```text
定义：长度固定为 8 的无符号 32 位字序列，如 SHA-256 的中间状态 V = [H0..H7]。
密码学语义：SHA-256 压缩函数的链值槽位（当前唯一使用该类型的哈希函数）。
```

| 属性 | 值 |
|------|-----|
| 长度 | 严格 8 |
| 元素范围 | `[0, 2^32)`（规范无符号代表元） |
| Python 类型 | `list[int]` |
| JavaScript 类型 | `number[]` |
| 默认值 | 无（必须由显式块产生） |

**⚠️ 与 `IntList` 的区别不能压成「只是换个标签」。** 两者差在两个独立维度：

- **代数**：`IntList` 是 ℤⁿ（自由阿贝尔群，无界，有无穷阶元素）；`Words32` 是 (ℤ/2³²)⁸（商环上的模）。位宽属于代数——ℤ/2³² 与 ℤ/2⁶⁴ 是不同商环；而 `uint32_t` 与 `int32_t` 是同一 ℤ/2³² 的两种代表元系，**属于表示**。
- **运算契约**：`>>>`、循环移位与 mod 2³² 回绕只在规范代表元（0…2³²−1）上封闭，所以端口要求无符号。这是契约要求，不是代数要求。

因此该标签真正固定的是「长度为 8 的定宽无符号字序列」这一**契约 + 表示**组合，而不是某个纯代数结构。

**转换规则：**

| 从 | 到 | 块 | 结果 |
|----|----|----|------|
| `IntList` | `Words32` | `data_int_list_to_words32` | 逐元素约到 mod 2³² 的规范代表元（`-1` → `4294967295`）；长度不等于 8 时运行期报错，不补零、不截断 |
| `Words32` | `Words32` | 直接连接 | 同类型可连 |

`data_int_list_to_words32` 是 `Words32` 的**唯一生产者**。任一输出 `IntList` 的块（如 `data_int_list` 字面量、`data_bytes_to_int_list`）都能产出 8 个整数，但都输出 `IntList` 且允许负数，所以都不能直连 `hash_sha256_compress` 的 `V`——连接检查会在搭建期拒绝（见第五节清单末条）。这是有意设计：有损转换必须显式进块，靠隐式 coercion 会让负数以非法字面量进入只接受无符号字的定宽容器。

**使用 Words32 的块：** `data_int_list_to_words32`(输出 → Words32)、`hash_sha256_compress` 与 `hash_sha256_compress_w`（`V` 输入 ← Words32，输出 → Words32）

## 三、类型连接规则

Blockly 按连接器声明的类型检查连接，不按生成代码中的底层表示推断兼容关系：

| 输出类型与输入检查 | 连接结果 |
|---|---|
| 两端声明相同类型 | 可以连接 |
| 两端声明不同且均有限制 | 不能连接 |
| 输入未指定类型检查（`setCheck(null)`） | 可接收任意输出类型 |

Blockly 不会因 `Bits`、`IntList`、`Bytes` 等在目标语言中采用相似的数组表示而自动允许连接，也不会自动插入通用转换。转换辅助函数只在生成器明确调用的代码路径中生效，不扩展 Blockly 的连接规则。

---

## 四、生成器中的类型约定

### Python

```python
# 变量命名约定（便于生成器内联判断）
data: bytes          # 当前种子/输入字节
padded: bytes        # 填充后数据
state: list[int]     # 内部状态（16×IntList 或 25×IntList）
W: list[int]         # 消息扩展（32-bit 字列表）
H: list[int]         # 哈希链值列表
result: bytes        # 最终输出

# IntList → Bytes：拒绝超出字节范围的值
if any(type(value) is not int or not 0 <= value <= 255 for value in msg):
    raise ValueError("IntList items must be bytes")
msg_bytes = bytes(msg)

is_bytes = isinstance(data, (bytes, bytearray))
number = int.from_bytes(data[start:end], "big")
```

### JavaScript

```javascript
const msgBytes = Uint8Array.from(msg, (value) => {
  if (!Number.isInteger(value) || value < 0 || value > 255) {
    throw new RangeError("IntList items must be bytes")
  }
  return value
})

const isBytes = data instanceof Uint8Array
const number = data.slice(start, end).reduce(
  (value, byte) => (value << 8n) | BigInt(byte),
  0n,
)
```

## 五、新增块时的类型检查清单

- [ ] 每个值输入声明了 `setCheck(TYPE_*)`
- [ ] 每个值输出声明了 `setOutput(true, TYPE_*)`
- [ ] 生成器代码产生的运行时类型与声明一致
- [ ] 如涉及类型转换，生成器中包含明确的转换代码
- [ ] `TYPE_MAP` 中已有该类型的三语言映射
- [ ] 文档 `BLOCK-REFERENCE.md` 中记录了类型信息
- [ ] 测试 JSON 验证了类型链路的正确性
- [ ] 若新类型是定宽的（如 `U64` / `I64` / `Words32`），已确认没有「同底层表示即同类型」的隐式连接：Blockly 只比较声明字符串，不看生成代码里是否同为 `number[]` / `list[int]`
- [ ] 若新类型有唯一生产者转换块，已写阴性对照单测证明源类型**不能**直连目标端口
