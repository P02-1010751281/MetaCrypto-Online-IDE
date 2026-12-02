# Symmetric Crypto Block Reference (AES + SM4 + Modes + Padding)

## Document role and evidence entry points

This is the category detail page under the [block overview](INDEX.en.md). It records block inputs/outputs, composition, and current engineering boundaries; page length is not a capability weight.

| Entry | Contents |
|-------|----------|
| Normative source and structured entries | [FIPS 197 AES](../standards/fips197-AES/), [GB/T 32907 SM4](../standards/gbt32907-SM4/), [SP 800-38A](../standards/sp800-38a-modes/), [coverage matrix](../standards/COVERAGE.en.md) |
| Implementation | the corresponding blocks in the toolbox and their code generators |
| Example workspaces | [Demo guide](../guides/DEMO.en.md), and AES/SM4/CCM/GCM/XTS/ASCON workspaces under `demos/procedures/` |
| Boundary | Atomic rounds, modes, and selected vectors do not imply every parameter set, rejection path, or production security property; use the coverage matrix for per-algorithm gaps |


## AES (FIPS 197)

| Block | Layer | Connection | Input→Output | Description |
|----|----|------|----------|------|
| `aes_sub_bytes` | 1 | value(→) | IntList→IntList | S-box substitution, 16 bytes |
| `aes_shift_rows` | 1 | value(→) | IntList→IntList | row cyclic left shift |
| `aes_mix_columns` | 1 | value(→) | IntList→IntList | GF(2⁸) mix columns |
| `aes_add_round_key` | 1 | value(→) | IntList&IntList→IntList | ⊕ round key |
| `aes_key_expand` | 1 | value(→) | Bytes→Bytes | Key expansion, §5.2 Algorithm 2: 16-byte key → 176-byte w[0..43]; all 44 words checked against FIPS 197 Appendix A.1 |
| `aes_encrypt_block` | 1 | value(→) | Bytes&Bytes→Bytes | Single-block encryption, §5.1 Algorithm 1: 16-byte state + 16-byte key → 16-byte ciphertext; checked against the Appendix B example |
| `aes_decrypt_block` | 1 | value(→) | Bytes&Bytes→Bytes | Single-block decryption, §5.3 Algorithm 3: 16-byte ciphertext + 16-byte key → 16-byte plaintext; inverse of `aes_encrypt_block` |

`aes_key_expand`, `aes_encrypt_block` and `aes_decrypt_block` are **whole-block primitives**: each corresponds to one numbered algorithm in FIPS 197 and contains no step that could be expressed as a composition of other blocks. They are separate from the atomic round blocks above — the round blocks serve round-by-round teaching, while the whole-block primitives compose the modes, CMAC and XTS, so `mode_*` no longer needs to embed a full AES implementation. All three accept 16-byte byte strings only and raise on a wrong length or out-of-range element.

## SM4 (GB/T 32907-2016)


| Block | Layer | Connection | Input→Output | Description |
|----|----|------|----------|------|
| `sm4_round_func` | 1 | value(→) | IntList&IntList&IntList&IntList&Number→IntList | round function F(X0,X1,X2,X3,rk) |
| `sm4_sbox` | 1 | value(→) | Number→Number | GB/T 32907-2016 byte S-box lookup; input is an integer from 0 to 255 |
| `sm4_linear_transform` | 1 | value(→) | IntList→IntList | L(B) linear transform |
| `sm4_key_expand` | 1 | value(→) | Bytes→Bytes | Key expansion: 16-byte key → 32 round keys rk[0..31], 128 bytes total (GB/T 32907-2016 §5.3); checked with the first and last words of the Appendix A.1 schedule (`f12186f9`…`9124a012`) and by replaying 32 manual rounds |
| `sm4_encrypt_block` | 1 | value(→) | Bytes&Bytes→Bytes | Single-block encryption: 16-byte state + 16-byte key → 16-byte ciphertext; checked against the Appendix A.1 example (`681edf34d206965e86b3e94f536e4246`), a fixed all-zero-input regression (also cross-checked with OpenSSL/gmssl guide) and step 2 of the A.1 iteration chain |

## Block Modes (NIST SP 800-38A)

