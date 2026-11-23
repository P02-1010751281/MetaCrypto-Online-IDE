# S15（2026-11-23 夜）：CMAC 02-Subkeys 改判 build —— 把 §78 的转换块接回判据

## 1. 起点：一条已经不成立的缺口

`scripts/p4-verdicts.ts` 的 CMAC 步骤表里，`02-Subkeys` 的 s1–s3 仍写 internal，理由是
「**224 块**里没有 Bytes→IntList 转换块」。事实是：

- §78（2026-11-19）已落地 `data_bytes_to_int_list`，并双语言核对 L→K1→K2 与 RFC 4493 §4 逐字节相同；
- 当前块索引是 **254** 块，不是 224；
- 探针 `connect-probe-sp800-38b.json` 自 §55.3 之后没重跑过，仍是旧结论文本。

判据与块仓库就这样脱节了四天。本轮不改块、不改生成器，只把物证接回判据。

## 2. 改动

| 层 | 文件 | 内容 |
|---|---|---|
| 探针用例 | `scripts/p4-connect-probe.ts` | 新增 `subkey-l-convert`（`mode_ecb_encrypt`→`data_bytes_to_int_list`，allowed）、`subkey-double`（`data_bytes_to_int_list`→`cmac_double`，allowed）、CCM 的 `counter-convert`（`ccm_counter_block`→`data_bytes_to_int_list`，blocked）；原 `subkey-l`/`subkey-K`/`counter-ecb` 保留为负对照 |
| 判据 | `scripts/p4-verdicts.ts` | CMAC 02 s1–s3 internal→canvas，缺口文案改为事实；残留边界移进 `claimBoundaries`；CCM 02/04 去掉过期读数（「224 块」），写明 §78 的块是反方向 |
| 文档 | `docs/standards/sp800-38b-cmac/02-Subkeys.md` | 映射节补「画布可逐步拼出 L→K1→K2」段，含探针用例名与残留边界 |
| 单测 | `tests/unit/verdicts-index.test.ts` | CMAC 0/3/0 → 1/2/0；totals 4/6/2/15 → 5/5/2/11；头注释同步 |
| 派生产物 | `p4/verdicts-*.json`、`p4/connect-probe-*.json`、`p4/project-cmac/*.json`、`src/services/ai-helper/pilot-projects/sp800-38b-cmac.json`、`src/services/ai-helper/verdicts-index.json` | 全部重生成 |

CMAC 试点工程重生成时顺带同步了 §151 之后漂移的锚点（§6 → §6.1–§6.3 展开单元），属于同一次派生产物刷新。

## 3. 证据（本机实跑）

```text
$ node dist-verify/p4-connect/p4-connect-probe.js --standard sp800-38b-cmac
PROBE subkey-l        BLOCKED   src=Bytes   → cmac_double.X=IntList     PASS
PROBE subkey-l-convert CONNECTED src=Bytes  → data_bytes_to_int_list.BYTES=Bytes PASS
PROBE subkey-double   CONNECTED  src=IntList → cmac_double.X=IntList    PASS
PROBE subkey-K        BLOCKED    src=IntList → cmac_subkeys.KEY=Bytes   PASS
PROBE mac-key         CONNECTED  src=Bytes   → cmac_mac.KEY=Bytes       PASS
PROBE cases=5 blocked=2 allowed=3 pass=5 fail=0

$ node dist-verify/p4-connect/p4-connect-probe.js --standard sp800-38c-ccm
PROBE counter-ecb     BLOCKED    IntList → mode_ecb_encrypt.DATA=Bytes  PASS
PROBE counter-convert BLOCKED    IntList → data_bytes_to_int_list.BYTES=Bytes PASS
PROBE cases=7 blocked=4 allowed=3 pass=7 fail=0

$ node dist-verify/p4/p4-verdicts.js --self-test
SELFTEST 25/25 passed

$ node dist-verify/p4/p4-verdicts.js --standard sp800-38b-cmac
VERDICT 01-CMAC      partial  steps=3/4 canvas
VERDICT 02-Subkeys   build    steps=4/4 canvas
VERDICT 03-MAC       partial  steps=7/8 canvas
VERDICTS build=1 partial=2 missing=0 gaps=2

$ node dist-verify/p4/p4-verdicts.js --standard sp800-38c-ccm
VERDICTS build=0 partial=3 missing=1 gaps=8        # 档位不变

$ node dist-verify/p4/p4-verdicts.js
VERDICTS build=4 partial=0 missing=1 gaps=1        # FIPS 180-4 不变

$ node scripts/build-verdicts-index.mjs
VERDICTS_INDEX 3 标准 / 12 条款 / 能搭 5 / 部分 5 / 不能 2 / 缺口 11 / hash fab24adebda440dc

$ node dist-verify/p4/p4-typecheck.js
P4_TYPECHECK PASS；unknown 未验证
```

