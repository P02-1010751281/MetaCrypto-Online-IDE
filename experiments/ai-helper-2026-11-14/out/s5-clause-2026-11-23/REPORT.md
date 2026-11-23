# S6：CMAC 条目页补条款号 + CCM 附录号口径显式化

日期：2026-11-23 下午（接 RESULTS §150.4）
执行：子代理 `s6-clause` 起手即中断（只建了 `baseline/` 快照，零代码零文档改动），**lead 接管完成**。

## 1. 结论先说

1. **七处「标准定位」补成条款号**，其中两处是**事实错误**（引了错条款、甚至引了标准里不存在的条款）。
2. **CMAC 打开条款号闸门**：三条条款 tier 不变，01/02 的 L2 各自从 2 条收成 1 条（收掉的是 `cmac_mac`——它的 tooltip 只有标准号），03 的 L2 从 2 条变 0 条（`cmac_subkeys` 引 §6.1，与 03 的 §6.2 不同条）。
3. **CCM 不打开闸门**，改为在产物里逐块记附录号 + 一句口径说明。理由不是「懒」：**实测**打开后 L2 从 4/3/4/3 掉到 1/0/0/0，那是换口径不是变准。
4. FIPS 180-4 的 `anchors.json` 与 `verdicts.json` **逐字节不变**（sha256 与改前相同）。

## 2. 两处原文事实错误（本轮改正）

| 页 | 原写法 | 实际 | 证据 |
|---|---|---|---|
| `sp800-38b-cmac/03-MAC.md` | `CMAC — CBC-MAC 与标签输出原语`（无条款号） | §6.2 MAC Generation | SP 800-38B 目录：6.1 Subkey Generation / **6.2 MAC Generation** / 6.3 MAC Verification（`pdftotext` 行 178–180） |
| `sp800-38c-ccm/03-CBC-MAC.md` | `NIST SP 800-38C §6.3` | §6.1 步骤 1–4 | SP 800-38C **没有 §6.3**：目录只有 6.1 Generation-Encryption、6.2 Decryption-Verification；CBC-MAC = §6.1 步骤 1（格式化）→ 2（`Y0=CIPH(B0)`）→ 3（链式）→ 4（`T=MSB(Yr)`） |

`§6.3` 这条不是笔误而是**指向了不存在的小节**：重跑 anchors 后 `entriesDeclaredSectionMissing` 由 **1 变 0**，这是该项被修正的机器证据。

## 3. 七处改动（`docs/standards/*/…md:8`）

| 页 | 改后「标准定位」 |
|---|---|
| cmac/01-CMAC | `NIST SP 800-38B §6.1–§6.3` |
| cmac/02-Subkeys | `NIST SP 800-38B §6.1` |
| cmac/03-MAC | `NIST SP 800-38B §6.2` |
| ccm/01-CCM | `NIST SP 800-38C §6.1–§6.2` |
| ccm/02-Formatting | `NIST SP 800-38C §6.1–§6.2（格式化与计数器块函数见 Appendix A.2–A.3）` |
| ccm/03-CBC-MAC | `NIST SP 800-38C §6.1 步骤 1–4（CBC-MAC 与标签）` |
| ccm/04-CTR | `NIST SP 800-38C §6.1 步骤 5–8（计数器模式加密）` |

`02-Formatting` 一开始写成 `Appendix A.2–A.3（…）`，实测让 anchors 从 2 个条款单元退化成 1 个（`standard-position` 解析不到附录号，回落到「原文位置」的 §6.1），故改成「正文号 + 括号注附录」。

## 4. 判据改动（`scripts/p4-verdicts.ts`）

1. 新增 `appendixNumbers(text)`：`§A.2` / `Appendix A.2.1` / `附录 C`，区间 `A.2–A.3` 展开。
   与 `clauseNumbers` 分离——附录号与正文号是**两套编号**（`§A.2` 的 2 不是 `§6.2` 的 2）。
2. `clauseMatch` 路径：`incomparable` 记录里补 `appendixClauses` 并给出「只引附录号、不同轴」的理由；`rejected` 同理。
3. `clauseMatch=false` 的路径（CCM）：新增 `l2.appendix`（逐块附录号）与 `l2.clauseStatus`（为什么不开闸门），
   避免「看着是命中、其实是附录」被静默吞掉。
4. `sp800-38b-cmac` 配置 `clauseMatch: true`。
5. 自测 7 → **12** 条（新增附录取号、附录区间、中文附录、附录不当正文号、跨轴不相交）。

## 5. 读数（lead 实跑）

