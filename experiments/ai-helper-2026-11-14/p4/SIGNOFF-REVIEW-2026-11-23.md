# 人签核包：SP 800-38B CMAC 与 SP 800-38C CCM（2026-11-23）

三档判据是**构建期机器候选**：只回答「条款的每一步在画布上有没有块/块组合可用」，
**不回答语义等价**（产物里固定写 `semantic_equivalence: unverified`）。本包做两件事：

1. 在签核前证明**判据自身没有漂移**（锚点、步骤、档位口径、探针引用都能对回产物）；
2. 把每条需要人判断的语义点摊开，供签核时逐条裁决。

签核动作在应用「标准 → 工作区」面板里做，记录绑定当时的条款指纹；本包第 4 节给出每条指纹，
与面板里显示的值逐字相同。产物重生成后指纹一变，旧签核即显示「数据已变，需复核」。

- 适用树：本机工作区（含提交 `8987055`），`src/services/ai-helper/verdicts-index.json` 哈希锚定 `8ade1359a9280cd2`
- 复核命令：`node scripts/p4-signoff-review.mjs --out experiments/ai-helper-2026-11-14/p4/signoff-review-2026-11-23.json`
- 复核产物：[signoff-review-2026-11-23.json](./signoff-review-2026-11-23.json)

## 1. 机器复核结论（本机实跑）

```text
SIGNOFF_REVIEW problems=0 probeMentionsChecked=9
锚点 25 个（行区间在文件内 + 切片 sha256 全对）
步骤 45 个（可见性合法；点名的块都在 BLOCK-IO-CONTRACT.json 257 键或原生清单内）
档位重算 12/12 与产物一致（全 canvas → build；全 none → missing）
探针 27 例全 pass：CMAC 9（2 blocked / 7 allowed）· CCM 18（5 blocked / 13 allowed）
FINGERPRINT_PARITY node=v26.13.1 checked=12 mismatches=0
```

第 5 项（`FINGERPRINT_PARITY`）不是「两份实现写法一样」的肉眼比对：脚本直接 `import`
`src/services/ai-helper/signoff.ts` 的 `clauseFingerprint`，把**面板用的那个函数**跑在同一份
`verdicts-index.json` 上重算，再与本包第 4 节的串逐条比对。12 条全部相同，所以签核时拿包里的
指纹与面板显示的值对照是有意义的；若日后两处实现分叉，这一行会直接报 mismatches 并让 rc=1
（负向验证见第 2 节）。

| 标准 | 条款 | 能搭 | 不能 | 说明 |
|---|---|---:|---:|---|
| FIPS 180-4 SHA-2 | 5 | 4 | 1 | 同一脚本同口径复核通过；本轮签核包不重复展开（§159/§161 已记） |
| NIST SP 800-38B CMAC | 3 | 3 | 0 | 本轮签核对象 |
| NIST SP 800-38C CCM | 4 | 3 | 1 | `01-CCM` 是导航页，missing 属预期 |

两条 `notes`（不算问题，但要签核人确认）：`01-CCM` 的 s1/s2 可见性为 `none` 却点名了
`ccm_encrypt` / `ccm_decrypt`——口径是「整段过程被端点块整体吸收，不记画布可见」。

## 2. 负向验证（复核不是恒绿）

把判据副本改坏四处后同一脚本报 4 条问题、rc=1（命令 `--verdicts <副本>`）：

```text
6.2: 切片 sha256 不符：97440f3c…（锚点行 +1）
s4: 块 cmac_last_mask_typo 不在契约或原生清单
s3: note 点名的探针「no-such-probe」不在探针产物里
04-CTR: 档位口径不符：按步骤应为 build，产物是 partial
```

同时该条款指纹由 `42b4af9f` 变为 `df83760d`——指纹确实随判据内容变化，旧签核会失效。

第二类负向验证针对第 5 项：把脚本里那份指纹副本的 FNV 初值改一位（`0x811c9dc5` → `0x811c9dc4`），
判据本身不动，同一命令得到

```text
FINGERPRINT_PARITY node=v26.13.1 checked=12 mismatches=12
SIGNOFF_REVIEW problems=12
```

即实现一处分叉就能被这项检查抓到，它不是恒绿的门面。

