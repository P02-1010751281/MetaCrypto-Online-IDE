# 32 位整数块参考

32 位值在块模型里是 `Number`（`[0, 2^32)`），不参与 64 位族 `U64` 的连接检查；要加宽到 64 位时经 `u64_from_u32`，从 64 位取低 32 位时经 `u32_from_u64`。

## 块清单

| 块 | 层 | 连接 | 输入→输出 |
|----|----|------|----------|
| `u32_load` | 1 | value(→) | IntList&Number→Number |
| `u32_store` | 1 | stmt(→→) | IntList&Number&Number→— |

## 值口径

- 读出落在 `[0, 2^32)`；写入前先把值归一到 `[0, 2^32)`（Python `value & 0xFFFFFFFF`，JavaScript `Number(value) >>> 0`）。
- 元素逐字节按 `& 0xFF` 取值：列表里混进更宽的值也只取低 8 位，不经过 float。
- 负数按二补数取低 32 位（`-1` 写入得 `0xFFFFFFFF`），与 C 的 `uint32_t` 转换结果相同。

## 字节加载与存储

| 块 | 语义 | 生成代码 |
|----|------|----------|
| `u32_load` | 把 `bytes[offset..offset+3]` 按字段 `ORDER` 组成 32 位无符号整数：`BE` 最高位字节在前，`LE` 最低位字节在前 | Python `crypto_load_u32_be/le(data, offset)`；JavaScript 同名 helper（`<<` / `\|` / `>>> 0`） |
| `u32_store` | 把 32 位值拆成 4 字节，按 `ORDER` 写回 `bytes[offset..offset+3]`，**原地修改**列表 | Python `crypto_store_u32_be/le(value, data, offset)`；JavaScript 同名 helper（`>>>` 与 `& 0xFF`） |

- `bytes` 是 `IntList`（Python `list`、JavaScript `number[]`）；`offset` 是 `Number` 表达式。
- 示例：`bytes = [0x12, 0x34, 0x56, 0x78]`、`offset = 0` 时 `u32_load` 的 `BE` 读出 `305419896`，`LE` 读出 `2018915346`。
- 写回必须落在可变容器里：接列表字面量时改动随临时对象丢弃（与 `arr_append` 的说明一致）。
- 与 64 位族的分工：`u32_load` 的输出可以直接接 `u64_from_u32` 做零扩展；`u32_store` 的 `VALUE` 只接受 `Number`，`U64` 会被连接检查拒绝，要先经 `u32_from_u64` 取低 32 位。

## 边界

只承接整数传值与 4 字节序列的加载/存储；`long` / `size_t` 这类宽度随 ABI 变化的类型不按 32 位套用（本项目口径是 LP64，它们是 64 位）。读/写超出列表长度不建模（与既有列表块一致）：不检查、不补零，越界在生成代码里表现为运行时错误或缺失元素。8 位的字节序加载仍要用移位与掩码自行拼装（16 位见 [int16.md](int16.md)）。
