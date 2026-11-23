# S7（2026-11-23）：CCM 条款号闸门打开 + CMAC 条目页锚点精确化

用户裁决：只提交本线；CCM 闸门「开」；01-CMAC 锚点按最精准方案修。

## 1. 改了什么

### 1.1 CCM 块 tooltip 补正文步骤号（5 个块）

| 块 | 原 tooltip 依据 | 现 tooltip 依据 | 原文出处 |
|---|---|---|---|
| `ccm_encrypt` | 只有标准号 | `§6.1 步骤 1–8` | 提取稿 `00-Standard-Source.md` §6.1（行 592–644），Steps 1–8 |
| `ccm_b0` | `§A.2` | `§6.1 步骤 1`，布局见 `§A.2.1` | §6.1 步骤 1「Apply the formatting function … to produce the blocks B0…」；B0 布局见 A.2.1（行 770–820） |
| `ccm_counter_block` | `§A.3` | `§6.1 步骤 5`，布局见 `§A.3` | §6.1 步骤 5「Apply the counter generation function …」；计数器块布局见 A.3（行 868–897） |
| `ccm_cbc_mac` | `§A.2` | `§6.1 步骤 2–4`，格式化见 `§A.2` | §6.1 步骤 2–4（Y0=CIPHK(B0)；Yi=CIPHK(Bi⊕Yi-1)；T=MSBTlen(Yr)） |
| `ccm_ctr` | `§A.3` | `§6.1 步骤 6–8`，计数器块见 `§A.3` | §6.1 步骤 6–8（Sj=CIPHK(Ctrj)；S 拼接；C=(P⊕MSB(S))‖(T⊕MSB(S0))) |
| `ccm_aad_len_prefix` | `§A.2.2` | `§6.1 步骤 1`，编码见 `§A.2.2` | §6.1 步骤 1 的格式化函数；AAD 长度编码见 A.2.2（行 821–856） |

正文号与附录号**并列**写入，不互相替代：正文号用于闸门比较，附录号继续逐块记进产物 `l2.appendix`。

### 1.2 判据：CCM 打开 `clauseMatch`，新增 `recordAppendix`

`scripts/p4-verdicts.ts`：
- `sp800-38c-ccm` 配置加 `clauseMatch: true`、`recordAppendix: true`。
- 新增 `recordAppendix` 分支：闸门打开时仍在 `l2` 里逐块记 `appendix`（附录号）与 `clauseStatus`（口径说明），不因开闸门丢掉「实现细节在附录 A」这件事。
- 接口注释改写：原先写「SP 800-38C 保持关闭」的整段理由已失效，改为记录三份标准都已具备正文条款号。
- `--self-test` 新增 2 条：`块自述正文号与附录号并出`、`步骤区间不被当成条款区间`（防「§6.1 步骤 1–8」被误读成条款区间）。

### 1.3 01-CMAC「原文位置」改为三个精确行区间

原：`[提取稿 §6，行 550–752]`——起点 550 是 §5.5 的末句，终点 752 落在 §6.3 中间。

现：`[提取稿 §6.1，行 568–599]；[§6.2，行 600–712]；[§6.3，行 713–759]`。

依据：`00-Standard-Source.md` 第 568 行是 `6.1 Subkey Generation` 标题行、600 行是 `6.2 MAC Generation`、713 行是 `6.3 MAC Verification`、760 行是 `Appendix A: Length of the MAC`（即 §6.3 的最后一行是 759）。

为什么这是最精准的：`p4-anchors.mjs` 的判定要求「声明起点必须正好落在小节标题行上、且落在已解析小节跨度内」。三个区间与条目的三个条款单元一一对应，`matchesDeclared` 三个都为 true；改成 section 级反而会丢掉逐行锚点。

## 2. 证据（改前 / 改后）

### 2.1 anchors

| 产物 | 改前 | 改后 |
|---|---|---|
| `anchors-sp800-38b-cmac.json` | `mismatch=1 outsideSections=1` | `mismatch=0 outsideSections=0` |
| `anchors-sp800-38c-ccm.json` | sha `7de77549…` | 逐字节不变 |
| `anchors.json`（FIPS） | sha `cb5b4cb3…` | 逐字节不变 |

CMAC 三处 `matchesDeclared` 由 false 变 true（`verdicts-sp800-38b-cmac.json` 仅此 3 个字段变化，其它字段逐字节相同：diff 脚本比对差异字段数 = 3）。

### 2.2 裁决（L2 命中数）

