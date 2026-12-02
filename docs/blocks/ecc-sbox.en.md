# ECC + S-Box Block Reference

## Document role and evidence entry points

This is the classical public-key and elliptic-curve detail page under the [block overview](INDEX.en.md). RSA number-theoretic components are documented in the [number-theory block reference](numtheory.en.md), while post-quantum public-key schemes are documented in the [post-quantum block reference](post-quantum.en.md).

| Entry | Contents |
|-------|----------|
| Normative source and structured entries | [FIPS 186-5 ECDSA](../standards/fips186-5-ecdsa/), [RFC 5903 ECDH](../standards/rfc5903-ecdh/), [RFC 7748 X25519](../standards/rfc7748-x25519/), [RFC 8032 EdDSA](../standards/rfc8032-eddsa/), [GB/T 32918 SM2](../standards/gbt32918-SM2/), [GB/T 38635 SM9](../standards/gbt38635-SM9/), [coverage matrix](../standards/COVERAGE.en.md) |
| Implementation | the corresponding blocks in the toolbox and their code generators |
| Example workspaces | [Demo guide](../guides/DEMO.en.md), and ECDH/ECDSA/EdDSA/X25519/SM2/SM9 workspaces |
| Boundary | Claims apply only to the curves, encodings, and protocol chains listed here; a passing demo does not imply general public-key security, side-channel security, or certification |


## Elliptic Curves (SEC 2)

| Block | Layer | Connection | Input→Output |
|----|----|------|----------|
| `ecc_load_curve_params` | 1 | stmt(→→) | —→— |
| `ecc_load_point` | 1 | stmt(→→) | null→— |
| `ecc_point_double` | 1 | stmt(→→) | null&null→— |
| `ecc_add` | 1 | stmt(→→) | null&null&null→— |
| `ecc_multiply` | 1 | stmt(→→) | null&null→— |

These blocks implement only short-Weierstrass arithmetic over a prime field. `ecc_load_curve_params` takes coefficients `a`, `b`, and modulus `p` for `y² ≡ x³ + ax + b (mod p)`. The caller must provide a prime `p > 3` and `0 ≤ a,b < p`. Generated code checks the ranges and the non-singularity condition `4a³ + 27b² ≠ 0 (mod p)`, but **does not verify that `p` is prime**. Finite-point coordinates `x` and `y` must be own properties (JavaScript) or keys in a built-in `dict` (Python), lie in `[0,p)`, and satisfy the curve equation; Python `dict` subclasses are not accepted. The point at infinity is represented by the boolean marker `infinity: true`. These blocks do not take or validate a base point `G`, order `n`, point order, or subgroup membership. They are not a complete SEC 2 parameter validator or a production-grade ECC implementation.

## Digital Signatures (EdDSA / ECDSA / SM2 / SM9)

| Block | Layer | Connection | Input→Output | Notes |
|----|----|------|----------|------|
| `eddsa_sign` | 1 | value(→) | Bytes&Bytes→Bytes | Ed25519 sign (RFC 8032): sk 32B + msg → 64B signature; official vectors TEST 1/2/3 |
| `eddsa_verify` | 1 | value(→) | Bytes&Bytes&Bytes→Boolean | Ed25519 verify: pk 32B + msg + sig → true/false |
| `ecdsa_k_rfc6979` | 1 | value(→) | Bytes&Bytes→Bytes | RFC 6979 §3.2 deterministic k (P-256 + SHA-256): priv(32B) + msgHash(32B) → k(32B); returns k only, not r/s |
| `ecdsa_sign` | 1 | value(→) | Bytes&Bytes→Bytes | ECDSA P-256 deterministic sign (RFC 6979): sk 32B + msg → r‖s 64B |
| `ecdsa_verify` | 1 | value(→) | Bytes&Bytes&Bytes→Boolean | ECDSA verify: msg + pk 65B + r‖s → true/false |
| `sm2_sign` | 1 | value(→) | String&String&Bytes&String→Bytes | SM2 sign (GB/T 32918.2): da + id + msg + k → r‖s 64B; empty k = random |
| `sm2_verify` | 1 | value(→) | String&String&String&Bytes&String&String→Boolean | SM2 verify: pax/pay + id + msg + r + s → true/false |
| `sm9_master_key` | 1 | value(→) | Bytes→Bytes | SM9 signature master public key (GB/T 38635.2): ks → Ppub 128B (G2) |
| `sm9_user_key` | 1 | value(→) | Bytes&Bytes→Bytes | SM9 user signing key: ks + id, with hid as a dropdown → ds 64B (G1) |
| `sm9_sign` | 1 | value(→) | Bytes&Bytes&Bytes&Bytes→Bytes | SM9 sign: msg + ds + Ppub + r → h‖S 97B |
| `sm9_verify` | 1 | value(→) | Bytes&Bytes&Bytes&Bytes&Bytes→Boolean | SM9 verify: msg + id + h + S + Ppub, with hid as a dropdown → true/false |

