# S9（2026-11-23）：CMAC 块 tooltip 补条款号（`cmac_mac`）

## 1. 怎么发现的

S8 之后顺手核 CMAC 的 L2 明细，看到 03-MAC 的 L2 = 0，拒绝/不可比列表是：

```
cmac_mac: tooltip 只有标准号、没有条款号，不可比
cmac_subkeys: 6.1 vs 6.2（正确拒绝）
```

也就是说：**03-MAC 正是 §6.2 MAC 生成页，而实现它的 `cmac_mac` 因为 tooltip 只写「NIST SP 800-38B」被判不可比**。这不是判据错，是证据缺失。

## 2. 原文依据

- SP 800-38B §6.2 = MAC Generation；§6.1 = Subkey Generation。
- `cmac_mac` 自己的 tooltip 原文就写着「子密钥生成（GF(2^128) 加倍）+ CBC-MAC」——描述已经是两步，只是没有编号。
- 03-MAC 的步骤表 s4 点名 `cmac_mac`（Mn 的条件掩码在它闭包里），s1 点名 `cmac_subkeys`；L1 已命中 `cmac_mac`。

改法只是把已有描述编号：`CMAC 认证标签（NIST SP 800-38B §6.2，子密钥生成见 §6.1）`。没有新增能力断言，也没有删「不是完整 CMAC 测试集或认证」的边界句。

## 3. 结果

| 条款 | 改前 L2 | 改后 L2 | 命中 |
|---|---|---|---|
| 01-CMAC | 1 | 2 | cmac_mac, cmac_subkeys |
| 02-Subkeys | 1 | 2 | cmac_mac, cmac_subkeys |
| 03-MAC | 0 | 1 | cmac_mac |

`clausesWithSameVariantL2` 2 → 3；`counts` 其余四项（clauses 3 / build 0 / partial 3 / missing 0、L1 3、gaps 6）与三档判定不变。FIPS 裁决逐字节不变（`6c43626f…`）；CCM 裁决不变（`cmac_mac` 引的是 800-38B，不进 38C 的 standardBlocks）。

## 4. 一条纪律（本轮踩到）

第一次跑单测时我**同时在重建 block-index / verdicts-index**，结果 1 例失败；串行复跑两次都是 213 文件 / 2176 通过 | 1 跳过。失败用例名没留存，所以不把「一定是并发读半边文件」写成结论——但生成物目录被测试读取是事实，**重建索引与跑单测不能并行**这条要守住。

## 5. 门禁

```
p4-verdicts --self-test → 18/18（本轮未改脚本）
verdicts:index:check    → ok（hash c8fe83e61af488f1）
docs:index:check        → ok
vue-tsc / eslint        → 0 / 0
vitest run tests/unit   → 213 文件 · 2176 通过 | 1 跳过
verify:all              → rc=0（模板 29/29、演示 60/60）
```
