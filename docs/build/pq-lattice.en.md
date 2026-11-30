# Post-quantum cryptography (lattice-based and shared components)

The ML-KEM encapsulation chain is assembled entirely from primitives; ML-DSA signing is an interface block with separate primitive examples; Falcon sampling shows a single Algorithm 15 block whose results can be checked against the 16 vectors of Table 3.2; Falcon-1024 verification demonstrates Algorithm 16 accepting a reference-implementation signature and rejecting a tampered one.

## Workspaces on this page

| Workspace | File |
|---|---|
| `ML-KEM-Atomic` | `demos/ML-KEM-Atomic.json` |
| `ML-KEM-Encaps` | `demos/procedures/ML-KEM-Encaps.json` |
| `ML-DSA-NTT` | `demos/procedures/ML-DSA-NTT.json` |
| `ML-DSA-Primitives` | `demos/procedures/ML-DSA-Primitives.json` |
| `ML-DSA-Sign` | `demos/procedures/ML-DSA-Sign.json` |
| `Falcon-SamplerZ` | `demos/procedures/Falcon-SamplerZ.json` |
| `Falcon-1024-Verify` | `demos/procedures/Falcon-1024-Verify.json` |
| `Falcon-FullChain` | `demos/procedures/Falcon-FullChain.json` |

### ML-KEM-Atomic

- Evidence class: algebraic or structural properties
- Basis: CBD 采样与 NTT 冲激响应性质；pq_mat_vec_mul 为非标准标量教学辅助（source text in Chinese）
- Check: `print(','.join(str(x) for x in sample_poly_cbd_eta2(list(range(128)), q=3329)[:4]))`
- Expected result: `0,0,1,0 NTT_IMPULSE_OK 2566,870,1565,1884 5,11`

#### Assembly steps

**Top-level blocks (workspace order)**

