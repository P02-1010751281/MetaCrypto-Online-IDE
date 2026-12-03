# R12 GPT 席

审查基线：HEAD `70746f6`。工作区有独立未提交改动；本报告只评估两份目标测试及其依赖代码。测试源码和生成器未作持久修改。未能从目标路径以外推断用户未提供的期望。

## 复现命令与输出

- `git rev-parse --short HEAD && git status --short`：HEAD=`70746f6`。初始状态含 `tests/unit/cmac-block-contract.test.ts` 已修改、`tests/unit/ccm-template-tag-length.test.ts` 未跟踪，以及其他 AI Helper/生成器改动。
- `npx vitest run tests/unit/cmac-block-contract.test.ts`：`Test Files 1 passed (1); Tests 20 passed (20)`。
- `npx vitest run tests/unit/ccm-template-tag-length.test.ts`：`Test Files 1 passed (1); Tests 8 passed (8)`。
- 短暂变异 `src/blocks/procedure/mode-prefill.ts` 中 `MODE_CCM_BODY_STATE` 的 `TAGLEN` 子块从 `variables_get(tagLen)` 改为数值常量 `4` 后，运行 `npx vitest run tests/unit/ccm-template-tag-length.test.ts`：`Tests 7 failed | 1 passed (8)`。4 个合法 tagLen 参数测试失败；非法 2/5/18 三项均失败（没有被拒绝）。验证后立即还原；`git diff -- src/blocks/procedure/mode-prefill.ts` 为空。
- 短暂变异 JS SM4 分支 `K1 = double(L0)` 为 `K1 = L0` 后，运行目标 CMAC 测试：`Tests 4 failed | 16 passed (20)`，恰为 4 条 SM4 标签向量失败。变异期间一次不正确的临时替换先触发 TS parse error（0 tests），随后以有效源码变异重跑；不把该解析错误计入变异结果。JS 变异还原后 `git diff` 为空。
- 单独将 Python 共用 CMAC helper 的 `K1 = double_fn(L)` 变成 `K1 = L`，运行目标 CMAC 测试：`Tests 9 failed | 11 passed (20)`。多出的 5 个 AES 用例是 Python 通用 helper 对 AES 同样生效；SM4 4 条也如预期失败。Python 变异还原后 `git diff` 为空。
- 恢复基线后再次执行 `npx vitest run tests/unit/cmac-block-contract.test.ts && npx vitest run tests/unit/ccm-template-tag-length.test.ts`：分别 20/20、8/8 通过。
- `npx vitest run tests/unit/ccm-primitives-contract.test.ts tests/unit/symmetric-bytes-output-contract.test.ts`：`Test Files 2 passed (2); Tests 16 passed (16)`。
- 独立 oracle 复算命令：`openssl version` 报 `OpenSSL 4.1.0 23 Oct 2026`；Python `cryptography 49.0.0` 的 `CMAC(algorithms.SM4(key))` 对长度 0/16/32/64 输出依次为 `29e154322e5c7bd8ee6a25ba549b24bc`、`07a0861ededd5cfcead8489011600b9c`、`371c30f8106f8ff8750384e92e3e60ae`、`cc8eda3eeed4cd37b55fa09b06c6f630`，与测试字面值一致。该 oracle 是对照值复算，不证明其与 OpenSSL 独立。
- 最后 `git diff -- src/generators/javascript/cmac/blocks.ts src/generators/python/cmac/blocks.ts src/blocks/procedure/mode-prefill.ts` 为空；`git status --short` 显示变异前原有状态仍在，CMAC 测试修改与 CCM 测试未跟踪状态没有变化。没有用 checkout/reset 触碰任何其他工作区改动。

## 成立项

