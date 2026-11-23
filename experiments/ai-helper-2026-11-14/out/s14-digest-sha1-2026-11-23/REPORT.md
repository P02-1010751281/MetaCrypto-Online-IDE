# S14（2026-11-23 夜）：摘要装配两块 + SHA-1 三块，05-Digest 推到 build

## 1. 范围

owner 说「all」，三条一起做：

1. 05-Digest 的两条块级缺口：状态字→摘要字节、按变体截断。
2. SHA-1（§6.1）整族：调度、给定调度压缩、一次性摘要。
3. §160 遗留的 metacrypt_server 镜像同步。

## 2. 新块与判据接线

| 块 | 输入→输出 | 条款 | 判据 |
|---|---|---|---|
| `hash_state_to_bytes` | IntList → Bytes（字宽 32/64，字数由列表决定） | FIPS 180-4 §6 步骤 5–6 | 05 s2 → canvas |
| `hash_truncate` | Bytes → Bytes（左起 t bit） | §7 | 05 s3 → canvas |
| `hash_sha1_schedule` | 512-bit 分组 → W[0..79] | §6.1.2 步骤 1 | 逐块证据行 |
| `hash_sha1_compress_w` | (V 5 字, W 80 字) → 5 字 | §6.1.2 步骤 2–4 | 逐块证据行 |
| `hash_sha1_hash` | 消息 → 20 字节 | §5.1.1 / §5.3.1 / §6.1.3 | 逐块证据行 |

SHA-1 的状态是 5 个 32-bit 字，所以 `hash_state_to_bytes` 不写死 8 字；截断块不是「截 SHA-512」，
必须配合变体 IV 才是 §7 的步骤——这一点由组合等价测试钉住。

## 3. 证据

| 证据 | 结果 |
|---|---|
| `sha1-block-contract.test.ts` | CAVP SHA1ShortMsg + SHA1LongMsg **全量**双语言逐条比对；`Schedule → CompressW → StateToBytes` 拆分路径对同一批单分组用例复算，与一次性摘要逐字一致；负向覆盖非文本/字节、越界字节、63 字节分组、4 字状态、空调度 |
| `digest-blocks-contract.test.ts` | 32/64 位大端拼接、空状态与越界字拒绝；SHA-512/224 变体 IV 的 `pad → schedule → compress_w → state_to_bytes → truncate` 与 CAVP SHA512_224 ShortMsg 单分组用例逐字一致；空摘要拒绝、256-bit 截断 |
| `p4-verdicts --self-test` | 25/25 |
| metacrypt 镜像 | `sync-to-metacrypt.sh --overwrite-local` 完成；镜像区唯一未提交文件 `services/projects/httpProjectStore.ts` 同步前后 sha256 一致（`24dd1a63…b2f56`），未被覆盖 |

## 4. 判据结果

| 条目页 | 之前 | 现在 |
|---|---|---|
| 01-SHA2 | missing | missing（导航页，无独立可执行单元） |
| 02-Padding | build | build |
| 03-MessageExpansion | build | build |
| 04-Compression | build | build |
| 05-Digest | partial | **build** |

`build 3→4 / partial 1→0 / missing 1`，`gaps 3→1`。CMAC/CCM 只变 `inputs.blockTypes 249→254`。

## 5. 结构数字（全套同步）

| 数字 | 旧 | 新 |
|---|---:|---:|
| 活动块 | 249 | **254** |
| 合并去重类型 | 275 | **280** |
| 无 Demo 引用的块 | 116 | **121** |
| 带下拉选项的块 / 选项文本 | 64 / 298 | **66 / 304** |
| 原语调用索引 | 72 | **75** |
| 块名词表 token | 468 | **473** |

同步位置：README、docs/README、CONFORMANCE-INVENTORY（含族表、无 Demo 清单、逐块证据行）、COVERAGE、
PRODUCT-CERTIFICATION-FEASIBILITY、docs/blocks/INDEX、docs/blocks/hash.md(.en)、
`docs/standards/fips180-4-SHA2/{01-SHA2,05-Digest}.md`、`BLOCK-IO-CONTRACT.json`。

## 6. 门禁

```text
p4-verdicts --self-test → 25/25
verdicts:index:check    → ok
docs:index:check        → ok
vue-tsc / eslint        → 0 / 0
test:unit               → 215 文件 · 2189 通过 | 1 跳过
verify:all              → rc=0（模板 29/29、演示 60/60）
metacrypt type-check    → rc=0
metacrypt verify:templates → 29/29
```

## 7. 边界

- 01-SHA2 仍 missing：该页是算法族导航，条目页自己写明「没有独立归属的公式或伪代码规范单元」；
  SHA-1 块只作标准构件，其证据在逐块证据行与 CAVP 测试。
- 拆分链只覆盖单分组；多分组要用 `ctrl_iterate` 组合，属试点工程，不在本轮块契约内。
- 未做真浏览器点击验证：UI 证据是 `verify:templates` 逐块实例化 + 60 Demo 双语言回归。
