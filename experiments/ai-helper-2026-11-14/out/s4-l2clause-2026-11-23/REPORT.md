# S4 A 线 L2 加条款号匹配：命中必须与条款的标准定位相交

- 任务：共享任务 `task-1`（并行批次第二轮 S4，`proposals/PARALLEL-BATCH-2-2026-11-23.md`）
- 日期：2026-11-23
- 写作用域：`scripts/p4-verdicts.ts`、`experiments/ai-helper-2026-11-14/p4/`、`src/services/ai-helper/verdicts-index.json`、本目录
- 结论：**完成**。FIPS 180-4 的五条条款按新判据重算：01/04/05 只认 `hash_sha256_compress`，02 认三个 pad 块，03 不再命中任何块（命中的填充块进入 `rejected`，无条款号的块进入 `incomparable`）。CMAC / CCM 两份产物与提交版本**逐字节相同**（sha256 见 §3）。

## 1. 做法

### 1.1 判据语义（`scripts/p4-verdicts.ts`）

L2 从

```text
L2 = 块 tooltip 含标准号 ∩ 同一查询 top5 BM25
```

收紧为

```text
L2 = 块 tooltip 含标准号
   ∩ tooltip 引用的条款号与条款「标准定位」的条款号有交集
   ∩ 同一查询 top5 BM25
```

- 条款号只认 `§` 前缀（`§5.1.1`、`§6.2.2`），标准号（`FIPS 180-4`、`SP 800-38B`）与附录编号（`A.2`）不会误入。
- 区间先展开再比：`§6.1–§6.7` → `6.1,6.2,…,6.7`。
- 交集按点分段前缀判定：`§5.1` 与 `§5.1.1`、`§6` 与 `§6.2.2` 视为相交；`§5.1.1` 与 `§6.2.2` 不相交。
- **不可比**：tooltip 只有标准号、没有条款号的块，进入 `evidence.l2.incomparable`，**不计入 `hit`**（不是默认算命中）。
- **否决**：条款号对不上（如 03 条款 `§6.2.2` 对填充块 `§5.1.1`）的块，进入 `evidence.l2.rejected`，附两端条款号与原因。
- **fail-closed**：开启条款比对的标准，若某条条款的「标准定位」解析不出条款号，直接抛错（不静默放行）。

新增三个导出纯函数 `clauseNumbers` / `clausesIntersect` / `clauseIntersection`（便于以后加单测），并在脚本里加了 `--self-test`（7 条断言，见 §4）。

### 1.2 为什么按标准开关（`clauseMatch`）

条款号来源是条目的「标准定位」行（`anchors.entries[].standardPosition`，即 `docs/standards/<std>/*.md` 元数据表原文），这是任务允许的既有字段，没有新造数据源。

- `fips180-4-SHA2` 五条条款的「标准定位」都写了条款号：`§6.1–§6.7`、`FIPS 180-4 §5.1，§5.2`、`§6.2.2、§6.4.2`（×2）、`FIPS 180-4 §6` → 打开 `clauseMatch`。
- `sp800-38b-cmac` / `sp800-38c-ccm` 的「标准定位」是描述性文字（如「CMAC — 子密钥生成原语」「CCM — CTR 加密原语」），只有 CCM 02/03 两条带 `§6.1–§6.2`/`§6.3`；若强行开条款比对，CCM 的块 tooltip 引的是附录（`§A.2`/`§A.3`），与条目定位不相交，会把它们的 L2 证据整段清空——没有经裁决的替代口径。按任务硬约束「CMAC/CCM 产物逐字节不变」，**这两份不启用**（`clauseMatch` 缺省 false），其 L2 语义保持原样；报告中显式记为「不可比」（§6）。

### 1.3 产物字段（只对 FIPS 生效）

`evidence.l2` 新增/变化：

