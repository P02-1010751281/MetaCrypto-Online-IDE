# 标准原文到结构化条目清单

核对日期：2026-11-29

> 本清单由所有结构化条目的元数据块生成，是证据索引，不代表每一份标准的全部条款都已逐字转录。

## 汇总

- 目录：**41** 个；含标准原文提取层：**26** 个；仅含研究/参考索引：**1** 个。
- 结构化条目：**247** 个；有标准原文锚点：**240** 个；RFC 文本证据：**2** 个；仅回链研究书目：**2** 个；仅有官方记录：**1** 个；扫描 PDF 提取缺项：**1** 个；非规范性项目说明：**1** 个；无来源回链：**0** 个。
- 标准原文行号锚点：**199** 个；精确 PDF 页码锚点：**41** 个；仅章节级定位：**0** 个。

## 状态含义

- `source line anchor`：条目回链到本地 source 提取稿的行号范围。
- `source PDF page anchor`：条目标出原件 PDF 的物理页码，并提供页码跳转链接。
- `RFC .txt evidence`：完整 RFC Editor 文本已本地保存；结构化页只作索引/摘要，不冒充完整逐字引文。
- `research bibliography link`：本地研究索引提供书目或背景证据，不等于标准原文提取稿。
- `official source record only`：已链接官方目录记录，但没有本地标准正文或条款级引文。
- `scanned PDF extraction gap`：已链接本地扫描 PDF，但尚无可靠可检索文本或页码级引用。
- `source section anchor`：条目已回链 source，但若章节可以唯一识别，仍应继续补充更细的行号或 PDF 页码。
- `missing source link`：只允许出现在已明确记录为外部、历史或原件缺项的目录。

## 按目录清单

### `china-pqc-tracking` — source 例外或缺项

没有结构化条目页。

### `falcon-v1.2` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [falcon-v1.2/01-splitfft.md](../../standards/falcon-v1.2/01-splitfft.md) | Falcon Specification v1.2 §3.6，Algorithm 1 `splitfft` | `00-Standard-Source.md` 第 1185 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [falcon-v1.2/02-mergefft.md](../../standards/falcon-v1.2/02-mergefft.md) | Falcon Specification v1.2 §3.6，Algorithm 2 `mergefft` | `00-Standard-Source.md` 第 1198 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [falcon-v1.2/03-hashtopoint.md](../../standards/falcon-v1.2/03-hashtopoint.md) | Falcon Specification v1.2 §3.7，Algorithm 3 `HashToPoint` | `00-Standard-Source.md` 第 1297 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [falcon-v1.2/04-keygen.md](../../standards/falcon-v1.2/04-keygen.md) | Falcon Specification v1.2 §3.8.1，Algorithm 4 `Keygen` | `00-Standard-Source.md` 第 1385 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [falcon-v1.2/05-ntrugen.md](../../standards/falcon-v1.2/05-ntrugen.md) | Falcon Specification v1.2 §3.8.2，Algorithm 5 `NTRUGen` | `00-Standard-Source.md` 第 1430 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [falcon-v1.2/06-ntrusolve.md](../../standards/falcon-v1.2/06-ntrusolve.md) | Falcon Specification v1.2 §3.8.2，Algorithm 6 `NTRUSolven` | `00-Standard-Source.md` 第 1479 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [falcon-v1.2/07-reduce.md](../../standards/falcon-v1.2/07-reduce.md) | Falcon Specification v1.2 §3.8.2，Algorithm 7 `Reduce` | `00-Standard-Source.md` 第 1509 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [falcon-v1.2/08-ldl.md](../../standards/falcon-v1.2/08-ldl.md) | Falcon Specification v1.2 §3.8.3，Algorithm 8 `LDL⋆` | `00-Standard-Source.md` 第 1573 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [falcon-v1.2/09-ffldl.md](../../standards/falcon-v1.2/09-ffldl.md) | Falcon Specification v1.2 §3.8.3，Algorithm 9 `ﬀLDL⋆` | `00-Standard-Source.md` 第 1590 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [falcon-v1.2/10-sign.md](../../standards/falcon-v1.2/10-sign.md) | Falcon Specification v1.2 §3.9.1，Algorithm 10 `Sign` | `00-Standard-Source.md` 第 1673 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [falcon-v1.2/11-ffsampling.md](../../standards/falcon-v1.2/11-ffsampling.md) | Falcon Specification v1.2 §3.9.2，Algorithm 11 `ffSampling` | `00-Standard-Source.md` 第 1704 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [falcon-v1.2/12-basesampler.md](../../standards/falcon-v1.2/12-basesampler.md) | Falcon Specification v1.2 §3.9.3，Algorithm 12 `BaseSampler` | `00-Standard-Source.md` 第 1784 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [falcon-v1.2/13-approxp.md](../../standards/falcon-v1.2/13-approxp.md) | Falcon Specification v1.2 §3.9.3，Algorithm 13 `ApproxExp` | `00-Standard-Source.md` 第 1818 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [falcon-v1.2/14-berexp.md](../../standards/falcon-v1.2/14-berexp.md) | Falcon Specification v1.2 §3.9.3，Algorithm 14 `BerExp` | `00-Standard-Source.md` 第 1846 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [falcon-v1.2/15-samplerz.md](../../standards/falcon-v1.2/15-samplerz.md) | Falcon Specification v1.2 §3.9.3，Algorithm 15 `SamplerZ` | `00-Standard-Source.md` 第 1860 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [falcon-v1.2/16-verify.md](../../standards/falcon-v1.2/16-verify.md) | Falcon Specification v1.2 §3.10.2，Algorithm 16 `Verify` | `00-Standard-Source.md` 第 1964 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [falcon-v1.2/17-compress.md](../../standards/falcon-v1.2/17-compress.md) | Falcon Specification v1.2 §3.11.2，Algorithm 17 `Compress` | `00-Standard-Source.md` 第 2034 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [falcon-v1.2/18-decompress.md](../../standards/falcon-v1.2/18-decompress.md) | Falcon Specification v1.2 §3.11.3，Algorithm 18 `Decompress` | `00-Standard-Source.md` 第 2071 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |

