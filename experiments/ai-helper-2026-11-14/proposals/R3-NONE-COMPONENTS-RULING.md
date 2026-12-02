# R3 `none` 档 `components` 硬要求：裁定提案

> **状态：待 owner 裁定，未改任何代码。** 上游口径 `R3-TASK-SET-SPEC.md` §2.3。
> 取证脚本 `scripts/ai-helper-none-scan.ts`（只读，可复跑）；复跑向量见 §7。
> 本文不解除任何既有约束：`none` 题在 `components` 人工抽检落地前**仍只登记读数、不计通过率**。

## 1. 争议是什么

`none` 档要求 `components` **必填且至少 2 项**，校验器当场拒收少于 2 项的题。这条规则本意是
防「裸 `none` 变永远通过的假题」。实测撞上一个边界：

```text
$ npx tsx scripts/ai-helper-none-scan.ts      # 第 1 节
块数 < 2 的算法: falcon(1)  1/14
```

`falcon` 名下全库只有 1 块 `gauss_pmf`（离散高斯 PMF，`src/blocks/numtheory/multivariate.ts:131`），
没有签名/封装/解封装任何承载块。后果：

> 「Falcon 签名用哪个块」这类**最典型的后量子缺口**，一条都写不成合法的 `none` 题。

两种直觉处置——把阈值放宽到 1，或接受这类缺口进不了 `none` 档——都有代价。本文把代价量出来。

## 2. 实测：缺口有多大

```text
$ npx tsx scripts/ai-helper-none-scan.ts
索引块数: 358

=== 1. 每个算法名下的块数（absenceCorpus 口径，与缺席判定同源） ===
  falcon      1   gauss_pmf
  eddsa       2   eddsa_sign, eddsa_verify
  ecdsa       3   …
  …（14 个算法，升序）
块数 < 2 的算法: falcon(1)  1/14

=== 2. 报缺席的查询（14 算法 × 10 功能词） ===
报缺席合计 96 条；其中 existingBlocks < 2 的 9 条
  Falcon 密钥扩展用哪个块   function-missing  n=1  gauss_pmf
  Falcon 解封装用哪个块     function-missing  n=1  gauss_pmf
  …（共 9 条，全部 Falcon）
  按算法归并: falcon×9

=== 3. A 段阈值扫描 ===
existingBlocks 长度分布: 1项:9条  2项:8条  3项:8条  4项:16条  6项:55条（上限 6，右侧为封顶值）
  阈值 >=1: 满足 96/96 = 100.0%
  阈值 >=2: 满足 87/96 = 90.6%
  阈值 >=3: 满足 79/96 = 82.3%
```

三条读数：

| 事实 | 数值 |
| --- | --- |
| 受影响的算法 | 1 / 14（只有 falcon） |
| 受影响的缺席查询 | 9 / 96（9.4%） |
| 阈值降到 1 后的满足率 | **96/96 = 100%** |

## 3. 三条新证据，改变了判断

上一轮在 RESULTS §185.4 只记到「这是数据侧限制」。本轮补测出三条更硬的事实。

### 3.1 声明的 `components` 在运行期**不被消费**

`judgeNoneASegment()` 取的是运行期 `absence.existingBlocks`，不是题面声明的 `spec.components`。
把探针题 n01 的 `components` 换成与本算法无关的 AES/SM4 块，A 段读数**一字不变**：

```text
$ jq '.queries[0].expect.components=["aes_sub_bytes","sm4_sbox"]' \
     experiments/ai-helper-2026-11-14/out/none-probe-queries.json > /tmp/none-mismatch.json
$ npx tsx scripts/ai-helper-blocksearch.ts eval  experiments/…/none-probe-queries.json /tmp/track-orig.json
$ npx tsx scripts/ai-helper-blocksearch.ts eval  /tmp/none-mismatch.json                /tmp/track-mut.json
  none 档 A 段：满足 1/1        ← 两次完全相同

noneReadings 逐字段比对：
  declared  原=[pq_compress,…]  变异=[aes_sub_bytes,sm4_sbox]
  components 相同: True | satisfied 相同: True | absence 相同: True
```

`components` 只是 `declared` 字段的留档，不参与任何机器判定、不进 v2 报告的任何比率。

### 3.2 校验器不检查 `components` 是否属于点名算法

规格 §2.3 写「`components` 取该算法名下真实存在的块」，但校验器只查「块名在索引里」：

```text
$ npx tsx scripts/ai-helper-blocksearch.ts check-expect /tmp/none-mismatch.json
校验通过 2 题：blocks=1 demo=0 none=1      ← ML-KEM 的题，声明了 aes_sub_bytes / sm4_sbox 也放行
```

所以 `components >= 2` 这条硬要求**只约束数量，不约束归属**。它与「防假题」的目的是脱节的：
一个与题意无关但凑够 2 项索引块的声明，可以通过全部校验。

### 3.3 A 段的失败面只剩「算法名下 <2 块」⇒ 阈值降到 1 即恒真

把 3.1 与 §2 的分布合起来看：给定查询确实该报缺席，`satisfied` 等价于
「该算法名下已有块数 ≥ 2」。而 `absence` 本身要求算法名下至少 1 块（零块不做判定）。
于是：

> **阈值取 1，A 段在 96 条样本上 100% 满足——它唯一的失败面被消掉了。**

这不是「放宽一点」，是把 A 段变成恒真读数。下表是这条结论的直接形式：