| 字段 | 含义 |
|---|---|
| `hit` | 现在只由**可比且相交**的块决定 |
| `clausePosition` | 本条款「标准定位」原文 |
| `blocks[].clause` | 该块的 `blockClauses` / `positionClauses` / `intersection`（逐对写出哪个条款号对上哪个定位） |
| `incomparable[]` | tooltip 无条款号的块（`blockType` / `tooltip` / `reason`），不计命中 |
| `rejected[]` | 条款号对不上的块（含两端条款号与 `reason`） |
| `note` | 新判据的文字说明 |

`rules.evidence` 改为「L1 映射块名 > L2 tooltip 标准号 ∩ 条款号交集 ∩ BM25 候选 > L3 BM25 候选（只作候选）」，并新增 `rules.l2Clause` 写清判定规则。

## 2. 字段级 diff

对比对象：**改前工作区**（§148 状态，`baseline/verdicts.json`，sha `61d47c91…`）与**改后**（`p4/verdicts.json`，sha `6c43626f…`）。完整 unified diff 见 `fips-l2-diff.patch`（+151/−29 行）。

### 2.1 每条条款的 L2

| 条款 | 改前 L2 命中 | 改后 L2 命中 | 改后不可比 | 改后否决 | `l2.hit` |
|---|---|---|---|---|---|
| 01-SHA2 | compress, sha224_hash, sha512_hash | **compress**（`6.2.2`↔`6.2`） | sha224_hash, sha512_hash | — | true |
| 02-Padding | pad_text, pad, pad_hex, sha512_pad | **pad_text, pad, pad_hex**（`5.1.1`↔`5.1`） | sha512_pad | — | true |
| 03-MessageExpansion | sha224_hash, **pad_text** | **（空）** | sha224_hash | **pad_text**（`5.1.1` vs `6.2.2/6.4.2`） | **true → false** |
| 04-Compression | compress, sha224_hash, sha512_hash | **compress**（`6.2.2`↔`6.2.2`） | sha224_hash, sha512_hash | — | true |
| 05-Digest | compress, sha224_hash | **compress**（`6.2.2`↔`6`） | sha224_hash | — | true |

### 2.2 全局字段

| 字段 | 改前 | 改后 | 原因 |
|---|---|---|---|
| `rules.evidence` | `… L2 tooltip 标准号 ∩ BM25 候选 …` | `… L2 tooltip 标准号 ∩ 条款号交集 ∩ BM25 候选 …` | 判据语义改了 |
| `rules.l2Clause` | （缺失） | 新规则说明 | 让产物自述可复核 |
| `counts.clausesWithSameVariantL2` | 5 | **4** | 03 失去唯一同变体命中（pad_text 被判否决） |
| `counts.build/partial/missing` | 1/3/1 | 1/3/1 | 未变（档位规则未动） |
| `counts.evidenceLayers` | `{L1:5,…}` | `{L1:5,…}` | 未变（五条都有 L1 证据，03 不会掉到 L3） |
| `counts.gaps` | 11 | 11 | 未变 |
| `clauses[i].evidence.l2.hit` | 01–05 全 true | 03 为 false，其余 true | 03 的可比命中为空 |
| `evidence.l2.note` | 「标准号取自块 tooltip…」 | 新判据说明 | 文案 |

**没有变的**：`tier` / `tierReason` / `evidenceLayer` / `steps` / `anchors` / `gaps` / `standardPosition` / L3 的 `top5` 与 `query`。即三档档位规则、条款分解与检索查询均未改动。

## 3. 三份产物前后 sha256

| 产物 | 提交版（HEAD） | 改前工作区 | 改后工作区 |
|---|---|---|---|
| `p4/verdicts.json` | `0f7017f0c6824703934a2c0fa258acf1bc692c92ffa644b7e154169ae279fe06` | `61d47c91714bfafdcca827a999eea9613019a8cde2a9afd695353c3985ecef58` | `6c43626f8f1736c1024dd6e09007d19fbc9e732f2402cba1a244bd41613d09ee` |
| `p4/verdicts-sp800-38b-cmac.json` | `e1fa31457e212865c837b2e557f59a7bcca1da22fd8f4abf95cd7dd810a2b103` | 同左 | **同左（逐字节不变）** |
| `p4/verdicts-sp800-38c-ccm.json` | `f9e27a98ebed5482036d8ead27d278d5e675eb29c569fc5151a7fd508bdda78b` | 同左 | **同左（逐字节不变）** |
| `src/services/ai-helper/verdicts-index.json` | — | 见 `commands.log` | `9e439650255776e33baa2d3e4d7df6242963f04b43b864e4671086f861f50c83` |