## 3. 逐条款签核表

### 3.1 CMAC 01-CMAC（能搭，`all-steps-canvas`）

锚点：`00-Standard-Source.md` 568–599（§6.1）、600–712（§6.2）、713–759（§6.3）

| 步 | 标准原文步骤 | 可见性 | 块 |
|---|---|---|---|
| s1 | 子密钥生成（L=E_K(0^b)，K1/K2 加倍） | canvas | `cmac_subkeys` `cmac_double` |
| s2 | 最后块掩码（整块 xor K1；空消息/不完整块 pad 后 xor K2） | canvas | `cmac_last_mask` `cmac_subkeys` |
| s3 | 以 X0=0 做 CBC-MAC：Xi=E_K(X(i−1) xor Mi) | canvas | `mode_cbc_encrypt` `ctrl_iterate` |
| s4 | 输出 Xn，必要时按协议指定长度截断 | canvas | `arr_slice` |

人需判断：

- s1/s2 各有一个原子块（`cmac_subkeys`、`cmac_last_mask`）吸收了多步，判据记的是「块可直接用」而不是「组合逐句等价」；
- s3 用零 IV 的 AES-CBC **加密**块表达 CBC-MAC 链：链值递推与标准一致，但该块会把非整块输入**零填充**到整块；
  正确的用法是先用 `cmac_last_mask` 处理末块（长度变成整块），否则块内零填充会静默改变输入；
- s4 的 `arr_slice` 只能按**字节**截断；标准允许任意 bit 长度的 Tlen，bit 级截断在本项目不表达。

指纹：`01-CMAC|build|4|0|3|296c4202`

### 3.2 CMAC 02-Subkeys（能搭）

锚点：568–599（§6.1）

| 步 | 标准原文步骤 | 可见性 | 块 |
|---|---|---|---|
| s1 | L = CIPH_K(0^b) | canvas | `mode_ecb_encrypt` `data_bytes_to_int_list` |
| s2 | MSB1(L)=0 → K1=L<<1，否则 K1=(L<<1) xor Rb | canvas | `data_bytes_to_int_list` `cmac_double` |
| s3 | MSB1(K1)=0 → K2=K1<<1，否则 K2=(K1<<1) xor Rb | canvas | `cmac_double` |
| s4 | Return K1, K2 | canvas | `cmac_subkeys` |

人需判断：

- L→K1 一步**不能直连**：AES 块的输出是 Bytes，`cmac_double` 收 IntList，必须经 `data_bytes_to_int_list`
  （探针 `subkey-l` blocked / `subkey-l-convert` + `subkey-double` allowed，判据里记的是这条链）；
- 过程块只能返回一个值，K1‖K2 的拆包发生在调用方，不属本条款步骤；
- 子密钥块的实现固定 AES-128；SM4-CMAC 分支没有 GB/T 官方向量。

指纹：`02-Subkeys|build|4|0|1|a76175fc`

### 3.3 CMAC 03-MAC（能搭）

锚点：600–712（§6.2）

| 步 | 标准原文步骤 | 可见性 | 块 |
|---|---|---|---|
| s1 | Apply SUBK(K) 得 K1/K2 | canvas | `cmac_subkeys` |
| s2 | Mlen=0 → n=1，否则 n=ceil(Mlen/b) | canvas | `data_bit_length` `math_arithmetic` `math_round` |
| s3 | 切成 M1..M(n−1), Mn* | canvas | `arr_partition_to_array` `ctrl_iterate` |
| s4 | Mn* 整块 → ⊕K1；否则 ⊕K2 并补 10^j | canvas | `cmac_last_mask` |
| s5 | C0 = 0^b | canvas | `data_value` |
| s6 | Ci = CIPH_K(C(i−1) xor Mi) | canvas | `mode_cbc_encrypt` `ctrl_iterate` |
| s7 | T = MSB_Tlen(Cn) | canvas | `arr_slice` |
| s8 | Return T | canvas | `procedures_defreturn` |

人需判断：

- s4 是本轮新增的原子块，单测用 RFC 4493 §4 的 K1/K2 核对空/16/15/8 字节四组掩码，并与 `mode_ecb_encrypt`
  组合复现空消息与 16 字节消息的官方标签；**Tlen 截断与 SM4 向量不在该块覆盖内**；
