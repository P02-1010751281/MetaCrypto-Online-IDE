# R7 综合：D′ 落地与三席意见（2026-12-02）

owner 17:30 批准 Kimi 案并把 `signedBy` 定为 `DTY`。本轮按 P2 落地，实测见 `RESULTS.md` §213。

## 1. 两席一致、已落地的部分

- **P2（显式签名）而非 P1（复用 `inputs`/`outputCheck`）**：`input` 是 `TERM_FIELDS` 的一项（权重 2.2），
  P1 会把签名文本送进打分；预演实测 P1 让 holdout3 的无过滤题 t03 改名次。P2 只进过滤。
- **不猜类型**：域类型映射与 `typecheck.ts` 的 `PARAM_TYPE_MAP` 同口径，`poly/seed/key/message` 一律 unknown；
  21/26 个模板有签名，5 个因参数含未映射类型不参与过滤。
- **h12 同案换 `proc_mode_ctr`**；两席都确认仓库没有 `proc_cmac`，q01 不能换成模板。

## 2. 两位席位分歧与我按证据的裁决

| 议题 | Kimi | GLM | 裁决 |
|---|---|---|---|
| `message` 参数是否映 Bytes | 不映 | 可映但标「待签核」 | 不映（与仓库既有 `PARAM_TYPE_MAP` 一致，且避免把「消息」一律当字节串） |
| ML-KEM Encaps/KeyGen 返回 | Encaps 按赋值链核为 Bytes；KeyGen 未定 | 两者都留空 | Encaps 记 Bytes（`ret = pq_byte_concat(c, K)`），KeyGen 留空（只预填到 `pq_ntt`，是片段） |
| q01 的 `cmac_mac` | 删成 `["hash_hmac"]` | 换 `cmac_subkeys` | 未动，归 owner |

## 3. 只靠签名修不好 q04——需要标签

`proc_mode_gcm` 的显示文本是 `🔧 GCM（…）`，兄弟模板都是 `🔧 AES-128-ECB/CBC/CTR（…）`。
实测只补签名时它在「AES-GCM 加密」下排第 6（13.20，与第 4/5 名同分被字典序挤出前五），
expect 改成它也命不中。已按同一形制改名（中英 + fallback）。

## 4. 通道状况（再次复现的已知缺陷）

- 磁盘上的报告：`seat-kimi.md`。
- `seat-glm.md`：席位声称已写，实际没有落盘，也没有覆盖 R6 同名文件；本文件旁的那份是主线程
  按其收尾消息转录、文件头写明出处。
- GPT 席三次派发（magpie / commandcode-plan）全部失败，Qwen 席一次派发失败，均无报告。

## 5. 留待 owner

q01 的走向、DTY 的实际复核、`source` 的字面值、`absence-cases.json` 的 carrier 迁移。