| 阈值 | 满足 | 满足率 | 含义 |
| --- | --- | --- | --- |
| ≥1 | 96/96 | 100.0% | 恒真（条件于 `absence != null`） |
| ≥2 | 87/96 | 90.6% | 失败面 = 9 条 Falcon |
| ≥3 | 79/96 | 82.3% | 失败面更多，但阈值本身没有依据 |

补充一条常被忽略的读数：`existingBlocks` 上限是 `EXISTING_BLOCKS_LIMIT = 6`，
分布右侧「6 项:55 条」是**封顶值**，不是真实块数——因此任何 ≥7 的阈值都不可区分，
而 `ml-kem` 实际有 22 块。

## 4. 选项对照

| 选项 | 判据怎么变 | Falcon 类能否出题 | 实测代价 |
| --- | --- | --- | --- |
| **A 维持 ≥2** | 不变 | 不能 | 9 条最典型 PQC 缺口无档可放；后果是这三类缺口只能靠人工记录 |
| **B 全局放宽到 ≥1** | 一处改常量 | 能 | A 段变恒真（96/96），且对 13 个「有 ≥2 块」的算法也一并放宽——失败面白丢 |
| **C 按算法自适应 `min(2, N)`** | 阈值随算法现有块数 | 能 | 与 B 在本网格读数相同（96/96），但「有 ≥2 块却只列 1 项」仍判否——保住真失败面 |
| **D 换判据：组件非空且必须属于点名算法** | 数数量 → 判归属 | 能 | 能剔除 §3.2 那类假题；但同样使满足率变 100%（失败面只剩「列错算法」） |

**B 与 C 的表面读数相同，差别在失败面**：B 放弃了「算法有 2 块以上却只提示 1 个」这条
真实缺陷的检出，C 保留了它。D 与 C 不互斥——D 补的是归属维度，C 补的是数量维度。

## 5. 逐项开口（需 owner 裁定）

1. **Falcon 类缺口要不要能出 `none` 题？**
   要 → 必须放宽（B 或 C）。不要 → 维持 A，并把「Falcon 类缺口不进 `none` 档」写成规格边界。
2. **若放宽，取 B 还是 C？** 本文推荐 C（保失败面），但两者在本网格上读数相同，
   所以这条需要按「是否接受失败面归零」来定，不能靠读数定。
3. **校验器要不要加「`components` 必须属于点名算法」？**
   实测当前放行无关块（§3.2）。加这条会扩大校验器职责，规格 §4.2 的「能查/不能查」清单要同步改。
4. **A 段是否改判「输出列出的块 ⊆ 点名算法」**（允许 1 项）？
   这条与 3 互补：3 管出题期，4 管运行期。

## 6. 推荐

**推荐 C + 校验器归属检查（开口 2 取 C、开口 3 取「加」）。**

理由：阈值本意是「拒答时要给出 2 个可组合块」，它约束的是**提示的完整性**，不是**数据的丰度**。
Falcon 只剩 1 块时，列出这 1 块已经是它所能给的全部，判否等于惩罚数据本身。
而 C 只对「真的不足 2 块」的算法让步，「有 2 块却只列 1 块」照样判否——这是真实的提示缺陷。
归属检查则把 `components` 从装饰变成约束。

**但无论选哪个，有一件事必须先写进规格**：按现役实现，A 段在 96 条样本上最好也只能
读到 96/96。若不写明，这个 100% 会被读成「拒答质量已达标」，而它实际主要由索引丰度决定。

## 7. 可复跑向量

```bash
# ① 本节所有数字（只读，不改任何文件）
npx tsx scripts/ai-helper-none-scan.ts

# ② 声明值与运行期读数脱钩（§3.1）
jq '.queries[0].expect.components=["aes_sub_bytes","sm4_sbox"]' \
   experiments/ai-helper-2026-11-14/out/none-probe-queries.json > /tmp/none-mismatch.json
npx tsx scripts/ai-helper-blocksearch.ts eval experiments/ai-helper-2026-11-14/out/none-probe-queries.json /tmp/track-orig.json
npx tsx scripts/ai-helper-blocksearch.ts eval /tmp/none-mismatch.json /tmp/track-mut.json
# 期望：两次都打印「none 档 A 段：满足 1/1」；逐字段只有 declared 不同

# ③ 校验器放行无关 components（§3.2）
npx tsx scripts/ai-helper-blocksearch.ts check-expect /tmp/none-mismatch.json
# 期望：`校验通过 2 题：blocks=1 demo=0 none=1`（这正是缺陷：ML-KEM 题声明了 AES/SM4 块）
```

`/tmp` 输出不落仓库：探针 track 与正式基线同名前缀会让人误当基线。

## 8. 本提案不做的事

- **不改代码**：这是口径变更（校验器职责 + A 段判据），按项目纪律先出提案由 owner 裁定。
- **不动五套旧题集**：它们全是 `blocks` 档，`none` 档一条都没有，阈值怎么定都不影响其读数。
- **不解除 `none` 不计通过率**：解除条件仍是 `components` 人工抽检并记录抽检人与题号，
  与本文的阈值之争无关。
- **不把 Falcon 补块当成解法**：补 `falcon_sign` 等块属于「补缺口」的另一条线
  （`MISSING-BLOCK-RULING.md`），与评测口径不能混为一谈——而且补完之后该题按 §2.3 的
  `witness` 规则要**作废重出**，不是静默改判。
