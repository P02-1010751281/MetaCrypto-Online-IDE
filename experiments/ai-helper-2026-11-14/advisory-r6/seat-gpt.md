1. **q12 修夹具**：out 改 `Words32`，expect 留 `hash_sha256_compress`。契约输出为 Words32（BLOCK-IO-CONTRACT.json:5027–5049）；runEval 先按类型过滤，调序无效。
2. **q04/q05 选 D，另提案、不改冻结集**：题面改问如何用现有块搭建，答案分别指向 `procedures/GCM-Encrypt.json`、`procedures/Mode-CTR.json`；requiredBlocks 由工具提取（R3 §2.2、§4.2）。演示而非名次定义答案；两旧复合块已降格隐藏（deprecated.ts:42–45,69–74）。
3. **不调排序**：q12 是类型过滤错误；q04/q05 目标块已不在工具箱，调序无济于事且影响其它查询。
4. **验收**：owner 裁定后建新版本；核演示提取、索引/契约及向量回归；同代码索引下留五集逐题 top5、命中和汇总前后对照，解释每项变化；填 `source`/`signedBy`，不同人出题/补 expect/签核，至少第二人独立复核（R3 §4.2、§8）。
5. **最大风险**：把单组件命中误报成完整算法命中。

**本次未核实**：未跑评测/向量回归；未核当前五集名次、签核人或取得 owner 裁定。