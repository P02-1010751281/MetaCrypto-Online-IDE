# 16-bit integer blocks reference

A 16-bit value is a `Number` in the block model (`[0, 2^16)`), following the same convention as the 32-bit family: it does not take part in the `U64` connection checks of the 64-bit family, and widening to 64 bits still goes through `u64_from_u32` (value unchanged, carried at 64-bit width).

This pair completes the byte-order load/store widths at 2 / 4 / 8 bytes: [int32.md](int32.en.md) is 32-bit (4 bytes) and [int64.md](int64.en.md) is 64-bit (8 bytes). 16-bit words appear in lightweight block ciphers with 16-bit words and in serialisation of two-byte length / counter fields.

## Block list

| Block | Level | Connection | Inputs → output |
|----|----|------|----------|
| `u16_load` | 1 | value(→) | IntList&Number→Number |
| `u16_store` | 1 | stmt(→→) | IntList&Number&Number→— |

## Value semantics

- A load yields `[0, 2^16)`; a store first normalises the value to `[0, 2^16)` (Python `value & 0xFFFF`, JavaScript `(Number(value) >>> 0) & 0xFFFF`).
- Elements are read byte by byte with `& 0xFF`: a wider value in the list still contributes only its low 8 bits, never passing through a float.
- Negative values are taken modulo `2^16` (`-1` stores as `0xFFFF`), matching a C `uint16_t` conversion.

## Byte load and store

| Block | Semantics | Generated code |
|----|------|----------|
| `u16_load` | Assembles `bytes[offset..offset+1]` into an unsigned 16-bit integer in the field `ORDER`: `BE` puts the highest byte first, `LE` the lowest byte first | Python `crypto_load_u16_be/le(data, offset)`; JavaScript helper of the same name (`<<` / `\|` / `& 0xFFFF`) |
| `u16_store` | Splits the 16-bit value into 2 bytes and writes them back into `bytes[offset..offset+1]` in `ORDER`, **modifying the list in place** | Python `crypto_store_u16_be/le(value, data, offset)`; JavaScript helper of the same name (`>>>`, `& 0xFFFF` and `& 0xFF`) |

- `bytes` is an `IntList` (Python `list`, JavaScript `number[]`); `offset` is a `Number` expression.
- Example: with `bytes = [0x12, 0x34]` and `offset = 0`, `u16_load` reads `4660` (`0x1234`) in `BE` and `13330` (`0x3412`) in `LE`.
- A store must target a mutable container: wiring it to a list literal discards the write with the temporary object (same rule as `arr_append`).
- Division of labour with the 32/64-bit families: a 16-bit load already yields a `Number`, so 32-bit arithmetic needs no conversion block; to enter the 64-bit family, zero-extend with `u64_from_u32` first and then use the `u64_load` / `u64_store` pair.

## C-path recognition

Hand-written byte-order assembly in reference code is recognised as this pair as one segment (C-line C3.33):

- Loop form `for (int i = 0; i < 2; i++)`: load `v = (v << 8) | p[i]` (BE) or `v |= (uint16_t)p[i] << (8 * i)` (LE), requiring an immediately preceding "declare and zero" `uint16_t v = 0;`; store `p[i] = (uint8_t)(v >> (8 * (1 - i)))` (BE) or `v >> (8 * i)` (LE), with the width taken from the declared type of the written value.
- Flattened form: the same two consecutive assignments are recognised as one segment; entry k must move exactly `p[k]` or `p[off + k]` (the same `off` in every entry), and the byte order is decided by the two shifts together.
- Width follows the declared type: `uint16_t` / `unsigned short` is 2 bytes; `uint32_t` / `unsigned int` is 4 bytes and the `uint64_t` family is 8 bytes, so the same shape lands on the block for its own width. Signed types such as `int16_t` / `short` are not recognised.
- Anything unrecognised is handed back to the ordinary mapping: the loop still lands as `ctrl_range`, and semantics are not changed here.

## Limits

Only integer values and 2-byte load/store are covered; types whose width follows the ABI (`long` / `size_t`) are not treated as 16-bit (the project convention is LP64). Out-of-range reads and writes are not modelled (as with the existing list blocks): no check and no zero fill, so they surface as a runtime error or a missing element in the generated code. 8-bit byte-order loads still have to be assembled with shifts and masks.