> 「改前工作区」= 本轮改代码前、用未改动脚本实跑三份标准得到的产物（`baseline/`）。FIPS 的 HEAD→改前差异是 §148 遗留的未提交改动（tooltip 锚点 + 池 3→7），不是本切片。

## 4. 命令与真实输出

完整日志：`commands.log`（含构建、自检、三份标准、恢复、索引）。关键片段：

```text
$ TMPDIR=$PWD/.tmp-build/s4 AIVERIFY_ENTRY=scripts/p4-verdicts.ts AIVERIFY_OUTDIR=dist-verify/p4 npx vite build --config vite.verify.config.ts
dist-verify/p4/p4-verdicts.js  37.07 kB │ gzip: 12.24 kB
✓ built in 56ms
BUILD_RC=0

$ node dist-verify/p4/p4-verdicts.js --self-test
SELFTEST ok   clauseNumbers 单点
SELFTEST ok   clauseNumbers 区间展开
SELFTEST ok   clauseNumbers 列表
SELFTEST ok   clauseNumbers 无条款号
SELFTEST ok   §5.1 与 §5.1.1 相交
SELFTEST ok   §6.2.2 与 §6.1–§6.7 相交
SELFTEST ok   §5.1.1 与 §6.2.2 不相交
SELFTEST 7/7 passed

$ node dist-verify/p4/p4-verdicts.js --standard fips180-4-SHA2
VERDICT 01-SHA2                missing  layer=L1 steps=0/1 canvas, L1=4 L2=1 L3top5=hash_sha256_compress,hash_sha224_hash,hash_sha512_compress
VERDICT 02-Padding             build    layer=L1 steps=4/4 canvas, L1=4 L2=3 L3top5=hash_sha256_pad_text,hash_sha256_pad,hash_sha256_pad_hex
VERDICT 03-MessageExpansion    partial  layer=L1 steps=0/2 canvas, L1=2 L2=0 L3top5=hash_hmac,pbkdf2,pbkdf2_f
VERDICT 04-Compression         partial  layer=L1 steps=1/4 canvas, L1=2 L2=1 L3top5=hash_sha256_compress,hash_sha224_hash,hash_hmac
VERDICT 05-Digest              partial  layer=L1 steps=1/3 canvas, L1=2 L2=1 L3top5=hash_sha256_compress,hash_sha224_hash,hash_sha512_compress
VERDICTS build=1 partial=3 missing=1 layers={"L1":5,"L2":0,"L3":0,"none":0} gaps=11
RC=0

$ node dist-verify/p4/p4-verdicts.js --standard sp800-38b-cmac
VERDICT 01-CMAC                partial  layer=L1 steps=3/4 canvas, L1=1 L2=2 L3top5=cmac_mac,cmac_subkeys,hash_hmac
VERDICT 02-Subkeys             partial  layer=L1 steps=1/4 canvas, L1=3 L2=2 L3top5=cmac_mac,cmac_subkeys,hash_hmac
VERDICT 03-MAC                 partial  layer=L1 steps=7/8 canvas, L1=1 L2=2 L3top5=cmac_mac,ccm_cbc_mac,cmac_subkeys
VERDICTS build=0 partial=3 missing=0 layers={"L1":3,"L2":0,"L3":0,"none":0} gaps=6
RC=0

$ node dist-verify/p4/p4-verdicts.js --standard sp800-38c-ccm
VERDICT 01-CCM                 missing  layer=L1 steps=0/2 canvas, L1=3 L2=4 L3top5=cmac_mac,ccm_cbc_mac,ccm_ctr
VERDICT 02-Formatting          partial  layer=L1 steps=3/6 canvas, L1=4 L2=3 L3top5=ccm_b0,ccm_ctr,mode_ctr_encrypt
VERDICT 03-CBC-MAC             partial  layer=L1 steps=2/3 canvas, L1=2 L2=4 L3top5=ccm_cbc_mac,ccm_b0,cmac_mac
VERDICT 04-CTR                 partial  layer=L1 steps=2/4 canvas, L1=2 L2=3 L3top5=ccm_ctr,ccm_encrypt,mode_ctr_encrypt
VERDICTS build=0 partial=3 missing=1 layers={"L1":4,"L2":0,"L3":0,"none":0} gaps=8
RC=0

$ node scripts/build-verdicts-index.mjs
VERDICTS_INDEX src/services/ai-helper/verdicts-index.json 标准 3 / 条款 12 / 能搭 1 / 部分 9 / 不能 2 / 缺口 25 / 试点工程 3
INDEX_BUILD_RC=0

$ npm run verdicts:index:check
VERDICTS_INDEX_CHECK ok（3 份标准 / 12 个条款 / 3 份试点工程 / hash 9e439650255776e3）
INDEX_CHECK_RC=0
```

