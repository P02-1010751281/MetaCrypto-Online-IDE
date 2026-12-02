# Data + Encoding Block Reference


## Data

| Block | Layer | Connection | Input→Output |
|----|----|------|----------|
| `data_value` | 1 | value(→) | —→null |
| `data_int_list` | 1 | value(→) | —→IntList |
| `seed_bytes` | 1 | value(→) | —→Bytes |
| `seed_hex` | 1 | value(→) | —→null |
| `cipher_key_from_seed` | 1 | value(→) | —→IntList |
| `data_bit_length` | 1 | value(→) | null→Number |
| `data_byte_length` | 1 | value(→) | null→Number |
| `data_block_count` | 1 | value(→) | Bytes&Number→Number |

## Data Conversion

| Block | Layer | Connection | Input→Output |
|----|----|------|----------|
| `data_convert_to_int` | 1 | stmt(→→) | null→— |
| `data_convert_bits_to_bytes` | 1 | stmt(→→) | null&null→— |
| `data_convert_bytes_to_bits` | 1 | stmt(→→) | null&null→— |
| `data_bytes_to_int_list` | 1 | value(→) | Bytes→IntList |
| `data_int_list_to_bytes` | 1 | value(→) | IntList→Bytes |
| `data_int_list_to_words32` | 1 | value(→) | IntList→Words32 |

## Byte-string operations

| Block | Layer | Connection | Input→Output |
|----|----|------|----------|
| `data_bytes_xor` | 1 | value(→) | Bytes&Bytes→Bytes |
| `data_bytes_concat` | 1 | value(→) | Bytes&Bytes→Bytes |
| `data_bytes_slice` | 1 | value(→) | Bytes&Number&Number→Bytes |
| `data_bytes_pad` | 1 | value(→) | Bytes&Number→Bytes |
| `data_bytes_increment` | 1 | value(→) | Bytes→Bytes |
| `data_bytes_equal` | 1 | value(→) | Bytes&Bytes→Boolean |

## Arrays

| Block | Layer | Connection | Input→Output |
|----|----|------|----------|
| `arr_append` | 1 | stmt(→→) | IntList&Number→— |
| `arr_partition_to_array` | 1 | stmt(→→) | null&Number&null→— |
| `arr_slice` | 1 | value(→) | IntList&Number&Number→IntList |

## Encoding Conversion

| Block | Layer | Connection | Input→Output | Standard |
|----|----|------|----------|------|
| `base64_encode` | 3 | value(→) | Bytes→String | RFC 4648 |
| `base64_decode` | 3 | value(→) | String→Bytes | RFC 4648 |
| `hex_to_bytes` | 3 | value(→) | String→Bytes | generic |
| `bytes_to_hex` | 3 | value(→) | Bytes→String | generic |
| `endian_swap` | 3 | value(→) | IntList→IntList | generic |

`data_bit_length` / `data_byte_length` measure text after UTF-8 encoding. JavaScript `Uint8Array` / `ArrayBuffer` and Python `bytes`, plus ordinary arrays/lists in either language, are measured by byte or element count. Numeric values follow the project convention of 32 bits / 4 bytes; booleans and other unsupported values return 0.

## Data Conversion Contract