### `fips180-4-SHA2` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [fips180-4-SHA2/01-SHA2.md](../../standards/fips180-4-SHA2/01-SHA2.md) | §6.1–§6.7 | [提取稿 §6.1–§6.7，行 886–1237](../../standards/fips180-4-SHA2/00-Standard-Source.md#L886-L1237)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips180-4-SHA2/02-Padding.md](../../standards/fips180-4-SHA2/02-Padding.md) | FIPS 180-4 §5.1，§5.2 | PDF 物理第 18–19 页（标准页 13–14）；[提取稿 §5.1](../../standards/fips180-4-SHA2/00-Standard-Source.md#L652) | `source PDF page anchor` |
| [fips180-4-SHA2/03-MessageExpansion.md](../../standards/fips180-4-SHA2/03-MessageExpansion.md) | FIPS 180-4 §6.2.2、§6.4.2 | SHA-256：[提取稿第 1052 行](../../standards/fips180-4-SHA2/00-Standard-Source.md#L1052)；SHA-512：[第 1142 行](../../standards/fips180-4-SHA2/00-Standard-Source.md#L1142) | `source line anchor` |
| [fips180-4-SHA2/04-Compression.md](../../standards/fips180-4-SHA2/04-Compression.md) | FIPS 180-4 §6.2.2、§6.4.2 | SHA-256：[提取稿第 1052 行](../../standards/fips180-4-SHA2/00-Standard-Source.md#L1052)；SHA-512：[第 1142 行](../../standards/fips180-4-SHA2/00-Standard-Source.md#L1142) | `source line anchor` |
| [fips180-4-SHA2/05-Digest.md](../../standards/fips180-4-SHA2/05-Digest.md) | FIPS 180-4 §6 | SHA-256：[提取稿 §6.2 第 1029 行](../../standards/fips180-4-SHA2/00-Standard-Source.md#L1029)；SHA-512：[§6.4 第 1130 行](../../standards/fips180-4-SHA2/00-Standard-Source.md#L1130) | `source line anchor` |

### `fips186-5-ecdsa` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [fips186-5-ecdsa/01-ECDSA.md](../../standards/fips186-5-ecdsa/01-ECDSA.md) | §6.1–§6.4 | [提取稿 §6.1–§6.4，行 1174–1384](../../standards/fips186-5-ecdsa/00-Standard-Source.md#L1174-L1384)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips186-5-ecdsa/02-Curve-Operations.md](../../standards/fips186-5-ecdsa/02-Curve-Operations.md) | FIPS 186-5 §6；项目使用 NIST P-256 参数 | PDF 物理第 20–22 页（标准页 20–22）；[提取稿 §6.1 第 1174 行](../../standards/fips186-5-ecdsa/00-Standard-Source.md#L1174) | `source PDF page anchor` |
| [fips186-5-ecdsa/03-Sign.md](../../standards/fips186-5-ecdsa/03-Sign.md) | FIPS 186-5 §6.4.1 | PDF 物理第 33 页（标准印刷页 24）；[提取稿 §6.4.1 第 1341 行](../../standards/fips186-5-ecdsa/00-Standard-Source.md#L1341) | `source PDF page anchor` |
| [fips186-5-ecdsa/04-Verify.md](../../standards/fips186-5-ecdsa/04-Verify.md) | FIPS 186-5 §6.4.2 | PDF 物理第 34 页（标准印刷页 25）；[提取稿 §6.4.2 第 1391–1393 行](../../standards/fips186-5-ecdsa/00-Standard-Source.md#L1391-L1393) | `source PDF page anchor` |
| [fips186-5-ecdsa/05-RSA-Key-Generation.md](../../standards/fips186-5-ecdsa/05-RSA-Key-Generation.md) | FIPS 186-5 §5.1、§5.4(a)、附录 A.1.1、A.1.3、B.3 与表 B.1 | §5.1：[提取稿第 973 行起](../../standards/fips186-5-ecdsa/00-Standard-Source.md#L973)，A.1.1：[第 1800 行起](../../standards/fips186-5-ecdsa/00-Standard-Source.md#L1800)，A.1.3：[第 1900 行起](../../standards/fips186-5-ecdsa/00-Standard-Source.md#L1900)，B.3/表 B.1：[第 2724 行起](../../standards/fips186-5-ecdsa/00-Standard-Source.md#L2724)；相关 PDF 物理页 25–27、43–51、65–68（印刷页 16–18、34–42、56–59）。本轮人工视觉核对范围仅为物理页 27、44–51、65–68、76 | `source line anchor` |
| [fips186-5-ecdsa/06-RSA-Primality-Testing.md](../../standards/fips186-5-ecdsa/06-RSA-Primality-Testing.md) | FIPS 186-5 附录 B.3、B.3.1；轮数见表 B.1 和附录 C.1 | B.3：[提取稿第 2724 行起](../../standards/fips186-5-ecdsa/00-Standard-Source.md#L2724)；B.3.1：[第 2779 行起](../../standards/fips186-5-ecdsa/00-Standard-Source.md#L2779)，PDF 物理页 66–67（印刷页 57–58） | `source line anchor` |

### `fips197-AES` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [fips197-AES/01-AES.md](../../standards/fips197-AES/01-AES.md) | §5 | [提取稿 §5，行 705–1043](../../standards/fips197-AES/00-Standard-Source.md#L705-L1043)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips197-AES/01-SubBytes.md](../../standards/fips197-AES/01-SubBytes.md) | FIPS 197 §5.1.1，Eq. (5.2)–(5.4) | PDF 物理第 21 页（标准页 12–13）；[提取稿 §5.1.1](../../standards/fips197-AES/00-Standard-Source.md#L798) | `source PDF page anchor` |
| [fips197-AES/02-ShiftRows.md](../../standards/fips197-AES/02-ShiftRows.md) | FIPS 197 §5.1.2，Eq. (5.5) | PDF 物理第 22 页（标准页 14）；[提取稿 §5.1.2](../../standards/fips197-AES/00-Standard-Source.md#L883) | `source PDF page anchor` |
| [fips197-AES/03-MixColumns-AddRoundKey.md](../../standards/fips197-AES/03-MixColumns-AddRoundKey.md) | FIPS 197 §5.1.3–§5.1.4，Eq. (5.6)–(5.9) | PDF 物理第 23–24 页（标准页 15–16）；[提取稿 §5.1.3](../../standards/fips197-AES/00-Standard-Source.md#L906)、[§5.1.4](../../standards/fips197-AES/00-Standard-Source.md#L906) | `source PDF page anchor` |
| [fips197-AES/04-KeyExpansion.md](../../standards/fips197-AES/04-KeyExpansion.md) | §5.2 | [提取稿 §5.2，行 974–1043](../../standards/fips197-AES/00-Standard-Source.md#L974-L1043)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips197-AES/05-Appendix.md](../../standards/fips197-AES/05-Appendix.md) | 附录 A–C | [提取稿附录 A–C，行 1360–1701](../../standards/fips197-AES/00-Standard-Source.md#L1360-L1701)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips197-AES/06-CIPHER.md](../../standards/fips197-AES/06-CIPHER.md) | NIST FIPS 197 §5.1，Algorithm 1 | `00-Standard-Source.md` 第 765 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips197-AES/07-KEY-EXPANSION.md](../../standards/fips197-AES/07-KEY-EXPANSION.md) | NIST FIPS 197 §5.2，Algorithm 2 | `00-Standard-Source.md` 第 1018 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips197-AES/08-INV-CIPHER.md](../../standards/fips197-AES/08-INV-CIPHER.md) | NIST FIPS 197 §5.3，Algorithm 3 | `00-Standard-Source.md` 第 1092 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips197-AES/09-EQ-INV-CIPHER.md](../../standards/fips197-AES/09-EQ-INV-CIPHER.md) | NIST FIPS 197 §5.3.5，Algorithm 4 | `00-Standard-Source.md` 第 1209 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips197-AES/10-KEY-EXPANSION-EIC.md](../../standards/fips197-AES/10-KEY-EXPANSION-EIC.md) | NIST FIPS 197 §5.3.5，Algorithm 5 | `00-Standard-Source.md` 第 1227 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |

### `fips198-1-hmac` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [fips198-1-hmac/01-HMAC.md](../../standards/fips198-1-hmac/01-HMAC.md) | §4 | [提取稿 §4，行 328–395](../../standards/fips198-1-hmac/00-Standard-Source.md#L328-L395)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips198-1-hmac/02-Key-Normalization.md](../../standards/fips198-1-hmac/02-Key-Normalization.md) | FIPS 198-1 §3 | PDF 物理第 10 页（标准页 4）；[提取稿 §3](../../standards/fips198-1-hmac/00-Standard-Source.md#L318) | `source PDF page anchor` |
| [fips198-1-hmac/03-Construction.md](../../standards/fips198-1-hmac/03-Construction.md) | §4 | [提取稿 §4，行 328–395](../../standards/fips198-1-hmac/00-Standard-Source.md#L328-L395)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |

### `fips202-SHA3` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [fips202-SHA3/01-Theta.md](../../standards/fips202-SHA3/01-Theta.md) | §3.2.1 | [提取稿定位](../../standards/fips202-SHA3/00-Standard-Source.md#L791)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips202-SHA3/02-Rho.md](../../standards/fips202-SHA3/02-Rho.md) | §3.2.2 | [提取稿定位](../../standards/fips202-SHA3/00-Standard-Source.md#L824)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips202-SHA3/03-Pi.md](../../standards/fips202-SHA3/03-Pi.md) | §3.2.3 | [提取稿定位](../../standards/fips202-SHA3/00-Standard-Source.md#L884)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips202-SHA3/04-Chi.md](../../standards/fips202-SHA3/04-Chi.md) | §3.2.4 | [提取稿定位](../../standards/fips202-SHA3/00-Standard-Source.md#L912)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips202-SHA3/05-rc.md](../../standards/fips202-SHA3/05-rc.md) | §3.2.5 | [提取稿定位](../../standards/fips202-SHA3/00-Standard-Source.md#L947)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips202-SHA3/06-Iota.md](../../standards/fips202-SHA3/06-Iota.md) | §3.2.5 | [提取稿定位](../../standards/fips202-SHA3/00-Standard-Source.md#L967)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips202-SHA3/07-KECCAK-p.md](../../standards/fips202-SHA3/07-KECCAK-p.md) | §3.3 | [提取稿定位](../../standards/fips202-SHA3/00-Standard-Source.md#L998)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips202-SHA3/08-SPONGE.md](../../standards/fips202-SHA3/08-SPONGE.md) | §4 | [提取稿定位](../../standards/fips202-SHA3/00-Standard-Source.md#L1072)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips202-SHA3/09-pad10star1.md](../../standards/fips202-SHA3/09-pad10star1.md) | §5.1 | [提取稿定位](../../standards/fips202-SHA3/00-Standard-Source.md#L1108)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips202-SHA3/10-h2b.md](../../standards/fips202-SHA3/10-h2b.md) | Appendix B | [提取稿定位](../../standards/fips202-SHA3/00-Standard-Source.md#L1414)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips202-SHA3/11-b2h.md](../../standards/fips202-SHA3/11-b2h.md) | Appendix B | [提取稿定位](../../standards/fips202-SHA3/00-Standard-Source.md#L1464)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips202-SHA3/SHA3-functions.md](../../standards/fips202-SHA3/SHA3-functions.md) | §6.1 | [提取稿定位](../../standards/fips202-SHA3/00-Standard-Source.md#L1149)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips202-SHA3/SHAKE-functions.md](../../standards/fips202-SHA3/SHAKE-functions.md) | §6.2–6.3 | [提取稿定位](../../standards/fips202-SHA3/00-Standard-Source.md#L1167)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |

### `fips203-ML-KEM` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [fips203-ML-KEM/01-ForExample.md](../../standards/fips203-ML-KEM/01-ForExample.md) | §2.4 伪代码符号约定 | [提取稿定位](../../standards/fips203-ML-KEM/00-Standard-Source.md#L629)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips203-ML-KEM/02-SHAKE128example.md](../../standards/fips203-ML-KEM/02-SHAKE128example.md) | §2.4 伪代码符号约定 | [提取稿](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1201)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips203-ML-KEM/03-BitsToBytes.md](../../standards/fips203-ML-KEM/03-BitsToBytes.md) | §4.2.1 编码与压缩 | [Algorithm 3 提取稿](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1237-L1245)；[little-endian 解释](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1267-L1271)；PDF [物理第 29 页](../../standards/fips203-ML-KEM/NIST.FIPS.203.pdf#page=29)（标准页 20）及[解释所在物理第 30 页](../../standards/fips203-ML-KEM/NIST.FIPS.203.pdf#page=30)（标准页 21） | `source PDF page anchor` |
| [fips203-ML-KEM/04-BytesToBits.md](../../standards/fips203-ML-KEM/04-BytesToBits.md) | §4.2.1 编码与压缩 | [Algorithm 4 提取稿](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1248-L1259)；[little-endian 解释](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1267-L1271)；PDF [物理第 29 页](../../standards/fips203-ML-KEM/NIST.FIPS.203.pdf#page=29)（标准页 20）及[解释所在物理第 30 页](../../standards/fips203-ML-KEM/NIST.FIPS.203.pdf#page=30)（标准页 21） | `source PDF page anchor` |
| [fips203-ML-KEM/05-ByteEncode.md](../../standards/fips203-ML-KEM/05-ByteEncode.md) | §4.2.1 编码与压缩 | [Algorithm 5 提取稿](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1316-L1329)；PDF [物理第 31 页](../../standards/fips203-ML-KEM/NIST.FIPS.203.pdf#page=31)（标准页 22） | `source PDF page anchor` |
| [fips203-ML-KEM/06-ByteDecode.md](../../standards/fips203-ML-KEM/06-ByteDecode.md) | §4.2.1 编码与压缩 | [Algorithm 6 提取稿](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1332-L1342)；PDF [物理第 31 页](../../standards/fips203-ML-KEM/NIST.FIPS.203.pdf#page=31)（标准页 22） | `source PDF page anchor` |
| [fips203-ML-KEM/07-SampleNTT.md](../../standards/fips203-ML-KEM/07-SampleNTT.md) | §4.2.2 采样 | [提取稿](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1367)；[PDF 物理第 32 页（标准页 23）](../../standards/fips203-ML-KEM/NIST.FIPS.203.pdf#page=32) | `source PDF page anchor` |
| [fips203-ML-KEM/08-SamplePolyCBD.md](../../standards/fips203-ML-KEM/08-SamplePolyCBD.md) | §4.2.2 采样 | [提取稿](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1404)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips203-ML-KEM/09-NTT.md](../../standards/fips203-ML-KEM/09-NTT.md) | §4.3 NTT 变换 | [提取稿](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1505)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips203-ML-KEM/10-INTT.md](../../standards/fips203-ML-KEM/10-INTT.md) | §4.3 NTT 变换 | [提取稿](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1532)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips203-ML-KEM/11-MultiplyNTTs.md](../../standards/fips203-ML-KEM/11-MultiplyNTTs.md) | §4.3 NTT 变换 | [提取稿](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1578)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips203-ML-KEM/12-BaseCaseMultiply.md](../../standards/fips203-ML-KEM/12-BaseCaseMultiply.md) | §4.3 NTT 变换 | [提取稿](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1603)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips203-ML-KEM/13-K-PKE-KeyGen.md](../../standards/fips203-ML-KEM/13-K-PKE-KeyGen.md) | §5.1 K-PKE | [提取稿 Algorithm 13](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1664)；PDF 物理第 38 页（标准页 29） | `source PDF page anchor` |
| [fips203-ML-KEM/14-K-PKE-Encrypt.md](../../standards/fips203-ML-KEM/14-K-PKE-Encrypt.md) | §5.2 K-PKE | [提取稿](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1727)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips203-ML-KEM/15-K-PKE-Decrypt.md](../../standards/fips203-ML-KEM/15-K-PKE-Decrypt.md) | §5.3 K-PKE | [Algorithm 15 提取稿](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1823-L1839)；PDF [物理第 40 页](../../standards/fips203-ML-KEM/NIST.FIPS.203.pdf#page=40)（标准页 31） | `source PDF page anchor` |
| [fips203-ML-KEM/16-ML-KEM-KeyGen-internal.md](../../standards/fips203-ML-KEM/16-ML-KEM-KeyGen-internal.md) | §6.1 ML-KEM 内部 | [提取稿](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1875)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips203-ML-KEM/17-ML-KEM-Encaps-internal.md](../../standards/fips203-ML-KEM/17-ML-KEM-Encaps-internal.md) | §6.2 ML-KEM 内部 | [提取稿](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1896)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips203-ML-KEM/18-ML-KEM-Decaps-internal.md](../../standards/fips203-ML-KEM/18-ML-KEM-Decaps-internal.md) | §6.3 ML-KEM 内部 | [提取稿](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1944)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips203-ML-KEM/19-ML-KEM-KeyGen.md](../../standards/fips203-ML-KEM/19-ML-KEM-KeyGen.md) | §7.1 ML-KEM 公开接口 | [提取稿](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1997)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips203-ML-KEM/20-ML-KEM-Encaps.md](../../standards/fips203-ML-KEM/20-ML-KEM-Encaps.md) | §7.2 ML-KEM 公开接口 | [提取稿](../../standards/fips203-ML-KEM/00-Standard-Source.md#L2068)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips203-ML-KEM/21-ML-KEM-Decaps.md](../../standards/fips203-ML-KEM/21-ML-KEM-Decaps.md) | §7.3 ML-KEM 公开接口 | [提取稿](../../standards/fips203-ML-KEM/00-Standard-Source.md#L2113)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips203-ML-KEM/Compress.md](../../standards/fips203-ML-KEM/Compress.md) | Compress / Decompress (§4.2.1) | [提取稿 §4.2.1](../../standards/fips203-ML-KEM/00-Standard-Source.md#L1273-L1287)；PDF [物理第 30 页](../../standards/fips203-ML-KEM/NIST.FIPS.203.pdf#page=30)（标准页 21） | `source PDF page anchor` |

### `fips204-ML-DSA` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [fips204-ML-DSA/01-ML-DSA.KeyGen.md](../../standards/fips204-ML-DSA/01-ML-DSA.KeyGen.md) | §5.1 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1153)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/02-ML-DSA.Sign.md](../../standards/fips204-ML-DSA/02-ML-DSA.Sign.md) | §5.2 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1182)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/03-ML-DSA.Verify.md](../../standards/fips204-ML-DSA/03-ML-DSA.Verify.md) | §5.3 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1209)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/04-HashML-DSA.Sign.md](../../standards/fips204-ML-DSA/04-HashML-DSA.Sign.md) | §5.4.1 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1285)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/05-HashML-DSA.Verify.md](../../standards/fips204-ML-DSA/05-HashML-DSA.Verify.md) | §5.4.1 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1335)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/06-ML-DSA.KeyGen_internal.md](../../standards/fips204-ML-DSA/06-ML-DSA.KeyGen_internal.md) | §6.1 | [提取稿定位](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1426)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/07-ML-DSA.Sign_internal.md](../../standards/fips204-ML-DSA/07-ML-DSA.Sign_internal.md) | §6.2 | [提取稿定位](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1516)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/08-ML-DSA.Verify_internal.md](../../standards/fips204-ML-DSA/08-ML-DSA.Verify_internal.md) | §6.3 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1616)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/09-IntegerToBits.md](../../standards/fips204-ML-DSA/09-IntegerToBits.md) | §7.1 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1659)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/10-BitsToInteger.md](../../standards/fips204-ML-DSA/10-BitsToInteger.md) | §7.1 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1671)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/11-IntegerToBytes.md](../../standards/fips204-ML-DSA/11-IntegerToBytes.md) | §7.1 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1682)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/12-BitsToBytes.md](../../standards/fips204-ML-DSA/12-BitsToBytes.md) | §7.1 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1697)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/13-BytesToBits.md](../../standards/fips204-ML-DSA/13-BytesToBits.md) | §7.1 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1708)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/14-CoeffFromThreeBytes.md](../../standards/fips204-ML-DSA/14-CoeffFromThreeBytes.md) | §7.1 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1728)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/15-CoeffFromHalfByte.md](../../standards/fips204-ML-DSA/15-CoeffFromHalfByte.md) | §7.1 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1746)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/16-SimpleBitPack.md](../../standards/fips204-ML-DSA/16-SimpleBitPack.md) | §7.1 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1765)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/17-BitPack.md](../../standards/fips204-ML-DSA/17-BitPack.md) | §7.1 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1776)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/18-SimpleBitUnpack.md](../../standards/fips204-ML-DSA/18-SimpleBitUnpack.md) | §7.1 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1795)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/19-BitUnpack.md](../../standards/fips204-ML-DSA/19-BitUnpack.md) | §7.1 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1807)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/20-HintBitPack.md](../../standards/fips204-ML-DSA/20-HintBitPack.md) | §7.1 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1838)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/21-HintBitUnpack.md](../../standards/fips204-ML-DSA/21-HintBitUnpack.md) | §7.1 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1857)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/22-pkEncode.md](../../standards/fips204-ML-DSA/22-pkEncode.md) | §7.2 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1895)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/23-pkDecode.md](../../standards/fips204-ML-DSA/23-pkDecode.md) | §7.2 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1906)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/24-skEncode.md](../../standards/fips204-ML-DSA/24-skEncode.md) | §7.2 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1929)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/25-skDecode.md](../../standards/fips204-ML-DSA/25-skDecode.md) | §7.2 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1946)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/26-sigEncode.md](../../standards/fips204-ML-DSA/26-sigEncode.md) | §7.2 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1978)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/27-sigDecode.md](../../standards/fips204-ML-DSA/27-sigDecode.md) | §7.2 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L1989)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/28-w1Encode.md](../../standards/fips204-ML-DSA/28-w1Encode.md) | §7.2 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2005)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/29-SampleInBall.md](../../standards/fips204-ML-DSA/29-SampleInBall.md) | §7.3 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2036)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/30-RejNTTPoly.md](../../standards/fips204-ML-DSA/30-RejNTTPoly.md) | §7.3 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2075)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/31-RejBoundedPoly.md](../../standards/fips204-ML-DSA/31-RejBoundedPoly.md) | §7.3 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2095)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/32-ExpandA.md](../../standards/fips204-ML-DSA/32-ExpandA.md) | §7.3 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2124)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/33-ExpandS.md](../../standards/fips204-ML-DSA/33-ExpandS.md) | §7.3 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2139)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/34-ExpandMask.md](../../standards/fips204-ML-DSA/34-ExpandMask.md) | §7.3 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2155)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/35-Power2Round.md](../../standards/fips204-ML-DSA/35-Power2Round.md) | §7.4 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2235)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/36-Decompose.md](../../standards/fips204-ML-DSA/36-Decompose.md) | §7.4 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2246)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/37-HighBits.md](../../standards/fips204-ML-DSA/37-HighBits.md) | §7.4 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2262)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/38-LowBits.md](../../standards/fips204-ML-DSA/38-LowBits.md) | §7.4 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2278)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/39-MakeHint.md](../../standards/fips204-ML-DSA/39-MakeHint.md) | §7.4 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2288)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/40-UseHint.md](../../standards/fips204-ML-DSA/40-UseHint.md) | §7.4 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2299)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/41-NTT.md](../../standards/fips204-ML-DSA/41-NTT.md) | §7.5 | [提取稿定位](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2348)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/42-NTT−1.md](../../standards/fips204-ML-DSA/42-NTT−1.md) | §7.5 | [提取稿定位](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2387)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/43-BitRev8.md](../../standards/fips204-ML-DSA/43-BitRev8.md) | §7.5 | [提取稿定位](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2422)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/44-AddNTT.md](../../standards/fips204-ML-DSA/44-AddNTT.md) | §7.6 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2449)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/45-MultiplyNTT.md](../../standards/fips204-ML-DSA/45-MultiplyNTT.md) | §7.6 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2461)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/46-AddVectorNTT.md](../../standards/fips204-ML-DSA/46-AddVectorNTT.md) | §7.6 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2473)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/47-ScalarVectorNTT.md](../../standards/fips204-ML-DSA/47-ScalarVectorNTT.md) | §7.6 | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2494)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/48-MatrixVectorNTT.md](../../standards/fips204-ML-DSA/48-MatrixVectorNTT.md) | Algorithm 48 — MatrixVectorNTT(`M̂`, `v̂`) | [提取稿定位](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2507)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips204-ML-DSA/49-MontgomeryReduce.md](../../standards/fips204-ML-DSA/49-MontgomeryReduce.md) | 附录 A | [提取稿](../../standards/fips204-ML-DSA/00-Standard-Source.md#L2704)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |

### `fips205-SLH-DSA` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [fips205-SLH-DSA/01-ADRS.md](../../standards/fips205-SLH-DSA/01-ADRS.md) | ADRS — 地址格式（FIPS 205 §3.4） | [提取稿 §4.2，行 798–939](../../standards/fips205-SLH-DSA/00-Standard-Source.md#L798-L939)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips205-SLH-DSA/02-WOTS.md](../../standards/fips205-SLH-DSA/02-WOTS.md) | WOTS+ — Winternitz 一次性签名（FIPS 205 §5） | [提取稿 Algorithm 5](../../standards/fips205-SLH-DSA/00-Standard-Source.md#L1113)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips205-SLH-DSA/03-FORS.md](../../standards/fips205-SLH-DSA/03-FORS.md) | FORS — 少时签名（FIPS 205 §8） | [提取稿 Algorithm 16](../../standards/fips205-SLH-DSA/00-Standard-Source.md#L1699)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips205-SLH-DSA/04-SLH-DSA.md](../../standards/fips205-SLH-DSA/04-SLH-DSA.md) | SLH-DSA — 完整签名方案（FIPS 205 §9-10） | [提取稿 Algorithm 19](../../standards/fips205-SLH-DSA/00-Standard-Source.md#L1881)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [fips205-SLH-DSA/05-gen_len2.md](../../standards/fips205-SLH-DSA/05-gen_len2.md) | FIPS 205 §3.1，Algorithm 1 `gen_len2` | `00-Standard-Source.md` 第 735 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/06-toInt.md](../../standards/fips205-SLH-DSA/06-toInt.md) | FIPS 205 §4.4，Algorithm 2 `toInt` | `00-Standard-Source.md` 第 994 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/07-toByte.md](../../standards/fips205-SLH-DSA/07-toByte.md) | FIPS 205 §4.4，Algorithm 3 `toByte` | `00-Standard-Source.md` 第 1006 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/08-base_2b.md](../../standards/fips205-SLH-DSA/08-base_2b.md) | FIPS 205 §4.4，Algorithm 4 `base_2b` | `00-Standard-Source.md` 第 1034 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/09-chain.md](../../standards/fips205-SLH-DSA/09-chain.md) | FIPS 205 §5，Algorithm 5 `chain` | `00-Standard-Source.md` 第 1113 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/10-wots_pkGen.md](../../standards/fips205-SLH-DSA/10-wots_pkGen.md) | FIPS 205 §5.1，Algorithm 6 `wots_pkGen` | `00-Standard-Source.md` 第 1136 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/11-wots_sign.md](../../standards/fips205-SLH-DSA/11-wots_sign.md) | FIPS 205 §5.2，Algorithm 7 `wots_sign` | `00-Standard-Source.md` 第 1200 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/12-wots_pkFromSig.md](../../standards/fips205-SLH-DSA/12-wots_pkFromSig.md) | FIPS 205 §5.3，Algorithm 8 `wots_pkFromSig` | `00-Standard-Source.md` 第 1250 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/13-xmss_node.md](../../standards/fips205-SLH-DSA/13-xmss_node.md) | FIPS 205 §6.1，Algorithm 9 `xmss_node` | `00-Standard-Source.md` 第 1330 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/14-xmss_sign.md](../../standards/fips205-SLH-DSA/14-xmss_sign.md) | FIPS 205 §6.2，Algorithm 10 `xmss_sign` | `00-Standard-Source.md` 第 1375 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/15-xmss_pkFromSig.md](../../standards/fips205-SLH-DSA/15-xmss_pkFromSig.md) | FIPS 205 §6.3，Algorithm 11 `xmss_pkFromSig` | `00-Standard-Source.md` 第 1430 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/16-ht_sign.md](../../standards/fips205-SLH-DSA/16-ht_sign.md) | FIPS 205 §7.1，Algorithm 12 `ht_sign` | `00-Standard-Source.md` 第 1512 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/17-ht_verify.md](../../standards/fips205-SLH-DSA/17-ht_verify.md) | FIPS 205 §7.2，Algorithm 13 `ht_verify` | `00-Standard-Source.md` 第 1557 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/18-fors_skGen.md](../../standards/fips205-SLH-DSA/18-fors_skGen.md) | FIPS 205 §8.1，Algorithm 14 `fors_skGen` | `00-Standard-Source.md` 第 1618 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/19-fors_node.md](../../standards/fips205-SLH-DSA/19-fors_node.md) | FIPS 205 §8.2，Algorithm 15 `fors_node` | `00-Standard-Source.md` 第 1652 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/20-fors_sign.md](../../standards/fips205-SLH-DSA/20-fors_sign.md) | FIPS 205 §8.3，Algorithm 16 `fors_sign` | `00-Standard-Source.md` 第 1694 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/21-fors_pkFromSig.md](../../standards/fips205-SLH-DSA/21-fors_pkFromSig.md) | FIPS 205 §8.4，Algorithm 17 `fors_pkFromSig` | `00-Standard-Source.md` 第 1741 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/22-slh_keygen_internal.md](../../standards/fips205-SLH-DSA/22-slh_keygen_internal.md) | FIPS 205 §9.1，Algorithm 18 `slh_keygen_internal` | `00-Standard-Source.md` 第 1841 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/23-slh_sign_internal.md](../../standards/fips205-SLH-DSA/23-slh_sign_internal.md) | FIPS 205 §9.2，Algorithm 19 `slh_sign_internal` | `00-Standard-Source.md` 第 1876 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/24-slh_verify_internal.md](../../standards/fips205-SLH-DSA/24-slh_verify_internal.md) | FIPS 205 §9.3，Algorithm 20 `slh_verify_internal` | `00-Standard-Source.md` 第 1942 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/25-slh_keygen.md](../../standards/fips205-SLH-DSA/25-slh_keygen.md) | FIPS 205 §10.1，Algorithm 21 `slh_keygen` | `00-Standard-Source.md` 第 1996 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/26-slh_sign.md](../../standards/fips205-SLH-DSA/26-slh_sign.md) | FIPS 205 §10.2.1，Algorithm 22 `slh_sign` | `00-Standard-Source.md` 第 2088 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/27-hash_slh_sign.md](../../standards/fips205-SLH-DSA/27-hash_slh_sign.md) | FIPS 205 §10.2.2，Algorithm 23 `hash_slh_sign` | `00-Standard-Source.md` 第 2128 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/28-slh_verify.md](../../standards/fips205-SLH-DSA/28-slh_verify.md) | FIPS 205 §10.3，Algorithm 24 `slh_verify` | `00-Standard-Source.md` 第 2182 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [fips205-SLH-DSA/29-hash_slh_verify.md](../../standards/fips205-SLH-DSA/29-hash_slh_verify.md) | FIPS 205 §10.3，Algorithm 25 `hash_slh_verify` | `00-Standard-Source.md` 第 2202 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |

### `gbt15852-mac` — source 例外或缺项

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [gbt15852-mac/01-MAC-Mapping.md](../../standards/gbt15852-mac/01-MAC-Mapping.md) | GB/T 15852.1—2020、GB/T 15852.2—2024、GB/T 15852.3—2019 | 官方目录记录；因采标版权，官方页面说明不提供文本阅读服务；具体条款待合法取得原件后定位 | `official source record only` |

### `gbt17964-modes` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [gbt17964-modes/01-Modes.md](../../standards/gbt17964-modes/01-Modes.md) | GB/T 17964 — 分组密码操作模式 | GB/T 17964-2021 §4.1–§9.3；[PDF 物理页 7–15（印刷页 3–11）](../../standards/gbt17964-modes/GBT+17964-2021.pdf#page=7) | `source PDF page anchor` |
| [gbt17964-modes/02-ECB.md](../../standards/gbt17964-modes/02-ECB.md) | GB/T 17964 — ECB 模式原语 | GB/T 17964-2021 §5.2–§5.3；[PDF 物理页 9（印刷页 5）](../../standards/gbt17964-modes/GBT+17964-2021.pdf#page=9) | `source PDF page anchor` |
| [gbt17964-modes/03-CBC.md](../../standards/gbt17964-modes/03-CBC.md) | GB/T 17964 — CBC 模式原语 | GB/T 17964-2021 §6.2–§6.3；[PDF 物理页 10（印刷页 6）](../../standards/gbt17964-modes/GBT+17964-2021.pdf#page=10) | `source PDF page anchor` |
| [gbt17964-modes/04-CTR.md](../../standards/gbt17964-modes/04-CTR.md) | GB/T 17964 — CTR 模式原语 | GB/T 17964-2021 §9.2–§9.3；[PDF 物理页 14–15（印刷页 10–11）](../../standards/gbt17964-modes/GBT+17964-2021.pdf#page=14) | `source PDF page anchor` |

### `gbt32905-SM3` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [gbt32905-SM3/01-SM3.md](../../standards/gbt32905-SM3/01-SM3.md) | GB/T 32905-2016 — SM3 算法参考 | [PDF 物理第 5–7 页](../../standards/gbt32905-SM3/GBT-32905-2016-SM3.pdf#page=5)（印刷第 2–4 页）；[提取稿 §5，行 265–389](../../standards/gbt32905-SM3/00-Standard-Source.md#L265-L389) | `source PDF page anchor` |
| [gbt32905-SM3/02-Padding.md](../../standards/gbt32905-SM3/02-Padding.md) | SM3 — 消息填充原语 | [提取稿 §5.2，行 274–294](../../standards/gbt32905-SM3/00-Standard-Source.md#L274-L294)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [gbt32905-SM3/03-Expansion-Compression.md](../../standards/gbt32905-SM3/03-Expansion-Compression.md) | SM3 — 消息扩展与压缩原语 | [提取稿 §§5.2–5.3，行 317–389](../../standards/gbt32905-SM3/00-Standard-Source.md#L317-L389)；PDF 第 3 页 | `source line anchor` |
| [gbt32905-SM3/04-Hash-HMAC.md](../../standards/gbt32905-SM3/04-Hash-HMAC.md) | SM3 — 完整哈希与 HMAC 复用 | [提取稿 §5.1–§5.3，行 265–389](../../standards/gbt32905-SM3/00-Standard-Source.md#L265-L389)；HMAC 复用为项目组合说明，PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |

### `gbt32907-SM4` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [gbt32907-SM4/01-Overview.md](../../standards/gbt32907-SM4/01-Overview.md) | GB/T 32907-2016 §4–§5 | PDF 物理第 5 页（标准页 2）；[提取稿 §4](../../standards/gbt32907-SM4/00-Standard-Source.md#L154) | `source PDF page anchor` |
| [gbt32907-SM4/01-SM4.md](../../standards/gbt32907-SM4/01-SM4.md) | GB/T 32907-2016 — SM4 算法参考 | [提取稿 §4–§7，行 194–423](../../standards/gbt32907-SM4/00-Standard-Source.md#L194-L423)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [gbt32907-SM4/02-RoundFunction.md](../../standards/gbt32907-SM4/02-RoundFunction.md) | SM4 — 6 轮函数 F | [PDF 物理第 5–6 页](../../standards/gbt32907-SM4/GBT-32907-2016-SM4.pdf#page=5)（印刷第 2–3 页）；[提取稿 §6，行 235–358（含线性变换式（3））](../../standards/gbt32907-SM4/00-Standard-Source.md#L235-L358) | `source PDF page anchor` |
| [gbt32907-SM4/03-Algorithm.md](../../standards/gbt32907-SM4/03-Algorithm.md) | GB/T 32907-2016 §7，Eq. (4)–(8) | PDF 物理第 6–7 页（标准页 3–4）；[提取稿 §7](../../standards/gbt32907-SM4/00-Standard-Source.md#L361) | `source PDF page anchor` |
| [gbt32907-SM4/04-Appendix.md](../../standards/gbt32907-SM4/04-Appendix.md) | GB/T 32907-2016 附录 A（资料性） | PDF 物理第 8–9 页（标准页 5–6）；[提取稿附录 A](../../standards/gbt32907-SM4/00-Standard-Source.md#L506) | `source PDF page anchor` |

### `gbt32915-randomness` — source 例外或缺项

没有结构化条目页。

### `gbt32918-SM2` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [gbt32918-SM2/01-SM2.md](../../standards/gbt32918-SM2/01-SM2.md) | GB/T 32918 — SM2 算法参考 | [提取稿第 2 部分签名章节，行 6532–6713](../../standards/gbt32918-SM2/00-Standard-Source.md#L6532-L6713)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [gbt32918-SM2/02-Curve-Operations.md](../../standards/gbt32918-SM2/02-Curve-Operations.md) | GB/T 32918.1-2016 §5；GB/T 32918.5-2017 参数 | GB/T 32918.1-2016 §5.1–§5.2；[提取稿第 1376 行](../../standards/gbt32918-SM2/00-Standard-Source.md#L1376) 起 | `source line anchor` |
| [gbt32918-SM2/03-Signature.md](../../standards/gbt32918-SM2/03-Signature.md) | GB/T 32918.2-2016 §6–§7 | GB/T 32918.1-2016 §6.2.1、GB/T 32918.2-2016 §6.1、§7.1；[公钥验证](../../standards/gbt32918-SM2/00-Standard-Source.md#L1536)、[签名算法](../../standards/gbt32918-SM2/00-Standard-Source.md#L6651)、[验签算法](../../standards/gbt32918-SM2/00-Standard-Source.md#L6713) | `source line anchor` |
| [gbt32918-SM2/04-Encryption.md](../../standards/gbt32918-SM2/04-Encryption.md) | SM2 — 公钥加密原语 | [提取稿 §6.1，行 8621–8657](../../standards/gbt32918-SM2/00-Standard-Source.md#L8621-L8657)；流程图行 8660–8674；PDF 第 3 页 | `source line anchor` |
| [gbt32918-SM2/05-Key-Exchange.md](../../standards/gbt32918-SM2/05-Key-Exchange.md) | SM2 — 密钥交换原语 | [提取稿 §6.1，行 7455–7581](../../standards/gbt32918-SM2/00-Standard-Source.md#L7455-L7581)；流程图行 7584–7591；PDF 第 4–5 页 | `source line anchor` |

### `gbt33133-ZUC` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [gbt33133-ZUC/01-ZUC.md](../../standards/gbt33133-ZUC/01-ZUC.md) | GB/T 33133 — ZUC 祖冲之序列密码算法参考 | [第 1 部分 PDF 物理第 7–9 页](../../standards/gbt33133-ZUC/GBT-33133.1-2016.pdf#page=7)（标准印刷第 3–5 页）；[提取稿 §5–§6，行 1008–1294](../../standards/gbt33133-ZUC/00-Standard-Source.md#L1008-L1294) | `source PDF page anchor` |
| [gbt33133-ZUC/02-SBox-Linear.md](../../standards/gbt33133-ZUC/02-SBox-Linear.md) | GB/T 33133.1-2016 §5.4、附录 A | [PDF 物理第 8 页](../../standards/gbt33133-ZUC/GBT-33133.1-2016.pdf#page=8)（标准印刷第 4 页）和[物理第 10–11 页](../../standards/gbt33133-ZUC/GBT-33133.1-2016.pdf#page=10)（标准印刷第 6–7 页）；[提取稿 L1141–L1185](../../standards/gbt33133-ZUC/00-Standard-Source.md#L1141-L1185)、[L1303–L1408](../../standards/gbt33133-ZUC/00-Standard-Source.md#L1303-L1408) | `source PDF page anchor` |
| [gbt33133-ZUC/03-F-and-LFSR.md](../../standards/gbt33133-ZUC/03-F-and-LFSR.md) | GB/T 33133.1-2016 §5.2、§5.4–§5.6 | [PDF 物理第 7–9 页](../../standards/gbt33133-ZUC/GBT-33133.1-2016.pdf#page=7)（标准印刷第 3–5 页）；[提取稿 L1025–L1103](../../standards/gbt33133-ZUC/00-Standard-Source.md#L1025-L1103)、[L1138–L1185](../../standards/gbt33133-ZUC/00-Standard-Source.md#L1138-L1185)、[L1189–L1276](../../standards/gbt33133-ZUC/00-Standard-Source.md#L1189-L1276) | `source PDF page anchor` |
| [gbt33133-ZUC/04-Keystream.md](../../standards/gbt33133-ZUC/04-Keystream.md) | GB/T 33133.1-2016 §5.3、§5.4、§6 | [PDF 物理第 8–9 页](../../standards/gbt33133-ZUC/GBT-33133.1-2016.pdf#page=8)（标准印刷第 4–5 页）；[提取稿 L1107–L1185](../../standards/gbt33133-ZUC/00-Standard-Source.md#L1107-L1185)、[L1232–L1288](../../standards/gbt33133-ZUC/00-Standard-Source.md#L1232-L1288) | `source PDF page anchor` |
| [gbt33133-ZUC/05-EEA3-EIA3.md](../../standards/gbt33133-ZUC/05-EEA3-EIA3.md) | GB/T 33133.2-2021 §5.2；GB/T 33133.3-2021 §5.2 | 第 2、3 部分算法和 LTE IV 构造见 PDF 物理第 6–8 页（标准印刷第 2–4 页）；[第 2 部分算法 L156–L170](../../standards/gbt33133-ZUC/00-Standard-Source.md#L156-L170)、[第 3 部分算法 L464–L485](../../standards/gbt33133-ZUC/00-Standard-Source.md#L464-L485)；附录 B 示例见第 3 部分 PDF 物理第 9–10 页（印刷第 5–6 页） | `source PDF page anchor` |

### `gbt36624-aead` — source 例外或缺项

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [gbt36624-aead/01-Extraction-Gap.md](../../standards/gbt36624-aead/01-Extraction-Gap.md) | GB/T 36624—2018《信息技术 安全技术 可鉴别的加密机制》 | 本地扫描 PDF；当前无可靠文本层，不能伪造条款行号 | `scanned PDF extraction gap` |

### `gbt38635-SM9` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [gbt38635-SM9/01-SM9.md](../../standards/gbt38635-SM9/01-SM9.md) | SM9 — 标识密码算法（签名部分） | [提取稿第 2 部分 §6，行 2032–2090](../../standards/gbt38635-SM9/00-Standard-Source.md#L2032-L2090)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [gbt38635-SM9/02-H1-H2-and-Parameters.md](../../standards/gbt38635-SM9/02-H1-H2-and-Parameters.md) | GB/T 38635.2-2020 §5.2–§5.3.2.3 — 参数与 H1/H2 原语 | [提取稿第 2 部分 §5.2–§5.3.2.3，行 1948–2012](../../standards/gbt38635-SM9/00-Standard-Source.md#L1948-L2012)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [gbt38635-SM9/03-Signature.md](../../standards/gbt38635-SM9/03-Signature.md) | GB/T 38635.1-2020 §5.5、§7.2.7、§7.2.9；GB/T 38635.2-2020 §6.2、§6.4（流程图：§6.3、§6.5） | [第 1 部分 §5.5](../../standards/gbt38635-SM9/00-Standard-Source.md#L313)、[§7.2.7](../../standards/gbt38635-SM9/00-Standard-Source.md#L457)、[§7.2.9](../../standards/gbt38635-SM9/00-Standard-Source.md#L509)；[第 2 部分 §6.2](../../standards/gbt38635-SM9/00-Standard-Source.md#L2040)、[§6.4](../../standards/gbt38635-SM9/00-Standard-Source.md#L2062) | `source line anchor` |
| [gbt38635-SM9/04-Protocol-Gaps.md](../../standards/gbt38635-SM9/04-Protocol-Gaps.md) | SM9 — 未覆盖协议与验证缺项 | [提取稿第 2 部分 §7–§9，行 2091–2290](../../standards/gbt38635-SM9/00-Standard-Source.md#L2091-L2290)；本页仍是项目缺项边界说明，PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |

### `gmt0005-randomness` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [gmt0005-randomness/01-Randomness.md](../../standards/gmt0005-randomness/01-Randomness.md) | GM/T 0005-2021 — 随机性检测规范参考 | [提取稿 §5–§6，行 187–704](../../standards/gmt0005-randomness/00-Standard-Source.md#L187-L704)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [gmt0005-randomness/02-Test-Suites.md](../../standards/gmt0005-randomness/02-Test-Suites.md) | GM/T 0005 — 随机性检测项目族 | [提取稿 §5，行 187–586](../../standards/gmt0005-randomness/00-Standard-Source.md#L187-L586)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [gmt0005-randomness/03-Backend-Evaluation.md](../../standards/gmt0005-randomness/03-Backend-Evaluation.md) | GM/T 0005-2021 项目架构说明；不对应单条规范原文 | 无对应标准条款；[提取稿 §6，行 614–704](../../standards/gmt0005-randomness/00-Standard-Source.md#L614-L704)仅作背景参考 | `project architecture note (non-normative)` |
| [gmt0005-randomness/04-Frequency-and-Pattern-Tests.md](../../standards/gmt0005-randomness/04-Frequency-and-Pattern-Tests.md) | GM/T 0005-2021 §5.1–§5.4、附录 B.1–B.4 | PDF 物理第 6–8 页（标准页 3–5）；[提取稿 §5.1](../../standards/gmt0005-randomness/00-Standard-Source.md#L188)、[§5.2](../../standards/gmt0005-randomness/00-Standard-Source.md#L210) | `source PDF page anchor` |
| [gmt0005-randomness/05-Runs-and-Relation-Tests.md](../../standards/gmt0005-randomness/05-Runs-and-Relation-Tests.md) | GM/T 0005-2021 §5.5–§5.9、附录 B.5–B.9 | PDF 物理第 8–11 页（标准页 5–7）；[提取稿 §5.5](../../standards/gmt0005-randomness/00-Standard-Source.md#L308) | `source PDF page anchor` |
| [gmt0005-randomness/06-Matrix-Complexity-and-Spectrum.md](../../standards/gmt0005-randomness/06-Matrix-Complexity-and-Spectrum.md) | GM/T 0005-2021 §5.10–§5.15、附录 B.10–B.15 | PDF 物理第 11–15 页（标准页 8–12）；[提取稿 §5.10](../../standards/gmt0005-randomness/00-Standard-Source.md#L435)、[§5.13](../../standards/gmt0005-randomness/00-Standard-Source.md#L524)、[§5.15](../../standards/gmt0005-randomness/00-Standard-Source.md#L586) | `source PDF page anchor` |
| [gmt0005-randomness/07-Decision-and-Sample-Settings.md](../../standards/gmt0005-randomness/07-Decision-and-Sample-Settings.md) | GM/T 0005-2021 §6、附录 A | PDF 物理第 15 页（标准页 12–13）；[提取稿 §6](../../standards/gmt0005-randomness/00-Standard-Source.md#L614) | `source PDF page anchor` |

### `gmt0091-kdf` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [gmt0091-kdf/01-kdf.md](../../standards/gmt0091-kdf/01-kdf.md) | GM/T 0091 — 基于口令的密钥派生规范 | GM/T 0091-2020 §6；[PDF 物理页 6–7（印刷页 2–3）](../../standards/gmt0091-kdf/GMT-0091-2020.pdf#page=6) | `source PDF page anchor` |
| [gmt0091-kdf/02-KDF.md](../../standards/gmt0091-kdf/02-KDF.md) | GM/T 0091 — 密钥派生函数原语 | GM/T 0091-2020 §6；[PDF 物理页 6–7（印刷页 2–3）](../../standards/gmt0091-kdf/GMT-0091-2020.pdf#page=6) | `source PDF page anchor` |

### `gmt0103-rng` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [gmt0103-rng/01-rng.md](../../standards/gmt0103-rng/01-rng.md) | GM/T 0103-2021 — 随机数发生器总体框架参考 | [提取稿 §4，行 128–186](../../standards/gmt0103-rng/00-Standard-Source.md#L128-L186)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [gmt0103-rng/02-Entropy-and-Health.md](../../standards/gmt0103-rng/02-Entropy-and-Health.md) | GM/T 0103-2021 §4.2–§4.5 熵源、熵评估、后处理与检测要求 | [提取稿 §4.2–§4.5，行 151–186](../../standards/gmt0103-rng/00-Standard-Source.md#L151-L186)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [gmt0103-rng/03-Deterministic-Generation.md](../../standards/gmt0103-rng/03-Deterministic-Generation.md) | GM/T 0103-2021 §4.1(c)、§4.4 后处理框架（关系说明；非算法依据） | [提取稿 §4.1(c)，行 147](../../standards/gmt0103-rng/00-Standard-Source.md#L147)；[§4.4，行 173–180](../../standards/gmt0103-rng/00-Standard-Source.md#L173-L180)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |

### `mceliece-goppa` — 仅有研究/参考索引

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [mceliece-goppa/01-Goppa-Codes.md](../../standards/mceliece-goppa/01-Goppa-Codes.md) | Goppa 码定义、生成多项式与 syndrome | Goppa 1970 §2–3；ISO/IEC 18033-2:2006/Amd 2:2026 Clause 13；完整 ISO 文本未本地保存 | `research bibliography link` |
| [mceliece-goppa/02-Patterson.md](../../standards/mceliece-goppa/02-Patterson.md) | Patterson 代数译码、错误定位多项式与 Chien 搜索 | Patterson 1975 pp. 203–207；ISO/IEC 18033-2:2006/Amd 2:2026 Clause 13；完整 ISO 文本未本地保存 | `research bibliography link` |

### `randomness-certification-sources` — source 例外或缺项

没有结构化条目页。

### `rfc2315-pkcs7` — source 例外或缺项

没有结构化条目页。

### `rfc4648-base64` — source 例外或缺项

没有结构化条目页。

### `rfc5869-hkdf` — source 例外或缺项

没有结构化条目页。

### `rfc5903-ecdh` — source 例外或缺项

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [rfc5903-ecdh/01-ECDH.md](../../standards/rfc5903-ecdh/01-ECDH.md) | RFC 5903 §3.1、§8.1 | [RFC 原文 §3.1，行 195–229](../../standards/rfc5903-ecdh/rfc5903.txt#L195-L229)；[§8.1，行 465–523](../../standards/rfc5903-ecdh/rfc5903.txt#L465-L523) | `RFC .txt evidence` |

### `rfc6979-ecdsa` — source 例外或缺项

没有结构化条目页。

### `rfc7748-x25519` — source 例外或缺项

没有结构化条目页。

### `rfc8017-pkcs1` — source 例外或缺项

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [rfc8017-pkcs1/01-RSA.md](../../standards/rfc8017-pkcs1/01-RSA.md) | RFC 8017 §7.2、§8.2 | [RFC 原文 §7.2.1–§7.2.2，行 1548–1712](../../standards/rfc8017-pkcs1/rfc8017.txt#L1548-L1712)；[§8.2.1–§8.2.2，行 2004–2128](../../standards/rfc8017-pkcs1/rfc8017.txt#L2004-L2128) | `RFC .txt evidence` |

### `rfc8032-eddsa` — source 例外或缺项

没有结构化条目页。

### `rfc9106-argon2` — source 例外或缺项

没有结构化条目页。

### `sp800-132-pbkdf2` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [sp800-132-pbkdf2/01-PBKDF2.md](../../standards/sp800-132-pbkdf2/01-PBKDF2.md) | NIST SP 800-132 — PBKDF2 参考 | [提取稿 §5，行 296–407](../../standards/sp800-132-pbkdf2/00-Standard-Source.md#L296-L407)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [sp800-132-pbkdf2/02-PRF-and-Block.md](../../standards/sp800-132-pbkdf2/02-PRF-and-Block.md) | PBKDF2 — PRF 与派生块原语 | [提取稿 §5.3，行 360–407](../../standards/sp800-132-pbkdf2/00-Standard-Source.md#L360-L407)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [sp800-132-pbkdf2/03-Parameter-Boundaries.md](../../standards/sp800-132-pbkdf2/03-Parameter-Boundaries.md) | PBKDF2 — 参数与使用边界 | [提取稿 §5.1–§5.4，行 331–407](../../standards/sp800-132-pbkdf2/00-Standard-Source.md#L331-L407)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |

### `sp800-232-ascon` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [sp800-232-ascon/01-Ascon.md](../../standards/sp800-232-ascon/01-Ascon.md) | NIST SP 800-232 — Ascon 轻量级密码参考 | [提取稿 §3–§5，行 584–1564](../../standards/sp800-232-ascon/00-Standard-Source.md#L584-L1564)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [sp800-232-ascon/02-Permutation.md](../../standards/sp800-232-ascon/02-Permutation.md) | NIST SP 800-232 §4，Ascon-p[12] / Ascon-p[8] | PDF 物理第 19–22 页（标准页 8–10）；[提取稿 §3.1–§3.4](../../standards/sp800-232-ascon/00-Standard-Source.md#L599) | `source PDF page anchor` |
| [sp800-232-ascon/03-Hash-XOF.md](../../standards/sp800-232-ascon/03-Hash-XOF.md) | NIST SP 800-232 §5.1–§5.3 | PDF 物理第 34–41 页（标准页 23–30）；[提取稿 Algorithm 5](../../standards/sp800-232-ascon/00-Standard-Source.md#L1401) | `source PDF page anchor` |
| [sp800-232-ascon/04-AEAD.md](../../standards/sp800-232-ascon/04-AEAD.md) | Ascon — AEAD 原语与解密边界 | [提取稿 Algorithm 3/4](../../standards/sp800-232-ascon/00-Standard-Source.md#L781)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [sp800-232-ascon/05-parse.md](../../standards/sp800-232-ascon/05-parse.md) | NIST SP 800-232 §2.1，Algorithm 1 `parse` | `00-Standard-Source.md` 第 553 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [sp800-232-ascon/06-pad.md](../../standards/sp800-232-ascon/06-pad.md) | NIST SP 800-232 §2.1，Algorithm 2 `pad` | `00-Standard-Source.md` 第 572 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [sp800-232-ascon/07-Ascon-AEAD128-enc.md](../../standards/sp800-232-ascon/07-Ascon-AEAD128-enc.md) | NIST SP 800-232 §4.1.1，Algorithm 3 `Ascon-AEAD128-enc` | `00-Standard-Source.md` 第 781 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [sp800-232-ascon/08-Ascon-AEAD128-dec.md](../../standards/sp800-232-ascon/08-Ascon-AEAD128-dec.md) | NIST SP 800-232 §4.1.2，Algorithm 4 `Ascon-AEAD128-dec` | `00-Standard-Source.md` 第 993 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [sp800-232-ascon/09-Ascon-Hash256.md](../../standards/sp800-232-ascon/09-Ascon-Hash256.md) | NIST SP 800-232 §5.1，Algorithm 5 `Ascon-Hash256` | `00-Standard-Source.md` 第 1401 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [sp800-232-ascon/10-Ascon-XOF128.md](../../standards/sp800-232-ascon/10-Ascon-XOF128.md) | NIST SP 800-232 §5.2，Algorithm 6 `Ascon-XOF128` | `00-Standard-Source.md` 第 1497 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [sp800-232-ascon/11-Ascon-CXOF128.md](../../standards/sp800-232-ascon/11-Ascon-CXOF128.md) | NIST SP 800-232 §5.3，Algorithm 7 `Ascon-CXOF128` | `00-Standard-Source.md` 第 1565 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [sp800-232-ascon/12-pC.md](../../standards/sp800-232-ascon/12-pC.md) | NIST SP 800-232 §3.2，公式 (3)–(4)、Table 5 | `00-Standard-Source.md` 第 609 行起；PDF 物理页以 PDF 核对 | `source line anchor` |
| [sp800-232-ascon/13-pS.md](../../standards/sp800-232-ascon/13-pS.md) | NIST SP 800-232 §3.3，公式 (5)–(7)、Table 6 | `00-Standard-Source.md` 第 647 行起；PDF 物理页以 PDF 核对 | `source line anchor` |
| [sp800-232-ascon/14-pL.md](../../standards/sp800-232-ascon/14-pL.md) | NIST SP 800-232 §3.4，公式 (8)–(12) | `00-Standard-Source.md` 第 699 行起；PDF 物理页以 PDF 核对 | `source line anchor` |

### `sp800-38a-modes` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [sp800-38a-modes/01-ECB.md](../../standards/sp800-38a-modes/01-ECB.md) | NIST SP 800-38A §6.1 — ECB | [提取稿](../../standards/sp800-38a-modes/00-Standard-Source.md#L531)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [sp800-38a-modes/01-Modes.md](../../standards/sp800-38a-modes/01-Modes.md) | NIST SP 800-38A — 分组密码操作模式 | [提取稿 §6.1–§6.5，行 531–1023](../../standards/sp800-38a-modes/00-Standard-Source.md#L531-L1023)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [sp800-38a-modes/02-CBC.md](../../standards/sp800-38a-modes/02-CBC.md) | NIST SP 800-38A §6.2 — CBC | [提取稿](../../standards/sp800-38a-modes/00-Standard-Source.md#L584)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [sp800-38a-modes/03-CFB.md](../../standards/sp800-38a-modes/03-CFB.md) | NIST SP 800-38A §6.3 — CFB | [提取稿](../../standards/sp800-38a-modes/00-Standard-Source.md#L672)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [sp800-38a-modes/04-OFB.md](../../standards/sp800-38a-modes/04-OFB.md) | NIST SP 800-38A §6.4 — OFB | [提取稿](../../standards/sp800-38a-modes/00-Standard-Source.md#L805)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [sp800-38a-modes/05-CTR.md](../../standards/sp800-38a-modes/05-CTR.md) | NIST SP 800-38A §6.5 — CTR | [提取稿](../../standards/sp800-38a-modes/00-Standard-Source.md#L928)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |

### `sp800-38b-cmac` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [sp800-38b-cmac/01-CMAC.md](../../standards/sp800-38b-cmac/01-CMAC.md) | NIST SP 800-38B §6.1–§6.3 | [提取稿 §6.1，行 568–599](../../standards/sp800-38b-cmac/00-Standard-Source.md#L568-L599)；[§6.2，行 600–712](../../standards/sp800-38b-cmac/00-Standard-Source.md#L600-L712)；[§6.3，行 713–759](../../standards/sp800-38b-cmac/00-Standard-Source.md#L713-L759) | `source line anchor` |
| [sp800-38b-cmac/02-Subkeys.md](../../standards/sp800-38b-cmac/02-Subkeys.md) | NIST SP 800-38B §6.1 | [提取稿 §6.1，行 568–598](../../standards/sp800-38b-cmac/00-Standard-Source.md#L568-L598)；PDF 第 7 页 | `source line anchor` |
| [sp800-38b-cmac/03-MAC.md](../../standards/sp800-38b-cmac/03-MAC.md) | NIST SP 800-38B §6.2 | [提取稿 §6.2，行 600–666](../../standards/sp800-38b-cmac/00-Standard-Source.md#L600-L666)；PDF 第 7–8 页 | `source line anchor` |

### `sp800-38c-ccm` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [sp800-38c-ccm/01-CCM.md](../../standards/sp800-38c-ccm/01-CCM.md) | NIST SP 800-38C §6.1–§6.2 | [提取稿 §6.1，行 580–644](../../standards/sp800-38c-ccm/00-Standard-Source.md#L580-L644) · [§6.2，行 645–695](../../standards/sp800-38c-ccm/00-Standard-Source.md#L645-L695)；PDF 物理页见 SPEC-CARD 锚点 | `source line anchor` |
| [sp800-38c-ccm/02-Formatting.md](../../standards/sp800-38c-ccm/02-Formatting.md) | NIST SP 800-38C §6.1–§6.2（格式化与计数器块函数见 Appendix A.2–A.3） | PDF 物理第 15–16 页（标准页 9–10）；[提取稿 §6.1](../../standards/sp800-38c-ccm/00-Standard-Source.md#L592) | `source PDF page anchor` |
| [sp800-38c-ccm/03-CBC-MAC.md](../../standards/sp800-38c-ccm/03-CBC-MAC.md) | NIST SP 800-38C §6.1 步骤 1–4（CBC-MAC 与标签） | PDF 物理第 15–17 页（标准页 9–11）；[提取稿 §6.1 步骤 1–4](../../standards/sp800-38c-ccm/00-Standard-Source.md#L592) | `source PDF page anchor` |
| [sp800-38c-ccm/04-CTR.md](../../standards/sp800-38c-ccm/04-CTR.md) | NIST SP 800-38C §6.1 步骤 5–8（计数器模式加密） | [提取稿 §5.5、§6，行 554–715](../../standards/sp800-38c-ccm/00-Standard-Source.md#L554-L715)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |

### `sp800-38d-gcm` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [sp800-38d-gcm/01-GCM.md](../../standards/sp800-38d-gcm/01-GCM.md) | NIST SP 800-38D — GCM 参考 | [提取稿 Algorithm 4](../../standards/sp800-38d-gcm/00-Standard-Source.md#L926)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [sp800-38d-gcm/02-GHASH.md](../../standards/sp800-38d-gcm/02-GHASH.md) | GCM — GHASH 原语 | [提取稿 Algorithm 2](../../standards/sp800-38d-gcm/00-Standard-Source.md#L799)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [sp800-38d-gcm/03-GCTR-and-J0.md](../../standards/sp800-38d-gcm/03-GCTR-and-J0.md) | GCM — J0 与 GCTR 原语 | [提取稿 Algorithm 3](../../standards/sp800-38d-gcm/00-Standard-Source.md#L849)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [sp800-38d-gcm/04-AEAD-Limits.md](../../standards/sp800-38d-gcm/04-AEAD-Limits.md) | NIST SP 800-38D §§8–9，含 §§8.1–8.3、9.1–9.2 | PDF 页码 26–32（标准页 18–24）；提取稿 [§8](../../standards/sp800-38d-gcm/00-Standard-Source.md#L1066)、[§8.1](../../standards/sp800-38d-gcm/00-Standard-Source.md#L1090)、[§8.2](../../standards/sp800-38d-gcm/00-Standard-Source.md#L1117)、[§8.2.1](../../standards/sp800-38d-gcm/00-Standard-Source.md#L1143)、[§8.2.2](../../standards/sp800-38d-gcm/00-Standard-Source.md#L1174)、[§8.3](../../standards/sp800-38d-gcm/00-Standard-Source.md#L1206)、[§9](../../standards/sp800-38d-gcm/00-Standard-Source.md#L1247)、[§9.1](../../standards/sp800-38d-gcm/00-Standard-Source.md#L1262)、[§9.2](../../standards/sp800-38d-gcm/00-Standard-Source.md#L1323) | `source line anchor` |
| [sp800-38d-gcm/05-multiply.md](../../standards/sp800-38d-gcm/05-multiply.md) | NIST SP 800-38D §6.3，Algorithm 1 `multiply` | `R` 定义见 source 第 757 行；Algorithm 1 从第 760 行开始；PDF 印刷页 11 | `source line anchor` |
| [sp800-38d-gcm/06-GHASH.md](../../standards/sp800-38d-gcm/06-GHASH.md) | NIST SP 800-38D §6.4，Algorithm 2 `GHASH` | `00-Standard-Source.md` 第 799 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [sp800-38d-gcm/07-GCTR.md](../../standards/sp800-38d-gcm/07-GCTR.md) | NIST SP 800-38D §6.5，Algorithm 3 `GCTR` | `00-Standard-Source.md` 第 849 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [sp800-38d-gcm/08-GCM-AE.md](../../standards/sp800-38d-gcm/08-GCM-AE.md) | NIST SP 800-38D §7.1，Algorithm 4 `GCM-AE` | `00-Standard-Source.md` 第 926 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [sp800-38d-gcm/09-GCM-AD.md](../../standards/sp800-38d-gcm/09-GCM-AD.md) | NIST SP 800-38D §7.2，Algorithm 5 `GCM-AD` | `00-Standard-Source.md` 第 992 行起；PDF 物理页以 PDF 视觉版式核对 | `source line anchor` |
| [sp800-38d-gcm/10-inc32.md](../../standards/sp800-38d-gcm/10-inc32.md) | NIST SP 800-38D §6.2 | `00-Standard-Source.md` 第 745 行起；PDF 物理页以 PDF 核对 | `source line anchor` |

### `sp800-38e-xts` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [sp800-38e-xts/01-XTS.md](../../standards/sp800-38e-xts/01-XTS.md) | NIST SP 800-38E — XTS-AES 参考 | [提取稿 §3–§5，行 175–298](../../standards/sp800-38e-xts/00-Standard-Source.md#L175-L298)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [sp800-38e-xts/02-Tweak.md](../../standards/sp800-38e-xts/02-Tweak.md) | XTS — tweak 与有限域加倍原语 | [提取稿 §3、§4，行 187–227](../../standards/sp800-38e-xts/00-Standard-Source.md#L187-L227)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |
| [sp800-38e-xts/03-Data-Unit.md](../../standards/sp800-38e-xts/03-Data-Unit.md) | XTS — 数据单元与 ciphertext stealing 边界 | [提取稿 §5.1–§5.2，行 266–298](../../standards/sp800-38e-xts/00-Standard-Source.md#L266-L298)；PDF 物理页需结合同目录 PDF 核对 | `source line anchor` |

### `sp800-90a-drbg` — 有标准原文提取层

| 条目 | 标准定位 | 原文位置 | 证据状态 |
|---|---|---|---|
| [sp800-90a-drbg/01-DRBG.md](../../standards/sp800-90a-drbg/01-DRBG.md) | NIST SP 800-90A Rev.1 — DRBG 参考 | [§7 行 877–925](../../standards/sp800-90a-drbg/00-Standard-Source.md#L877-L925)、[§9 行 1501–1538](../../standards/sp800-90a-drbg/00-Standard-Source.md#L1501-L1538)、[HMAC_DRBG §10.1.2 行 2332–2468](../../standards/sp800-90a-drbg/00-Standard-Source.md#L2332-L2468) | `source line anchor` |
| [sp800-90a-drbg/02-HMAC-DRBG-Update.md](../../standards/sp800-90a-drbg/02-HMAC-DRBG-Update.md) | DRBG — HMAC_DRBG Update 原语 | [HMAC_DRBG §10.1.2.2，提取稿行 2396–2433](../../standards/sp800-90a-drbg/00-Standard-Source.md#L2396-L2433)；PDF 第 44 页 | `source line anchor` |
| [sp800-90a-drbg/03-Generate-and-Lifecycle.md](../../standards/sp800-90a-drbg/03-Generate-and-Lifecycle.md) | NIST SP 800-90A Rev.1 §10.1.2 | PDF 物理第 52–56 页（标准页 43–47）；[提取稿 §10.1.2](../../standards/sp800-90a-drbg/00-Standard-Source.md#L2332) | `source PDF page anchor` |
