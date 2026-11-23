# S16（2026-11-23 夜）：缺块清单对账 —— 「字节拼接块不存在」是错的，类型门放行 ≠ 语义成立

## 1. 起点

S15（§162）收尾时写下「`IntList→Bytes`、字节拼接、字节异或三块都不存在」，并把「补三块」列为待 owner 裁决项。
本轮动手核对 254 块索引，逐条验这三句。核之前先注意一个已知坑：本仓库按目录或块名 grep 判断能力已经错过两次，
所以这次直接读 `src/services/ai-helper/block-index.json` 的 254 条签名，再回 `src/blocks/` 读定义。

## 2. 对账结果

| 主张 | 索引实测 | 判 |
|---|---|---|
| 字节拼接块不存在 | `pq_byte_concat`：`A: Bytes × B: Bytes → Bytes`（FIPS 203 §5.2；`src/blocks/post-quantum/basic/operations.ts:30`） | **错** |
| `IntList→Bytes` 不存在 | 有两个：`pq_byte_encode`（固定 256 系数、按 d 位打包，d 只可选 1/4/5/10/11/12）、`hash_state_to_bytes`（32/64 位状态字大端串接）；逐字节的转换块确实没有 | 不精确 |
| 字节异或块不存在 | 名称含 `xor` 的块 0 个；`bit_operation` / `bit_expr_infix` 只处理 32-bit Number，不吃 Bytes | 成立 |

同一份仓库的 `proposals/P3-SCOPE.md:71` 早把 `pq_byte_concat` 登记为「memcpy / 字节拼接」的对应块，S15 与它自相矛盾。

## 3. 更有价值的那一半：类型门放行、语义不成立

CCM 的卡点原来记成「没有 IntList→Bytes」。真相是两个 IntList→Bytes 块**类型对得上、取值域对不上**，
画布类型门会放行——如果只看「连得上」，这三步会被误判成能搭。探针因此加了两条「预期通过但语义不成立」的用例，
把类型门判定与语义贴合分开记：

| 用例 | 边 | 运行时 | 含义 |
|---|---|---|---|
| `concat-intlist` | `ccm_counter_block`(IntList) → `pq_byte_concat.A`(Bytes) | BLOCKED | 拼接块在，但不收 IntList |
| `concat-bytes` | `mode_ecb_encrypt`(Bytes) → `pq_byte_concat.A`(Bytes) | CONNECTED | 正对照：Bytes×Bytes 拼接成立 |
| `encode-trap` | `ccm_counter_block`(IntList) → `pq_byte_encode.INPUT`(IntList) | CONNECTED | 类型放行、语义不成立 |
| `state-trap` | `ccm_counter_block`(IntList) → `hash_state_to_bytes.STATE`(IntList) | CONNECTED | 类型放行、语义不成立 |
| `concat-carry` | `pq_byte_encode`(Bytes) → `pq_byte_concat.A`(Bytes) | CONNECTED | 错值还能继续往后流进拼接 |

读数的形状变了：CCM 探针从 7 条用例涨到 12 条，其中 2 条是「允许连接但不是证据」。这条口径写进了
`scripts/p4-verdicts.ts` 的缺口文案与 `docs/standards/sp800-38c-ccm/02-Formatting.md` 的「核验与缺项」。

## 4. 改动

| 层 | 文件 | 内容 |
|---|---|---|
| 探针 | `scripts/p4-connect-probe.ts` | CCM 加 5 条用例（1 条拼接负对照、1 条拼接正对照、2 条语义陷阱、1 条错值续流），头注释写清「类型门放行不等于语义成立」 |
| 判据 | `scripts/p4-verdicts.ts` | CCM 02 s3/s5/s6、04 s2 的缺口文案改为索引事实；CMAC 02 的 `claimBoundaries` 去掉「画布没有字节拼接块」 |
| 文档 | `docs/standards/sp800-38c-ccm/02-Formatting.md` | 「核验与缺项」补一段：两个 IntList→Bytes 块类型能连、取值域不对，逐字节转换仍缺，拼接有 `pq_byte_concat` |
| 文档 | `docs/standards/sp800-38b-cmac/02-Subkeys.md` | 边界句改为「缺的是逐字节 IntList→Bytes；拼接有 `pq_byte_concat`（探针 `concat-bytes`）」 |
| 派生产物 | `p4/connect-probe-*.json`、`p4/verdicts-sp800-38*.json`、`p4/project-cmac/*.json`、`pilot-projects/sp800-38b-cmac.json`、`verdicts-index.json`、`out/doc-index.json`、`src/services/ai-helper/doc-index.json` | 全部重生成 |

## 5. 证据（本机实跑）

```text
$ node dist-verify/p4-connect/p4-connect-probe.js --standard sp800-38c-ccm
PROBE concat-intlist BLOCKED   src=IntList → pq_byte_concat.A=Bytes      PASS
PROBE concat-bytes   CONNECTED src=Bytes   → pq_byte_concat.A=Bytes      PASS
PROBE encode-trap    CONNECTED src=IntList → pq_byte_encode.INPUT=IntList PASS
PROBE state-trap     CONNECTED src=IntList → hash_state_to_bytes.STATE=IntList PASS
PROBE concat-carry   CONNECTED src=Bytes   → pq_byte_concat.A=Bytes      PASS
PROBE cases=12 blocked=5 allowed=7 pass=12 fail=0

$ node dist-verify/p4-connect/p4-connect-probe.js --standard sp800-38b-cmac
PROBE cases=5 blocked=2 allowed=3 pass=5 fail=0        # 与 S15 逐字节一致

$ node dist-verify/p4/p4-verdicts.js --self-test
SELFTEST 25/25 passed

$ node dist-verify/p4/p4-verdicts.js --standard sp800-38b-cmac   # 1/2/0 gaps=2（不变）
$ node dist-verify/p4/p4-verdicts.js --standard sp800-38c-ccm    # 0/3/1 gaps=8（不变）
$ node dist-verify/p4/p4-verdicts.js                             # 4/0/1 gaps=1（verdicts.json 逐字节不变）

$ node scripts/build-verdicts-index.mjs
VERDICTS_INDEX 3 标准 / 12 条款 / 能搭 5 / 部分 5 / 不能 2 / 缺口 11 / hash bba6cf734311d0a2
```

档位一处未动：`pq_byte_concat` 只收 Bytes，接不上 IntList 的三处仍判 internal。

## 6. 对「补块请裁」的影响（这轮最实际的产出）

S15 的待裁项写「补三块：IntList→Bytes、字节拼接、字节异或」。按本轮对账改为**两块**：逐字节
`IntList→Bytes` 与字节异或；字节拼接已有 `pq_byte_concat`，不必新建。另外新块不要在类型上与
`pq_byte_encode` / `hash_state_to_bytes` 混同——它们已经是 IntList→Bytes，类型门仍会放行错值，
块名与 tooltip 都必须写明「逐字节」。

## 7. 门禁

见 `commands.log`。收口读数：`verify:all` rc=0（模板 29/29、演示 60/60）、`test:unit` 215 文件全绿、
`vue-tsc` 0、`eslint` 0、`standards:check` errors=0、`standards:split-check` / `standards:formula-check` 通过、
`docs:check-links` broken=0、`docs:index` 语料 447 篇 hash `bae49f705c07899a`。
