# Post-Quantum Block Reference (ML-KEM + ML-DSA)

## Document role and evidence entry points

This is the post-quantum detail page under the [block overview](INDEX.en.md). “Post-quantum” is a cryptosystem family classification; sampling, hashing, NTT, polynomial, and encoding components are shared primitives, not independent schemes.

| Entry | Contents |
|-------|----------|
| Normative source and structured entries | [FIPS 203 ML-KEM](../standards/fips203-ML-KEM/), [FIPS 204 ML-DSA](../standards/fips204-ML-DSA/), [FIPS 205 SLH-DSA](../standards/fips205-SLH-DSA/), [McEliece/Goppa references](../standards/mceliece-goppa/), [coverage matrix](../standards/COVERAGE.en.md) |
| Implementation | post-quantum blocks in the toolbox and their code generators |
| Example workspaces | [Demo guide](../guides/DEMO.en.md) and the ML-KEM / ML-DSA / SLH-DSA / FORS / Goppa workspaces |
| Boundary | Shared primitives, selected parameters, and teaching chains are marked separately; no claim is made for all parameter families, complete certification, side-channel resistance, or a formal post-quantum security proof |

> The current SLH-DSA/FORS hash-based structures are teaching demonstrations, not FIPS 205-compatible implementations. See the [FIPS 205 status](../standards/fips205-SLH-DSA/README.md) for the gaps.


## FIPS 204 ML-DSA Signature

| Block | Layer | Connection | Input→Output | Notes |
|----|----|------|----------|------|
| `mldsa_sign` | 1 | value(→) | Bytes&Bytes→Bytes | ML-DSA-44 sign (FIPS 204): sk 2560B + msg → 2420B signature (deterministic, rnd=0 empty ctx); the repository regression uses the official ACVP ML-DSA-44 deterministic cases (tgId=1, tcId 5 and 8; 2 cases), not the complete ACVP suite or certification |
| `mldsa_verify` | 1 | value(→) | Bytes&Bytes&Bytes→Boolean | ML-DSA-44 verify: pk 1312B + msg + sig → true/false |

## FIPS 203 Encoding/Compression (§4.2.1)

| Block | Layer | Connection | Input→Output | Notes |
|----|----|------|----------|----------|
| `pq_bytes_to_bits` | 1 | value(→) | Bytes→Bits | Alg 4; expands each byte least-significant bit first; input elements must be integer values from 0 to 255 |
| `pq_bits_to_bytes` | 1 | value(→) | Bits→Bytes | Alg 3; packs least-significant bit first; bit count must be a multiple of 8 and each element must be 0 or 1 |
| `pq_byte_encode` | 1 | value(→) | IntList→Bytes | Alg 5 |
| `pq_byte_decode` | 1 | value(→) | Bytes→IntList | Alg 6 |
| `pq_compress` | 1 | value(→) | IntList→IntList | §4.2.1; `d=1..11` is the standard range, while `d=12` is a project extension |
| `pq_decompress` | 1 | value(→) | IntList→IntList | §4.2.1; `d=1..11` is the standard range, while `d=12` is a project extension |
| `pq_byte_concat` | 1 | value(→) | Bytes&Bytes→Bytes | — |
| `pq_bytes_slice` | 1 | value(→) | Bytes&Number&Number→Bytes | slice `[start, end)` |
| `pq_seed_with_nonce` | 1 | value(→) | Bytes&Number→Bytes | append a one-byte nonce to the seed |

Both `pq_compress` and `pq_decompress` operate on integer lists; they are not byte-encoding blocks. FIPS 203 §4.2.1 allows `1≤d<12`. The additional `d=12` option is a project-specific mathematical extension, not a parameter of the standardized compression algorithms and not conformance evidence.

## Post-Quantum Sampling Primitives

| Block | Layer | Connection | Input→Output | Notes |
|----|----|------|----------|----------|
| `pq_sample_ntt` | 1 | value(→) | Bytes→IntList | q=3329 maps to FIPS 203 Alg 7; q=8380417 maps to FIPS 204 Alg 30. The implementation consumes a fixed 768 bytes; full sampling conformance remains to be checked. |
| `pq_sample_poly_cbd` | 1 | value(→) | Bytes→IntList | q=3329 and η∈{2,3} map to FIPS 203 Alg 8; q=8380417 is not a standard ML-KEM parameter combination. |

## Falcon Sampling (Falcon Specification v1.2)