- `data_convert_to_int`: byte sequences are interpreted as unsigned big-endian integers. Strings must contain hexadecimal digits and may use a `0x` prefix and a sign. Numeric inputs are truncated toward zero. To keep JavaScript and Python results identical, outputs are limited to JavaScript's safe-integer range; invalid formats and out-of-range values raise an error.
- `base64_encode`: encodes with the RFC 4648 standard alphabet and includes the required `=` padding. Large inputs are processed in chunks; the practical maximum still depends on available runtime memory.
- `hex_to_bytes`: input must be an even-length ASCII hexadecimal string; upper- and lowercase digits are accepted, but a `0x` prefix and whitespace are rejected. An empty string produces an empty byte sequence. Both generated languages reject malformed input.
- `bytes_to_hex`: returns lowercase ASCII hexadecimal with exactly two digits per byte; an empty byte sequence returns an empty string.
- `endian_swap`: returns a reversed copy of the input sequence without mutating the input.
- `data_convert_bits_to_bytes`: input may contain only `0` and `1`. If its length is not a multiple of eight, the final group is left-padded with zeroes before conversion; an empty string produces an empty byte sequence.
- `data_convert_bytes_to_bits`: accepts byte sequences (`Uint8Array`, `ArrayBuffer`, or a byte array in JavaScript; `bytes`, `bytearray`, or a list in Python). Every item must have an integral value from 0 to 255. Each byte becomes eight binary digits, including leading zeroes; invalid byte values raise an error.
- The destination sockets on all three conversion statement blocks must be connected to an assignable variable name (for example, `result` or `结果`), not a number, constant, function call, or language-reserved/non-writable name (such as JavaScript's `undefined`, `NaN`, or `Infinity`). Connect expressions only to source sockets.
- `data_int_list_to_bytes`: the reverse of `data_bytes_to_int_list`; packs 0..255 integers into a byte string element by element. It is neither FIPS 203 `ByteEncode_d` (fixed 256 coefficients, d-bit packing) nor `hash_state_to_bytes` (32/64-bit word concatenation) — both also declare `IntList→Bytes`, but neither has a byte-wise domain, so the type gate accepts them while the values are wrong (RESULTS §163).
- `data_int_list_to_words32`: reduces eight integers to their canonical residues mod 2^32 (`-1` becomes `4294967295`) for the `V` slot of `hash_sha256_compress`. It is not a relabelling cast: two-complement wraparound is the domain of SHA-256 state words, and a length other than eight raises at runtime in both target languages instead of zero-padding or truncating. The criterion follows the `TYPE_U64` precedent — a lossy conversion must be an explicit block, because implicit coercion would let negative `IntList` values reach a fixed-width container that accepts only unsigned words as illegal literals.
- `data_bytes_xor`: both inputs must have the same length; the result is the element-wise XOR and has that length. A length mismatch or any element outside 0..255 raises instead of padding or truncating. It is a raw byte XOR: no CMAC final-block `10^j` padding and no CCM tag truncation.
- `data_bytes_concat`: concatenates two byte strings in order; the result length is the sum of both, with the empty string as identity. Out-of-range elements raise instead of being dropped. It does not replace `arr_append`, which appends a single Number element rather than a container.
- `data_bytes_slice`: takes LENGTH bytes starting at START. START and LENGTH must be non-negative integers (integral floats are accepted), an end past the sequence is truncated, and a START past the length yields an empty string. There is **no negative indexing** — unlike `arr_slice`, this returns a byte-string substring; converting to IntList and slicing would shuttle the type back and forth.
- `data_bytes_pad`: pads with `0x00` on the right up to SIZE bytes and returns the input unchanged when lengths already match. An input longer than SIZE raises rather than being truncated, since "pad then truncate" would silently swallow oversized input. Use it for final-block padding (CCM partial message blocks, the XTS ciphertext-stealing pad); `10^j` padding belongs to `cmac_last_mask` and the two are not interchangeable.
- `data_bytes_increment`: increments the whole byte string as a big-endian unsigned integer, carrying through every byte and wrapping on top-byte overflow; the result keeps the length and an empty input raises. It is the 128-bit counter step of SP 800-38A §6.5, whereas `gcm_inc32` only touches the rightmost 32 bits (the SP 800-38D convention); the two are not interchangeable.
- `data_block_count`: number of blocks for a block size, ⌈byte length/SIZE⌉, with SIZE a positive integer and an empty input yielding 0. It is the loop bound for per-block processing (n = ⌈len(M)/b⌉ in SP 800-38B §6.2, m = ⌈len(P)/128⌉ in SP 800-38D §7.1); it exists as its own block so the rounding rule lives in one place instead of being rebuilt from `math_round` and integer division.
- `data_bytes_equal`: compares two byte strings byte by byte; true when both length and contents match, **false without raising when the lengths differ** (two byte strings of different length are simply not equal), while out-of-range elements or non-byte input raise. It serves the failure paths: CCM decryption has to decide whether the recomputed tag equals the tag carried with the ciphertext, and XTS has to decide whether K1 and K2 are identical, so both need a boolean rather than another XOR.
- The per-block quartet: `data_block_count` gives the loop bound, `data_bytes_slice` takes block i, `data_bytes_pad` pads the final block, and `data_bytes_concat` reassembles the result; the loop itself is `ctrl_iterate`. These are only concatenation, slicing, padding and counting — they establish no algorithmic claim.
- `seed_bytes` / `seed_hex`: expose the runtime-injected seed as bytes and lowercase hexadecimal, respectively.
- `cipher_key_from_seed`: takes the first 16 seed bytes and splits them into four unsigned 32-bit big-endian integers. It is not a key-derivation function (KDF) and must not replace a standard KDF.
- `arr_partition_to_array`: explicitly select byte slices or 32-bit words. Byte mode divides a byte sequence into the requested number of equal, non-empty slices. Word mode requires exactly four bytes per part and decodes each part as an unsigned big-endian 32-bit integer. The count expression must evaluate to a positive integer number (strings, booleans, and arrays are rejected), and the data length must divide exactly; invalid input raises an error instead of silently dropping trailing data. Byte-array/list elements must be integer-valued numbers in `[0,255]`; to keep JavaScript and Python behavior aligned, Python lists also accept integral floats such as `1.0`, but reject booleans and strings. Integer input is minimally encoded as big-endian bytes in byte mode (`0` becomes `00`) and encoded as exactly four big-endian bytes in word mode. The destination must be a variable name.
- `arr_append`: appends the value to the end of the list, mutating it in place (Python `LIST.append(VALUE)`, JavaScript `LIST.push(VALUE);`). `LIST` requires `IntList` and `VALUE` requires `Number`; untyped slots (variables, native list-access blocks) pass as wildcards while blocks returning `IntList`/`Bytes`/`SBox` are rejected, since that would append one container as an element of another. It is a statement block with no output; appending to a temporary literal (such as a freshly created empty list) has no effect, so the list must be a variable or an addressable list expression.
- `arr_slice`: slices by start index and element count. Both values must be safe integers. A negative start is relative to the end and clamped to zero; a negative length is rejected; an end past the sequence is truncated. Both generators evaluate each input once and return a new list.
- Legacy workspace migration: when the mode field is missing, targets named `B`, `Block`, `padded`, `data`, or `state` migrate to byte mode; all other targets migrate to 32-bit word mode. This is a one-time compatibility default that can be changed explicitly after migration; generators no longer infer the mode from the target name.
