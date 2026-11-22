# 16 位整数块参考

16 位值在块模型里是 `Number`（`[0, 2^16)`），与 32 位族同一口径：不参与 64 位族 `U64` 的连接检查，加宽到 64 位仍先经 `u64_from_u32`（值不变，位宽按 64 位承接）。

这一对块把字节序加载 / 存储的宽度族补齐为 2 / 4 / 8 字节：[int32.md](int32.md) 是 32 位（4 字节）、[int64.md](int64.md) 是 64 位（8 字节）。16 位字出现在 16 位字宽的轻量分组算法与「两字节长度 / 计数器」的序列化里。

## 块清单

| 块 | 层 | 连接 | 输入→输出 |
|----|----|------|----------|
| `u16_load` | 1 | value(→) | IntList&Number→Number |
| `u16_store` | 1 | stmt(→→) | IntList&Number&Number→— |

## 值口径

- 读出落在 `[0, 2^16)`；写入前先把值归一到 `[0, 2^16)`（Python `value & 0xFFFF`，JavaScript `(Number(value) >>> 0) & 0xFFFF`）。
- 元素逐字节按 `& 0xFF` 取值：列表里混进更宽的值也只取低 8 位，不经过 float。
- 负数按二补数取低 16 位（`-1` 写入得 `0xFFFF`），与 C 的 `uint16_t` 转换结果相同。

## 字节加载与存储

| 块 | 语义 | 生成代码 |
|----|------|----------|
| `u16_load` | 把 `bytes[offset..offset+1]` 按字段 `ORDER` 组成 16 位无符号整数：`BE` 高位字节在前，`LE` 低位字节在前 | Python `crypto_load_u16_be/le(data, offset)`；JavaScript 同名 helper（`<<` / `\|` / `& 0xFFFF`） |
| `u16_store` | 把 16 位值拆成 2 字节，按 `ORDER` 写回 `bytes[offset..offset+1]`，**原地修改**列表 | Python `crypto_store_u16_be/le(value, data, offset)`；JavaScript 同名 helper（`>>>`、`& 0xFFFF` 与 `& 0xFF`） |

- `bytes` 是 `IntList`（Python `list`、JavaScript `number[]`）；`offset` 是 `Number` 表达式。
- 示例：`bytes = [0x12, 0x34]`、`offset = 0` 时 `u16_load` 的 `BE` 读出 `4660`（`0x1234`），`LE` 读出 `13330`（`0x3412`）。
- 写回必须落在可变容器里：接列表字面量时改动随临时对象丢弃（与 `arr_append` 的说明一致）。
- 与 32 / 64 位族的分工：16 位读出值就是 `Number`，接 32 位算式不需要转换块；要进 64 位族时先经 `u64_from_u32` 零扩展，再进 `u64_load` / `u64_store` 那一族。

## C 路识别

参考实现里手写的字节序拼接会被整段认成这两块（C 线 C3.33）：

- 循环写法 `for (int i = 0; i < 2; i++)`：加载 `v = (v << 8) | p[i]`（BE）或 `v |= (uint16_t)p[i] << (8 * i)`（LE），要求紧邻前一条「声明并归零」的 `uint16_t v = 0;`；存储 `p[i] = (uint8_t)(v >> (8 * (1 - i)))`（BE）或 `v >> (8 * i)`（LE），宽度由写入值的声明类型判。
- 摊平写法：同样的两条连续赋值整段识别，第 k 条必须正好搬 `p[k]` 或 `p[off + k]`（各条同一个 `off`），位序由两条的位移一起判定。
- 宽度按声明类型判：`uint16_t` / `unsigned short` 是 2 字节；`uint32_t` / `unsigned int` 是 4 字节、`uint64_t` 族是 8 字节，同一段按各自的宽度落不同的块。`int16_t` / `short` 这类有符号类型不认。
- 认不出就原样交回普通映射：循环照旧落 `ctrl_range`，不在这里改语义。

## 边界

只承接整数传值与 2 字节序列的加载/存储；`long` / `size_t` 这类宽度随 ABI 变化的类型不按 16 位套用（本项目口径是 LP64）。读/写超出列表长度不建模（与既有列表块一致）：不检查、不补零，越界在生成代码里表现为运行时错误或缺失元素。8 位的字节序加载仍要用移位与掩码自行拼装。