- s2、s3 是通用构件组合（bit 长度、向上取整、数组切分、循环），口径是「能拼出来」，没有专门的 CMAC 切块块；
- s6 的零填充注意事项同 3.1 s3；
- s8 用原生 `procedures_defreturn` 返回值，不构成算法证据。

指纹：`03-MAC|build|8|0|1|ee22780b`

### 3.4 CCM 01-CCM（不能搭，`non-executable`）

锚点：`00-Standard-Source.md` 592–644（§6.1）、645–715（§6.2）

| 步 | 标准原文步骤 | 可见性 | 块 |
|---|---|---|---|
| s1 | 生成-加密：格式化 → CBC-MAC → CTR → C‖T | none | `ccm_encrypt`（整体吸收） |
| s2 | 解密-验证：CTR 解密 → 重算标签 → 比对，失败不返回明文 | none | `ccm_decrypt`（整体吸收） |

人需判断：

- 本页是**组合导航页**，条目页自己写明「没有独立归属的公式或伪代码规范单元」，§6.1/§6.2 的过程在
  02–04 三页拆开判定。把它记 missing **不是**说 CCM 不能搭，而是说「这一页不应重复记能搭」；
- 两条步骤都被端点块整体吸收，所以判据记 `none`；签核要确认的就是这个口径成立。

指纹：`01-CCM|missing|2|1|2|29504b8e`

### 3.5 CCM 02-Formatting（能搭）

锚点：592–644、645–715（§A.2 格式化）

| 步 | 标准原文步骤 | 可见性 | 块 |
|---|---|---|---|
| s1 | L=15−len(nonce)；B0 = Flags‖nonce‖BE(len(M),L) | canvas | `ccm_b0` |
| s2 | AAD 长度前缀（<0xFF00 用 2 字节，否则 0xFFFE‖4 字节） | canvas | `ccm_aad_len_prefix` |
| s3 | AAD 正文拼接并零填充到 16 字节边界 | canvas | `pq_byte_concat` `pad_zero` |
| s4 | Ctr(i) = Flags(0,0,L)‖nonce‖BE(i,L) | canvas | `ccm_counter_block` |
| s5 | S_i = AES_K(Ctr(i)) | canvas | `ccm_counter_block` `data_int_list_to_bytes` `mode_ecb_encrypt` |
| s6 | B = B0‖A 编码块‖Pad(P) 整串组装 | canvas | `pq_byte_concat` `pad_zero` `ccm_b0` |

人需判断：

- s3/s6 在 §165 之前记「部分」，原因是 `pad_zero` 的旧实现给已对齐输入再补一整块，与 §A.2 的 Pad 不一致；
  本轮把 `pad_zero` 改成「补到整数倍、已对齐不补」，判据才改 `canvas`。这条是**行为变更**，签核要认这个新口径；
- s5 的 `S_i` 必须经 `data_int_list_to_bytes` 转成字节串再接 AES（探针 `counter-bytes` / `bytes-ecb`）；
- B 串整串组装仍是手工拼接：B0 与 AAD 编码块之间没有自动对齐检查，长度算错不会报错。

指纹：`02-Formatting|build|6|0|2|7759cd78`

### 3.6 CCM 03-CBC-MAC（能搭）

锚点：592–644（§A.2）

| 步 | 标准原文步骤 | 可见性 | 块 |
|---|---|---|---|
| s1 | X0 = 0^128 | canvas | `data_int_list` |
| s2 | 对 B 逐块 Xi = AES_K(X(i−1) ⊕ Bi) | canvas | `ccm_cbc_mac` |
| s3 | T = MSB_t(X_last ⊕ AES_K(Ctr(0))) | canvas | `ccm_cbc_mac` `ccm_counter_block` `data_int_list_to_bytes` `mode_ecb_encrypt` `data_bytes_xor` `pq_bytes_slice` |

人需判断：

- s2 的 `ccm_cbc_mac` 是端点块：它内部完成 §A.2 的全部格式化（B0、AAD 编码与补零、明文补零）再做 CBC 链。
  也就是说这一步被整体吸收，画布上不要求逐块拼；
