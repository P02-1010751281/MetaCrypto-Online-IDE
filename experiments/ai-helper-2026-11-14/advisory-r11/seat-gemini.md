# R11 审查：Gemini 席（只读，2026-12-03）

待审提交：`b0d691c`、`f5c0a2a`、`c7d5dd5`（另见其间 `6984d1f`）。

## 逐条结论

- **Q1 成立（有盲区）**：逐字节 `cmp` 只证现有 Demo 字面量输入。①JS 跨 realm/容器：`sha256.ts:14` 放行 `ArrayBuffer.isView` 未限字节视图，传 `DataView`/`Uint16Array` 不报错而产出空或低8位截断；`eddsa/blocks.ts:125,127,149` 用 `Array.concat(msg)` 接 `Uint8Array(≥2)` 时，旧 `BigInt()` 抛 `SyntaxError`，现经 `sha512/blocks.ts:14` `Uint8Array.from` 静默变单字节 `0`。②SHA-512：`sha512/blocks.ts:19` `BigInt(mLen*8)` 仅填低64位且超 `2^50` 字节丢精度（旧版 `BigInt(len)*8n` 写128位）。③Python 容器：`sm2/core.ts:44` 拒绝 `bool`（旧 `sm2enc` 当 `1`）；`cmac_mac` SM4 经 `sm4/whole.ts:84` 拒越界元素（旧掩码放行）。④兼容名：`sm9/sm9-field.ts:45` 留 `sm9_sm3_py` 薄包装无双语义，但全仓仍存 `remaining.ts:25` 与 `postquantum/helpers.ts:246` 同名异体 `powMod`。
- **Q2 成立（属固化 bug）**：`shake.ts:34-45` 的 `legacyPadBlock=true` 违背 FIPS 202，更造成双语言分裂——Python 侧 `sampling.ts:25`/`fors.ts:32`/`hashbased.ts:20` 均调 `hashlib.shake_*`（标准填充），`pq_sample_ntt` 在167B种子、`slh_sign`（`slh-xmss.ts:24`）在 `|M'|=101B` 时 JS 与 Python/ACVP 分叉。建议：直接删 `legacyPadBlock` 统一走 FIPS 202（工作区未提交 diff 已如此修），无需留开关。
- **Q3 成立（已报错，无需再加守卫）**：`mode-prefill.ts:32` 把 `tagLen` 接进 `ccm_cbc_mac`（`TAGLEN`）与 `data_bytes_slice`（`LENGTH`），`verify-templates.ts:979-986` 已断言该接线。传 `tagLen=5` 时，第一步 `ccm_cbc_mac` 调 `ccmB0`/`ccm_b0`（`javascript/ccm/blocks.ts:30`、`python/ccm/blocks.ts:20-24`）即抛 `RangeError`/`ValueError`，不会静默截断，无需重复加守卫。
- **Q4 成立（仍有3处陈旧计数）**：`6984d1f` 已把中英 `README` 的 `258/224` 修成 `288/315`，但实测（`demos/tests.json`=68、`ALL_BLOCK_TYPES`=288、`COMPAT`=12）仍不一致：①`COVERAGE.md:7` 与 `COVERAGE.en.md:10` 写 `258 个活动块 + 1 个兼容身份、61 个 Demo`；②`README.md:17`（61 demos）与 `README.zh-CN.md:16`（60 个 demo）；③`DEVELOPMENT.md:240,286` 与 `.en.md:241,287`（60 个 Demo）。
- **Q5 成立（有测试盲区）**：①`cmac_mac` 的 `CIPHER='sm4'` 仅 `symmetric-bytes-output-contract.test.ts:102` 测空消息返回类型，无向量断言（`cmac-block-contract.test.ts` 与 `deprecated-blocks.test.ts:506` 只测 AES）；②`proc_mode_ccm` 双侧参数签名一致（5参同序同类型），但缺 `tagLen∈{10,12,14,16}` 与非法 `tagLen` 负例；③`c7d5dd5` 后 Python `hmac_sha256` 内置 `hmac_input_bytes`，而 JS `hmacSha256`（`hmac-sha256.ts:30`）未内置，直接调 `hmacSha256(k, "str")` 双语行为分裂。
- **Q6 成立**：①超时归因缺对照：`Falcon-FullChain` 超时在 load 43 下 stash 复现只能证明负载高，不能排除慢退化，须低负载重跑确认耗时基线；②`python/hash/sha256.ts:64,175` 仍存两份重复 `sha256_compress` 注册未收口。

**有阻塞项（Q1 `eddsa` `Uint8Array` 消息静默归零与 `isView` 非字节视图漏放、Q2 `legacyPadBlock` 致 JS/Python 与 FIPS 205 分叉、Q4 三处文档陈旧计数、Q5 `cmac_mac` SM4 缺向量回归）**
