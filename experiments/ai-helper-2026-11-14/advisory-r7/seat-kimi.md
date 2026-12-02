# R7 Kimi 席

结论：选 P2；P1 把签名伪装成插槽。

- **Q1**：定义块仅 BODY 与无约束 RETURN（template-blocks.ts:59–60），outputCheck 还管连线（action/validate.ts:326–346）。独立签名仅供过滤，不回填或改打分。
- **Q2**：bytes→Bytes、int→Number、int_list→IntList；poly/seed/key/message 不过滤，复用 typecheck.ts:63–75，不猜 poly、不一律映 Bytes。
- **Q3**：多值用有序 returns，未知留空；仅整体为 Bytes 才命中 out=Bytes。encaps 单值按赋值链核为 Bytes（ML-KEM-Encaps.json:12038–12049）；keygen 只是片段（template-prefill.ts:154–157）。
- **Q4**：标「模板签名参数／模板返回」，注明「非插槽，RETURN 无类型约束」；不显示 →Bytes。
- **Q5**：h12 换 proc_mode_ctr；proc_cmac 不存在（template-blocks.ts:128–155），q01 留 hash_hmac、删 cmac_mac，完整 CMAC 另用 demo 档。
- **Q6**：重建索引，跑 check-expect、五集 eval、单测与 R-TEST-01；双索引 cmp，未改题 top5+score 不变。absence-cases 须接回消费点再重跑（RESULTS.md:14986–14988）。可切 v2，无 target/pass，勿与 v1 比字节。DTY 须实际复核本次 expect，旧 operator 记录不算（p4/signoff/sp800-38b-cmac-2026-12-01.json:11）。

本次未核实：DTY 实际签核、source、其余模板返回类型；未跑 eval。