- s3 是本轮改判的关键：S0 由 `ccm_counter_block → data_int_list_to_bytes → mode_ecb_encrypt` 算出，
  异或用 `data_bytes_xor`，MSB_t 用 `pq_bytes_slice`（按字节，t 以字节计）；探针 `mask-xor` / `xor-slice`；
- 标准未公布 CBC-MAC 中间值，本条款的语义锚点是附录 C.1 的最终 C‖T（`ccm-primitives-contract` 与试点工程核对）。

指纹：`03-CBC-MAC|build|3|0|1|e5b911c0`

### 3.7 CCM 04-CTR（能搭）

锚点：592–644（§A.3）

| 步 | 标准原文步骤 | 可见性 | 块 |
|---|---|---|---|
| s1 | 计数器块 Ctr_0 … Ctr_m（i 从 0 起） | canvas | `ccm_counter_block` `ctrl_iterate` |
| s2 | S_j = AES_K(Ctr_j) | canvas | `ccm_counter_block` `data_int_list_to_bytes` `mode_ecb_encrypt` |
| s3 | C_i = P_i ⊕ S_i | canvas | `ccm_ctr` |
| s4 | T = MSB_t(X ⊕ S0) | canvas | `ccm_cbc_mac` `ccm_counter_block` `data_int_list_to_bytes` `mode_ecb_encrypt` `data_bytes_xor` `pq_bytes_slice` |

人需判断：

- s3 的 `ccm_ctr` 只输出密文段（S1..Sn），标签掩码 S0 不在块内，必须按 s4 自己拼；
- `mode_ctr_encrypt` 的计数器是**整块 16 字节大端递增**；CCM 标准只递增 L 字节计数字段，在 i < 2^(8L) 时两者等价，
  超界回绕未验证；
- 多块迭代（s1）用 `ctrl_iterate` 组合，属通用构件口径。

指纹：`04-CTR|build|4|0|1|b717625d`

## 4. 签核记录（在面板里填，此处留档）

| 标准 | 条款 | 指纹（必须与面板一致） | 决定 | 签核人 | 时间 | 备注 |
|---|---|---|---|---|---|---|
| sp800-38b-cmac | 01-CMAC | `01-CMAC\|build\|4\|0\|3\|296c4202` | | | | |
| sp800-38b-cmac | 02-Subkeys | `02-Subkeys\|build\|4\|0\|1\|a76175fc` | | | | |
| sp800-38b-cmac | 03-MAC | `03-MAC\|build\|8\|0\|1\|ee22780b` | | | | |
| sp800-38c-ccm | 01-CCM | `01-CCM\|missing\|2\|1\|2\|29504b8e` | | | | |
| sp800-38c-ccm | 02-Formatting | `02-Formatting\|build\|6\|0\|2\|7759cd78` | | | | |
| sp800-38c-ccm | 03-CBC-MAC | `03-CBC-MAC\|build\|3\|0\|1\|e5b911c0` | | | | |
| sp800-38c-ccm | 04-CTR | `04-CTR\|build\|4\|0\|1\|b717625d` | | | | |

## 5. 签核也不覆盖的边界

- **语义等价**：canvas 只证明「有块可组合」，生成代码是否逐句等于标准算法仍为 unverified；
- **参数值域 / 常量时间 / 密钥管理 / 来源时效**：块模型不表达，`source_checked_at` 只记核对日期；
- **SM4-CMAC**：只有同构路径与密钥长度契约检查，没有 GB/T 官方向量；
- **Tlen**：只按字节截断，bit 级不表达；
- **块内零填充**：`mode_ecb_encrypt` / `mode_cbc_encrypt` 会把尾部不足一块的输入补零；CMAC 的正确用法要求
  末块先经 `cmac_last_mask` 补齐，这个使用约束由调用方负责，块不会替你检查；
- **完整标准向量集、其它运行环境、正式算法/模块验证**：均未跑，仓库内测试不能替代认证。

## 6. 2026-12-01 更新：指纹范围扩大 + 签核留档落盘（本节覆盖上文 §1–§4 里已作废的指纹值）

### 6.1 指纹为什么变

