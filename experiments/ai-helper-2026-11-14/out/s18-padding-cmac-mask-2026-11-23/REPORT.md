# S18（2026-11-23 夜）：零填充口径回正 + CMAC 最后块掩码成块

## 1. 起点

§164 的两条缺口（CCM 02 的零填充、CMAC 01/03 的最后块掩码）都卡在「要不要动既有语义」。
owner 追问「哪种最干净最彻底」后按根因方案执行，不做并行块、不在画布上拼 `controls_if`：

1. `pad_zero` 的实现与自己的名字/tooltip 不一致，按 tooltip 修实现；
2. CMAC §6.2 步骤 2–4 收成一个原子块 `cmac_last_mask`。

## 2. `pad_zero`：实现回正

| 项 | 旧 | 新 |
|---|---|---|
| 公式 | `padLen = blockSize − len % blockSize` | `padLen = (blockSize − len % blockSize) % blockSize` |
| 已对齐输入（16 字节） | 再追加一整块零 | 原样返回 |
| tooltip | 已写「填充 0x00 至 blockSize 的整数倍」 | 与新实现一致（另说明不可从结果恢复长度） |

- JS / Python 双侧同改（`src/generators/*/symmetric/padding/blocks.ts`）。
- 单测改为 0/1/15/16/17 五档，16 字节断言「不变」。
- 影响面：`pad_zero` 没有 Demo 引用（`grep -rl pad_zero demos/` 为空），只有一处单测断言旧行为；
  「总是补」的可恢复路径由 `pad_pkcs7` 保留。
- 文档里被写成契约的旧行为一并改正：`docs/blocks/symmetric.md(+en)`、`sp800-38a-modes/README.md`、
  `CONFORMANCE-INVENTORY` 的 `pad_zero` 行。

## 3. `cmac_last_mask`：§6.2 步骤 2–4 成块

| 项 | 内容 |
|---|---|
| 端口 | `LAST` / `K1` / `K2` 三条 Bytes 输入 → Bytes |
| 语义 | LAST 恰 16 字节：⊕ K1；空或不足 16 字节：补 0x80 与零到 16 字节后 ⊕ K2 |
| 校验 | LAST > 16 字节、K1/K2 非 16 字节一律报错 |
| 生成器 | `cryptoCmacLastMask` / `cmac_last_mask`；`cmac_mac` 闭包未改，两处判定同口径 |
| 单测 | 端口类型；空/16/15/8 字节四组掩码；与 `mode_ecb_encrypt` 组合复现两条官方标签；两类负例 |

期望值用独立实现（python `cryptography`）复算，不用自家生成器对账：

```text
K1 = fbeed618357133667c85e08f7236a8de
K2 = f7ddac306ae266ccf90bc11ee46d513b
mask(空)   = 77ddac306ae266ccf90bc11ee46d513b   ECB → bb1d6929e95937287fa37d129b756746（RFC 4493 空消息）
mask(16B)  = 902f68fa1b31acf095b89e9e01a5bff4   ECB → 070a16b46b4d4144f79bdd9dd04a287c（16 字节消息）
mask(15B)  = 9c1c12d244a2f95a1036bf0f97fe46bb
mask(8B)   = c715b076c9be82dd790bc11ee46d513b
```

## 4. 判据

| 条目 | 旧 | 新 | 依据 |
|---|---|---|---|
| CMAC 01 s2 / 03 s4（最后块掩码） | internal | **canvas** | `cmac_last_mask` 成块；探针 `last-mask-k1` / `last-mask-last` |
| CCM 02 s3（AAD 拼接与补零） | internal | **canvas** | `pq_byte_concat` + 修正后的 `pad_zero`；探针 `pad-zero-concat` |
| CCM 02 s6（B 串组装） | internal | **canvas** | 同上；探针 `pad-zero-msg` |

```text
PROBE CMAC 9（2 blocked / 7 allowed）fail=0
PROBE CCM 18（5 blocked / 13 allowed）fail=0
VERDICTS CMAC   1/2/0 gaps=2  →  3/0/0 gaps=0
VERDICTS CCM    2/1/1 gaps=3  →  3/0/1 gaps=1（只剩 01-CCM 导航页）
VERDICTS FIPS   4/0/1 gaps=1  （不变）
VERDICTS_INDEX  3 标准 / 12 条款 / 能搭 10 / 部分 0 / 不能 2 / 缺口 2 / 试点工程 3
```

试点工程按新裁决重建：CMAC `coverage 3/0/0`、CCM `3/0/1`；`p4-typecheck` PASS。

## 5. 计数

| 项 | 旧 | 新 |
|---|---:|---:|
| 活动块（`ALL_BLOCK_TYPES`） | 256 | **257** |
| 合并去重类型 | 282 | **283** |
| 实际注册身份（含兼容） | 257 | **258** |
| 未出现在 Demo 的块 | 123 | **124** |
| 逐块证据行 | 157 | **158** |
| 单测 | 216 文件 · 2203 通过 | 216 文件 · 2214 通过（新用例进既有文件） |

## 6. 门禁（本机实跑）

```text
verify:all        rc=0（模板 29/29、演示 60/60）
test:unit         216 文件 · 2214 通过 | 1 跳过（2215 用例）
vue-tsc 0 · eslint 0
p4 self-test      25/25
p4-typecheck      PASS
verdicts:index:check ok
```

## 7. 事后独立复核（次会话接续）

- 发现 `CONFORMANCE-INVENTORY.md` 的「既无 Demo 也无单测字面量命中的块」段仍写「上述 **123** 个」，与本轮正上方清单的 124 个不一致（该处不在门禁断言范围）。已改为 124。
- 改文档后 `npm run docs:index` 重生成（语料 hash `f13498cb2b5c05e0`），否则 `docs:index:check` 报过期。
- 独立重跑：`npx vitest run` 216 文件 · 2214 通过 | 1 跳过（rc=0）；依赖 doc-index 的三份测试 43 通过；`npm run verify:all` rc=0（模板 29/29、演示 60/60）。

## 8. 边界

- `pad_zero` 是**行为变更**：存量工作区若依赖「已对齐仍补整块」，会少补一块；仓库内无 Demo 依赖，
  外部导入工作区不在验证范围。`pad_pkcs7` 仍保留「总是补一块」的可恢复语义。
- `cmac_last_mask` 只覆盖 16 字节分组；Tlen 截断与 SM4-CMAC 的 GB/T 向量未覆盖，`cmac_mac` 闭包未改。
- 判据仍是机器候选：canvas 只说明有块可组合，语义等价由单测锚定（RFC 4493 的 K1/K2、四组掩码与两条官方标签），
  完整标准向量集未跑，人签核仍必需。
- 未提交：commit 需 owner 指示。
