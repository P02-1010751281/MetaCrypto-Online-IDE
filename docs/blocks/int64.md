# 64 位整数块参考

位宽参与连接检查：32 位值（`Number`）与 64 位值（`U64` / `I64`）之间只能通过下表的显式转换块连接，不存在隐式通道。

## 块清单

| 块 | 层 | 连接 | 输入→输出 |
|----|----|------|----------|
| `u64_number` | 1 | value(→) | —→U64 |
| `i64_number` | 1 | value(→) | —→I64 |
| `u64_operation` | 1 | value(→) | U64&U64→U64 |
| `i64_operation` | 1 | value(→) | I64&I64→I64 |
| `u64_not` | 1 | value(→) | U64→U64 |
| `i64_not` | 1 | value(→) | I64→I64 |
| `u64_compare` | 1 | value(→) | U64&U64→Boolean |
| `i64_compare` | 1 | value(→) | I64&I64→Boolean |
| `u64_from_u32` | 1 | value(→) | Number→U64 |
| `u32_from_u64` | 1 | value(→) | U64→Number |
| `i64_from_i32` | 1 | value(→) | Number→I64 |
| `i32_from_i64` | 1 | value(→) | I64→Number |
| `u64_from_i64` | 1 | value(→) | I64→U64 |
| `i64_from_u64` | 1 | value(→) | U64→I64 |
| `u64_load` | 1 | value(→) | IntList&Number→U64 |
| `u64_store` | 1 | stmt(→→) | IntList&Number&U64→— |

## 值口径

- 无符号值落在 `[0, 2^64)`，有符号值按二补数落在 `[−2^63, 2^63)`；生成代码里 Python 是任意精度 `int`，JavaScript 是 `BigInt`（`Number` 只有 53 位有效位，不能表示 `2^64−1`）。
- 字面量按十进制或 `0x` 十六进制原文进块、原文出代码，不经过 `Number`：`0xFFFFFFFFFFFFFFFF` 是 `18446744073709551615`，不会变成 `…616`。
- 算术与位运算结果按 64 位回绕；移位计数按 64 取模（C 里超过位宽是未定义行为，这里把 32 位族 `& 31` 的既有口径平移到 64 位）。
- 有符号右移是算术右移；有符号除法向零截断、余数随被除数符号（与 C 的 `/` `%` 一致，Python 的 `//` `%` 是向下取整，生成代码里另有换算）。

## 转换语义

| 块 | C 等价 | 结果 |
|----|--------|------|
| `u64_from_u32` | `(uint64_t)uint32_value` | 零扩展，值不变 |
| `u32_from_u64` | `(uint32_t)uint64_value` | 取低 32 位 |
| `i64_from_i32` | `(int64_t)int32_value` | 符号扩展，值不变 |
| `i32_from_i64` | `(int32_t)int64_value` | 取低 32 位后按二补数回读 |
| `u64_from_i64` | `(uint64_t)int64_value` | 位型重解释，负值变成 `2^64` 减其绝对值 |
| `i64_from_u64` | `(int64_t)uint64_value` | 位型重解释，大于 `2^63−1` 的值变成负值 |

## 字节加载与存储

| 块 | 语义 | 生成代码 |
|----|------|----------|
| `u64_load` | 把 `bytes[offset..offset+7]` 按字段 `ORDER` 组成 64 位无符号整数：`BE` 最高位字节在前，`LE` 最低位字节在前 | Python `crypto_load_u64_be/le(data, offset)`（任意精度 `int`）；JavaScript `crypto_load_u64_be/le`（`BigInt`，`<< 8n` 与 `& 0xffn`） |
| `u64_store` | 把 64 位值拆成 8 字节，按 `ORDER` 写回 `bytes[offset..offset+7]`，**原地修改**列表 | Python `crypto_store_u64_be/le(value, data, offset)`；JavaScript 同名 helper（`>> 8n`、`& 0xffn`，写回列表元素时 `Number(...)`） |

- 只有无符号方向：`u64_load` 的结果要按有符号读时经 `i64_from_u64` 解释；`u64_store` 的 `VALUE` 只接受 `U64`，`Number` 会被连接检查拒绝。
- `bytes` 是 `IntList`（Python `list`、JavaScript `number[]`）：逐字节按 `& 0xFF` 取值，不经过 `Number` 或 float，`2^64−1` 不会丢低位。
- `offset` 是 `Number` 表达式。示例：`bytes = [0x12,0x34,0x56,0x78,0x9a,0xbc,0xde,0xf0]`、`offset = 0` 时 `u64_load` 的 `BE` 读出 `1311768467463790320`，`LE` 读出 `17356517385562371090`。
- 写回必须落在可变容器里：接列表字面量时改动随临时对象丢弃（与 `arr_append` 的说明一致）。

## 边界

只承接整数传值表达式与 64 位字节序列的加载/存储；`__int128`、浮点与 `long double` 不在本族，`long` / `size_t` 这类宽度随 ABI 变化的类型不按 64 位自动套用。越界移位的建模（按 64 取模）是项目口径，不是 C 的保证。读/写超出列表长度不建模（与既有列表块一致）：不检查、不补零，越界在生成代码里表现为运行时错误或缺失元素。