补充门禁（本切片自证，未跑 `verify:all`）：

```text
$ npx vue-tsc --noEmit            → TSC_RC=0
$ npx eslint scripts/p4-verdicts.ts → LINT_FILE_RC=0
$ npx vitest run tests/unit/verdicts-index.test.ts → 1 file / 11 tests passed（UNIT_RC=0）
```

## 5. 逐条验收

| 验收项 | 结果 | 证据 |
|---|---|---|
| 03 不再命中填充块 | ✅ | `03.evidence.l2.blocks=[]`，`pad_text` 在 `rejected`（`["5.1.1"]` vs `["6.2.2","6.4.2"]`），`hit=false` |
| 01 仍命中 `hash_sha256_compress` | ✅ | `01.evidence.l2.blocks=[compress]`，`intersection=[{block:"6.2.2",position:"6.2"}]` |
| 04 仍命中 `hash_sha256_compress` | ✅ | `intersection=[{block:"6.2.2",position:"6.2.2"}]` |
| 05 仍命中 `hash_sha256_compress` | ✅ | `intersection=[{block:"6.2.2",position:"6"}]` |
| 02 仍命中三个 pad 块 | ✅ | `pad_text`/`pad`/`pad_hex` 均在 `blocks`，`intersection=[{block:"5.1.1",position:"5.1"}]` |
| 无条款号的块显式标「不可比」 | ✅ | `hash_sha224_hash` / `hash_sha512_hash` / `hash_sha512_pad` 在 `incomparable`，不计命中 |
| 03 失去全部 L2 命中如实记录 | ✅ | `03.l2.hit=true → false`；档位仍由 L1 支撑（`partial` 未变） |
| CMAC/CCM 逐字节不变 | ✅ | 两份 sha256 与 HEAD 完全相同（§3）；改前/改后代码各跑一次产物**逐字节相同**（两者 `blockTypes` 同为 245） |
| 三档档位规则未改 | ✅ | `counts.build/partial/missing`、`evidenceLayer` 全部未变 |

## 6. CMAC / CCM 的「不可比」与逐字节不变

