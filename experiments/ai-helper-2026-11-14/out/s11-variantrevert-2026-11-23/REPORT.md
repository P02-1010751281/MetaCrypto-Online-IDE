# S11（2026-11-23 晚）：撤掉标准级变体闸门（S10 的判据前提被 L1 证据推翻）

## 1. 怎么发现的

继续 S10 时，为确定下一片工作去向，先核了五个 FIPS 条目页的「项目映射」段（也就是 L1 的来源）。结果五页**各自都点名了 SHA-224/512 的块**：

| 条目页 | 项目映射里点名的变体块 | 条文位置 |
|---|---|---|
| 01-SHA2 | `hash_sha224_hash`、`hash_sha512_hash` | `§6.1–§6.7` |
| 02-Padding | 「SHA-512 路径使用 `hash_sha512_pad`」 | `§5.1，§5.2` |
| 03-MessageExpansion | `hash_sha512_compress` | `§6.2.2、§6.4.2` |
| 04-Compression | `hash_sha224_hash` | `§6.2.2、§6.4.2` |
| 05-Digest | `hash_sha224_hash`、`hash_sha512_hash` | `§6` |

而 S10 的变体闸门把这些块全部拒在 L2 之外。于是同一份 `verdicts.json` 里出现自相矛盾的两条：

- `evidence.l1.blocks` 说「02-Padding 的实现块包含 `hash_sha512_pad`」；
- `evidence.l2.rejected` 说「`hash_sha512_pad` 属 SHA-512 变体，本条款只认 SHA-256 路径，不计证据」。

## 2. 错在哪：把「tier 模型的口径」当成了「页面的口径」

S10 的依据是 FIPS 步骤模型只写 SHA-256 路径（`≡ 448 (mod 512)`、64 轮、32-bit IV），这本身没错——但它说的是**档位模型的范围**，不是**页面的覆盖范围**。条目页的标准定位与项目映射都是家族级，页面确实覆盖 224/384/512。

更关键的一点：**FIPS 180-4 的条款号本身已经分离了变体**。§6.2.2 是 SHA-256 哈希计算、§6.4.2 是 SHA-512 哈希计算、§6.3 是 SHA-224。所以「这是哪条变体路径的块」这件事，条款轴已经答完了；再叠一层标准级变体过滤，等于用第二套、更粗的口径去覆盖第一套更精确的结论——这正是它和 L1 打架的原因。

## 3. 修法

- 撤掉 L2 里的变体拒绝分支（连同 `StandardConfig.variantLabel`）。
- 变体改为**纯描述字段**：`l2.blocks[]` 与 `l2.rejected[]` / `l2.incomparable[]` 逐块记 `variant`（`SHA-224/256/384/512`，块名无变体号的 CMAC/CCM 不写该字段）。`sameVariant` 恢复原本的含义——不再恒为 `true`。
- 三条块 tooltip 的条款号（S10 加的 §6.3 / §5.1.2 / §6.4.2、§6.5）**保留**：这正是让它们能被条款轴正确比较的前提，也是 owner 选项 3 的原意。
- 自测 23 条改写 3 条：从「变体闸门只放行 256」改为「FIPS 条款号本身分离变体」「变体块按条款号参与 L2」。

## 4. 结果

L2 命中（S10 → S11）：

| 条目页 | S10 | S11 | 新命中 |
|---|---|---|---|
| 01-SHA2 | 1 | **3** | `hash_sha224_hash`(§6.3∩§6.3)、`hash_sha512_hash`(§6.4.2∩§6.4、§6.5∩§6.5) |
| 02-Padding | 3 | **4** | `hash_sha512_pad`(§5.1.2∩§5.1) |
| 03-MessageExpansion | 0 | 0 | —（`hash_sha224_hash` 的 §6.3 与 §6.2.2/§6.4.2 真不交集，仍拒） |
| 04-Compression | 1 | **2** | `hash_sha512_hash`(§6.4.2∩§6.4.2) |
| 05-Digest | 1 | **2** | `hash_sha224_hash`(§6.3∩§6) |

02-Padding 的 L2 命中现在与它的项目映射**逐块一致**（四个块全中）。三档计数、`evidenceLayers`、`gaps`、`clausesWithSameVariantL2`（仍为 4）都不变。

CMAC/CCM 仍只有 `note` 文案变化（3 处 / 4 处），语义 0 变化。

## 5. 门禁

```
p4-verdicts --self-test → 23/23
verdicts:index:check    → ok（hash 2ddfa681a3cf326e）
docs:index:check        → ok
standards 四门禁        → errors=0 / uncovered=0 / pages=239 / entries=229
vue-tsc / eslint        → 0 / 0
test:unit               → 213 文件 · 2176 通过 | 1 跳过
verify:all              → rc=0（模板 29/29、演示 60/60）
```

## 6. 教训

设一条新闸门之前，先把**它要覆盖的那一层的上游证据**核一遍。S10 只核了「模型是不是 256-only」，没核「页面映射里有没有变体块」，于是闸门把 L1 已经承认的证据拒掉了。判据层之间的口径必须互相可读：L1 认的块，L2 不应因为一条更粗的轴就否认。

余下边界不变：要让 64 位路径的**档位**也成立，仍需给步骤模型补 80 轮 / 1024-bit 分组那一套；那属档位层，不是证据层的活。
