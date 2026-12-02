# CCM — B0、AAD 与计数器编码原语

## 条目元数据

| 字段 | 内容 |
|---|---|
| 类型 | 原语族 / 分组编码 |
| 标准定位 | NIST SP 800-38C §6.1–§6.2（格式化与计数器块函数见 Appendix A.2–A.3） |
| 原文证据 | [CCM 原文提取](./00-Standard-Source.md) · [PDF](./NIST.SP.800-38C.pdf) |
| 原文位置 | PDF 物理第 15–16 页（标准页 9–10）；[提取稿 §6.1](./00-Standard-Source.md#L592) |
| 项目状态 | 已映射为 `ccm_b0` / `ccm_aad_len_prefix` / `ccm_counter_block`（不代表完整标准覆盖） |

## 原文定位与引用

> “The following is a specification of the generation-encryption process of CCM:”
>
> — NIST SP 800-38C §6.1；[提取稿第 592–612 行](./00-Standard-Source.md#L592)

## 原文摘录

> 以下为 00-Standard-Source.md 的说明性定位引文；仅规范化了空白和分页换行，完整正文、公式和表格请回看 [source 提取稿](./00-Standard-Source.md#L592)。

    6.1 Generation-Encryption Process
    The following is a specification of the generation-encryption process of CCM:
    Prerequisites:

## 标准定义

CCM 使用 128-bit AES 分组。nonce 长度 `7..13` 字节时，`L=15−nonceLen`；`B0` 的 flags 编码
AAD 存在性、标签长度和 `L`，末尾编码消息长度。AAD 先编码长度，再按分组补齐。

## 公式或伪代码

```text
L = 15 - len(nonce)
B0 = Flags(hasAAD, tagLen, L) || nonce || BE_encode(len(M), L)

if hasAAD:
    A_blocks = EncodeAAD(len(A), A) || zero_pad_to_block
else:
    A_blocks = []

Ctr(i) = Flags(0, 0, L) || nonce || BE_encode(i, L)
S_i = AES_K(Ctr(i))
```

消息长度必须能用 `L` 字节编码；计数器从 `0` 开始，`S0` 用于标签掩码。

## 输入与输出

| 项目 | 约束 |
|---|---|
| AES 分组 | 16 字节 |
| nonce | 7–13 字节 |
| 标签 | 标准允许的偶数长度；项目 demo 覆盖 4/6/8 字节 |
| 输出 | `C ‖ T` |

## 项目映射

编码不再是某个端点块的独占内部步骤：`ccm_b0` 输出首块、`ccm_aad_len_prefix` 输出 AAD
长度前缀、`ccm_counter_block` 输出计数器块 `A_i`，`CCM_Encrypt` 过程消费同一组积木。CBC-MAC 和 CTR
的独立语义分别见 [03-CBC-MAC.md](./03-CBC-MAC.md) 和 [04-CTR.md](./04-CTR.md)。

## 核验与缺项

核验不同 nonce/tag 长度、空/非空 AAD、长度字段边界和 SP 800-38C 附录 C 向量。非法 nonce、
标签、消息长度的独立负例仍需补齐。

拆分判据只有类型门是不够的：`pq_byte_encode`（固定 256 个系数、d 位打包）与 `hash_state_to_bytes`
（32/64 位状态字串接）同为 `IntList → Bytes`，都能连上格式化产物，取值域却不对——「连得上」本身
不构成能搭的证据。逐字节转换由 `data_int_list_to_bytes` 承担，拼接由 `pq_byte_concat` 承担；
零填充由 `pad_zero` 承担，其口径已与 §A.2 的 Pad 对齐：补 0x00 到 16 字节的整数倍，输入已对齐时
原样返回。连接由 `p4-connect-probe` 的 `pad-zero-concat` / `pad-zero-msg` 实测；整条 B 串的组装由
`demos/procedures/CCM-Encrypt.json` 的 `CCM_Format` 过程执行（`ccm_b0` + `ccm_aad_len_prefix` +
`pq_byte_concat` + `pad_zero`），三个 Example 的 B 串在 `verify:demos` 里逐字节比对——期望值按
§A.2 的规则独立算出，并已用 AES-CBC-MAC 复算得到附录 C 的标签。

