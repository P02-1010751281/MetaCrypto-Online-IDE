# S17（2026-11-23 夜）：补两块通用字节构件，并把 CCM 03/04 的判据接回画布

## 1. 起点

§163 把「补三块」对账成「补两块」（逐字节 `IntList→Bytes`、字节异或；拼接已有 `pq_byte_concat`），
owner 裁「补」。本轮落这两块，并按 §162/§163 的纪律把 A 线判据同步到块库存——不许出现
「块已补上、判据还写着缺块」。

## 2. 新增的两块

| 块 | 端口 | 校验 | 为什么必须新块 |
|---|---|---|---|
| `data_int_list_to_bytes` | `IntList → Bytes` | 逐元素 `0..255` 整数、顺序不变；越界/分数/布尔/非列表一律报错 | `pq_byte_encode`（固定 256 系数、d 位打包）与 `hash_state_to_bytes`（32/64 位字串接）签名同为 IntList→Bytes，取值域不是逐字节；类型门会放行错值（§163 的 encode-trap / state-trap） |
| `data_bytes_xor` | `Bytes & Bytes → Bytes` | 等长逐字节异或；长度不等或越界报错，不补零、不截断 | 原先只有 32-bit `Number` 的 `bit_operation`，不吃 Bytes；CMAC 最后块掩码与 CCM 标签掩码只能留在闭包里 |

两块的生成代码各用独立函数（`cryptoIntListToBytes` / `crypto_int_list_to_bytes`、`cryptoBytesXor` /
`crypto_bytes_xor`）；单测额外断言不借道 `ByteEncode` 一类的打包实现，防止将来被「类型对得上」的块顶替。

## 3. 纹丝不漏的接线（新增一块要动的位置）

`src/blocks/data/`（定义 + 新文件 bytes.ts + 索引）、`src/generators/{javascript,python}/data/`（同）、
`src/composables/locale/messages-{zh,en}.ts`、`src/utils/toolbox-config.ts`、
`docs/blocks/BLOCK-IO-CONTRACT.json`、`docs/blocks/data-encoding.md`(+en)、
`docs/standards/CONFORMANCE-INVENTORY.md`（注册组、块清单、计数、无 Demo 清单、逐块证据行）、
`code-signatures.json`、`block-index.json`（产品副本）、`field-templates.json`、`closure-names.json`。

## 4. 计数变化（同一口径，逐处核过）

| 项 | 旧 | 新 | 出处 |
|---|---:|---:|---|
| 活动块（`ALL_BLOCK_TYPES`） | 254 | **256** | 契约键数、块清单、README 类目、单测 |
| 合并去重类型 | 280 | **282** | `verify-templates` 的 marker |
| 未出现在 Demo 的块 | 121 | **123** | `CONFORMANCE-INVENTORY` 的静态比对 |
| 逐块证据行 | 155 | **157** | 新增两行，各带测试入口 |
| 单测规模 | 215 文件 | **216 文件** | 新增一个测试文件 |

## 5. A 线判据接回

探针新增 6 条（CMAC 2、CCM 4），全部实测通过；判据随之改：

| 条目 | 旧判 | 新判 | 依据 |
|---|---|---|---|
| CCM 02 s5 / 04 s2（`S_i = AES_K(Ctr_i)`） | internal | **canvas** | 计数器块 → 逐字节转换 → AES ECB（`counter-bytes` / `bytes-ecb`） |
| CCM 03 s3 / 04 s4（`T = MSB_t(X ⊕ S0)`） | internal | **canvas** | 计数器→转换→ECB 得 S0 + `data_bytes_xor` + `pq_bytes_slice`（`mask-xor` / `xor-slice`） |
| CCM 03 extraGap（「标签掩码没有独立块」） | 有 | **删除** | 掩码由通用块组合 |
| CCM 02 s3/s6 | internal | internal | **零填充语义不等价**：CCM 只补到边界，`pad_zero` 在已对齐时多补一整块 |
| CMAC 01 s2 / 03 s4 | internal | internal | 异或有了，缺「整块/不完整块选 K1/K2 + 10^j 填充」 |
| CMAC 02 claimBoundary（还需 IntList→Bytes 与拼接） | 有 | **删除** | 两块具备，`subkey-back` 证明能接回 `cmac_subkeys.KEY` |

```text
VERDICTS CMAC  build=1 partial=2 missing=0 gaps=2      （不变）
VERDICTS CCM   build=2 partial=1 missing=1 gaps=3      （0/3/1 gaps=8 → 2/1/1 gaps=3）
VERDICTS FIPS  build=4 partial=0 missing=1 gaps=1      （档位不变；制品有派生漂移）
VERDICTS_INDEX 3 标准 / 12 条款 / 能搭 7 / 部分 3 / 不能 2 / 缺口 6
PILOT_CCM      113 块 / 14 类型 / 示例 3 / 中间值 7 / 对照 tag-flip
```

## 6. 门禁（本机实跑）

```text
verify:all        rc=0（模板 29/29、演示 60/60）
test:unit         216 文件 · 2203 通过 | 1 跳过
vue-tsc 0 · eslint 0
p4 self-test      25/25
p4-typecheck      PASS（三份试点工程，unknown 未验证）
probe             CMAC 7（2 blocked / 5 allowed）、CCM 16（5 blocked / 11 allowed），fail=0
verdicts:index:check ok
```

过程记录一条：`block-io:write` 会按顺序挡住「块清单未登记 → 中英文档缺行 → 既无 Demo 也无单测字面量 →
逐块证据行缺行 → 计数说明未同步」，五道都过了契约才落盘；本轮逐条补齐后才写进契约，没有绕门禁。

## 7. 边界

- 两块无 Demo：`demos/tests.json` 仍 60 条；证据入口是单测，不把单测写成 Demo。
- CCM 02 的「部分」是语义缺口（对齐零填充），不是类型缺口；要补需给 `pad_zero` 加「已对齐不补」口径或新增
  `pad_to_boundary`，会改既有块语义，须单独裁。
- CCM 03/04 的「能搭」仍是机器候选：只说明步骤在画布上有块可组合，语义等价未验证，人签核必需。
- 未提交（报告生成时）：本轮改动尚未落库。