| 条款 | 改前 L2 | 改后 L2 | 变化说明 |
|---|---|---|---|
| 01-CCM | 4 | 4 | 集合不变（ccm_cbc_mac / ccm_ctr / ccm_decrypt / ccm_encrypt） |
| 02-Formatting | 3 | 3 | 集合不变（ccm_b0 / ccm_ctr / ccm_aad_len_prefix） |
| 03-CBC-MAC | 4 | 3 | `ccm_decrypt` 被拒：tooltip 是 §6.2，本页定位是 §6.1 步骤 1–4 |
| 04-CTR | 3 | 3 | 集合不变（ccm_ctr / ccm_encrypt / ccm_cbc_mac） |

三档计数与 `evidenceLayers` 前后完全一致（`clauses 4 / build 0 / partial 3 / missing 1 / L1 4 / L2 0 / L3 0 / none 0 / gaps 8`）。FIPS 裁决 `verdicts.json` 逐字节不变（sha `6c43626f…`）。

逐块附录号（改后仍在产物里）：

- 01-CCM：`ccm_cbc_mac=A.2`、`ccm_ctr=A.3`、`ccm_encrypt=C`
- 02-Formatting：`ccm_b0=A.2.1,A.2`、`ccm_ctr=A.3`、`ccm_aad_len_prefix=A.2.2`
- 03-CBC-MAC：`ccm_cbc_mac=A.2`、`ccm_b0=A.2.1,A.2`、`ccm_aad_len_prefix=A.2.2`
- 04-CTR：`ccm_ctr=A.3`、`ccm_encrypt=C`、`ccm_cbc_mac=A.2`

### 2.3 边界（必须写清）

闸门是**条款级**，不是步骤级：`§6.1 步骤 5–8` 与 `§6.1 步骤 2–4` 在 `clauseNumbers()` 里都是 `6.1`，交集非空。所以 04-CTR 页里 `ccm_cbc_mac` 仍计命中（它的正文号就是 §6.1），这是条款级判据的固有粒度，不是本轮放宽。

若要收紧到步骤级，需要给两个方向都加「步骤区间解析与相交」，属于重新定义判据，本轮未做（用户只批准打开条款级闸门）。

## 3. 未做的事

- 没有为 01-CMAC 补 PDF 物理页码：`pdftotext` 逐页只稳定命中 `Appendix A: Length of the MAC` 在物理第 16 页，§6.1–§6.3 的标题行在 PDF 文本层被缩进与换行拆开，无法唯一确认，故不写未经核实的页码（原句「PDF 物理页需结合同目录 PDF 核对」是含糊声明，已随新的行锚点移除）。
- 没有改 `src/services/ai-helper/reverse/c/`（C 线上一轮已收口）。

## 4. 门禁（全部实跑）

```
node scripts/p4-anchors.mjs --standard sp800-38b-cmac   → mismatch=0 outsideSections=0
node scripts/p4-anchors.mjs --standard sp800-38c-ccm    → 产物 sha256 不变
node scripts/p4-anchors.mjs --standard fips180-4-SHA2   → 产物 sha256 不变
p4-verdicts --self-test                                 → 14/14 passed
standards:check / split-check / formula-check           → errors=0
standards:inventory                                     → CHECK_OK
docs:index:check                                        → ok
verdicts:index:check                                    → ok（hash 6160d176744150d4）
vue-tsc --noEmit                                        → 0
eslint .                                                → 0 error / 0 warning
vitest run tests/unit                                   → 213 文件 · 2176 通过 | 1 跳过
verify:all                                              → rc=0（模板 29/29、演示 60/60）
```

命令原文与输出见 `commands.log`。

## 5. 复跑

```bash
node scripts/p4-anchors.mjs --standard sp800-38b-cmac
node scripts/p4-anchors.mjs --standard sp800-38c-ccm
AIVERIFY_ENTRY=scripts/ai-helper-blocksearch.ts AIVERIFY_OUTDIR=dist-verify/track-blocksearch npx vite build --config vite.verify.config.ts
node dist-verify/track-blocksearch/ai-helper-blocksearch.js index
AIVERIFY_ENTRY=scripts/p4-verdicts.ts AIVERIFY_OUTDIR=dist-verify/p4 npx vite build --config vite.verify.config.ts
node dist-verify/p4/p4-verdicts.js --self-test
node dist-verify/p4/p4-verdicts.js --standard fips180-4-SHA2
node dist-verify/p4/p4-verdicts.js --standard sp800-38b-cmac
node dist-verify/p4/p4-verdicts.js --standard sp800-38c-ccm
npm run standards:inventory:write && npm run docs:index && node scripts/build-verdicts-index.mjs
npm run docs:index:check && npm run verdicts:index:check
npm run standards:check && npm run standards:split-check && npm run standards:formula-check
npx vue-tsc --noEmit && npx eslint .
npx vitest run tests/unit
npm run verify:all
```