1. `data_value`: NUM=[0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x0…
2. `pq_sample_poly_cbd` (q=3329 and η∈{2,3} map to FIPS 203 Alg 8; q=8380417 is not a standard M…): ETA=2，MODULUS=3329
    - `SEED` ←
      - constant `[0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x07,0x08,0x09,0x0a,0x0…`
3. `pq_ntt` (Fixed 256 coefficients: q=3329 is ML-KEM, q=8380417 is ML-DSA, q=12289 …): MODULUS=3329，DEGREE=256
    - `INPUT` ←
      - constant `[1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,…`
4. `pq_sample_ntt` (q=3329 maps to FIPS 203 Alg 7; q=8380417 maps to FIPS 204 Alg 30. The i…): MODULUS=3329
    - `SEED` ←
      - constant `[0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x07,0x08,0x09,0x0a,0x0…`
5. `variables_set`: variable=scalarMatVecResult
    - `VALUE` ←
      - `pq_mat_vec_mul` (scalar modular matrix-vector teaching helper; not polynomial-ring matri…): MODULUS=3329
        - `MATRIX` ←
          - constant `[0x01,0x02,0x03,0x04]`
        - `VEC` ←
          - constant `[0x01,0x02]`

### ML-KEM-Encaps

- Evidence class: project fixed regression (not an official vector)
- Parameter scope: ML-KEM-512（encapsulation；输出 c‖K）（source text in Chinese）
- Basis: 本工作区登记的输入/期望值是项目固定回归，不取自 ACVP；同一实现在 tests/unit/mlkem-acvp-official-vectors.test.ts 中用 NIST ACVP ML-KEM-encapDecap-FIPS203 internalProjection testGroup tgId=1（M…（source text in Chinese）
- Check: `print(bytes(ML_KEM_Encaps(bytes.fromhex('3b7899078bb3ca44bb31d6a8f8532706ac7bb4c122ef129d…`
- Expected result: `b757c7d5a7ccb660b81cfd9684941d52c162c2b6a2370bae19fdd391d3879c224cfe70c44aaa3adc9141a4d7a…`

#### Assembly steps

**Body of `ML_KEM_Encaps(ek: bytes, m: bytes)` (in order)**

1. `variables_set`: variable=H
    - `VALUE` ←
      - `sponge_squeeze` (sponge squeeze): RATE=1088
        - `STATE` ←
          - `sponge_absorb` (Sponge absorb; input length must be a whole multiple of the selected ra…): RATE=1088
            - `STATE` ←
              - `keccak_state_init` (Creates a state of 25 zero lanes for Keccak-f)
            - `BLOCK` ←
              - `sponge_pad` (pad10*1 padding; byte values must be `0..255`, text is strict UTF-8): RATE=1088，SUFFIX=0x06
                - … (deeper inputs live in the workspace)
        - `OUTLEN` ←
          - constant `32`
2. `variables_set`: variable=G
    - `VALUE` ←
      - `sponge_squeeze` (sponge squeeze): RATE=576
        - `STATE` ←
          - `sponge_absorb` (Sponge absorb; input length must be a whole multiple of the selected ra…): RATE=576
            - `STATE` ←
              - `keccak_state_init` (Creates a state of 25 zero lanes for Keccak-f)
            - `BLOCK` ←
              - `sponge_pad` (pad10*1 padding; byte values must be `0..255`, text is strict UTF-8): RATE=576，SUFFIX=0x06
                - … (deeper inputs live in the workspace)
        - `OUTLEN` ←
          - constant `64`
3. `variables_set`: variable=Kp
    - `VALUE` ←
      - `pq_bytes_slice` (slice `[start, end)`)
        - `INPUT` ←
          - `sponge_squeeze` (sponge squeeze): RATE=576
            - `STATE` ←
              - `sponge_absorb` (Sponge absorb; input length must be a whole multiple of the selected ra…): RATE=576
                - … (deeper inputs live in the workspace)
            - `OUTLEN` ←
              - constant `64`
        - `START` ←
          - constant `0`
        - `END` ←
          - constant `32`
4. `variables_set`: variable=r
    - `VALUE` ←
      - `pq_bytes_slice` (slice `[start, end)`)
        - `INPUT` ←
          - `sponge_squeeze` (sponge squeeze): RATE=576
            - `STATE` ←
              - `sponge_absorb` (Sponge absorb; input length must be a whole multiple of the selected ra…): RATE=576
                - … (deeper inputs live in the workspace)
            - `OUTLEN` ←
              - constant `64`
        - `START` ←
          - constant `32`
        - `END` ←
          - constant `64`
5. `variables_set`: variable=rho
    - `VALUE` ←
      - `pq_bytes_slice` (slice `[start, end)`)
        - `INPUT` ←
          - variable `ek`
        - `START` ←
          - constant `768`
        - `END` ←
          - constant `800`
6. `variables_set`: variable=t0
    - `VALUE` ←
      - `pq_byte_decode` (Alg 6): BITS=12
        - `INPUT` ←
          - `pq_bytes_slice` (slice `[start, end)`)
            - `INPUT` ←
              - variable `ek`
            - `START` ←
              - constant `0`
            - `END` ←
              - constant `384`
7. `variables_set`: variable=t1
    - `VALUE` ←
      - `pq_byte_decode` (Alg 6): BITS=12
        - `INPUT` ←
          - `pq_bytes_slice` (slice `[start, end)`)
            - `INPUT` ←
              - variable `ek`
            - `START` ←
              - constant `384`
            - `END` ←
              - constant `768`
8. `variables_set`: variable=A00
    - `VALUE` ←
      - `pq_sample_ntt` (q=3329 maps to FIPS 203 Alg 7; q=8380417 maps to FIPS 204 Alg 30. The i…): MODULUS=3329
        - `SEED` ←
          - `pq_seed_with_nonce` (append a one-byte nonce to the seed)
            - `SEED` ←
              - `pq_seed_with_nonce` (append a one-byte nonce to the seed)
                - … (deeper inputs live in the workspace)
            - `NONCE` ←
              - constant `0`
9. `variables_set`: variable=A01
    - `VALUE` ←
      - `pq_sample_ntt` (q=3329 maps to FIPS 203 Alg 7; q=8380417 maps to FIPS 204 Alg 30. The i…): MODULUS=3329
        - `SEED` ←
          - `pq_seed_with_nonce` (append a one-byte nonce to the seed)
            - `SEED` ←
              - `pq_seed_with_nonce` (append a one-byte nonce to the seed)
                - … (deeper inputs live in the workspace)
            - `NONCE` ←
              - constant `0`
10. `variables_set`: variable=A10
    - `VALUE` ←
      - `pq_sample_ntt` (q=3329 maps to FIPS 203 Alg 7; q=8380417 maps to FIPS 204 Alg 30. The i…): MODULUS=3329
        - `SEED` ←
          - `pq_seed_with_nonce` (append a one-byte nonce to the seed)
            - `SEED` ←
              - `pq_seed_with_nonce` (append a one-byte nonce to the seed)
                - … (deeper inputs live in the workspace)
            - `NONCE` ←
              - constant `1`
11. `variables_set`: variable=A11
    - `VALUE` ←
      - `pq_sample_ntt` (q=3329 maps to FIPS 203 Alg 7; q=8380417 maps to FIPS 204 Alg 30. The i…): MODULUS=3329
        - `SEED` ←
          - `pq_seed_with_nonce` (append a one-byte nonce to the seed)
            - `SEED` ←
              - `pq_seed_with_nonce` (append a one-byte nonce to the seed)
                - … (deeper inputs live in the workspace)
            - `NONCE` ←
              - constant `1`
12. `variables_set`: variable=s0
    - `VALUE` ←
      - `pq_sample_poly_cbd` (q=3329 and η∈{2,3} map to FIPS 203 Alg 8; q=8380417 is not a standard M…): ETA=3，MODULUS=3329
        - `SEED` ←
          - `pq_prf` (`SHAKE(seed‖nonce-byte)`; byte-aligned seed only, nonce is `0..255`. On…): ALGO=SHAKE256
            - `SEED` ←
              - `pq_bytes_slice` (slice `[start, end)`)
                - … (deeper inputs live in the workspace)
            - `NONCE` ←
              - constant `0`
            - `OUTLEN` ←
              - constant `192`
13. `variables_set`: variable=s1
    - `VALUE` ←
      - `pq_sample_poly_cbd` (q=3329 and η∈{2,3} map to FIPS 203 Alg 8; q=8380417 is not a standard M…): ETA=3，MODULUS=3329
        - `SEED` ←
          - `pq_prf` (`SHAKE(seed‖nonce-byte)`; byte-aligned seed only, nonce is `0..255`. On…): ALGO=SHAKE256
            - `SEED` ←
              - `pq_bytes_slice` (slice `[start, end)`)
                - … (deeper inputs live in the workspace)
            - `NONCE` ←
              - constant `1`
            - `OUTLEN` ←
              - constant `192`
14. `variables_set`: variable=e1_0
    - `VALUE` ←
      - `pq_sample_poly_cbd` (q=3329 and η∈{2,3} map to FIPS 203 Alg 8; q=8380417 is not a standard M…): ETA=2，MODULUS=3329
        - `SEED` ←
          - `pq_prf` (`SHAKE(seed‖nonce-byte)`; byte-aligned seed only, nonce is `0..255`. On…): ALGO=SHAKE256
            - `SEED` ←
              - `pq_bytes_slice` (slice `[start, end)`)
                - … (deeper inputs live in the workspace)
            - `NONCE` ←
              - constant `2`
            - `OUTLEN` ←
              - constant `128`
15. `variables_set`: variable=e1_1
    - `VALUE` ←
      - `pq_sample_poly_cbd` (q=3329 and η∈{2,3} map to FIPS 203 Alg 8; q=8380417 is not a standard M…): ETA=2，MODULUS=3329
        - `SEED` ←
          - `pq_prf` (`SHAKE(seed‖nonce-byte)`; byte-aligned seed only, nonce is `0..255`. On…): ALGO=SHAKE256
            - `SEED` ←
              - `pq_bytes_slice` (slice `[start, end)`)
                - … (deeper inputs live in the workspace)
            - `NONCE` ←
              - constant `3`
            - `OUTLEN` ←
              - constant `128`
16. `variables_set`: variable=e2
    - `VALUE` ←
      - `pq_sample_poly_cbd` (q=3329 and η∈{2,3} map to FIPS 203 Alg 8; q=8380417 is not a standard M…): ETA=2，MODULUS=3329
        - `SEED` ←
          - `pq_prf` (`SHAKE(seed‖nonce-byte)`; byte-aligned seed only, nonce is `0..255`. On…): ALGO=SHAKE256
            - `SEED` ←
              - `pq_bytes_slice` (slice `[start, end)`)
                - … (deeper inputs live in the workspace)
            - `NONCE` ←
              - constant `4`
            - `OUTLEN` ←
              - constant `128`
17. `variables_set`: variable=sh0
    - `VALUE` ←
      - `pq_ntt` (Fixed 256 coefficients: q=3329 is ML-KEM, q=8380417 is ML-DSA, q=12289 …): MODULUS=3329，DEGREE=256
        - `INPUT` ←
          - `pq_sample_poly_cbd` (q=3329 and η∈{2,3} map to FIPS 203 Alg 8; q=8380417 is not a standard M…): ETA=3，MODULUS=3329
            - `SEED` ←
              - `pq_prf` (`SHAKE(seed‖nonce-byte)`; byte-aligned seed only, nonce is `0..255`. On…): ALGO=SHAKE256
                - … (deeper inputs live in the workspace)
18. `variables_set`: variable=sh1
    - `VALUE` ←
      - `pq_ntt` (Fixed 256 coefficients: q=3329 is ML-KEM, q=8380417 is ML-DSA, q=12289 …): MODULUS=3329，DEGREE=256
        - `INPUT` ←
          - `pq_sample_poly_cbd` (q=3329 and η∈{2,3} map to FIPS 203 Alg 8; q=8380417 is not a standard M…): ETA=3，MODULUS=3329
            - `SEED` ←
              - `pq_prf` (`SHAKE(seed‖nonce-byte)`; byte-aligned seed only, nonce is `0..255`. On…): ALGO=SHAKE256
                - … (deeper inputs live in the workspace)
19. `variables_set`: variable=u0
    - `VALUE` ←
      - `pq_poly_add`
        - `A` ←
          - `pq_intt` (Inverse transform; `n=256` and exactly 256 input coefficients; q=12289 …): MODULUS=3329，DEGREE=256
            - `INPUT` ←
              - `pq_poly_add`
                - … (deeper inputs live in the workspace)
        - `B` ←
          - `pq_sample_poly_cbd` (q=3329 and η∈{2,3} map to FIPS 203 Alg 8; q=8380417 is not a standard M…): ETA=2，MODULUS=3329
            - `SEED` ←
              - `pq_prf` (`SHAKE(seed‖nonce-byte)`; byte-aligned seed only, nonce is `0..255`. On…): ALGO=SHAKE256
                - … (deeper inputs live in the workspace)
20. `variables_set`: variable=u1
    - `VALUE` ←
      - `pq_poly_add`
        - `A` ←
          - `pq_intt` (Inverse transform; `n=256` and exactly 256 input coefficients; q=12289 …): MODULUS=3329，DEGREE=256
            - `INPUT` ←
              - `pq_poly_add`
                - … (deeper inputs live in the workspace)
        - `B` ←
          - `pq_sample_poly_cbd` (q=3329 and η∈{2,3} map to FIPS 203 Alg 8; q=8380417 is not a standard M…): ETA=2，MODULUS=3329
            - `SEED` ←
              - `pq_prf` (`SHAKE(seed‖nonce-byte)`; byte-aligned seed only, nonce is `0..255`. On…): ALGO=SHAKE256
                - … (deeper inputs live in the workspace)
21. `variables_set`: variable=v
    - `VALUE` ←
      - `pq_poly_add`
        - `A` ←
          - `pq_poly_add`
            - `A` ←
              - `pq_intt` (Inverse transform; `n=256` and exactly 256 input coefficients; q=12289 …): MODULUS=3329，DEGREE=256
                - … (deeper inputs live in the workspace)
            - `B` ←
              - `pq_sample_poly_cbd` (q=3329 and η∈{2,3} map to FIPS 203 Alg 8; q=8380417 is not a standard M…): ETA=2，MODULUS=3329
                - … (deeper inputs live in the workspace)
        - `B` ←
          - `pq_decompress` (§4.2.1; `d=1..11` is the standard range, while `d=12` is a project exte…): BITS=1，MODULUS=3329
            - `INPUT` ←
              - `pq_byte_decode` (Alg 6): BITS=1
                - … (deeper inputs live in the workspace)
22. `variables_set`: variable=mu
    - `VALUE` ←
      - `pq_decompress` (§4.2.1; `d=1..11` is the standard range, while `d=12` is a project exte…): BITS=1，MODULUS=3329
        - `INPUT` ←
          - `pq_byte_decode` (Alg 6): BITS=1
            - `INPUT` ←
              - variable `m`
23. `variables_set`: variable=c1a
    - `VALUE` ←
      - `pq_byte_encode` (Alg 5): BITS=10
        - `INPUT` ←
          - `pq_compress` (§4.2.1; `d=1..11` is the standard range, while `d=12` is a project exte…): BITS=10，MODULUS=3329
            - `INPUT` ←
              - `pq_poly_add`
                - … (deeper inputs live in the workspace)
24. `variables_set`: variable=c1b
    - `VALUE` ←
      - `pq_byte_encode` (Alg 5): BITS=10
        - `INPUT` ←
          - `pq_compress` (§4.2.1; `d=1..11` is the standard range, while `d=12` is a project exte…): BITS=10，MODULUS=3329
            - `INPUT` ←
              - `pq_poly_add`
                - … (deeper inputs live in the workspace)
25. `variables_set`: variable=c1
    - `VALUE` ←
      - `pq_byte_concat`
        - `A` ←
          - `pq_byte_encode` (Alg 5): BITS=10
            - `INPUT` ←
              - `pq_compress` (§4.2.1; `d=1..11` is the standard range, while `d=12` is a project exte…): BITS=10，MODULUS=3329
                - … (deeper inputs live in the workspace)
        - `B` ←
          - `pq_byte_encode` (Alg 5): BITS=10
            - `INPUT` ←
              - `pq_compress` (§4.2.1; `d=1..11` is the standard range, while `d=12` is a project exte…): BITS=10，MODULUS=3329
                - … (deeper inputs live in the workspace)
26. `variables_set`: variable=c2
    - `VALUE` ←
      - `pq_byte_encode` (Alg 5): BITS=4
        - `INPUT` ←
          - `pq_compress` (§4.2.1; `d=1..11` is the standard range, while `d=12` is a project exte…): BITS=4，MODULUS=3329
            - `INPUT` ←
              - `pq_poly_add`
                - … (deeper inputs live in the workspace)
27. `variables_set`: variable=c
    - `VALUE` ←
      - `pq_byte_concat`
        - `A` ←
          - `pq_byte_concat`
            - `A` ←
              - `pq_byte_encode` (Alg 5): BITS=10
                - … (deeper inputs live in the workspace)
            - `B` ←
              - `pq_byte_encode` (Alg 5): BITS=10
                - … (deeper inputs live in the workspace)
        - `B` ←
          - `pq_byte_encode` (Alg 5): BITS=4
            - `INPUT` ←
              - `pq_compress` (§4.2.1; `d=1..11` is the standard range, while `d=12` is a project exte…): BITS=4，MODULUS=3329
                - … (deeper inputs live in the workspace)
28. `variables_set`: variable=ret
    - `VALUE` ←
      - `pq_byte_concat`
        - `A` ←
          - `pq_byte_concat`
            - `A` ←
              - `pq_byte_concat`
                - … (deeper inputs live in the workspace)
            - `B` ←
              - `pq_byte_encode` (Alg 5): BITS=4
                - … (deeper inputs live in the workspace)
        - `B` ←
          - `pq_bytes_slice` (slice `[start, end)`)
            - `INPUT` ←
              - `sponge_squeeze` (sponge squeeze): RATE=576
                - … (deeper inputs live in the workspace)
            - `START` ←
              - constant `0`
            - `END` ←
              - constant `32`

**Return value of `ML_KEM_Encaps(ek: bytes, m: bytes)`**

- variable `ret`

**Algorithm blocks used by this function**: `keccak_state_init` · `pq_byte_concat` · `pq_byte_decode` · `pq_byte_encode` · `pq_bytes_slice` · `pq_compress` · `pq_decompress` · `pq_intt` · `pq_ntt` · `pq_ntt_mul` · `pq_poly_add` · `pq_prf` · `pq_sample_ntt` · `pq_sample_poly_cbd` · `pq_seed_with_nonce` · `sponge_absorb` · `sponge_pad` · `sponge_squeeze`

### ML-DSA-NTT

- Evidence class: algebraic or structural properties
- Basis: FIPS 204 Alg 41/42/45 定义下的往返与环乘同态性质；不是官方 NTT KAT 集（source text in Chinese）
- Check: `Q = 8380417`
- Expected result: `ML-DSA-NTT-OK`

#### Assembly steps

**Return value of `NTT1(p: int_list)`**

- `pq_ntt` (Fixed 256 coefficients: q=3329 is ML-KEM, q=8380417 is ML-DSA, q=12289 …): MODULUS=8380417，DEGREE=256
  - `INPUT` ←
    - variable `p`

**Algorithm blocks used by this function**: `pq_ntt`

**Return value of `INTT1(p: int_list)`**

- `pq_intt` (Inverse transform; `n=256` and exactly 256 input coefficients; q=12289 …): MODULUS=8380417，DEGREE=256
  - `INPUT` ←
    - variable `p`

**Algorithm blocks used by this function**: `pq_intt`

**Return value of `MUL1(a: int_list, b: int_list)`**

- `pq_ntt_mul` (Both inputs require 256 coefficients; q=3329 half-NTT, q=8380417 pointw…): MODULUS=8380417
  - `A` ←
    - variable `a`
  - `B` ←
    - variable `b`

**Algorithm blocks used by this function**: `pq_ntt_mul`

### ML-DSA-Primitives

- Evidence class: algebraic or structural properties
- Basis: P2R 可逆、UseHint(MakeHint) 定理、InBall 计数（FIPS 204 定义）（source text in Chinese）
- Check: `Q = 8380417`
- Expected result: `MLDSA_PRIMS_OK`

#### Assembly steps

**Return value of `P2R_High(r: int_list)`**

- `pq_power2round` (Input: 256 coefficients in `[0,q)` (q=8380417); fixed d=13; returns the…): PART=r1
  - `INPUT` ←
    - variable `r`

**Algorithm blocks used by this function**: `pq_power2round`

**Return value of `P2R_Low(r: int_list)`**

- `pq_power2round` (Input: 256 coefficients in `[0,q)` (q=8380417); fixed d=13; returns the…): PART=r0
  - `INPUT` ←
    - variable `r`

**Algorithm blocks used by this function**: `pq_power2round`

**Return value of `Dec_High(r: int_list)`**

- `pq_decompose` (Input: 256 coefficients in `[0,q)` (q=8380417); fixed γ₂=95232; returns…): PART=r1
  - `INPUT` ←
    - variable `r`

**Algorithm blocks used by this function**: `pq_decompose`

**Return value of `Dec_Low(r: int_list)`**

- `pq_decompose` (Input: 256 coefficients in `[0,q)` (q=8380417); fixed γ₂=95232; returns…): PART=r0
  - `INPUT` ←
    - variable `r`

**Algorithm blocks used by this function**: `pq_decompose`

**Return value of `Make_Hint(z: int_list, r: int_list)`**

- `pq_make_hint` (Inputs: two 256-coefficient vectors in `[0,q)` (q=8380417); returns the…)
  - `Z` ←
    - variable `z`
  - `R` ←
    - variable `r`

**Algorithm blocks used by this function**: `pq_make_hint`

**Return value of `Use_Hint(h: int_list, r: int_list)`**

- `pq_use_hint` (Inputs: a 256-entry 0/1 hint vector and a 256-coefficient vector in `[0…)
  - `H` ←
    - variable `h`
  - `R` ←
    - variable `r`

**Algorithm blocks used by this function**: `pq_use_hint`

**Return value of `In_Ball(seed: bytes)`**

- `pq_sample_in_ball` (Input: 32-byte seed; fixed ML-DSA-44 τ=39 (FIPS 204 Alg 29))
  - `SEED` ←
    - variable `seed`

**Algorithm blocks used by this function**: `pq_sample_in_ball`

### ML-DSA-Sign

- Evidence class: standards or official cases
- Parameter scope: ML-DSA-44（确定性签名，rnd=0，空上下文）（source text in Chinese）
- Basis: NIST ACVP ML-DSA-sigGen-FIPS204 internalProjection：ML-DSA-44、hashAlg=none 且空 context 的确定性用例，tgId=1 的 tcId 5、8（共 2 例）（source text in Chinese）
- Check: `print(''.join(f'{x:02x}' for x in MLDSA_Sign()))`
- Expected result: `dd36ebcc94cd8834e17132b10458e43557357c09a5b855592ecb412bc27480f212c4105527cd9919ab9d2bcc2…`

#### Assembly steps

**Return value of `MLDSA_Sign()`**

- `mldsa_sign`
  - `SECRET_KEY` ←
    - constant `[0x9c,0xe7,0xae,0x44,0xa9,0xa0,0xac,0xc0,0x57,0x23,0xf4,0xa…`
  - `MESSAGE` ←
    - constant `[0x66,0x18,0x80,0x71,0x9b,0x09,0x18,0x35,0x46,0x63,0x3a,0xf…`

**Algorithm blocks used by this function**: `mldsa_sign`

**Return value of `MLDSA_Verify()`**

- `mldsa_verify`
  - `PUBLIC_KEY` ←
    - constant `[0x9c,0xe7,0xae,0x44,0xa9,0xa0,0xac,0xc0,0x57,0x23,0xf4,0xa…`
  - `MESSAGE` ←
    - constant `[0x66,0x18,0x80,0x71,0x9b,0x09,0x18,0x35,0x46,0x63,0x3a,0xf…`
  - `SIGNATURE` ←
    - constant `[0xdd,0x36,0xeb,0xcc,0x94,0xcd,0x88,0x34,0xe1,0x71,0x32,0xb…`

**Algorithm blocks used by this function**: `mldsa_verify`

### Falcon-SamplerZ

- Evidence class: standards or official cases
- Parameter scope: σmin = 1.277833697；16 组向量的 σ′ ∈ [1.6955, 1.7038]（Falcon-512 参数集区间）（source text in Chinese）
- Basis: Falcon 提交版规格 v1.2 §3.5 Table 3.2（FIPS 206/FN-DSA 候选规格，16 组 SamplerZ 已知答案向量）（source text in Chinese）
- Check: `want = [-92, -8, -20, -12, 8, -30, -10, -41, -61, -46, -34, -44, -23, -40, -22, -50]`
- Expected result: `FALCON_SAMPLERZ 16/16`

#### Assembly steps

**Return value of `SamplerZ01()`**

- `falcon_samplerz` (Algorithm 15 `SamplerZ`; σ′ must lie in `[1.277833697, 1.8205]`; the ra…)
  - `MU` ←
    - constant `-91.90471153063714`
  - `SIGMA` ←
    - constant `1.7037990414754918`
  - `RANDOMBYTES` ←
    - constant `[0x0f,0xc5,0x44,0x2f,0xf0,0x43,0xd6,0x6e,0x91,0xd1,0xea,0xc…`

**Algorithm blocks used by this function**: `falcon_samplerz`

**Return value of `SamplerZ02()`**

- `falcon_samplerz` (Algorithm 15 `SamplerZ`; σ′ must lie in `[1.277833697, 1.8205]`; the ra…)
  - `MU` ←
    - constant `-8.322564895434937`
  - `SIGMA` ←
    - constant `1.7037990414754918`
  - `RANDOMBYTES` ←
    - constant `[0xf4,0xda,0x0f,0x8d,0x84,0x44,0xd1,0xa7,0x72,0x65,0xc2,0xe…`

**Algorithm blocks used by this function**: `falcon_samplerz`

**Return value of `SamplerZ03()`**

- `falcon_samplerz` (Algorithm 15 `SamplerZ`; σ′ must lie in `[1.277833697, 1.8205]`; the ra…)
  - `MU` ←
    - constant `-19.096516109216804`
  - `SIGMA` ←
    - constant `1.7035823083824078`
  - `RANDOMBYTES` ←
    - constant `[0xdb,0x47,0xf6,0xd7,0xfb,0x9b,0x19,0xf2,0x5c,0x36,0xd6,0xb…`

**Algorithm blocks used by this function**: `falcon_samplerz`

**Return value of `SamplerZ04()`**

- `falcon_samplerz` (Algorithm 15 `SamplerZ`; σ′ must lie in `[1.277833697, 1.8205]`; the ra…)
  - `MU` ←
    - constant `-11.335543982423326`
  - `SIGMA` ←
    - constant `1.7035823083824078`
  - `RANDOMBYTES` ←
    - constant `[0xae,0x41,0xb4,0xf5,0x20,0x96,0x65,0xc7,0x4d,0x00,0xdc,0xc…`

**Algorithm blocks used by this function**: `falcon_samplerz`

**Return value of `SamplerZ05()`**

- `falcon_samplerz` (Algorithm 15 `SamplerZ`; σ′ must lie in `[1.277833697, 1.8205]`; the ra…)
  - `MU` ←
    - constant `7.9386734193997555`
  - `SIGMA` ←
    - constant `1.6984647769450156`
  - `RANDOMBYTES` ←
    - constant `[0x31,0x05,0x41,0x66,0xc1,0x01,0x27,0x80,0xc6,0x03,0xae,0x9…`

**Algorithm blocks used by this function**: `falcon_samplerz`

**Return value of `SamplerZ06()`**

- `falcon_samplerz` (Algorithm 15 `SamplerZ`; σ′ must lie in `[1.277833697, 1.8205]`; the ra…)
  - `MU` ←
    - constant `-28.990850086867255`
  - `SIGMA` ←
    - constant `1.6984647769450156`
  - `RANDOMBYTES` ←
    - constant `[0x73,0x7e,0x9d,0x68,0xa5,0x0a,0x06,0xdb,0xbc,0x64,0x77]`

**Algorithm blocks used by this function**: `falcon_samplerz`

**Return value of `SamplerZ07()`**

- `falcon_samplerz` (Algorithm 15 `SamplerZ`; σ′ must lie in `[1.277833697, 1.8205]`; the ra…)
  - `MU` ←
    - constant `-9.071257914091655`
  - `SIGMA` ←
    - constant `1.6980782114808988`
  - `RANDOMBYTES` ←
    - constant `[0xa9,0x8d,0xdd,0x14,0xbf,0x0b,0xf2,0x20,0x61,0xd6,0x32]`

**Algorithm blocks used by this function**: `falcon_samplerz`

**Return value of `SamplerZ08()`**

- `falcon_samplerz` (Algorithm 15 `SamplerZ`; σ′ must lie in `[1.277833697, 1.8205]`; the ra…)
  - `MU` ←
    - constant `-43.88754568839566`
  - `SIGMA` ←
    - constant `1.6980782114808988`
  - `RANDOMBYTES` ←
    - constant `[0x3c,0xbf,0x68,0x18,0xa6,0x8f,0x7a,0xb9,0x99,0x15,0x14]`

**Algorithm blocks used by this function**: `falcon_samplerz`

**Return value of `SamplerZ09()`**

- `falcon_samplerz` (Algorithm 15 `SamplerZ`; σ′ must lie in `[1.277833697, 1.8205]`; the ra…)
  - `MU` ←
    - constant `-58.17435547946095`
  - `SIGMA` ←
    - constant `1.7010983419195522`
  - `RANDOMBYTES` ←
    - constant `[0x6f,0x86,0x33,0xf5,0xbf,0xa5,0xd2,0x68,0x48,0x66,0x8e,0x3…`

**Algorithm blocks used by this function**: `falcon_samplerz`

**Return value of `SamplerZ10()`**

- `falcon_samplerz` (Algorithm 15 `SamplerZ`; σ′ must lie in `[1.277833697, 1.8205]`; the ra…)
  - `MU` ←
    - constant `-43.58664906684732`
  - `SIGMA` ←
    - constant `1.7010983419195522`
  - `RANDOMBYTES` ←
    - constant `[0x27,0x2b,0xc6,0xc2,0x5f,0x5c,0x5e,0xe5,0x3f,0x83,0xc4,0x3…`

**Algorithm blocks used by this function**: `falcon_samplerz`

**Return value of `SamplerZ11()`**

- `falcon_samplerz` (Algorithm 15 `SamplerZ`; σ′ must lie in `[1.277833697, 1.8205]`; the ra…)
  - `MU` ←
    - constant `-34.70565203313315`
  - `SIGMA` ←
    - constant `1.7009387219711465`
  - `RANDOMBYTES` ←
    - constant `[0x45,0x44,0x3c,0x59,0x57,0x4c,0x2c,0x3b,0x07,0xe2,0xe1,0xd…`

**Algorithm blocks used by this function**: `falcon_samplerz`

**Return value of `SamplerZ12()`**

- `falcon_samplerz` (Algorithm 15 `SamplerZ`; σ′ must lie in `[1.277833697, 1.8205]`; the ra…)
  - `MU` ←
    - constant `-44.36009577368896`
  - `SIGMA` ←
    - constant `1.7009387219711465`
  - `RANDOMBYTES` ←
    - constant `[0x6a,0xc1,0x16,0xed,0x60,0xc2,0x58,0xe2,0xcb,0xae,0xab,0x7…`

**Algorithm blocks used by this function**: `falcon_samplerz`

**Return value of `SamplerZ13()`**

- `falcon_samplerz` (Algorithm 15 `SamplerZ`; σ′ must lie in `[1.277833697, 1.8205]`; the ra…)
  - `MU` ←
    - constant `-21.783037079346236`
  - `SIGMA` ←
    - constant `1.6958406126012802`
  - `RANDOMBYTES` ←
    - constant `[0x68,0x16,0x3b,0xc1,0xe2,0xcb,0xf3,0xe1,0x8e,0x74,0x26]`

**Algorithm blocks used by this function**: `falcon_samplerz`

**Return value of `SamplerZ14()`**

- `falcon_samplerz` (Algorithm 15 `SamplerZ`; σ′ must lie in `[1.277833697, 1.8205]`; the ra…)
  - `MU` ←
    - constant `-39.68827784633828`
  - `SIGMA` ←
    - constant `1.6958406126012802`
  - `RANDOMBYTES` ←
    - constant `[0xd6,0xa1,0xb5,0x1d,0x76,0x22,0x2a,0x70,0x5a,0x02,0x59]`

**Algorithm blocks used by this function**: `falcon_samplerz`

**Return value of `SamplerZ15()`**

- `falcon_samplerz` (Algorithm 15 `SamplerZ`; σ′ must lie in `[1.277833697, 1.8205]`; the ra…)
  - `MU` ←
    - constant `-18.488607061056847`
  - `SIGMA` ←
    - constant `1.6955259305261838`
  - `RANDOMBYTES` ←
    - constant `[0xf0,0x52,0x3b,0xfa,0xa8,0xa3,0x94,0xbf,0x4e,0xa5,0xc1,0x0…`

**Algorithm blocks used by this function**: `falcon_samplerz`

**Return value of `SamplerZ16()`**

- `falcon_samplerz` (Algorithm 15 `SamplerZ`; σ′ must lie in `[1.277833697, 1.8205]`; the ra…)
  - `MU` ←
    - constant `-48.39610939101591`
  - `SIGMA` ←
    - constant `1.6955259305261838`
  - `RANDOMBYTES` ←
    - constant `[0x87,0xbd,0x87,0xe6,0x33,0x74,0xce,0xe6,0x21,0x27,0xfc,0x6…`

**Algorithm blocks used by this function**: `falcon_samplerz`

### Falcon-1024-Verify

- Evidence class: cross-checked with an independent implementation
- Parameter scope: Falcon-1024（n = 1024、q = 12289、⌊β²⌋ = 70265242）；签名由参考实现产出，不是官方向量集（source text in Chinese）
- Basis: algorand/falcon 参考实现（官方实现派生，本机 clang 编译）在 Falcon-1024 参数集下签出的 1265 字节压缩签名，由本项目 falcon_verify 验签接受；同一签名末字节翻转一位后拒绝。夹具与重出工具见 tests/fixtures/falcon-reference/（source text in Chinese）
- Check: `good = bytes([58,82,197,252,10,79,183,51,128,145,31,101,103,199,101,97,229,199,86,242,219…`
- Expected result: `ACCEPT TAMPER_REJECTED`

#### Assembly steps

**Return value of `Falcon1024Verify(sig: bytes)`**

- `falcon_verify` (Algorithm 16 `Verify`: `HashToPoint(r‖m)` gives `c`, the signature tail…)
  - `MSG` ←
    - constant `"falcon interop message"`
  - `SIG` ←
    - variable `sig`
  - `PK` ←
    - constant `[2051,491,5094,5178,10290,928,2662,8182,6533,2519,6811,1948…`
  - `BOUND` ←
    - constant `70265242`
  - `Q` ←
    - constant `12289`
  - `N` ←
    - constant `1024`

**Algorithm blocks used by this function**: `falcon_verify`

### Falcon-FullChain

- Evidence class: project fixed regression (not an official vector)
- Parameter scope: n = 4（教学度数）、q = 12289、σ ≈ 169.126、⌊β²⌋ = 1000000、slen = 512；签名 105 字节（source text in Chinese）
- Basis: 项目固定回归：同一 SHAKE-256 种子经 pq_xof 展开成随机流，n=4 教学度数上跑 Keygen → Gram → ffLDL → Sign → Verify，双语言均为 VERIFY_OK 且翻转签名末字节后被拒。参数（n=4、⌊β²⌋=1e6、slen=512）不是 Table 3.3 的标准参数集…（source text in Chinese）
- Check: `k4 = FalconKey4()`
- Expected result: `VERIFY_OK TAMPER_REJECTED`

#### Assembly steps

**Return value of `FalconKey4()`**

- `falcon_keygen` (h]`, 5n arbitrary-precision integers)
  - `N` ←
    - constant `4`
  - `Q` ←
    - constant `12289`
  - `STREAM` ←
    - `falcon_stream_new` (Wraps bytes in a **mutable stream with a cursor at 0** so several sampl…)
      - `DATA` ←
        - `pq_xof` (SHAKE128/256 XOF; byte-aligned inputs only; strings are UTF-8 encoded a…)
          - … (deeper inputs live in the workspace)

**Algorithm blocks used by this function**: `falcon_keygen` · `falcon_stream_new` · `pq_xof`

**Return value of `FalconGram4(sk: int_list)`**

- `falcon_gram` (G11]`, 6n doubles; coefficients above 2^53 are rejected)
  - `SK` ←
    - variable `sk`
  - `N` ←
    - constant `4`

**Algorithm blocks used by this function**: `falcon_gram`

**Return value of `FalconTree4(g00: int_list, g10: int_list, g11: int_list)`**

- `falcon_ffldl` (Algorithm 9 `ﬀLDL⋆`: recursive LDL decomposition building the tree, fla…)
  - `G00` ←
    - variable `g00`
  - `G10` ←
    - variable `g10`
  - `G11` ←
    - variable `g11`

**Algorithm blocks used by this function**: `falcon_ffldl`

**Return value of `FalconSign4(sk: int_list, tree: int_list)`**

- `falcon_sign`
  - `MSG` ←
    - constant `"falcon full chain demo"`
  - `SK` ←
    - variable `sk`
  - `TREE` ←
    - variable `tree`
  - `SIGMA` ←
    - constant `169.12636271781224`
  - `BOUND` ←
    - constant `1000000`
  - `SLEN` ←
    - constant `512`
  - `Q` ←
    - constant `12289`
  - `N` ←
    - constant `4`
  - `STREAM` ←
    - `falcon_stream_new` (Wraps bytes in a **mutable stream with a cursor at 0** so several sampl…)
      - `DATA` ←
        - `pq_xof` (SHAKE128/256 XOF; byte-aligned inputs only; strings are UTF-8 encoded a…)
          - … (deeper inputs live in the workspace)

**Algorithm blocks used by this function**: `falcon_sign` · `falcon_stream_new` · `pq_xof`

**Return value of `FalconVerify4(pk: int_list, sig: bytes)`**

- `falcon_verify` (Algorithm 16 `Verify`: `HashToPoint(r‖m)` gives `c`, the signature tail…)
  - `MSG` ←
    - constant `"falcon full chain demo"`
  - `SIG` ←
    - variable `sig`
  - `PK` ←
    - variable `pk`
  - `BOUND` ←
    - constant `1000000`
  - `Q` ←
    - constant `12289`
  - `N` ←
    - constant `4`

**Algorithm blocks used by this function**: `falcon_verify`

