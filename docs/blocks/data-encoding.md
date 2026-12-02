# 数据 + 编码块参考


## 数据

| 块 | 层 | 连接 | 输入→输出 |
|----|----|------|----------|
| `data_value` | 1 | value(→) | —→null |
| `data_int_list` | 1 | value(→) | —→IntList |
| `seed_bytes` | 1 | value(→) | —→Bytes |
| `seed_hex` | 1 | value(→) | —→null |
| `cipher_key_from_seed` | 1 | value(→) | —→IntList |
| `data_bit_length` | 1 | value(→) | null→Number |
| `data_byte_length` | 1 | value(→) | null→Number |
| `data_block_count` | 1 | value(→) | Bytes&Number→Number |

## 数据转换

| 块 | 层 | 连接 | 输入→输出 |
|----|----|------|----------|
| `data_convert_to_int` | 1 | stmt(→→) | null→— |
| `data_convert_bits_to_bytes` | 1 | stmt(→→) | null&null→— |
| `data_convert_bytes_to_bits` | 1 | stmt(→→) | null&null→— |
| `data_bytes_to_int_list` | 1 | value(→) | Bytes→IntList |
| `data_int_list_to_bytes` | 1 | value(→) | IntList→Bytes |
| `data_int_list_to_words32` | 1 | value(→) | IntList→Words32 |

## 字节串运算

| 块 | 层 | 连接 | 输入→输出 |
|----|----|------|----------|
| `data_bytes_xor` | 1 | value(→) | Bytes&Bytes→Bytes |
| `data_bytes_concat` | 1 | value(→) | Bytes&Bytes→Bytes |
| `data_bytes_slice` | 1 | value(→) | Bytes&Number&Number→Bytes |
| `data_bytes_pad` | 1 | value(→) | Bytes&Number→Bytes |
| `data_bytes_increment` | 1 | value(→) | Bytes→Bytes |
| `data_bytes_equal` | 1 | value(→) | Bytes&Bytes→Boolean |

## 数组

| 块 | 层 | 连接 | 输入→输出 |
|----|----|------|----------|
| `arr_append` | 1 | stmt(→→) | IntList&Number→— |
| `arr_partition_to_array` | 1 | stmt(→→) | null&Number&null→— |
| `arr_slice` | 1 | value(→) | IntList&Number&Number→IntList |

## 编码转换

| 块 | 层 | 连接 | 输入→输出 | 标准 |
|----|----|------|----------|------|
| `base64_encode` | 3 | value(→) | Bytes→String | RFC 4648 |
| `base64_decode` | 3 | value(→) | String→Bytes | RFC 4648 |
| `hex_to_bytes` | 3 | value(→) | String→Bytes | 通用 |
| `bytes_to_hex` | 3 | value(→) | Bytes→String | 通用 |
| `endian_swap` | 3 | value(→) | IntList→IntList | 通用 |

`data_bit_length` / `data_byte_length` 对文本按 UTF-8 编码后计量；JS 的 `Uint8Array` / `ArrayBuffer` 与 Python 的 `bytes`，以及两端的普通数组/列表，按字节或元素计量。数值按项目约定计为 32 bit / 4 byte；布尔值和其他未支持类型返回 0。

## 数据转换约定

