# R11 审查：Gemini 席（2026-12-03）

- **Q1 成立**：`cmp` 仅覆盖现有 Demo 字面量输入。①JS 容器：`sha256.ts:14` 放行 `ArrayBuffer.isView` 未限 `Uint8Array`，`DataView`/`Uint16Array` 会产空或截低8位；`eddsa/blocks.ts:125,127,149` 用 `Array.concat(msg)` 接 `Uint8Array(≥2)` 时，旧版 `BigInt` 抛 `SyntaxError`，现经 `sha512/blocks.ts:14` `Uint8Array.from` 静默变单字节 `0`。②SHA-512：`sha512/blocks.ts:19` `BigInt(mLen*8)` 只填64位（旧版写128位）。③Python：`sm2/core.ts:44` 拒 `bool`，`cmac_mac` SM4 经 `sm4/whole.ts:84` 拒越界元素。④兼容名：`sm9-field.ts:45` `sm9_sm3_py` 无双语义，但 `remaining.ts:25` 与 `postquantum/helpers.ts:246` 仍存同名异体 `powMod`。
- **Q2 成立（固化 bug）**：`shake.ts:34-45` 的 `legacyPadBlock=true` 违背 FIPS 202 且致双语分裂——Python `sampling.ts:25`/`fors.ts:32`/`hashbased.ts:20` 均调标准 `hashlib.shake_*`，`pq_sample_ntt`（167B种子）与 `slh_sign`（`slh-xmss.ts:24`，`|M'|=101B`）在 JS 与 Python/ACVP 间分叉。建议：直接删 `legacyPadBlock` 统一走 FIPS 202（工作区未提交 diff 已如此修）。
- **Q3 不成立（无需再加守卫）**：`mode-prefill.ts:32` 将 `tagLen` 接入 `ccm_cbc_mac` 与 `data_bytes_slice`，`verify-templates.ts:979-986` 已断言接线。传 `tagLen=5` 时 `ccmB0`/`ccm_b0`（`javascript/ccm/blocks.ts:30`、`python/ccm/blocks.ts:20-24`）立即抛 `RangeError`/`ValueError`，不会静默截断。
- **Q4 成立（3处未对齐）**：`6984d1f` 已修 `README` 的 `288/315`，但实测（288块/12兼容/68 Demo）仍差：①`COVERAGE.md:7`、`.en.md:10`（258块+1兼容、61 Demo）；②`README.md:17`（61 demos）、`README.zh-CN.md:16`（60个 demo）；③`DEVELOPMENT.md:240,286`、`.en.md:241,287`（60个 Demo）。
- **Q5 成立**：①`cmac_mac` 的 `CIPHER='sm4'` 仅 `symmetric-bytes-output-contract.test.ts:102` 测空消息类型，无向量单测（`cmac-block-contract.test.ts`、`deprecated-blocks.test.ts:506` 只测 AES）；②`proc_mode_ccm` 双侧5参一致，但缺 `tagLen∈{10..16}` 与非法值负例；③`c7d5dd5` 后 Python `hmac_sha256` 含 `hmac_input_bytes`，JS `hmacSha256`（`hmac-sha256.ts:30`）未含，直调字符串双语分裂。
- **Q6 成立**：①`Falcon-FullChain` 在 load 43 下 stash 超时不能排除性能退化，须低负载复跑；②`python/hash/sha256.ts:64,175` 仍存两份重复 `sha256_compress`。

**有阻塞项（Q1 `eddsa` `Uint8Array` 消息静默归零与 `isView` 漏放、Q2 `legacyPadBlock` 双语/标准分叉、Q4 三处陈旧计数、Q5 `cmac_mac` SM4 缺向量单测）**
