# Bit Operations + Logic Block Reference


## Bit Operations

| Block | Layer | Connection | Input→Output |
|----|----|------|----------|
| `bit_operation` | 1 | value(→) | Number&Number→Number |
| `bit_not32` | 1 | value(→) | Number→Number |
| `bit_expr_infix` | 1 | value(→) | Number&Number→Number; (Number or U64)&(Number or U64)→Boolean when `=` is selected |
| `bit_rotate_left` | 1 | stmt(→→) | Number&variable slot→— |
| `bit_rotate_right` | 1 | stmt(→→) | Number&variable slot→— |
| `bit_rotate_left_op` | 1 | stmt(→→) | Number&variable slot→— |
| `bit_rotate_right_op` | 1 | stmt(→→) | Number&variable slot→— |
| `bit_byte_substitute` | 1 | stmt(→→) | value slot&variable slot→— |

`bit_byte_substitute` performs a single-byte lookup in a pre-defined variable named `sbox`. `INPUT` must be an integer from 0 through 255; the table must contain at least 256 entries, and the selected output must also be a byte. `OUTPUT` names the destination variable. This block indexes a one-dimensional table; choose the one-dimensional output format when using the S-box definition block. A custom table is only a lookup primitive and does not automatically have the standardized AES, SM4, or ZUC S-box semantics.

## Logic Operations

| Block | Layer | Connection | Input→Output |
|----|----|------|----------|
| `lgc_operation` | 1 | stmt(→→) | null&null&null→— |
| `lgc_compound` | 1 | stmt(→→) | null&null&null→— |
| `lgc_not` | 1 | stmt(→→) | value slot&variable slot→— |

`bit_expr_infix` returns a Boolean when `=` is selected, and both inputs accept `U64`; the comparison is performed on 64-bit unsigned values, with the `U64` side taken exactly from its source text and the `Number` side zero-extended from the 32-bit unsigned domain. The `Number` side therefore only carries values in `[0, 2^32)`: constants above 32 bits (for example `2^40`) need the `u64_number` literal block, otherwise they fall to their low 32 bits. This Boolean-result block is the only 32-bit block that opens a U64 input port: value paths still go exclusively through explicit conversion blocks, so XOR, AND, OR, `bit_operation`, and `bit_not32` all reject `U64` operands in the connection check. Selecting XOR, AND, or OR still returns an unsigned 32-bit number. In `bit_operation`, shift and rotate counts follow JavaScript's 32-bit rule in both generated languages: truncate toward zero, then reduce modulo 32. Non-finite values are treated as 0 during bitwise conversion. The dedicated rotate statement blocks use a fixed field constrained to 0–31.