- `data_convert_to_int`：字节序列按无符号大端整数解释；字符串必须是十六进制，可带 `0x` 前缀和正负号；数值按向零截断。为保持 JavaScript 与 Python 结果一致，输出限制在 JavaScript 安全整数范围内，超出范围或输入格式非法时会报错。
- `base64_encode`：按 RFC 4648 标准字母表编码，并保留所需的 `=` 填充。长输入分块处理；实际可处理大小仍受运行时内存限制。
- `hex_to_bytes`：输入必须是偶数长度的 ASCII 十六进制字符串；接受大小写字母，不接受 `0x` 前缀或空白；空字符串转换为空字节序列。格式错误时两种生成语言都报错。
- `bytes_to_hex`：输出小写 ASCII 十六进制，每个字节固定为两位；空字节序列得到空字符串。
- `endian_swap`：返回输入序列的倒序副本，不原地修改输入序列。
- `data_convert_bits_to_bytes`：输入只允许 `0` 和 `1`。长度不是 8 的倍数时，最后一组在左侧补零后转成一个字节；空串得到空字节序列。
- `data_convert_bytes_to_bits`：输入为字节序列（`Uint8Array`、`ArrayBuffer` 或字节数组；Python 使用 `bytes`、`bytearray` 或列表），每项必须是值在 `0..255` 的整数值；每个字节输出 8 位二进制并保留前导零，非法字节会报错。
- 三个转换语句块中标记为目标的插槽必须连接可赋值变量名（如 `result` 或 `结果`），不能连接数字、常量、函数调用或语言保留/不可写名称（例如 JavaScript 的 `undefined`、`NaN`、`Infinity`）；输入表达式只应连接到来源插槽。
- `data_int_list_to_bytes`：`data_bytes_to_int_list` 的反向转换，逐元素取 `0..255` 的整数按顺序拼成字节串。它不是 FIPS 203 的 `ByteEncode_d`（固定 256 个系数、按 d 位打包），也不是 `hash_state_to_bytes`（按 32/64 位状态字大端串接）——那两块同样声明 `IntList→Bytes`，取值域都不是「逐字节」，判据拿它们当转换用时类型门会放行、结果是错的（RESULTS §163）。
- `data_int_list_to_words32`：把 8 个整数约到 mod 2^32 的规范代表元（`-1` → `4294967295`），供 `hash_sha256_compress` 的 `V` 槽位使用。它不是「换个标签」的强制转换：负值按补码回绕是 SHA-256 状态字的定义域，而长度不等于 8 时双语言都在运行期报错，不补零也不截断。判据同 `TYPE_U64` 先例——有损转换必须显式进块，靠隐式 coercion 会让 `IntList` 的负数以非法字面量进入只接受无符号字的定宽容器。
- `data_bytes_xor`：两段字节必须等长，逐字节异或，结果与输入等长。长度不等或任一元素不是 `0..255` 的整数值时报错，不补零、不截断。它给的是裸字节异或，不含 CMAC 最后块掩码的 `10^j` 填充、也不含 CCM 标签截断。
- `data_bytes_concat`：按顺序拼接两段字节，结果长度等于两段之和；空串是单位元。元素越界报错，不静默丢弃。它替代不了 `arr_append`（那个追加单个 Number 元素、元素域不是容器）。
- `data_bytes_slice`：从 START 起取 LENGTH 个字节。START/LENGTH 须为非负整数（整值浮点可接受），越界按剩余长度截断，START 超过长度得空串；**不做负索引**（与 `arr_slice` 的负起点语义不同，这里取字节串子串，先转 IntList 再切片会把类型来回搬）。
- `data_bytes_pad`：右侧补 `0x00` 到 SIZE 字节，正好等长时原样返回；输入已超过 SIZE 时报错而不是截断——「先补零再截断」会把超长输入悄悄吃掉。末块补齐（CCM 部分消息块、XTS 密文窃取的补齐）用它，`10^j` 填充是 `cmac_last_mask` 的事，两者不可互替。
- `data_bytes_increment`：把整段字节当大端无符号整数加一，进位贯穿全串、最高字节溢出后回绕；结果等长，空输入报错。它是 SP 800-38A §6.5 的 128 位计数器推进，`gcm_inc32` 只动最右 32 位（SP 800-38D 的专用约定），两者不可互替。
- `data_block_count`：按分组长度算块数 ⌈字节长度/SIZE⌉，SIZE 须为正整数，空输入得 0。它就是「逐块处理」循环的上界（SP 800-38B §6.2 的 n = ⌈len(M)/b⌉、SP 800-38D §7.1 的 m = ⌈len(P)/128⌉），单列一块是为了让取整口径只有一处，不由 `math_round` 与整除写法各拼一遍。
- `data_bytes_equal`：逐字节比较两段字节，长度相同且内容相同为真；**长度不等返回 false、不报错**（两段长度不同的字节串本来就不相等），元素越界或非字节序列报错。它服务于失败路径：CCM 解密要判断「重算标签 = 随文标签」，XTS 要判断 K1 与 K2 是否相同，两者都要一个布尔而不是又一次异或。
- 逐块处理的四件套：`data_block_count` 给循环次数、`data_bytes_slice` 取第 i 块、`data_bytes_pad` 补末块、`data_bytes_concat` 拼回结果；循环本身用 `ctrl_iterate`。这四块只是拼接/切片/补齐，不构成任何算法结论。
- `seed_bytes` / `seed_hex`：读取运行时注入的种子字节及其小写十六进制表示。
- `cipher_key_from_seed`：取种子前 16 字节，按大端序拆为 4 个无符号 32 位整数；它不是密钥派生函数（KDF），不能替代标准 KDF。
- `arr_partition_to_array`：必须显式选择“字节切片”或“32 位字”。字节切片模式把字节序列等分为指定数量的非空切片；32 位字模式要求每份恰为 4 字节，并按无符号大端序解码。两种模式都要求份数表达式求值为正整数数值（不接受字符串、布尔值或数组），且数据可均分；错误输入会报错而不会静默丢弃尾部数据。字节数组/列表元素须为 `[0,255]` 内的整数值；为保持 JS 与 Python 行为一致，Python 列表也接受 `1.0` 这类整数值浮点数，布尔值和字符串不接受。整数源在字节模式下按最短大端字节序列编码（0 编码为单字节 `00`）；在 32 位字模式下按 4 字节大端编码。目标插槽必须是变量名。
- `arr_append`：把值追加到列表末尾，**原地修改**（Python `LIST.append(VALUE)`、JavaScript `LIST.push(VALUE);`）。`LIST` 要求 `IntList`，`VALUE` 要求 `Number`；未标注类型的槽位（变量、原生列表取值块）按通配放行，返回 `IntList`/`Bytes`/`SBox` 的块会被拒绝——那种接法是“把另一个容器当成元素追加”。它是语句块（无输出），追加到临时字面量（例如新建的空列表）上没有意义；列表必须是变量或可寻址的列表表达式。
- `arr_slice`：按“起始索引 + 元素个数”切片。起始索引和长度必须是安全整数；负起点相对序列末尾计算并截到 0，长度不得为负，终点超过序列时截到末尾。两种生成语言都会先求值一次各输入，再返回新列表。
- 旧工作区迁移：没有模式字段时，目标变量名为 `B`、`Block`、`padded`、`data` 或 `state` 的块默认迁移为字节切片，其余默认迁移为 32 位字；这是一次性兼容默认值，迁移后可在块上显式更改，不再由代码生成器推断。
