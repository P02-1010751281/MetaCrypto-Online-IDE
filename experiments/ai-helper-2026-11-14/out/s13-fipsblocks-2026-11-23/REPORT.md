# S13（2026-11-23）：FIPS 180-4 缺的块补上了——消息调度两块 + 给定调度的压缩两块 + SHA-512/224·256 变体

## 1. 先回答「真没有还是假没有」

S11/S12 里 03-MessageExpansion 的 L2 = 0，我当时写「L1 点名的两个 compress 块没被检索到，属检索层问题」。逐项回原文核过后，结论要拆成两半，**两半都成立**：

- **假没有（检索层）**：`hash_sha256_compress` 确实在仓库里，只是 03 的 top-5 BM25 候选是 `hash_hmac`／`pbkdf2` 一类，没检索到它。
- **真没有（块模型层）**：FIPS 180-4 §6.2.2 步骤 1 是「准备消息调度 W[0..63]」，§6.4.2 步骤 1 同理。仓库**没有独立的调度块**——调度只在 `hash_sha256_compress` / `hash_sha512_compress` 的生成器闭包里展开，且这两个块的 `W` 插槽实际收的是 64/128 字节的**消息分组**，不是已展开的调度。所以想在画布上单独表达「步骤 1」是不可能的。

于是按「FIPS 有啥我们看啥」补齐：缺的是步骤 1 的块，以及能消费「已展开调度」的步骤 2–4 的块。

## 2. 与 FIPS 180-4 的逐节对照

| 小节 | 内容 | 之前 | 现在 |
|---|---|---|---|
| §5.1.1 / §5.1.2 | 512-bit / 1024-bit 填充 | `hash_sha256_pad*` / `hash_sha512_pad` | 不变 |
| §5.3.2–§5.3.5 | 各变体初值 | 内嵌在一次性块的闭包里 | 不变 |
| §5.3.6 | SHA-512/t 的 IV 生成（t=224/256） | **未接入** | 内嵌到 `hash_sha512_hash` 的 SIZE 下拉 |
| §6.1 | SHA-1 | **无块**（整族缺） | 仍无（见 §7 边界） |
| §6.2.2 | 步骤 1 调度 / 步骤 2–4 压缩 | 只有一个「步骤 1–4」融合块 | 步骤 1 → `hash_sha256_schedule`；步骤 2–4 → `hash_sha256_compress_w`；融合块保留 |
| §6.3 | SHA-224 | `hash_sha224_hash` | 不变 |
| §6.4.2 | 64 位路径的步骤 1 / 步骤 2–4 | 融合块 | `hash_sha512_schedule` / `hash_sha512_compress_w` |
| §6.5 | SHA-384 | `hash_sha512_hash`（SIZE=384） | 不变 |
| §6.6 / §6.7 | SHA-512/224、SHA-512/256 | **未接入** | `hash_sha512_hash`（SIZE=224/256） |
| §7 | 摘要截断 | 由一次性块的 SIZE 承担 | 不变 |

## 3. 四个新块的语义

| 块 | 输入→输出 | 对应条款 |
|---|---|---|
| `hash_sha256_schedule` | 512-bit 分组 → W[0..63]（IntList，64 个 32-bit 字） | §6.2.2 步骤 1 |
| `hash_sha256_compress_w` | (V, W) → 8 个状态字 | §6.2.2 步骤 2–4 |
| `hash_sha512_schedule` | 1024-bit 分组 → W[0..79]（IntList，64-bit 字） | §6.4.2 步骤 1 |
| `hash_sha512_compress_w` | (V, W) → 8 个状态字 | §6.4.2 步骤 2–4 |

原 `hash_sha256_compress` / `hash_sha512_compress` 保持不动（收消息分组、内部展开调度），tooltip 改写成诚实的「步骤 1–4」。**没有把旧块的输入语义改掉**，因为现有 Demo 和试点工程都按「喂 64/128 字节分组」接线，且有单测用 64 个 byte 值的 `data_value` 直喂——改语义会静默改变输出。

## 4. 变体的原文依据

