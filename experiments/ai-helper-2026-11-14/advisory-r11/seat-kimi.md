结论：先修旧代码兼容，暂缓扩围。

Q1【不成立】模板预填可编辑图；复合块（`argon2_hash`）是单块闭包；procedure 靠手拼。CCM 抽 41 块主过程而非 175 块全图，有快捷/可读价值；纯包黑盒才低值。

Q2【不成立】68 个 Demo 有 36 个单根，XTS/CCM/ML-KEM 达 160/175/1496 块，全拆会失控。黑盒留作快捷入口，仅教学明确且可控者配 procedure。

Q3【不成立（完全无影响）】合法输出不变，非法异常/错曲线拒绝已变。HMAC 按名＋参数数＋槽匹配，撞名即弃；但 f5c0 删旧名，实测 `falconSamplerZ`/`ecdh_point_add` 静默成 procedure。

Q4【成立（须治理）】`legacyPadBlock` 限入 compat/teaching 适配器；教学变体可留，SLH/`pq_sample_ntt` 须供 FIPS 替代，旧行为 v2.x 废弃、v3 迁移后删。代价：双轨、向量、迁移。

Q5【成立（有外部变化）】b0d 仅生成器/测试；f5c0 改模板块定义，未动契约/`toolbox-config.ts`，但函数面板与勾选后的动态工具箱已变。契约若动，连带门禁、索引、AI Helper 及镜像。

Q6【成立】先用 f5c0 前 ECDH/ECDSA/Falcon 真实输出做去题头反翻译回归，正确还原或显式拒绝后再扩围。

有阻塞项（旧代码错分；§221 `verify:all` 待复跑）。