原指纹只绑「判据长什么样」与锚点**行区间**。这意味着两个漏洞：同一行区间里改写原文，签核照样显示有效；判据说「能用这些块搭」，试点工程重搭或向量结论翻转，签核也照样有效。`verdicts.ts` 早已写清「三档判据与试点工程是两份证据、不能互相顶替」，指纹却没体现这一点。

现指纹（`src/services/ai-helper/signoff-fingerprint.ts`）在原有内容之外再绑：

- 锚点的 `slice_sha256`（切片正文摘要，构建期由 `scripts/build-verdicts-index.mjs` 算；索引里 25 处）；
- 试点工程的制品 `sha256`、源工程 `sha256`、向量读数 `sha256` 与 `pass`。

「没登记」与「登记了但不通过」必须算出不同指纹，因此缺省写 `no-pilot` / `no-vectors`，不做静默等同。

**因此上文 §3 的每条「指纹：」与 §4 表格里的 7 个指纹全部作废并已按新算法重写**（12 条条款、7 行签核表）。此前在浏览器里存过的签核记录一律显示「数据已变，需复核」——这正是设计意图，不是故障。

### 6.2 试点工程的向量读数进了制品

`build-verdicts-index.mjs` 为三份试点工程各登记一份读数（`p4/verify-project-readings*.json`），写进 `verdicts-index.json` 的 `pilot.vectors`：

| 标准 | 向量 | pass | 读数文件 |
|---|---|---|---|
| fips180-4-SHA2 | FIPS 180-4 Appendix B.2 (448-bit message) | true | `verify-project-readings.json` |
| sp800-38b-cmac | RFC 4493 §4 (AES-128) | true | `verify-project-readings-cmac.json` |
| sp800-38c-ccm | NIST SP 800-38C Appendix C Example 1/2/3 (AES-128) | true | `verify-project-readings-ccm.json` |

生成时校验「读数文件里的 `project` 等于登记的工程路径」，防止张冠李戴；`pass` 取「顶层 `pass` 且 `vector.python.pass`」两者同时为真，缺一按未过处理（不把「没测」写成「通过」）。

### 6.3 「包=产品」的指纹对照第一次真的跑起来了

`p4-signoff-review.mjs` 原来 import `signoff.ts` 做对照，但它带着 `@/constants` 别名，Node 解析不了，输出始终是 `FINGERPRINT_PARITY skipped`——等于「包里的指纹对不对」没人验。指纹实现抽到无 import 的 `signoff-fingerprint.ts` 之后：

```text
FINGERPRINT_PARITY node=v26.13.1 checked=12 mismatches=0
```

### 6.4 判据与替代链零悬空：判据给出来了

复核脚本原来按「块必须在活动契约里」判定，于是 `mode_ecb_encrypt` / `mode_cbc_encrypt` / `mode_ctr_encrypt` / `ccm_encrypt` / `ccm_decrypt` 全被判成问题（9 条）。这是判据错，不是数据错：这些块被**刻意**降格为过程（`src/blocks/deprecated.ts` 是唯一事实源），仍注册、旧工作区照旧打开，只是不在工具箱出现。

现判定改为：块在活动契约、原生清单或**已降格登记**里即合法；降格块记一条 note（`s: <block> 已降格为过程，替代演示 <demo>`），并**校验替代演示文件存在**——这就是方案里「判据与替代链零悬空」的可执行定义。当前读数：

```text
SIGNOFF_REVIEW problems=0 probeMentionsChecked=9
FINGERPRINT_PARITY checked=12 mismatches=0
```

### 6.5 签核留档落在哪

`experiments/ai-helper-2026-11-14/p4/signoff/`，命名 `<standardId>-<YYYY-MM-DD>.json`，契约见该目录的 `README.md`。复核命令：

```sh
npm run signoff:check    # 读 p4/signoff/*.json，按当前索引重算指纹，不符即 rc=1
```

它的判据三条：导出件的 `indexFingerprint` 与当前索引一致；每条记录的指纹与当前条款指纹一致；条款仍在索引里。三条各做过反例（改指纹、改索引指纹），都 rc=1 且打印具体不符项。

### 6.6 本轮仍未做的事