## Montgomery Curves (RFC 7748)

## Protocol Wrappers (ECDH / SM2 encryption)

| Block | Layer | Connection | Input→Output | Notes |
|-------|------|-----------|--------------|-------|
| `ecdh_shared_secret` | 1 | value(→) | String&String&String→String | P-256 ECDH shared secret (RFC 5903 §8.1, both directions, with an independent recomputation): d + Qx + Qy → shared point x-coordinate 32B hex; d auto-mod-n |
| `sm2_kdf` | 1 | value(→) | Bytes&Number→Bytes | SM2-KDF (GB/T 32918.4 §5.4.3, SM3): SM3(Z‖counter) concatenated and truncated to klen bits; all-zero output raises |
| `sm2_encrypt` | 1 | value(→) | Bytes&String&String&String→String | SM2 encryption (GB/T 32918.4): msg + pubkey x/y + k → C1‖C3‖C2 hex (C1=04‖x‖y 65B, C3=SM3(x2‖M‖y2) 32B); official vector Annex A example 2 |
| `sm2_decrypt` | 1 | value(→) | String&String→Bytes | SM2 decryption: C1‖C3‖C2 + d → plaintext; throws on C3 mismatch |
| `sm2_key_exchange` | 1 | value(→) | String×8&Number→String | GB/T 32918.3-2016 §6.1 responder B steps B1–B7 plus KDF; excludes B8/B9 key confirmation and the initiator flow |

The inputs are `dB, rB, Pax, Pay, RA, RB, ZA, ZB` as hexadecimal strings, followed by output bit length `wlen`. The implementation is limited to responder B; examples and targeted tests do not establish the initiator flow, key confirmation, or full protocol validation.

| Block | Layer | Connection | Input→Output | Notes |
|----|----|------|----------|------|
| `x25519` | 1 | value(→) | IntList&IntList→Bytes | X25519(k, u) → 32-byte result; each input contains 32 byte values in 0..255; k is clamped and u bit 255 is cleared; RFC 7748 §5.2 vectors |

Low-order X25519 `u` inputs can produce an all-zero output. RFC 7748 §6.1 allows a protocol to check for an all-zero shared secret without leaking additional information and abort; this block implements only scalar multiplication, not a protocol check or key derivation. The current JavaScript/Python Montgomery ladder uses branches dependent on private scalar bits and high-level integer arithmetic, so it has no constant-time guarantee. It is for teaching and regression testing, not for protecting production private keys.

## S-Box (generic)

| Block | Layer | Connection | Input→Output |
|----|----|------|----------|
| `sbox` | 1 | value(→) | —→SBox |
| `sbox_sub` | 1 | stmt(→→) | null&SBox&null→— |
| `sbox_variables_get` | 1 | value(→) | —→SBox |
| `sbox_variables_set` | 1 | stmt(→→) | SBox→— |

`bit_byte_substitute` accepts a byte index from `0..255`. `sbox_sub` splits an unsigned integer in `0..2^32−1` in big-endian order and uses the first 256 entries of the flattened table. Entries must be integer byte values (`0..255`); both substitution blocks validate the required input and table values at runtime. Tests generate and execute JavaScript/Python from real Blockly workspaces and compare all entries in the AES, SM4, ZUC S0, and ZUC S1 presets with their normative source tables. They also verify both-language `sbox_sub` results for every byte index in the AES and SM4 tables, alongside AES one-/two-dimensional output and invalid-input/table boundaries. These tests verify table mappings and block contracts, not complete algorithms or formal certification.

