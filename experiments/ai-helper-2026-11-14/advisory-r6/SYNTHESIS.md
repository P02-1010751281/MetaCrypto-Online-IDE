# R6 综合：三席意见与本轮已做/待裁定（2026-12-02）

三席（`seat-kimi.md` / `seat-gpt.md` / `seat-glm.md`）读的是同一份 `TASK.md` 与同一棵树。

## 1. 一致结论

1. **不调排序**。三条未命中里，q12 是题面 `out=IntList` 与契约 `Words32` 矛盾；q04/q05 是退役块
   端口为 null、被结构过滤排除。去掉过滤后三个期望块都在前 3，打分没有可归因缺陷。
2. **q12 是修夹具**：改 `out`，`expect` 不动（三名席位用词一致）。
3. 迁移必须满足的验收面：expect 每项能回指 demo/工具箱块、其它集逐字节不变、
   改前改后逐题 top5+score 快照、`signedBy` 不等于补 expect 的人、owner 裁定口径变更。

## 2. 分歧（q04/q05）

| 席位 | 选择 | 关键理由 |
|---|---|---|
| GLM（原称 A） | expect 换成 demo 原子块 | 退役块用户已拖不到，保留它等于推荐界面上不存在的块；不选 D 因为题面是签核过的原话 |
| GPT（原称 D） | 不动冻结集，新开 `demo` 档提案 | 「怎么搭」按规格 §2.2 属 demo 档；演示而非名次定义答案 |
| Kimi（原称 D，与 GPT 的 D 不是同一案） | expect 换成完整模板 `proc_mode_*` | 单块迁移会把任一零件算对；但模板端口为 null，须先补端口元数据 |

注：席位报告里 GPT 与 Kimi 都用了字母 D，但指的不是同一案；本表按席位记，不用字母。

注：原子块案与 demo 档案在评分口径上都受 OR 语义影响（任一命中即 hit），差别在档位归属与是否改冻结集；
D′ 是唯一能表达「整算法一个答案」的写法，但以「模板端口入索引」为前置工作。

## 3. 本轮已执行

- q12：`out: IntList → Words32`，`expect` 未动；主集 27/30 → **28/30**，其余四套逐字节不变。
- 三席报告全部落盘（kimi 595 字 / gpt 593 字符 / glm 约 590 字），逐份核对存在与结论。
- 记数订正：holdout2 是 15 题（14/15），此前 28/30 是错写。

## 4. 待 owner 裁定

q04/q05 走哪一案：GLM 案（原子块）、GPT 案（demo 档新集）还是 Kimi 案（完整模板）。
若选 GPT 案，冻结集保留 28/30 并单开一份 demo 档签核集；若选 GLM 案，按上面的验收面补快照与签核字段。

**Kimi 案的前置已核实（2026-12-02 17:20，本条更正本轮早先的说法）：**

- `TemplateInfo`（`src/blocks/procedure/blocks/shared.ts:264-269`）只有 `name/paramName/paramType/category/params`，
  **没有返回类型字段**；`grep -rn returnType src/blocks/` 为空。
- 模板块是定义块：`BODY` 语句输入 + `RETURN` 值输入且 `.setCheck(null)`，**没有输出连接**
  （`template-blocks.ts:60`）；参数是「文本字段 + 类型下拉」，不是类型化输入连接。
- 因此「模板端口入索引」不是在既有数据上补一格，而要做三件事：① 给 26 个模板新增 `returns` 声明
  （单参数类型名如 `bytes`/`int_list`/`seed` 已存在，返回类型没有；ML-KEM KeyGen/Encaps 的返回值是复合变量 `ret`，要先定表示法）；
  ② 索引构造器为非契约块合成签名端口，并把域类型名归一成契约的 check 名（`bytes`→`Bytes`、`int_list`→`IntList`）；
  ③ 才轮到改题集。产品侧确有缺口：界面 `BlockSearchPanel.vue:186-187` 暴露输入/输出类型过滤，
  26 个模板在这些过滤下一次都不会出现。
连带 h12（`mode_ctr_encrypt`）与 q01（`cmac_mac`）要同案处理。