`verdicts.json`（FIPS 180-4）在重跑后**逐字节不变**：`git diff --numstat` 对它是空的。

## 4. 边界

- **机器候选仍是机器候选**：02 的「能搭」只说明该条四步都能在画布上找到块；语义等价未验证，界面上的
  人签核仍是必需项，不得把 tier 说成「已覆盖」。
- **没补反向转换与拼接**：加倍链产物是 IntList，接回只收 Bytes 的入口（`cmac_subkeys.KEY`、§6.2 的最后块
  掩码）仍需 IntList→Bytes 与字节拼接，探针 `subkey-K` 仍被拒。要让 01/03 也升档，缺的是这三类通用构件
  （IntList→Bytes、字节拼接、字节异或），属新增块，不在本轮。
- **CCM 仍 0/3/1**：同样卡在 IntList→Bytes 与拼接/异或，§78 的块是反方向。
- **未提交**：commit 需 owner 指示。

> **后续更正（S16，2026-11-23 夜）**：本报告第 4 节说「字节拼接块不存在」是错的——
> `pq_byte_concat`（Bytes×Bytes→Bytes）一直在画布上。按 254 块索引对账后，待补清单从「三块」改为
> 「两块」（逐字节 `IntList→Bytes`、字节异或）。详见 [S16 报告](../s16-missing-block-audit-2026-11-23/REPORT.md)
> 与 RESULTS §163；本节原文保留作当时的记录，不改写。

## 5. 门禁

见 `commands.log`。收口读数：

```text
docs:index          corpus 447 篇 · hash 0121ccfc746c2385
verify:all          rc=0（模板 29/29、演示 60/60）
test:unit           215 文件 · 2189 通过 | 1 跳过
vue-tsc --noEmit    rc=0
eslint .            rc=0（0 error / 0 warning）
p4 self-test        25/25
verdicts:index:check ok（hash fab24adebda440dc）
standards:check     errors=0
docs:check-links    broken=0
```

一次过程记录：第一轮 `test:unit` 与 `docs:index` 并发跑，`doc-search.test.ts` 的
「与 docs 语料同步」用了刚被重写的旧索引（781e…）而红；`docs:index` 完成后单跑该文件 24/24、
整树单跑 215/215 全绿。这不是语料漂移，是并发读写同一份索引。

### 变更面

```text
experiments/.../p4/connect-probe-sp800-38b.json
experiments/.../p4/connect-probe-sp800-38c-ccm.json
experiments/.../p4/project-cmac/cmac-rfc4493.project.json
experiments/.../p4/verdicts-sp800-38b-cmac.json
experiments/.../p4/verdicts-sp800-38c-ccm.json
experiments/.../RESULTS.md（§162）
experiments/.../out/doc-index.json、src/services/ai-helper/doc-index.json（docs 语料变了）
scripts/p4-connect-probe.ts
scripts/p4-verdicts.ts
docs/standards/sp800-38b-cmac/02-Subkeys.md
src/services/ai-helper/pilot-projects/sp800-38b-cmac.json
src/services/ai-helper/verdicts-index.json
tests/unit/verdicts-index.test.ts
experiments/.../out/s15-cmac-tier-2026-11-23/{REPORT.md,commands.log}
```

CMAC 试点工程的 `files[].workspace` 两份负载逐字节未变（1977 / 11776 字符），变化的只有
`anchors` / `coverage` / `verdicts` 三段元数据，所以 `verify-project-readings-cmac.json` 的生成指纹仍然有效。