## Control Flow

| Block | Layer | Connection | Input→Output |
|----|----|------|----------|
| `ctrl_iterate` | 1 | stmt(→→) | Number→— |
| `ctrl_range` | 1 | stmt(→→) | Number&Number→— |
| `ctrl_abort` | 1 | stmt(→→) | Text(field)→— |

`ctrl_abort` is the failure-path exit: it raises and stops the enclosing procedure — JavaScript emits `throw new Error(text)`, Python emits `raise ValueError(text)`, and later statements never run. It exists because the full semantics of some endpoints include rejecting on a failed check (the tag comparison in CCM decryption §6.2, the key and argument checks in XTS), while `crypto_return` can only return a value early and cannot express rejection.

`ctrl_range` maps literally to Python `range(FROM, TO)`: `TO` is an **exclusive** bound, so the body never runs when `FROM >= TO`. `FROM` and `TO` are value inputs (not number fields), so variables and expressions such as `range(n, m)` or `range(0, len(x))` are accepted. Its split from `controls_for` is the interval semantics: `controls_for` is inclusive and counts down when the start exceeds the end; only this block corresponds literally to `range(a, b)`. An empty body is filled with `pass` on the Python side and a comment on the JavaScript side.

The interval is fixed before the loop starts: Python's `range(...)` evaluates its bounds once anyway, while the JavaScript side binds a non-constant end to a temporary variable first (`__ctrl_range_to__`, or `__ctrl_iterate_times__` for `ctrl_iterate`) and compares against that. Without it, bodies that change the bound — `for i in range(0, len(x)): x.append(0)` — would keep running longer in JS and disagree with Python on the iteration count.

## Function Wrapping

| Block | Layer | Connection | Input→Output |
|----|----|------|----------|
| `crypto_return` | 1 | stmt(→→) | null→— |
| `primitive_def` | 1 | stmt(→→) | Number&Bytes→Bytes |
| `procedures_defreturn` | 1 | stmt(→→) | —→— |
| `crypto_encrypt_func` | 2 | stmt(→→) | —→— |
| `crypto_decrypt_func` | 2 | stmt(→→) | —→— |
| `crypto_hash_func` | 2 | stmt(→→) | —→— |

`crypto_encrypt_func`, `crypto_decrypt_func`, and `crypto_hash_func` are editable composition starters, not complete algorithms for production use or standards-conformance claims. The encryption/decryption templates prefill the SP 800-38A §6.1 ECB atom composition (`aes_encrypt_block` / `aes_decrypt_block` plus a per-block loop and empty/unaligned-input guards), with the plaintext (or ciphertext) and a 16-byte key as parameters; padding is the caller's job and unaligned input aborts. The default hash template prefills only SHA-256 padding, not the full compression/iteration process. Users must complete the parameters and algorithm flow, then validate the result.

`primitive_def` emits the fixed entry `def primitive(n_bytes, seed=b"") -> bytes` used by the backend randomness assessment. Empty `n_bytes` and `seed` default to 32 bytes and the empty byte string; the `return bytes` input must be connected to a byte-typed expression, or the body must return through `crypto_return`. The block declares only the assessment entry contract; it does not prove that the tested algorithm is correct, random, or standards-compliant.

Function parameter names pass through Blockly's NameDB before they reach generated code: parameters that collide with Python/JavaScript reserved words or Python builtins are renamed (`in` → `in2`, `class` → `class2`, `bytes` → `bytes2`), and names with illegal characters are made legal (`my param` → `my_param`). The signature and the body references use the same name, so the generated code always compiles and runs; the variable name shown in the workspace is unchanged. Copying the raw name into the signature instead would produce syntax errors such as `def f(in: bytes):` while the body already referred to `in2` — exactly what this rule prevents.