- **部分成立｜CMAC-SM4 四条期望值有复算佐证，但不应称作官方 CMAC-SM4 向量。** [测试 `cmac-block-contract.test.ts`](../../../../tests/unit/cmac-block-contract.test.ts#L119-L150) 明确写出 SM4 key 取 GB/T 32907-2016 附录 A.1 已测分组密码密钥；消息则取 RFC 4493 AES-CMAC 的消息序列。这使参数来源明确、自洽，但它是组合出来的测试样例/适配参考值，不是 GB/T 32907 的 CMAC 向量（该标准只为 SM4 分组密码定义测试例），RFC 4493 也只规范 AES-CMAC。两条外部复算路径被注释确认为共享 OpenSSL 实现，不能算双实现独立验证。实测本机 OpenSSL 4.1.0 与 Python cryptography 49.0.0 结果一致。官方 CMAC 通用标准 GB/T 15852.1-2020 是现行标准，官方目录可证状态和替代关系，但在线平台不公开正文；本轮未取得其正式附录中的 SM4-CMAC 专项测试值。故“有可信的可复算参考值”成立，“官方 SM4-CMAC vector”不成立。来源：[全国标准信息公共服务平台 GB/T 15852.1-2020](https://std.samr.gov.cn/gb/search/gbDetailed?id=B691BB778758D126E05397BE0A0AF3B3)、[RFC 4493](https://www.rfc-editor.org/info/rfc4493/)、[Bouncy Castle CMacTest](https://github.com/bcgit/bc-java/blob/master/prov/src/test/java/org/bouncycastle/jce/provider/test/CMacTest.java)。NIST CMACVS 的 CAVP 范围不是 SM4 标准向量来源；其 PDF 本轮因抓取地址被 SSRF 拦截，不能据此推断不存在其他正式向量。
- **成立｜SM4 key 与消息长度设计有明确、相互独立的依据。** 测试 key 的 16 字节序列对应块密码测试例（行 123–134），消息字节是 RFC 4493 的 64-byte 消息（行 26–35），所选长度 0/16/32/64 分别能观察空消息、完整单块、两块、四块路径。生成值按字节核验，不是把密钥文本当作原始字符串输入。
- **成立｜15-byte SM4 key 负例真实执行并检查了 JS 与 Python 抛错。** 用例在行 147–150 实际生成两种语言程序并执行 `evaluateJavaScript`、`evaluatePython`。但 `.toThrow()` 只要求任意异常，未验证异常类型/错误含义；不能说异常契约已被覆盖。源码中 JS 预期 `Error`、Python 预期 `ValueError`（`src/generators/javascript/cmac/blocks.ts:89`、`src/generators/python/cmac/blocks.ts:47`）。
- **成立｜CCM 测试确实生成并运行 `proc_mode_ccm` 模板，而非只测原子块。** `buildTemplateWorkspace()` 创建 `proc_mode_ccm`，调用其 onchange 注入真实预填内容，生成 `Tpl_mode_ccm` 函数后再以五参数调用，见 [测试 `ccm-template-tag-length.test.ts`](../../../../tests/unit/ccm-template-tag-length.test.ts#L87-L124) 和 `#L156-L179`；模板注册条目把 `MODE_CCM_BODY_STATE` 指给 `proc_mode_ccm`，见 `src/blocks/procedure/blocks/template-prefill.ts:105-109`，签名含 `tagLen` 见 `src/blocks/procedure/blocks/template-blocks.ts:150-152`。直接把模板状态 `TAGLEN` 变异为常量 4 后，本测试如预期 7 条失败，证明模板接线和负例走到了。
- **部分成立｜CCM 正例的 node:crypto oracle 校准合理但覆盖边界有限。** 本测试先对 NIST SP 800-38C 附录 C.1 的 key/nonce/AAD/plaintext 与标签长度 4 校准到发布值 `7162015b4dac255d`（测试行 36–40、183–185）；随后独立生成 10/12/14/16 的密文与 tag 作比较（行 187–194）。这验证 Node/OpenSSL 的调用参数、AAD 与 plaintextLength 用法以及基础 C.1 样例，但这些扩展 tag 值并无硬编码外部权威答案，Node oracle 和加密过程同属 OpenSSL 系，不能称全独立 oracle；4/6/8 覆盖由现有 `verify-templates.ts` 声明，不属于这份新测试自身的证据。
- **成立｜合法和非法 CCM tagLen 用例强度合适，能识别指定的退化。** SP 800-38C 允许偶数 4..16；合法新增 10/12/14/16 有输出全字节严格等值 oracle 的强断言，非法 2/5/18 要求异常信息含 `CCM tagLen`（行 142–154、187–200），避免把任意崩溃算作拒绝。常量 4 变异下合法 4 项及非法 3 项均红，正好证明所报 7 项。整数 tag 值覆盖范围没有问题。
- **部分成立｜onchange/禁用 initSvg 与 render 有测试环境失真风险，但观察到的模板状态确实改变了生成输出。** 测试手工调 onchange，且全局修改 `Blockly.Block.prototype`（行 87–114），做法绕过 Blockly 正常 workspace 创建事件及渲染生命周期，还会让测试对实现细节（必须显式 initSvg/render）敏感；不过 `finally` 里恢复原型与重新启用 Events，工作区内容不是手工拼接的 block state，而是通过产品模板的 injectPrefill 生成。常量变异的 7 条红测排除了此处空跑或完全没接线的问题。风险主要是它不覆盖真实 UI 拖入/自动生命周期，不足以否定当前契约测试有效。

## 不成立项

- **不成立｜“新加 4 条 SM4-CMAC 官方向量”。** 原始代码注释已揭示它们是 GB/T SM4 key 与 RFC 4493 消息拼接，再用 OpenSSL 与其 Python binding 复算。官方材料可支持 SM4 key/block cipher test example 与 AES-CMAC 官方标签分别成立，但无法把组合后的 CMAC 标签升级成标准官方向量。
- **不成立｜Python K1=L 变异也应只有 4 条失败。** Python 的 `registerCmacCbc()` 是 AES/SM4 共用 helper（`src/generators/python/cmac/blocks.ts:43-69`），故 K1 替换影响 AES 和 SM4 两分支；实测为 9 条失败（4 SM4+5 Python AES 对拍用例）。预期 4 条只适用于 JS SM4 专属函数（实测 4）。
- **不成立｜“两个语言对同一非法输入异常类型相同”目前已有覆盖。** CCM 新测试的 `expectRejects()` 仅用正则要求异常文本含 `CCM tagLen`，行 142–153；现有 `ccm-primitives-contract.test.ts:145-168` 也只 `.toThrow()`。JS 抛 `RangeError`、Python 抛 `ValueError` 本是惯用的语言差异，不必同类型；若契约要求类型映射，则应明确分别断言。SM4 key 负例同样只断言任意异常。

## 阻塞清单

- **CMAC-SM4 期望值的权威来源等级不够，阻塞“官方向量”命名。** 若报告、测试标题或注释要主张正式向量，应从 GB/T 15852.1-2020 可核验的正版附录/权威维护方获取 CMAC-SM4 已发布输入输出并标注条款/页码；否则应称“交叉实现复算参考值/回归样例”，并说明非官方组合样例。当前测试注释诚实描述了来源，单测本身可作为复算回归，阻塞的是更强的来源表述。

## 非阻塞建议

- **遗漏覆盖：CCM 明文长度上限。** 当前 B0 实现检查 `msgLen < 2^(8L)`（JS `src/generators/javascript/ccm/blocks.ts:31`、Python `src/generators/python/ccm/blocks.ts:25-26`），这是关键 SP 800-38C A.1 边界；`tests/unit/ccm-primitives-contract.test.ts` 命中有 nonce 与 tagLen 负例，但没有搜到明文最大边界案例。建议单独对最小 nonce 7 bytes（L=8）的构造做边界函数层断言，避免真分配超大数组；至少测试 `2^(8L)` 被拒绝、`2^(8L)-1` 编码/通过长度校验。
- **异常类型不是跨语言应相同，而是应分别精确锁定。** CCM JS tagLen validator 是 `RangeError`（`javascript/ccm/blocks.ts:30`），Python 是 `ValueError`（`python/ccm/blocks.ts:21-24`）。考虑分数、布尔和端点值，建议用生成后错误种类检查，明确每侧符合语言惯例，而非仅按错误文本分类。
- **SM4-CMAC Bytes 载体路径不是本轮未测。** 新增向量只用 `data_value` 数组字面量作为 key/msg；但 `tests/unit/symmetric-bytes-output-contract.test.ts:101-107` 已对 CMAC-SM4 使用 JS `Uint8Array` 和 Python `bytes` 测输出载体类型（仅空消息）。因此有 Bytes 输入/输出类型通路的部分覆盖；缺口是 SM4-CMAC 在非整块消息、padding 路径下的 Bytes 输入端到端标签验证。建议按现有 AES Bytes 路径用例（`cmac-block-contract.test.ts:98-110`）对 SM4 加 15-byte 或 40-byte Bytes message。
- CCM 新测试比较 `ciphertext || tag` 的完整字节串，对成功路径的 tagLen 错接较敏感，测试没有对 C.1 之外的 CCM 标准输入做独立已知答案；可考虑从权威标准额外补 10/12/14/16 的静态向量，但避免以同一个 OpenSSL 家族重复计算冒充独立性。
- 变异操作期间第一次 JS 文本注入有意外语法错误并未运行测试（`0 tests`），随后修正变异表达式并成功取得准确 4 条失败结果。最终源文件 `git diff` 为空且原测试修改仍保留，未改变审查范围外工作区。
