# 32-bit integer blocks reference

A 32-bit value is a `Number` in the block model (`[0, 2^32)`), so it does not take part in the `U64` connection checks of the 64-bit family; widen with `u64_from_u32` and take the low 32 bits with `u32_from_u64`.

## Block list

| Block | Level | Connection | Inputs → output |
|----|----|------|----------|
| `u32_load` | 1 | value(→) | IntList&Number→Number |
| `u32_store` | 1 | stmt(→→) | IntList&Number&Number→— |

## Value semantics

- A load yields `[0, 2^32)`; a store first normalises the value to `[0, 2^32)` (Python `value & 0xFFFFFFFF`, JavaScript `Number(value) >>> 0`).
- Elements are read byte by byte with `& 0xFF`: a wider value in the list still contributes only its low 8 bits, never passing through a float.
- Negative values are taken modulo `2^32` (`-1` stores as `0xFFFFFFFF`), matching a C `uint32_t` conversion.

## Byte load and store

| Block | Semantics | Generated code |
|----|------|----------|
| `u32_load` | Assembles `bytes[offset..offset+3]` into an unsigned 32-bit integer in the field `ORDER`: `BE` puts the highest byte first, `LE` the lowest byte first | Python `crypto_load_u32_be/le(data, offset)`; JavaScript helper of the same name (`<<` / `\|` / `>>> 0`) |
| `u32_store` | Splits the 32-bit value into 4 bytes and writes them back into `bytes[offset..offset+3]` in `ORDER`, **modifying the list in place** | Python `crypto_store_u32_be/le(value, data, offset)`; JavaScript helper of the same name (`>>>` and `& 0xFF`) |

- `bytes` is an `IntList` (Python `list`, JavaScript `number[]`); `offset` is a `Number` expression.
- Example: with `bytes = [0x12, 0x34, 0x56, 0x78]` and `offset = 0`, `u32_load` reads `305419896` in `BE` and `2018915346` in `LE`.
- A store must target a mutable container: wiring it to a list literal discards the write with the temporary object (same rule as `arr_append`).
- Division of labour with the 64-bit family: the output of `u32_load` connects directly to `u64_from_u32` for zero extension; the `VALUE` input of `u32_store` accepts only `Number`, so a `U64` is refused by the connection check and must pass through `u32_from_u64` first.

## Limits

Only integer values and 4-byte load/store are covered; types whose width follows the ABI (`long` / `size_t`) are not treated as 32-bit (the project convention is LP64, where they are 64-bit). Out-of-range reads and writes are not modelled (as with the existing list blocks): no check and no zero fill, so they surface as a runtime error or a missing element in the generated code. 8-bit byte-order loads still have to be assembled with shifts and masks (16-bit is covered in [int16.md](int16.en.md)).