FIPS 180-4 §5.3.6 给出 SHA-512/t 的 IV 生成函数与 t=224/256 的具体值；§6.6/§6.7 规定「与 SHA-512 相同，两处例外：初值按 §5.3.6、输出截断到 224/256 bit」。四个 IV 直接从 `00-Standard-Source.md` 行 836–866 抄入生成器：

- SHA-512/224：`8C3D37C819544DA2 73E1996689DCD4D6 … 1112E6AD91D692A1`
- SHA-512/256：`22312194FC2BF72C 9F555FA3C84C64C2 … 0EB72DDC81C52CA2`

## 5. 证据

| 证据 | 结果 |
|---|---|
| `sha2-cavp-official-vectors.test.ts` | **四档**（224/256/384/512）CAVP ShortMsg + LongMsg **全量**逐条双语言比对，全 PASS；此前 224/256 是明写的未覆盖项 |
| `sha256-block-contract.test.ts` | 新增 `Schedule → CompressW` 与整块压缩逐字一致；SHA-256("abc") 8 字摘要双语言相同 |
| `sha512-block-contract.test.ts` | 四档摘要 `abc` 双语言；`Schedule → CompressW` 与整块压缩逐字一致；224/256 期望值先由 CPython hashlib 独立算出，再由 CAVP 全量向量兜底 |
| `p4-verdicts --self-test` | 25/25 |

## 6. 结果（三档与证据层）

| 条目页 | 之前 | 现在 | L2 命中 |
|---|---|---|---|
| 01-SHA2 | missing | missing | 4（未变） |
| 02-Padding | build | build | 4（未变） |
| 03-MessageExpansion | **partial** | **build** | 1 |
| 04-Compression | **partial** | **build** | 2 |
| 05-Digest | partial | partial | 5（s2「状态→字节」仍无独立块） |

计数：`build 1→3 / partial 3→1 / missing 1`，`gaps 11→3`，`clausesWithSameVariantL2 4`，`evidenceLayers` 仍 `{L1:5}`。CMAC/CCM 只变 `inputs.blockTypes 245→249`，语义零变化。

## 7. 结构数字（全套同步）

| 数字 | 旧 | 新 | 应同步的位置 |
|---|---:|---:|---|
| 活动块 | 245 | 249 | README、docs/README、CONFORMANCE-INVENTORY、COVERAGE、PRODUCT-CERTIFICATION-FEASIBILITY、docs/blocks/INDEX |
| 合并去重类型 | 271 | 275 | 同上 |
| 无 Demo 引用的块 | 112 | 116 | CONFORMANCE-INVENTORY |
| 原语调用索引 | 68 | 72 | 单测断言 |
| 块名词表 token | 467 | 468（`schedule`） | 单测断言 |

## 8. 边界

- **SHA-1（§6.1）仍无块**。FIPS 180-4 确实包含它，但本切片目录是 `fips180-4-SHA2`，加 SHA-1 是整族（80 轮、不同 σ 函数、5.3.1 IV）另一切片，需要 owner 点头。
- **03 的 L2 命中不是调度块**：它命中的是 `hash_sha512_hash`（tooltip 引 §6.4.2）。`hash_sha256_schedule` 虽然 tooltip 写了 §6.2.2 步骤 1，但没进 03 的 top-5——这块的标签是英文，中文查询没把它排上来。这是检索层问题，改候选源口径属判据语义变更。
- 未做真浏览器点击验证；本轮 UI 层证据是 `verify:templates`（逐块实例化 + 工具箱类目）与 60 个 Demo 双语言回归。
- 未同步 metacrypt_server 镜像树；新增块只落在 CipherCat。

## 9. 门禁

```
p4-verdicts --self-test → 25/25
verdicts:index:check    → ok（hash 1e008be9c6fdc06f）
docs:index:check        → ok
standards:check / split-check / formula-check / inventory → errors=0 / uncovered=0 / pages=239 / entries=229
vue-tsc / eslint        → 0 / 0
test:unit               → 213 文件 · 2180 通过 | 1 跳过
verify:all              → rc=0（模板 29/29、演示 60/60）
```