1. **为什么不开条款比对**：两份标准的条目「标准定位」不是条款号（`CMAC — 子密钥生成原语` 等）；CCM 的块 tooltip 引附录（`§A.2`/`§A.3`），与条目定位（`§6.1–§6.2`/`§6.3`）不相交。若套用同一判据，CCM 的 L2 会整段清空，且没有经 owner 裁决的替代口径——这不是本切片可以单方面改的语义。
2. **它们的 L2 按新规则怎么看**：产物保持原语义（`clauseMatch=false`），但按任务要求，这些块在**新判据下是「不可比」**：`cmac_mac`、`ccm_encrypt` 等 tooltip 只有标准号，没有条款号，**不能读成条款级命中**。这一条写进本报告与复跑说明，避免以后把它们的 L2 当条款证据。
3. **逐字节证明**：
   - 改前代码跑出的 CMAC/CCM：`e592476e…` / `b3880acc…`；
   - 改后代码跑出的 CMAC/CCM：`e592476e…` / `b3880acc…`（`diff` 无输出）；
   - 两者与提交版只差 `inputs.blockTypes`（224→245 的**既有输入漂移**，§146.3 已记同类），故已把这两份产物恢复为提交字节：工作区 sha256 = HEAD sha256（§3、`commands.log`）。
4. **复跑注意（必须知道）**：直接重跑三份标准会把 CMAC/CCM 的 `inputs.blockTypes` 从 224 写成 245（与本切片无关的输入漂移），此时 `verdicts:index:check` 会红。要么按 §8 恢复这两份产物，要么接受漂移后重跑 `node scripts/build-verdicts-index.mjs` 并由 owner 决定是否入库。

## 7. 边界与未做项

- **「逐步可回链」仍不成立**：本轮只做到「L2 命中的块，其 tooltip 条款号与条款标准定位相交」；tooltip 仍是块自述，不等于与标准逐行等价（`semantic_equivalence` 仍 `unverified`）。
- **03 的 L2 变成空**：这是判据收紧的真实结果，不是数据缺失；03 的档位仍由 L1（`hash_sha256_compress` 的映射证据）支撑为 `partial`，没有为凑数放宽。
- **CMAC/CCM 未纳入条款比对**：原因见 §6.1；若要纳入，需要先把两份条目页的「标准定位」补成可比的条款号（会改语料，属扩面），或由 owner 裁决「附录 → 条款」映射。
- **没有新增单测文件**：写作用域只有 `scripts/p4-verdicts.ts` 与 `p4/`、`verdicts-index.json`，故用 `--self-test` 覆盖纯函数；三个函数已 `export`，以后可在 `tests/unit/` 直接引用。
- **未跑 `verify:all`、未写 `RESULTS.md`、未提交**：按要求留给 lead 合并与整树复跑。
- 未改块 tooltip、未改三档档位规则、未新增标准、未碰他人 5 处未提交改动。

## 8. 复跑

```bash
export TMPDIR=$PWD/.tmp-build/s4
AIVERIFY_ENTRY=scripts/p4-verdicts.ts AIVERIFY_OUTDIR=dist-verify/p4 \
  npx vite build --config vite.verify.config.ts
node dist-verify/p4/p4-verdicts.js --self-test
node dist-verify/p4/p4-verdicts.js --standard fips180-4-SHA2
node dist-verify/p4/p4-verdicts.js --standard sp800-38b-cmac
node dist-verify/p4/p4-verdicts.js --standard sp800-38c-ccm
# 保住 CMAC/CCM 的提交字节（否则下一条会因 blockTypes 224→245 输入漂移而红）
git checkout -- experiments/ai-helper-2026-11-14/p4/verdicts-sp800-38b-cmac.json \
                experiments/ai-helper-2026-11-14/p4/verdicts-sp800-38c-ccm.json
node scripts/build-verdicts-index.mjs
npm run verdicts:index:check
npx vue-tsc --noEmit
```

## 附：本目录文件

| 文件 | 内容 |
|---|---|
| `REPORT.md` | 本报告 |
| `commands.log` | 构建 / 自检 / 三份标准 / 恢复 / 索引的完整真实输出 |
| `baseline/verdicts*.json` | 改前代码实跑的三份产物（字段级对比基线） |
| `regen/verdicts-sp800-38*.json` | 改后代码实跑、随后被恢复前的 CMAC/CCM 副本（证明只差 `inputs.blockTypes`） |
| `fips-l2-diff.patch` | FIPS 改前 → 改后的 unified diff（+151/−29） |