| Block | Layer | Connection | Input→Output | Description |
|----|----|------|----------|------|
| `mode_ecb_encrypt` | 2 | value(→) | Bytes&Bytes→Bytes | AES-ECB encrypt (teaching only) |
| `mode_ecb_decrypt` | 2 | value(→) | Bytes&Bytes→Bytes | AES-ECB decrypt; ciphertext must contain complete 16-byte blocks; no unpadding |
| `mode_cbc_encrypt` | 2 | value(→) | Bytes&Bytes&Bytes→Bytes | AES-CBC encrypt (needs IV) |
| `mode_ctr_encrypt` | 2 | value(→) | Bytes&Bytes&Bytes→Bytes | AES-CTR encrypt (needs nonce) |

> The four `mode_*` blocks above have been demoted to procedures: the IDs stay registered and old workspaces still open, but the toolbox no longer lists them and they no longer count as active blocks. The replacement chains and equivalent demos are [`procedures/Mode-ECB.json`](../../demos/procedures/Mode-ECB.json), [`Mode-CBC.json`](../../demos/procedures/Mode-CBC.json) and [`Mode-CTR.json`](../../demos/procedures/Mode-CTR.json), built block by block from `data_block_count` / `data_bytes_slice` / `data_bytes_increment` / `data_bytes_concat`; see the [block overview](./INDEX.en.md#block-layers-and-composition-sinking).

## Padding

| Block | Layer | Connection | Input→Output | Standard |
|----|----|------|----------|------|
| `pad_pkcs7` | 1 | value(→) | Bytes&Number→Bytes | RFC 2315 §10.3; block size 1–255 bytes |
| `pad_zero` | 1 | value(→) | Bytes&Number→Bytes | Project extension; zero-pads to the next block multiple, unchanged when already aligned |

PKCS#7 requires an integer block size from 1 through 255; an already aligned input receives a full padding block. ECB decryption accepts only complete ciphertext blocks and preserves any padding bytes rather than removing them. Zero padding appends 0x00 bytes up to the next blockSize multiple and returns an already aligned input unchanged (the same convention as CCM §A.2 Pad). The original length cannot be recovered reliably from trailing zero bytes, so callers must retain it separately.

## Block MAC (NIST SP 800-38B)

| Block | Layer | Connection | Input→Output | Description |
|----|----|------|----------|------|
| `cmac_mac` | 1 | value(→) | Bytes&Bytes→Bytes | CMAC(key, msg) → 16-byte tag; CIPHER dropdown AES-128 (official vectors) / SM4 (GB/T 15852 counterpart) |
| `cmac_last_mask` | 1 | value(→) | Bytes&Bytes&Bytes→Bytes | CMAC last-block mask (§6.2 steps 2–4): full block ⊕ K1; empty/incomplete block padded with 10^j then ⊕ K2 |

> `cmac_mac` is now sunk to a procedure: its ID stays registered and old workspaces still open, but it is no longer listed in the toolbox or counted as an active block. The replacement chain is `data_block_count` → `logic_compare` / `controls_if` (n=1 for the empty message) → `cmac_subkeys` → `data_bytes_slice` → `cmac_last_mask` → `ctrl_iterate` → `data_bytes_xor` → `aes_encrypt_block`; the equivalent demo [`procedures/CMAC-AES.json`](../../demos/procedures/CMAC-AES.json) builds the same RFC 4493 §4 tags from primitives. Overview: [block overview](./INDEX.en.md#block-layers-and-composition-sinking).

## Authenticated Encryption CCM (NIST SP 800-38C)

| Block | Layer | Connection | Input→Output | Description |
|-------|-------|------------|--------------|-------------|
| `ccm_b0` | 1 | value(→) | IntList&Number&Number&Number→IntList | CCM B0 block (SP 800-38C §A.2): flags ‖ nonce ‖ message length; tagLen is a **value input** (the §5.1 t, an even 4–16) feeding the flags |
| `ccm_counter_block` | 1 | value(→) | IntList&Number→IntList | CCM counter block A_i (§A.3): flags(=L−1) ‖ nonce ‖ i (L-byte big-endian); carries no tagLen (§A.3 flags hold only L−1) |
| `ccm_cbc_mac` | 1 | value(→) | Bytes&IntList&IntList&Bytes&Number→Bytes | CCM CBC-MAC (§A.2): whole-string CBC-MAC over B0‖length-coded AAD‖plaintext (per-segment zero padding), 16-byte output; tagLen is a value input (even 4–16) |
| `ccm_ctr` | 1 | value(→) | Bytes&IntList&Bytes→Bytes | CCM counter mode (§A.3): ciphertext only, no tag; carries no tagLen |
| `cmac_double` | 1 | value(→) | IntList→IntList | CMAC subkey doubling (SP 800-38B §6.1): one-bit left shift, XOR 0x87 when the top bit is set |
| `cmac_subkeys` | 1 | value(→) | Bytes→Bytes | CMAC subkeys K1‖K2 (§6.1, AES-128): 32-byte output |
| `xts_tweak_mul` | 1 | value(→) | IntList→IntList | XTS tweak ×α (SP 800-38E / IEEE 1619): little-endian one-bit shift, XOR 0x87 into byte 0 on byte-15 carry |
| `ccm_aad_len_prefix` | 1 | value(→) | Number→IntList | CCM AAD length encoding (SP 800-38C §A.2.2): two big-endian bytes below 0xFF00, otherwise 0xFFFE ‖ four bytes |
| `ccm_encrypt` | — | value(→) | Bytes&IntList&IntList&Bytes→Bytes | Sunk to a procedure (see the note below); key, inputs and nonce are unchanged, while tagLen is a procedure argument. |
| `ccm_decrypt` | 1 | value(→) | Bytes&IntList&IntList&Bytes→Bytes | CCM decryption takes ciphertext concatenated with the tag and returns the payload after §6.2 verification; it decrypts with CTR, recomputes the tag over the recovered plaintext and throws instead of returning unauthenticated data when the tag differs. Appendix C Examples 1–2 and tampered-tag rejection pass in both languages. |

> `ccm_decrypt` is now sunk to a procedure: its ID stays registered and old workspaces still open, but it is no longer listed in the toolbox or counted as an active block. The replacement chain is `data_byte_length` → `data_bytes_slice` (split C from the carried tag) → `ccm_ctr` → `ccm_cbc_mac` → `ccm_counter_block` → `aes_encrypt_block` → `data_int_list_to_bytes` → `data_bytes_xor` → `data_bytes_equal` (with `logic_negate` / `controls_if`) → `ctrl_abort`; the equivalent demo [`procedures/CCM-Encrypt.json`](../../demos/procedures/CCM-Encrypt.json) recovers `20212223` on the valid path and prints `TAG-REJECTED` for the tampered tag. Overview: [block overview](./INDEX.en.md#block-layers-and-composition-sinking).

> `ccm_encrypt` is sunk to a procedure as well: its ID stays registered and old workspaces still open, but it is no longer listed in the toolbox or counted as an active block. The `TAGLEN` of the CCM primitives changed from a dropdown field to a **value input** (`ccm_b0` / `ccm_cbc_mac`; the dead `TAGLEN` on `ccm_counter_block` / `ccm_ctr` is removed), so one procedure graph covers t=4/6/8 — encryption `CCM_Encrypt(key, nonce, aad, msg, tagLen)` is symmetric with decryption. The equivalent demo [`procedures/CCM-Encrypt.json`](../../demos/procedures/CCM-Encrypt.json) runs Appendix C Examples 1/2/3 on one graph; a `t` stored in an old workspace field is moved to a `data_value` block by `src/utils/migration/`, keeping the ciphertext identical (`migration.test.ts` and `deprecated-blocks.test.ts` check both directions).

## Disk Encryption XTS (NIST SP 800-38E)

| Block | Layer | Connection | Input→Output | Description |
|-------|-------|------------|--------------|-------------|
| `xts_encrypt` | 1 | value(→) | Bytes&IntList&Bytes→Bytes | XTS encryption: `key` holds two distinct AES-128 keys (32 bytes) and `tweak` is 16 bytes. Data units run from 16 bytes to 16 MiB and the final partial block uses ciphertext stealing. The expected values are a project fixed regression (not an official vector): IEEE 1619-2007 is a paid document not distributed with the repository, while the 64-byte full-block and the 16/17/31/47-byte data-unit outputs are independently recomputed with the XTS mode of `cryptography`, plus a generated-code differential over 18 data-unit lengths from 16 to 1024 bytes. |

> `xts_encrypt` is now sunk to a procedure: its ID stays registered and old workspaces still open, but it is no longer listed in the toolbox or counted as an active block. The replacement chain is `data_byte_length` / `data_block_count` (length and block count) → `data_bytes_slice` → `aes_encrypt_block` for T = E_K2(tweak) → `ctrl_iterate` over `data_bytes_xor` / `aes_encrypt_block` / `data_bytes_concat`, with `xts_tweak_mul` advancing the tweak through the explicit `data_bytes_to_int_list` / `data_int_list_to_bytes` conversions → a `controls_if` branch for ciphertext stealing; an invalid key, tweak or data unit jumps from `data_bytes_equal` + `controls_if` straight to `ctrl_abort` (no `logic_negate`: equality is itself the rejection condition). The equivalent demo [`procedures/XTS-Encrypt.json`](../../demos/procedures/XTS-Encrypt.json) builds both the full-block and the ciphertext-stealing paths from primitives and keeps the rejection paths; see the overview.

## Lightweight Authenticated Encryption ASCON (NIST SP 800-232)

| Block | Layer | Connection | Input→Output | Description |
|-------|-------|------------|--------------|-------------|
| `ascon_encrypt` / `ascon_decrypt` | 1 | value(→) | Bytes&IntList&IntList&Bytes→Bytes | Ascon-AEAD128 encryption and decryption; decryption verifies the 128-bit tag and rejects a wrong one. The current demo is a small fixed regression and does not run the complete 1,089-case AEAD KAT. |
| `ascon_hash256` / `ascon_xof128` / `ascon_cxof128` | 1 | value(→) | Bytes[&Bytes][&Number]→Bytes | SP 800-232 Hash256, XOF128, and CXOF128; output length is in bytes and the CXOF customization string is at most 256 bytes. Empty messages and the `abc` customization string are covered by byte-aligned ACVP cases in both languages |
| `ascon_permute` | 1 | value(→) | Bytes&Number→Bytes | Ascon-p permutation: 40-byte state (5 64-bit lanes, little-endian) + 1–12 rounds → 40 bytes; SP 800-232 uses 12 rounds for initialisation and 8 rounds for associated-data and message processing. It is a permutation only, not AEAD; the fixed regression for p^12 of the all-zero state is `08b1ebcf…d8e645d04` |

## Authenticated Encryption GCM (NIST SP 800-38D)

| Block | Layer | Connection | Input→Output | Description |
|-------|-------|------------|--------------|-------------|
| `gcm_gf128_mul` | 1 | value(→) | IntList&IntList→IntList | GF(2¹²⁸) block multiplication (SP 800-38D Algorithm 1): two 16-byte blocks, right-shift convention with 0xE1 reduction; the GHASH building block |
| `gcm_ghash` | 1 | value(→) | IntList&IntList&IntList→IntList | GHASH_H(A, C) (Algorithm 2): 16-byte block chaining plus a 64-bit length block; outputs a 16-byte hash |
| `gcm_gctr` | 1 | value(→) | Bytes&IntList&Bytes→Bytes | GCTR_K(ICB, X) (Algorithm 3): AES-128 counter mode, same function for both directions; the caller derives ICB |
| `gcm_inc32` | 1 | value(→) | IntList→IntList | inc32 (§6.2): increments only the low 32 bits modulo 2³² and leaves the rest untouched |
| `gcm_j0` | 1 | value(→) | IntList&IntList→IntList | J0 derivation (§7.1 Step 1): a 96-bit IV becomes iv‖0³¹‖1; other lengths use GHASH_H({}, IV) |
| `gcm_encrypt` | 1 | value(→) | Bytes&IntList&IntList&Bytes→Bytes | GCM encryption returns ciphertext concatenated with a 128-bit tag. GHASH (GF(2^128), R=0xE1‖0^120) plus GCTR; with a 12-byte IV, J0 = iv‖0^31‖1, otherwise J0 is derived with GHASH. Verified vectors are GCM-spec Test Case 2/13 (the numbering comes from the GCM specification, not SP 800-38D) and 15 NIST ACVP AES-GCM cases with tagLen=128; TC2/TC13 were also recomputed with an independent implementation. SP 800-38D itself has no test-vector appendix, TC3 is not covered, and this is not the full test suite. |

> `gcm_encrypt` is now sunk to a procedure: its ID stays registered and old workspaces still open, but it is no longer listed in the toolbox or counted as an active block. The replacement chain is `aes_encrypt_block` → `data_bytes_to_int_list` → `gcm_j0` → `gcm_inc32` → `gcm_gctr` → `gcm_ghash` → `data_int_list_to_bytes` → `data_bytes_concat`; the equivalent demo [`procedures/GCM-Encrypt.json`](../../demos/procedures/GCM-Encrypt.json) builds the same ciphertext‖tag for TC13/TC2/TC3 from primitives. Overview: [block overview](./INDEX.en.md#block-layers-and-composition-sinking).
