# R6 席位意见（seat-glm，只读）

## 结论

三条未命中同一根因：**题面过滤与索引里的端口事实不一致**，不是排序。q12 是类型名写错；q04/q05 是期望块已退契约、索引端口为空，被 `in/out=Bytes` 过滤掉。建议只修夹具（q12 过滤、q04/q05 expect 迁移），**不动排序**。

实测（`dist-verify/ai-helper-blocksearch.js query`，只读）：去掉类型过滤后 `gcm_encrypt` 第 1（28.95）、`mode_ctr_encrypt` 第 1（63.47/24.95）。索引里 11 个退役块全部 `inputs=[]`、`outputCheck=null`；`block-search.ts:145-146` 对无端口块一律排除。

## 逐条

1. **q12：算修夹具。** 契约 `hash_sha256_compress` 的 `outputCheck` 是 `Words32`（BLOCK-IO-CONTRACT.json:5048），题面 `out=IntList` 与事实矛盾。改 `out` 为 `Words32`，expect 不变；实测排第 1（57.96，第 2 名 50.82）。改 expect 或改排序都是在绕开写错的那一格。

2. **q04/q05：选 A（换成替代演示的原子块），不选 B。**
   - q04 expect = `["aes_encrypt_block","gcm_ghash"]`，来源 GCM-Encrypt.json 实际用块；
   - q05 expect = `["aes_encrypt_block","data_bytes_increment"]`，来源 Mode-CTR.json 实际用块；
   - 每项须由工具从 demo 提取并 ⊆ 索引（规格 §4.2 第 6 条）。
   - 不选 B：退役块用户已拖不到（`toolbox-config.ts:60`），保留它等于让检索推荐一个界面上不存在的块，C 同理。不选 D：题面是签核过的用户原话，不应为迁就答案改写。
   - 注意：按现有读数，q04 的 `aes_encrypt_block` 已在第 1、q05 已在第 3，迁移后两题即命中。所以这不是「调到能过」，而是**期望对象换成界面上真实存在的那个**。

3. **不都做。** 排序这一腿没有必要：三条在去掉过滤后正确块都在前 3，排序没有可归因的缺陷。动排序会影响五套题集与其余检索消费方（面板检索、缺席判定），却没有要修的问题。

4. **验收判据：**
   - 命中依据：每个 expect 块能回指 demo 文件实际用块 + 工具箱非退役；
   - 读数：主集 27/30 → 30/30，其余四套逐字节不变（`cmp` track 报告）；
   - 逐题名次：改前改后各出一份 top5+score 快照，只有 q04/q05/q12 三行允许变；
   - 签核：三题填 `source`/`signedBy`，`signedBy` ≠ 补 expect 的人（规格 §4.2 第 5 条）；五套是 legacy 裸数组，填字段会切 v2 报告格式，需在提案里写明；
   - 需要第二人复核：由 owner 裁定口径变更（规格 §4.1「补 expect 后冻结，之后不改」）。

5. **最大风险：** 主集 30/30 之后不再有可见缺陷，真实缺口（q04 第 2 到第 5 仍是 ascon/rsa/decrypt/key_expand）会被满分掩盖。

## 顺带发现（未在任务书内）

hard 集 **h12**「用计数器模式加密一段消息」expect=`mode_ctr_encrypt`，当前靠退役块排第 1 命中。它是无过滤题，迁移 q05 后它与主集口径不一致，应一并提案。h02、q01 的 `cmac_mac` 同属退役块，但靠 `hash_hmac` 命中，不影响读数。

## 本次未核实的事项

- 未重跑 `eval`、未重建索引（约束禁止）；「迁移后 30/30」是按 OR 语义从现有 top5 推出，未实跑。
- GCM-Encrypt.json / Mode-CTR.json 的块清单由我解析 JSON 得出，未用仓库的提取工具核对。
- `proc_mode_ctr` 是否在工具箱可见、是否应算 GCM 的替代入口，未核实。
- 产品侧检索是否也走同一结构过滤，未读面板调用链。
- 签核字段在 legacy 集上的具体迁移写法，未读 `ai-helper-eval-expect.ts`。
