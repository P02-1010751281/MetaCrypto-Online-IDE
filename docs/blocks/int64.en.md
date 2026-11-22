# 64-bit Integer Block Reference

Bit width takes part in connection checks: a 32-bit value (`Number`) and a 64-bit value (`U64` / `I64`) connect only through the explicit conversion blocks below; there is no implicit channel.

## Blocks

| Block | Layer | Connection | Input→Output |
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

## Value semantics

- Unsigned values lie in `[0, 2^64)` and signed values in `[−2^63, 2^63)` as two's complement; generated code uses arbitrary-precision `int` in Python and `BigInt` in JavaScript (`Number` has only 53 significant bits and cannot represent `2^64−1`).
- Literals enter the block and leave the generator as written, in decimal or `0x` hex, without passing through `Number`: `0xFFFFFFFFFFFFFFFF` stays `18446744073709551615` instead of becoming `…616`.
- Arithmetic and bitwise results wrap modulo 64 bits; the shift count is taken modulo 64 (a count at or above the width is undefined behaviour in C, so this keeps the existing 32-bit-family `& 31` convention at 64 bits).
- Signed right shift is arithmetic; signed division truncates toward zero and the remainder follows the dividend sign, matching C `/` and `%` (Python `//` and `%` floor, so the generated code converts).

## Conversion semantics

| Block | C equivalent | Result |
|----|--------|------|
| `u64_from_u32` | `(uint64_t)uint32_value` | Zero extension, value unchanged |
| `u32_from_u64` | `(uint32_t)uint64_value` | Keep the low 32 bits |
| `i64_from_i32` | `(int64_t)int32_value` | Sign extension, value unchanged |
| `i32_from_i64` | `(int32_t)int64_value` | Keep the low 32 bits and read back as two's complement |
| `u64_from_i64` | `(uint64_t)int64_value` | Bit reinterpretation; a negative value becomes `2^64` minus its magnitude |
| `i64_from_u64` | `(int64_t)uint64_value` | Bit reinterpretation; a value above `2^63−1` becomes negative |

## Byte load and store

| Block | Semantics | Generated code |
|----|------|----------|
| `u64_load` | Assemble `bytes[offset..offset+7]` into an unsigned 64-bit integer in the field `ORDER`: `BE` puts the highest byte first, `LE` the lowest byte first | Python `crypto_load_u64_be/le(data, offset)` (arbitrary-precision `int`); JavaScript `crypto_load_u64_be/le` (`BigInt`, `<< 8n` and `& 0xffn`) |
| `u64_store` | Split the 64-bit value into 8 bytes and write them back into `bytes[offset..offset+7]` in `ORDER`, **modifying the list in place** | Python `crypto_store_u64_be/le(value, data, offset)`; same-name JavaScript helper (`>> 8n`, `& 0xffn`, `Number(...)` when writing list elements) |

- Load and store cover the unsigned width only: feed the `u64_load` result through `i64_from_u64` to read it as signed; `u64_store` accepts `U64` only, and a `Number` is rejected by the connection check.
- `bytes` is an `IntList` (Python `list`, JavaScript `number[]`): bytes are taken with `& 0xFF` without passing through `Number` or float, so `2^64−1` keeps its low bits.
- `offset` is a `Number` expression. Example: with `bytes = [0x12,0x34,0x56,0x78,0x9a,0xbc,0xde,0xf0]` and `offset = 0`, `u64_load` returns `1311768467463790320` for `BE` and `17356517385562371090` for `LE`.
- The write target must be a mutable container: writing into a list literal loses the change with the temporary object (same note as `arr_append`).

## Boundaries

The family carries integer value expressions plus 64-bit byte-sequence load/store; `__int128`, floating point and `long double` are out of scope, and ABI-dependent widths such as `long` / `size_t` are not automatically treated as 64-bit. Taking the shift count modulo 64 is a project convention, not a C guarantee. Reading or writing past the end of the list is not modelled (same as the existing list blocks): no check and no zero fill, so an out-of-range access shows up at run time as an error or a missing element.