| Block | Layer | Connection | Input→Output | Notes |
|----|----|------|----------|----------|
| `falcon_base_sampler` | 1 | value(→) | Bytes→Number | Algorithm 12 `BaseSampler`: assemble 9 random bytes into a 72-bit `u` in big-endian order and compute `z₀ = Σ Ju < RCDT[i]K` (strict less-than) over the `RCDT` table of Table 3.1, yielding `0..18`. The random bytes are an explicit input |
| `falcon_approx_exp` | 1 | value(→) | Number&Number→U64 | Algorithm 13 `ApproxExp`: compute `⌊2^63·ccs·exp(−x)⌋` in fixed point for `x ∈ [0, ln2]` and `ccs ∈ [0,1]`. The result is a 64-bit unsigned integer (`x=0, ccs=1` gives exactly 2^63, beyond double precision) |
| `falcon_ber_exp` | 1 | value(→) | Number&Number&Bytes→Number | Algorithm 14 `BerExp`: compare the `ApproxExp` result against the random byte stream byte by byte, returning 1 with probability about `ccs·exp(−x)`. The number of bytes consumed per round depends on that comparison, so the stream is an explicit input |
| `falcon_samplerz` | 1 | value(→) | Number&Number&Bytes→Number | Algorithm 15 `SamplerZ`; σ′ must lie in `[1.277833697, 1.8205]`; the random byte stream is an explicit input, so results can be compared one by one against the 16 known-answer vectors of Table 3.2 |
| `falcon_splitfft` | 1 | value(→) | FftPoly→FftPoly | Algorithm 1 `splitfft`: split in FFT representation. The output has the same length as the input, first half `FFT(f0)`, second half `FFT(f1)`; `ζ_k = exp(i(2k+1)π/n)` with index k paired to k+m (`ζ_{k+m} = −ζ_k`) |
| `falcon_mergefft` | 1 | value(→) | FftPoly→FftPoly | Algorithm 2 `mergefft`: the inverse of `splitfft`, rebuilding pointwise via `f(ζ) ← f0(ζ′) + ζ·f1(ζ′)` |
| `falcon_ldl` | 1 | value(→) | FftPoly&FftPoly&FftPoly→FftPoly | Algorithm 8 `LDL⋆`: `L10 = G10/G00` and `D11 = G11 − L10⊙L10⋆⊙G00`; returns `[L10 \| D00 \| D11]`, 6n doubles, throwing where `G00` is zero |
| `falcon_ffldl` | 1 | value(→) | FftPoly&FftPoly&FftPoly→FftPoly | Algorithm 9 `ﬀLDL⋆`: recursive LDL decomposition building the tree, flattened in preorder to `n·(2·log₂n + 1)` doubles; interior nodes carry `L10` itself (spec: `T.value ← L10`). This is the **unnormalized** LDL tree (Keygen line 5): leaves hold Gram diagonal entries, not standard deviations, and the Keygen lines 6–7 step `σ/√leaf` is not applied, so it cannot feed `ffSampling` directly |
| `falcon_verify` | 1 | value(→) | String&Bytes&IntList&Number&Number&Number→Boolean | Algorithm 16 `Verify`: `HashToPoint(r‖m)` gives `c`, the signature tail decompresses to `s2`, then `s1 = c - s2*h` is computed in `Zq[x]/(x^n+1)` and normalized to `⌈−q/2⌉…⌊q/2⌋`, and `‖(s1,s2)‖²` is compared against `⌊β²⌋`. A signature is a header byte + a 40-byte nonce + compressed `s`; malformed encodings return false rather than throwing |
| `falcon_compress` | 1 | value(→) | IntList&Number&Number→Bytes | Algorithm 17 `Compress`: encode a coefficient vector of degree < n into a canonical slen-bit string. Each coefficient is a sign bit + the low 7 bits + `\|s_i\|>>7` zeros followed by a one; an encoding longer than slen returns ⊥ instead of being silently truncated |
| `falcon_decompress` | 1 | value(→) | Bytes&Number&Number→IntList | Algorithm 18 `Decompress`: the inverse of `Compress`, enforcing the specification's three unique-encoding checks — fixed bit length, rejection of `1 0000000 1` (negative zero), and rejection of non-zero trailing padding; any violation returns ⊥ |
| `falcon_hash_to_point` | 1 | value(→) | String&Number&Number→IntList&Bytes | Algorithm 3 `HashToPoint`: map a message into n coefficients in `0..q−1` via SHAKE-256 rejection sampling. Each round reads 16 bits in the big-endian convention of §3.7 and keeps `t mod q` only when `t < ⌊2^16/q⌋·q`; `q` is restricted to `[1, 65536]` |
| `falcon_reduce` | 1 | value(→) | BigPoly&BigPoly&BigPoly&BigPoly→BigPoly | Algorithm 7 `Reduce`: `k = ⌊(Ff⋆+Gg⋆)/(ff⋆+gg⋆)⌉`, `F ← F−kf`, `G ← G−kg` until `k=0`. Ports are ordered `F,G,f,g` (the spec's signature is `Reduce(f,g,F,G)`; the block puts the reduced objects first); the output is `[F \| G]` of length 2n. The `MODE` field selects between two paths: `exact` (default) computes `k` with exact rationals (the denominator is not a constant, so polynomial inversion is required) and is bit-identical across languages, but the inversion dominates cost; `fast` follows spec section 4.4, computing `k` in the FFT domain with double precision while keeping the subtraction exact, and stops when the largest coefficient stops decreasing; in `fast` mode the `k·f`/`k·g` products go through RNS + NTT (section 4.4: several primes with `p < 2^31` and `p ≡ 1 mod 2048`, falling back to naive O(n²) multiplication when the structural conditions do not hold, with both paths bit-identical). Neither mode claims that a float `k` is exact on its own; the spec requires exactness only of the subtraction |
| `falcon_ntrusolve` | 1 | value(→) | BigPoly&BigPoly&Number→BigPoly | Algorithm 6 `NTRUSolve`: halve the ring degree with the field norm until `n=1`, solve `u·f − v·g = gcd` by an extended gcd, then lift back with `F = F′(x²)g(−x)` and `G = G′(x²)f(−x)`, reducing at every level with `Reduce` (fast path); the output is `[F \| G]` of length 2n. Aborts (throws) when the bottom-level `gcd ≠ 1`; coefficients stay arbitrary precision throughout (the spec notes a few thousand bits at the lowest levels) |
| `falcon_ntrugen` | 1 | value(→) | Number&Number&RandomStream→BigPoly | Algorithm 5 `NTRUGen`：式 (3.29) 每系数取 `4096/n` 次 `SamplerZ(0, σ*)` 之和，三处 restart 按原文重试；输出 `[f \| g \| F \| G]` 共 4n 个任意精度整数 |
| `falcon_ffsampling` | 1 | value(→) | FftPoly&FftPoly&FftPoly&Number&RandomStream→FftPoly | Algorithm 11 `ffSampling`：树来自 `falcon_ffldl`（未归一化），入口按 Keygen 第 6–7 行归一化叶子后递归采样；输出 `[z0 \| z1]` 共 4n 个 double |
| `falcon_keygen` | 1 | value(→) | Number&Number&RandomStream→BigPoly | Algorithm 4, lines 1, 9, 10: calls `NTRUGen`, then computes `h = g·f⁻¹ mod q` by extended Euclid; output `[f \| g \| F \| G \| h]`, 5n arbitrary-precision integers |
| `falcon_gram` | 1 | value(→) | BigPoly&Number→FftPoly | Algorithm 4, lines 2–4: FFTs the four components of `B = [[g, −f], [G, −F]]` and computes `G = B̂×B̂⋆`; output `[G00 \| G10 \| G11]`, 6n doubles; coefficients above 2^53 are rejected |
| `falcon_sign` | 1 | value(→) | String\|Bytes&BigPoly&FftPoly&Number&Number&Number&Number&Number&RandomStream→Bytes | Algorithm 10 `Sign`: 40-byte nonce → `HashToPoint` → `t` → `ffSampling` → `s=(t−z)B̂`; checks `‖s‖² ≤ ⌊β²⌋` in the coefficient domain; a failed `Compress` draws a new nonce; output is 1 header byte + nonce + compressed `s2` |
| `falcon_fft` | 1 | value(→) | IntList→FftPoly | §3.5 eqs. (3.18)/(3.19): coefficient domain → FFT domain. Built by **recursive `mergefft`** (not a direct DFT sum) so it matches the existing `falcon_splitfft`/`falcon_mergefft` structure, O(n log n); n must be a power of two |
| `falcon_invfft` | 1 | value(→) | FftPoly→IntList | The §3.5 `invFFT`, built by **recursive `splitfft`**. The output is **integer**: each coefficient is rounded to nearest (`⌊x+1/2⌋`, the same expression in both languages). This is not "invFFT naturally returns integers" but the §3.5 inverse composed with the §3.8.2 rounding, because the downstream `Reduce` needs an integer `k` |
| `falcon_stream_new` | 1 | value(→) | Bytes→RandomStream | Wraps bytes in a **mutable stream with a cursor at 0** so several sampling blocks can consume it in order. This is an infrastructure block with no normative entry: `ffSampling` calls `SamplerZ` 2n times and must share one stream; with `Bytes` each call restarts at 0 and would **re-consume the same random bytes** |
| `falcon_samplerz_stream` | 1 | value(→) | Number&Number&RandomStream→Number | Stream version of Algorithm 15: RCDT/COEF are item-for-item identical to `falcon_samplerz` and the rejection sampling is line-for-line the same; the only difference is reading bytes from the stream cursor and advancing it. The 16 Table 3.2 vectors match the existing block's results exactly |
| `falcon_stream_position` | 1 | value(→) | RandomStream→Number | Returns the current cursor (bytes consumed), so "how many bytes were actually consumed" is checkable and multi-sample chains can be reconciled |
| `falcon_bigpoly_from_intlist` | 1 | value(→) | IntList→BigPoly | The **only** entry point for lifting to an arbitrary-precision integer polynomial (no implicit lifting). Elements must be safe integers, otherwise it throws |
| `falcon_bigpoly_to_intlist` | 1 | value(→) | BigPoly→IntList | Lowers back to a safe-integer list. Any coefficient outside ±(2^53−1) throws (`RangeError` / `OverflowError`) and is **never silently truncated or reduced mod anything** — that is this block's core contract |

> Falcon is not yet a finalised FIPS 206 standard; the repository holds submission-specification v1.2. Every entry of Algorithms 1–18 now has a corresponding block (Keygen is `falcon_keygen` + `falcon_gram` plus the existing `falcon_ffldl`/`falcon_ffsampling`), plus `fft`/`invfft` (§3.5, no numbered algorithm) and five infrastructure blocks. The leaf normalization of Keygen lines 6–7 happens inside `falcon_ffsampling`, which fails closed on out-of-range σ′. `gauss_pmf` only returns a probability mass value and is not a substitute for these blocks.


## NTT / INTT Transforms

| Block | Layer | Connection | Input→Output | Notes |
|---|---|---|---|---|
| `pq_ntt` | 1 | value(→) | IntList→IntList | Fixed 256 coefficients: q=3329 is ML-KEM, q=8380417 is ML-DSA, q=12289 is a 256-point cyclic NTT for teaching |
| `pq_intt` | 1 | value(→) | IntList→IntList | Inverse transform; `n=256` and exactly 256 input coefficients; q=12289 inverts the teaching NTT |
| `pq_ntt_mul` | 1 | value(→) | IntList&IntList→IntList | Both inputs require 256 coefficients; q=3329 half-NTT, q=8380417 pointwise |
| `pq_ntt_butterfly` | 1 | value(→) | Number&Number&Number→IntList | one butterfly step returning two result coefficients; modulus and CT/GS are dropdowns |

> The q=12289 transform is only a teaching example of cyclic NTT. It does not represent NewHope or another standardized algorithm and has no matching NTT-domain multiplication block.

> Bit/byte conversion validates the standard domains. JavaScript accepts integer-valued numbers and returns `Uint8Array`; Python accepts integers and integer-valued floats and returns `bytes`. For example, `1.0` is treated as the integer 1 in both generated languages.

## FIPS 204 ML-DSA Signature Primitives (atomic, composable)

| Block | Layer | Connection | Input→Output | Notes |
|----|----|------|----------|------|
| `pq_power2round` | 1 | value(→) | IntList→IntList | Input: 256 coefficients in `[0,q)` (q=8380417); fixed d=13; returns the r1 or r0 vector (FIPS 204 Algorithm 35) |
| `pq_decompose` | 1 | value(→) | IntList→IntList | Input: 256 coefficients in `[0,q)` (q=8380417); fixed γ₂=95232; returns the r1 or r0 vector (Algorithm 36) |
| `pq_make_hint` | 1 | value(→) | IntList&IntList→IntList | Inputs: two 256-coefficient vectors in `[0,q)` (q=8380417); returns the coefficient-wise 0/1 hint vector (Algorithm 39) |
| `pq_use_hint` | 1 | value(→) | IntList&IntList→IntList | Inputs: a 256-entry 0/1 hint vector and a 256-coefficient vector in `[0,q)` (q=8380417); reconstructs the high parts (Algorithm 40) |
| `pq_sample_in_ball` | 1 | value(→) | Bytes→IntList | Input: 32-byte seed; fixed ML-DSA-44 τ=39 (FIPS 204 Alg 29) |

> `pq_power2round`, `pq_decompose`, `pq_make_hint`, `pq_use_hint`, and `pq_sample_in_ball` reuse implementation helpers from the ML-DSA signing/verification path. Existing direct assertions primarily cover parameter/rejection boundaries and output length; they do not establish the τ-sparsity property of `SampleInBall` or complete official vectors for these primitives. This is not a complete ML-DSA conformance proof.

## Generic Threshold Helper (Not a FIPS Algorithm)

| Block | Layer | Connection | Input→Output | Notes |
|----|----|------|----------|------|
| `pq_rej_sample` | 1 | value(→) | Number&Number→Number | Returns caller-supplied X if `X < BOUND`, else -1. It only checks a threshold; it does not generate samples or retry, and is not FIPS 204 `RejBoundedPoly` (Algorithm 31). |
