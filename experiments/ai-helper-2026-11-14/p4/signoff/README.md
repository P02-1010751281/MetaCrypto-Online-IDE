# 签核导出件（A 线）

这个目录放**人签核**的导出件：在「标准 → 工作区」面板里点「导出签核记录」得到的那份 JSON，提交到这里。

## 为什么放在仓库里

签核记录本身只存在浏览器的 localStorage 里，仓库取不到证；导出件是唯一能提交、能被别人复核的形态。复核不靠人眼比对，靠指纹：

```sh
npm run signoff:check
```

它会读本目录下所有 `*.json`，按**当前** `src/services/ai-helper/verdicts-index.json` 重算指纹，逐条打印 `match` / `stale`，有不符就退出码 1。

## 判据（任一不符即不算数）

1. 导出件的 `indexFingerprint` 与当前索引一致——中间重生成过裁决产物就不算数；
2. 每条记录的 `fingerprint` 与当前条款指纹一致。指纹覆盖：条款档位与理由、步骤（id/可见性/文本/块）、缺口、口径边界、锚点**行区间 + `slice_sha256`**、试点工程**制品 sha256 + 源工程 sha256 + 向量读数 sha256 与 pass**；
3. 记录里的条款仍在索引里（条款被删或改名即漂移）。

第 2 条意味着：**同一行区间里改写原文，或试点工程重搭、向量结论翻转，旧签核都会变 stale**。这是 2026-12-01 补的——此前只绑行区间，原文换掉也照样显示有效。

## 文件命名

`<standardId>-<YYYY-MM-DD>.json`，例如 `sp800-38b-cmac-2026-12-01.json`。同一份标准多次导出各自保留，`signoff:check` 会逐份复核。

## 现在有什么

- `sp800-38b-cmac-2026-12-01.json`：CMAC 三条（01-CMAC / 02-Subkeys / 03-MAC），operator=DTY。
  当日复核发现步骤仍点名已降格的 `mode_ecb_encrypt` / `mode_cbc_encrypt`，改指基元后指纹重算，
  **这份是重签版**（旧导出已被覆盖，见 `SIGNOFF-REVIEW-2026-11-23.md` §7）。
- `sp800-38c-ccm-2026-12-01.json`：CCM 四条（01-CCM 导航页 / 02-Formatting / 03-CBC-MAC / 04-CTR），
  operator=DTY；`02-Formatting` 的 `pad_zero` 口径已由 `CCM_Format` 演示端到端验证。

`npm run signoff:check` 读数：`files=2 records=7 errors=0`。

FIPS 180-4 五条仍未签。签核需要真实签核人，脚本不代替人签。