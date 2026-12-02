# CCM — CTR 加密原语

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 原语 / 函数 |
| 标准定位 | NIST SP 800-38C §6.1 步骤 5–8（计数器模式加密） |
| 原文证据 | [source 提取稿](./00-Standard-Source.md)（本目录 PDF 清单见 source 页） |
| 原文位置 | [提取稿 §5.5、§6，行 554–715](./00-Standard-Source.md#L554-L715)；PDF 物理页需结合同目录 PDF 核对 |
| 项目状态 | 已映射为 `ccm_ctr`（只输出密文段）；`S_j = AES_K(Ctr_j)` 与标签掩码现可在画布上用 `data_int_list_to_bytes` / `aes_encrypt_block` / `data_bytes_xor` / `pq_bytes_slice` 组合 |

## 原文定位与引用

> 本页按 source 中的“CCM — CTR 加密原语”拆分；这是定位说明，不替代标准逐字引文。完整正文、公式和表格请回看 [source 提取稿](./00-Standard-Source.md) 与同目录 PDF。

## 原文摘录

> 本页正文是按 source 的“CCM — CTR 加密原语”拆出的结构化说明；该定位是概览/组合页，未强行截取不唯一的行号。需要核对时请按 [source 提取稿](./00-Standard-Source.md) 的章节标题和同目录 PDF 查看原文。

原件：[NIST SP 800-38C PDF](./NIST.SP.800-38C.pdf)。

## 公式或伪代码

> 以下是面向用户的结构化公式/伪代码摘要，不是标准原文的完整逐字摘录；完整规范单元请以本页“原文摘录”、source 提取稿和 PDF 为准。

### 计算

用计数器块生成 `S1,S2,...`，并计算：

```text
Ci = Pi xor Si
T  = MSB_t(X xor S0)
```

计数器字段不能溢出消息允许的长度编码；同一 key 下 nonce 重用会破坏 CCM 安全性。

## 项目边界

`ccm_ctr` 只做密钥流异或，输出密文段 `C`，不含认证标签。密钥流块 `S_j = AES_K(Ctr_j)` 与标签掩码
`T = MSB_t(X ⊕ S0)` 都能在画布上逐步拼出：计数器块 → `data_int_list_to_bytes` → `aes_encrypt_block`
得 `S_j`，`data_bytes_xor` 异或、`pq_bytes_slice` 取 `MSB_t`（探针 `counter-bytes` / `bytes-ecb` /
`mask-xor` / `xor-slice`）。`C ‖ T` 的拼装在 `CCM_Encrypt` 过程内完成。解密后先验标签再释放明文的
完整路径仍未开放。