```
$ node dist-verify/p4/p4-verdicts.js --self-test
SELFTEST 12/12 passed

$ node scripts/p4-anchors.mjs --standard sp800-38b-cmac
ANCHORS ok entries=3 clauseUnits=5 clickable=5 sectionLevel=0 unresolved=0 mismatch=1 outsideSections=1
$ node scripts/p4-anchors.mjs --standard sp800-38c-ccm
ANCHORS ok entries=4 clauseUnits=6 clickable=6 sectionLevel=0 unresolved=0 mismatch=0 outsideSections=2

$ node scripts/build-verdicts-index.mjs && npm run verdicts:index:check
VERDICTS_INDEX 标准 3 / 条款 12 / 能搭 1 / 部分 9 / 不能 2 / 缺口 25 / 试点工程 3
VERDICTS_INDEX_CHECK ok（3 份标准 / 12 个条款 / 3 份试点工程 / hash 73563b40aa82c77e）

$ npm run standards:check → STANDARD_METADATA_SUMMARY entries=40 … errors=0
$ npm run standards:split-check / standards:formula-check → 无错
$ npm run docs:index:check → DOC_INDEX_CHECK ok
$ npx vue-tsc --noEmit → TSC_RC=0
$ npx eslint . → LINT_RC=0
```

`mismatch=1` 是 01-CMAC 的既有问题（`原文位置` 声明的行范围 550–752 起点不是小节标题行），改前就是 1，不是本轮引入。

## 6. 字段级 diff

### CMAC（`p4/verdicts-sp800-38b-cmac.json`）

| 条款 | tier/layer | L2 命中块 | L2 命中数 | incomparable | rejected | anchors 单元 |
|---|---|---|---|---|---|---|
| 01-CMAC | partial/L1 不变 | `cmac_subkeys`（原 `cmac_subkeys`+`cmac_mac`） | 2→1 | 0→1（`cmac_mac`） | 0 | 1→3 |
| 02-Subkeys | partial/L1 不变 | `cmac_subkeys`（原 +`cmac_mac`） | 2→1 | 0→1 | 0 | 1 |
| 03-MAC | partial/L1 不变 | 无 | **2→0** | 0→1（`cmac_mac`） | 0→1（`cmac_subkeys`：§6.1 vs §6.2） | 1 |

`counts.clausesWithSameVariantL2` 3→2；三档计数 `build=0 partial=3 missing=0`、`evidenceLayers` 全部不变。

### CCM（`p4/verdicts-sp800-38c-ccm.json`）

只有 `standardPosition` 与新增的 `l2.appendix`（每页 3 条）变了；L2 命中块数 4/3/4/3、tier、counts 全部不变。04-CTR 的 anchors 单元 2→1（原按「原文位置」的 §5.5+§6 展开，现按「标准定位」的 §6.1）。

### FIPS 180-4

`p4/anchors.json` 与 `p4/verdicts.json` **sha256 与改前完全相同**：

```
$ sha256sum -c .tmp-build/s6-clause/before.sha
anchors.json: 成功
verdicts.json: 成功
```

## 7. CCM 为什么不开闸门（实测，不靠推理）

探针：把 `sp800-38c-ccm` 的 `clauseMatch` 临时置 `true`（`MUTATION-PROBE` 注释），重建后跑：

```
VERDICT 01-CCM          L2=1
VERDICT 02-Formatting   L2=0
VERDICT 03-CBC-MAC      L2=0
VERDICT 04-CTR          L2=0
```

对比不打开的现状 `4/3/4/3`：**11 条命中只剩 1 条**。原因是结构性的——CCM 的块自述引 `§A.2` / `§A.3` / `§A.2.2`（格式化与计数器块函数在附录 A），条目定位是正文 `§6.1` / `§6.2`；两套编号交集恒空。清空不等于更准。

探针已回退（`grep -c MUTATION-PROBE scripts/p4-verdicts.ts` = 0），回退后复跑 CCM 回到 `4/3/4/3`。

## 8. 边界

- L2 仍是「块自述 + 闸门」，不是与标准逐行等价。
- CMAC 03-MAC 现在 L2 为空：`cmac_mac` 的 tooltip 没有条款号、`cmac_subkeys` 引的是 §6.1。档位仍由 L1 支撑 `partial`，没有为凑命中放宽。
- 附录号与正文号不同轴是**标准的结构事实**，补语料消不掉；要动只能改块 tooltip（属另一片，须 owner 点头）。

## 9. 下一候选

1. 给 `ccm_b0` / `ccm_cbc_mac` / `ccm_ctr` / `ccm_aad_len_prefix` 的 tooltip 补正文条款号（如「§6.1 步骤 1」），补齐后 CCM 才能用同一闸门——改块文案，须 owner 点头。
2. 01-CMAC 的 `原文位置` 行范围 550–752 起点不是标题行（既有 `anchorMismatch=1`），可改成 `§6.1–§6.3` 的 section 级锚点或 568–759 行区间。
3. CCM 若要「附录↔正文」双轴比对，需要先在判据里定义「附录 A 服务 §6.1 的哪一步」，那是判据语义变更。