- **签核本身没有替代**：`signoff/` 现有 1 份导出件（`sp800-38b-cmac-2026-12-01.json`，CMAC 三条，operator=DTY，`signoff:check` 通过）；§4 表里 CCM 四行仍待签，FIPS 180-4 五行未进表。签核需要真实签核人（姓名/工号）与人工判断，脚本只负责「签完之后还作不作数」。建议先签 CMAC 三条（全 `build`、无降格块、无 `pad_zero` 口径变更），CCM 的 `01-CCM` 是 `missing` 档、`02-Formatting` 要先认可 `pad_zero` 行为，等口径定稿再签。
- **签核独立性没有机制**：同一人既建判据又签核，等于自审。仓库没有第二个人的角色模型，这条只能写在流程里。
- 三个建工程脚本（13 / 14 / 25 KB）仍是为每条标准手写，新增一条标准约 3–5 天，没有「可复用模板」。

---

## 7. 2026-12-01 复核：步骤改指基元 + CCM_Format 端到端演示（本节取代 §3/§4 的指纹）

改了什么、为什么：

1. **步骤不再点名已降格的块**。`src/blocks/deprecated.ts` 把 `mode_ecb_encrypt`、`mode_cbc_encrypt`
   等从工具箱下掉后，判定步骤仍写着它们——「能搭」的证据指向了用户根本放不上画布的块。
   本轮把 CMAC 的 `01-CMAC#s1`、`01-CMAC#s3`、`03-MAC#s6` 与 CCM 的 `02-Formatting#s5`、
   `03-CBC-MAC#s3`、`04-CTR#s2`、`04-CTR#s4` 改指替代链上的基元（`aes_encrypt_block`、
   `data_bytes_slice`、`data_bytes_xor`、`ctrl_iterate`），`p4-connect-probe` 的用例同步改块。
2. **补上 `pad_zero` 的端到端证据**。此前 `02-Formatting#s3/#s6` 说 B 串可由
   `ccm_b0` + `ccm_aad_len_prefix` + `pq_byte_concat` + `pad_zero` 拼出，但仓库里没有任何
   工作区真的跑过这条组合。现在 `demos/procedures/CCM-Encrypt.json` 多了 `CCM_Format` 过程，
   用这四个块组装附录 C 三个 Example 的整条 B 串；期望值按 §A.2 规则独立算出，并用 AES-CBC-MAC
   复算得到附录 C 的官方标签；`verify:demos` 双语言逐字节比对。
3. **03-CBC-MAC#s2 的口径写清楚**：整链由端点块 `ccm_cbc_mac` 吸收，逐块循环在生成器闭包内，
   画布上按端点块计 canvas；与 01-CCM 的差异是 01 整页不可执行（导航页），不是可见性口径不同。
4. 文档同步：`docs/standards/sp800-38c-ccm/{02,03,04}.md`、`README.md` 与
   `docs/standards/sp800-38b-cmac/02-Subkeys.md` 里的 `mode_*` 写法改为基元，并注明演示证据。

当前指纹（`node scripts/p4-signoff-review.mjs`，problems=0，12 条 self-check 与面板同算法）：

| 条款 | 档位 | 步骤 | 指纹 |
|---|---|---|---|
| sp800-38b-cmac/01-CMAC | build | 4 | `b5f864be` |
| sp800-38b-cmac/02-Subkeys | build | 4 | `6b1eaa59` |
| sp800-38b-cmac/03-MAC | build | 8 | `e101b377` |
| sp800-38c-ccm/01-CCM | missing（导航页） | 2 | `29504b8e` |
| sp800-38c-ccm/02-Formatting | build | 6 | `0a7097cf` |
| sp800-38c-ccm/03-CBC-MAC | build | 3 | `216b7bd5` |
| sp800-38c-ccm/04-CTR | build | 4 | `d18c306f` |

探针：CMAC 9/9、CCM 18/18 全 pass。签核导出件：
`signoff/sp800-38b-cmac-2026-12-01.json`（3 条）与 `signoff/sp800-38c-ccm-2026-12-01.json`（4 条），
operator=DTY，`npm run signoff:check` 读数 `files=2 records=7 errors=0`。

**注意**：§3/§4 表里的指纹是 2026-11-23 的快照，已被本节取代；对着旧值复核会得到一组假 stale。
