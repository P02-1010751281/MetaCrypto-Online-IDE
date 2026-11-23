# S8（2026-11-23）：L2 闸门补步骤级（SP 800-38C §6.1 的八步细分）

上一轮（§154）披露的边界：闸门只到条款级，`§6.1 步骤 5–8` 与 `§6.1 步骤 2–4` 都归约成 `6.1`，所以 04-CTR 页里 CBC-MAC 块仍计命中。本轮把这一层补上。

## 1. 改动

`scripts/p4-verdicts.ts`：

- 新增 `StepRange` / `stepRanges()` / `stepsIntersect()`：从 `§6.1 步骤 2–4`、`§6.1 步骤 5` 这类文本取「条款 + 步骤区间」，单步记成 `a–a`。
- 闸门在条款号相交之后再收一次：**只有双方对每个共享条款都写了步骤**才按步骤比；任一侧没写就退回条款级。理由是不猜——缺失不等于不相交。
- `l2.rejected` 新增 `tooltipSteps` / `positionSteps` 字段，拒因写明两边的步骤区间。
- `--self-test` 14 → 18 条：步骤解析、单步 `a–a`、相交判定、`clauseIntersection` 的返回形状。

## 2. 一个必须记下来的踩坑

第一版把 `match.intersection` 当成字符串数组来比较（`intersection.every(clause => ...)`）。实际它返回的是 `{ block, position }` 对，于是 `item.clause === clause` 恒为 false、`stepComparable` 恒 false——**步骤过滤静默不生效，而 self-test 当时 17/17 全绿**。

发现方式不是自测，是对着产物看数：改完重跑，04-CTR 的 L2 仍是 3（`ccm_cbc_mac` 还在命中）。于是打印该条目的 `clause` 字段，看到 `intersection: [{ block: '6.1', position: '6.1' }]`。

修法：先用 `pair.block === pair.position` 取精确共享条款，再补一条自测钉住返回形状（`clauseIntersection(...).intersection[0]?.block === '6.1'`），防止以后重构又把它变成「全绿但没生效」。

## 3. 结果

| 条款 | 改前 L2（§154） | 改后 L2 | 说明 |
|---|---|---|---|
| 01-CCM | 4 | 4 | 定位无步骤号 → 条款级，不变 |
| 02-Formatting | 3 | 3 | 同上 |
| 03-CBC-MAC | 3 | 3 | 步骤 1–4 与各块步骤均相交 |
| 04-CTR | 3 | **2** | `ccm_cbc_mac`（步骤 2–4）与定位（步骤 5–8）不相交，被拒 |

被拒条目原文：

```json
{ "blockType": "ccm_cbc_mac",
  "tooltipSteps": [{ "clause": "6.1", "start": 2, "end": 4 }],
  "positionSteps": [{ "clause": "6.1", "start": 5, "end": 8 }],
  "reason": "条款号相交但步骤区间不相交：块自述 §6.1 步骤 2–4，条款标准定位 §6.1 步骤 5–8" }
```

FIPS 与 CMAC 的裁决逐字节不变（`6c43626f…` / `5c8ef0ae…`），CCM 的 `counts` 四项也不变（clauses 4 / build 0 / partial 3 / missing 1，L1 4，gaps 8）。

## 4. 边界

- 只有双方都对同一共享条款写了步骤才收紧；01-CCM、02-Formatting 的定位没有步骤号，仍按条款级判。
- 步骤号只从「§数字条款 步骤 a–b」取，附录号（§A.x）与正文号不跨轴。
- 这是比上一轮更紧的判据（少一条命中），不是放宽。

## 5. 门禁

```
p4-verdicts --self-test → 18/18
verdicts:index:check    → ok（hash c8415930a5322b10）
docs:index:check        → ok
vue-tsc / eslint        → 见 commands.log
vitest run tests/unit   → 见 commands.log
```

本轮未改 `src/`、未改文档语料，故未跑 `verify:all` 与 standards 三门禁（无输入变化）。
