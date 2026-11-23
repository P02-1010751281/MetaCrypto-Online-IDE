# S12（2026-11-23）：SHA-2 锚点守卫扩到整族，补 SHA-512 压缩块条款号

## 1. 怎么发现的

S11 收口后，五个 FIPS 条目页的 L1/L2 口径已经一致。继续查「还有没有同类静默缺口」时，把 fail-closed 守卫的**作用域**和块族大小比了一遍：

- 守卫用 `/^hash_sha256_/`，只覆盖 4 个块；
- SHA-2 实际有 8 个：`hash_sha224_hash`、`hash_sha256_pad`、`hash_sha256_pad_text`、`hash_sha256_pad_hex`、`hash_sha256_compress`、`hash_sha512_pad`、`hash_sha512_compress`、`hash_sha512_hash`。

逐块核 tooltip：7 个带「FIPS 180-4」锚点，`hash_sha512_compress` **一个都没有**——它写的是

```
SHA-512 round function (64-bit words, 80 rounds): v (8 words) + w (80 words) → 8 words
```

连标准号都没写。`tooltipStandardBlocks()` 按 `standardNumberRe` 过滤，所以这块从建索引起就不可能进 L2；而 03-MessageExpansion 与 04-Compression 的「项目映射」（L1）都点名了它。

这与 S9 的 `cmac_mac` 同类：**L1 承认它实现本页，L2 永远看不见**。区别是那次靠肉眼核 L2 明细发现，这次是拿守卫范围与块族对账发现的。

## 2. 原文依据（回原文取，不凭印象）

FIPS 180-4 §6.4.2 与 §6.2.2 同构，四个编号步骤：

1. 准备消息调度 `Wt`（0 ≤ t ≤ 79）；
2. 用 `H(i−1)` 初始化 a..h；
3. t = 0..79 的 80 轮 `T1/T2` 与工作字轮转；
4. 工作字加回 `H(i)`。

`hash_sha512_compress(v, w)` 的 `w` 是已展开的调度，所以锚点写 `§6.4.2 steps 2–4`，与 `hash_sha256_compress` 的 `§6.2.2 steps 2–4` 同口径。

## 3. 改动（两处源码）

| 文件 | 改动 |
|---|---|
| `src/blocks/sha512/blocks.ts` | `hash_sha512_compress` tooltip 尾部补 `— FIPS 180-4 §6.4.2 steps 2–4` |
| `scripts/p4-verdicts.ts` | 新增模块级 `SHA2_BLOCK_RE = /^hash_sha(?:224\|256\|384\|512)_/`；守卫从 `hash_sha256_*`（4 块）扩到族内 8 块；`sha256Status` → `sha2Status`（4/4 → 8/8，逐类列条款号）；自测 23 → 25 条 |

守卫失败时的报错会直接列出缺锚点的块名：

```
SHA-2 tooltip 锚点不全（7/8）：缺锚点的块进不了 L2，先补 FIPS 180-4 条款号——hash_sha512_compress
```

新增两条自测：

- `SHA-2 锚点守卫覆盖四变体且不含 SHA-3`：四个变体名都匹配、`hash_sha3_pad_text` 不匹配；
- `SHA-512 压缩块锚点与 §6.4.2 相交`：把新 tooltip 原文喂给 `clauseIntersection`，断言与 `§6.2.2、§6.4.2` 有交集。

## 4. 结果

逐字段 diff（脚本递归比对，非目测）：

| 产物 | 差异处 | 内容 |
|---|---:|---|
| `p4/verdicts.json` | 20 | 摘要池 7→8；01-SHA2 L2 `3→4`；05-Digest L2 `2→3`；`sha256Status`→`sha2Status` 与文案 5 处 |
| `p4/verdicts-sp800-38b-cmac.json` | 0 | 逐字节不变 |
| `p4/verdicts-sp800-38c-ccm.json` | 0 | 逐字节不变 |

新增的两条命中都由 `hash_sha512_compress` 提供：

| 条目页 | 命中条款 | 交集 |
|---|---|---|
| 01-SHA2 | `hash_sha512_compress` | §6.4.2 ∩ §6.4 |
| 05-Digest | `hash_sha512_compress` | §6.4.2 ∩ §6 |

不变的量：三档 `build=1 / partial=3 / missing=1`、`evidenceLayers={L1:5}`、`gaps=11`、`clausesWithSameVariantL2=4`、02/03/04 的 L2 命中。

## 5. 一个必须写下来的副作用

补锚点同时改变了 BM25 排序：`inputs.tooltipStandardPool.size` 7→8，01-SHA2 的 L2 块序也变了（`hash_sha512_compress` 现在排在 `hash_sha512_hash` 之前）。

也就是说 **tooltip 文本同时是检索语料**：补条款号不只放开闸门，还会改变 top-5 的成员与顺序。这次新进 top-5 的恰是这块，命中成立；但以后改 tooltip 文案要预期 L2 会动，不能假设「只是文案」。

## 6. 边界

- **03-MessageExpansion 仍 0 命中**：它的 top-5 是 `hash_hmac`／`pbkdf2` 一类，L1 点名的 `hash_sha256_compress`／`hash_sha512_compress` 根本没被检索到。这是检索层的问题，不是锚点层——要改就得定「L2 候选从 L1 的块出发，还是从独立查询出发」，属判据语义变更，须 owner 定。
- 历史脚本 `scripts/p4-compare-baseline.mjs` 是 S3 的一次性比对（硬断言差异恰为 6 处），在 S11 之后早就红了；本轮没动它，也没把它当门禁。

## 7. 门禁

```
p4-verdicts --self-test → 25/25
verdicts:index:check    → ok（hash 34fda432caa7c412）
docs:index:check        → ok
standards:check / split-check / formula-check / inventory → errors=0 / uncovered=0 / pages=239 / entries=229
vue-tsc / eslint        → 0 / 0
test:unit               → 213 文件 · 2176 通过 | 1 跳过
verify:all              → rc=0（模板 29/29、演示 60/60）
```
