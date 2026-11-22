# 位运算 + 逻辑块参考


## 位运算

| 块 | 层 | 连接 | 输入→输出 |
|----|----|------|----------|
| `bit_operation` | 1 | value(→) | Number&Number→Number |
| `bit_not32` | 1 | value(→) | Number→Number |
| `bit_expr_infix` | 1 | value(→) | Number&Number→Number；选择 `=` 时为 (Number 或 U64)&(Number 或 U64)→Boolean |
| `bit_rotate_left` | 1 | stmt(→→) | Number&变量槽→— |
| `bit_rotate_right` | 1 | stmt(→→) | Number&变量槽→— |
| `bit_rotate_left_op` | 1 | stmt(→→) | Number&变量槽→— |
| `bit_rotate_right_op` | 1 | stmt(→→) | Number&变量槽→— |
| `bit_byte_substitute` | 1 | stmt(→→) | 值槽&变量槽→— |

`bit_byte_substitute` 用预先定义的变量 `sbox` 做单字节查表：`INPUT` 必须是 `0–255` 的整数，表至少有 256 项，查得的结果也必须是 `0–255` 的整数；`OUTPUT` 是接收结果的变量。此块按一维表索引，二维表请先选用一维输出格式。自定义表只表示查表构件，不自动具备 AES、SM4 或 ZUC 标准 S 盒语义。

## 逻辑运算

| 块 | 层 | 连接 | 输入→输出 |
|----|----|------|----------|
| `lgc_operation` | 1 | stmt(→→) | null&null&null→— |
| `lgc_compound` | 1 | stmt(→→) | null&null&null→— |
| `lgc_not` | 1 | stmt(→→) | 值槽&变量槽→— |

选择 `=` 时，`bit_expr_infix` 输出布尔值，两个输入都可以接 `U64`，按 64 位无符号值比较：`U64` 侧按原文精确取值，`Number` 侧按 32 位无符号口径零扩展，因此 `Number` 侧只承载 `[0, 2^32)` 的值：超过 32 位的常量（如 `2^40`）请用 `u64_number` 字面量块，否则会先落到低 32 位。布尔结果块是 32 位块里唯一开放的 U64 输入口，值运算通道仍只走显式转换块——XOR、AND、OR 以及 `bit_operation`、`bit_not32` 接 `U64` 都会被连接检查拒绝。选择 XOR、AND 或 OR 时输出无符号 32 位数。`bit_operation` 的移位和旋转位数在两种生成语言中都按 JavaScript 32 位规则处理：先向零截断，再对 32 取模。非有限数值在位运算转换时按 0 处理。专用旋转语句块的位数固定为 0–31。
