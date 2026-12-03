# R12 Gemini-Neon 席

**结论**：§226「旧闭包名兼容缺口在真实输出上不可复现，因此不做旧名别名」的**机制归因不成立**，**「不可复现」被过度外推**。
1. **机制声明倒置**：`locateBlockCode` 并非独立于闭包名单把 `blockStart` 定在所有闭包 `def` 之后；无题头时 `names = defs \ closures`，`locateBlockCode` 直接依赖 `names`。`ECDH.py` / `ECDSA.py` 删题头未翻转，仅因旧闭包（`ecdh_point_add/mul`、`ecdsa_point_add/mul`）之后恰好排着仍在现行名单里的闭包（`ecdh_shared_secret`、`ecdsa_sign`/`ecdsa_verify`），纯属 `definitions_` 发射顺序巧合。
2. **反例已实测复现**：仅对 `ECDH.py` 删题头并调换函数顺序（让 `ecdh_shared_secret` 在前、`ecdh_point_add/mul` 在后），或单独在旧闭包后追加用户函数，**现状名单 A** 与 **现状+5旧名 A2** 立即分叉——既可复现**整份被误拒为 `foreign-code`**（A: `procedures=0, foreignCode=true` vs A2: `procedures=1, diagnostics=0`），也可复现**0 诊断静默把旧闭包当成 procedure**（A: `blockStart=0, procedures=2, diagnostics=0` vs A2: `blockStart=2, procedures=1, diagnostics=0`）。
3. **测试与 fixture 覆盖虚高**：5 个 fixture 中 `Falcon-1024-Verify.py` 与 `Falcon-FullChain.py` **完全不含**这 5 个被删旧名（空转对照）；`Falcon-SamplerZ.py` 属于「A/B 相同但两边都错/都拒绝」；单测删题头用例未断言 `procedures > 0` 与 `foreignCode === false`。
4. **Provenance 核验通过**：`b0d691c~1` = `26c3a0816fe28d087d097d975c7b362a2205c6f8`，实跑 `regenerate.sh` 产出的 5 份 `.py` 与 `tests/fixtures/legacy-closure-names/` 及 `MANIFEST.md` 的 sha256 逐一一致。

---

## 复现命令与输出

### 1. 既有回归单测
```bash
npx vitest run tests/unit/ai-helper-reverse-legacy-closures.test.ts
```
输出摘要：
```text
Test Files  1 passed (1)
     Tests  11 passed (11)
```

### 2. Fixture Provenance 复验（`regenerate.sh` + `sha256sum` + `git rev-parse`）
```bash
git rev-parse b0d691c~1
LEGACY_OUT_DIR=/tmp/cc-regen-r12 bash experiments/ai-helper-2026-11-14/legacy-closure-audit/regenerate.sh
diff -rq /tmp/cc-regen-r12 tests/fixtures/legacy-closure-names/ | grep -v MANIFEST || true
```
输出摘要：
```text
26c3a0816fe28d087d097d975c7b362a2205c6f8
96bf6c4aaad7b3d6a0e7abdc495d2e135ea14766f0df667c0ec0b158f33be9fe  ./ECDH.py
5d9a76249408f330d3762bf2565c7eee071066f06a431694a7e1213eb5d2476e  ./ECDSA.py
622857bf823cee05efbe2953350213543024afdfe05e76a845f5aa9ccef60c95  ./Falcon-1024-Verify.py
879689d89621ef90bfbe0fd6df9bb80e784d453782f2af69bdb418a04730339e  ./Falcon-FullChain.py
e5fdf01eeffa60632a70616a525cd99ec21965744126a004138631ce8d5f0566  ./Falcon-SamplerZ.py
（diff 无输出，5 个 .py 逐字节一致）
```

### 3. Fixture 中 5 个旧闭包名的实际出现位置
```bash
rg -n "def (ecdh_point_add|ecdh_point_mul|ecdsa_point_add|ecdsa_point_mul|falconSamplerZ)\b" tests/fixtures/legacy-closure-names/
```
输出：
```text
tests/fixtures/legacy-closure-names/Falcon-SamplerZ.py:1:def falconSamplerZ():
tests/fixtures/legacy-closure-names/ECDSA.py:5:def ecdsa_point_add(P1, P2, p, a):
tests/fixtures/legacy-closure-names/ECDSA.py:22:def ecdsa_point_mul(k, G, p, a):
tests/fixtures/legacy-closure-names/ECDH.py:1:def ecdh_point_add(P1, P2, p, a):
tests/fixtures/legacy-closure-names/ECDH.py:18:def ecdh_point_mul(k, G, p, a):
```
`Falcon-1024-Verify.py` 与 `Falcon-FullChain.py` 为 **0 命中**。

### 4. 反例 A/B 实测（`/tmp/r12-ab-test.ts`）
```bash
npx tsx /tmp/r12-ab-test.ts
```
输出：
```text
=== Case A: ECDH 删题头 + 调换函数顺序 (ecdh_shared_secret 在前，ecdh_point_add/mul 在后) (DIFF=true) ===
  A  (current): {"blockStart":18,"closureDefs":1,"procedures":0,"topLevel":0,"diagnostics":1,"foreignCode":true,"foreignDefs":["ecdh_shared_secret","ecdh_point_add","ecdh_point_mul","ECDH_Shared"],"stateSha":"d7c0c3bcc5be"}
  A2 (+5 leg) : {"blockStart":43,"closureDefs":3,"procedures":1,"topLevel":0,"diagnostics":0,"foreignCode":false,"foreignDefs":[],"stateSha":"0bdad7299f7d"}

=== Case B1: 删题头 + 闭包 def (ecdh_point_add) 落在 procedure 之后 (DIFF=true) ===
  A  (current): {"blockStart":18,"closureDefs":1,"procedures":0,"topLevel":0,"diagnostics":1,"foreignCode":true,"foreignDefs":["ecdh_shared_secret","ECDH_Shared","ecdh_point_add"],"stateSha":"d7c0c3bcc5be"}
  A2 (+5 leg) : {"blockStart":0,"closureDefs":0,"procedures":0,"topLevel":0,"diagnostics":1,"foreignCode":true,"foreignDefs":["ecdh_shared_secret","ECDH_Shared","ecdh_point_add"],"stateSha":"d7c0c3bcc5be"}

=== Case B2: 保留题头 + 闭包 def (ecdh_point_add) 落在 procedure 之后 (DIFF=false) ===
  A  (current): {"blockStart":0,"closureDefs":0,"procedures":1,"topLevel":2,"diagnostics":2,"foreignCode":false,"foreignDefs":[],"stateSha":"4b1244a66ac8"}
  A2 (+5 leg) : {"blockStart":0,"closureDefs":0,"procedures":1,"topLevel":2,"diagnostics":2,"foreignCode":false,"foreignDefs":[],"stateSha":"4b1244a66ac8"}

=== Case C1: 极简旧闭包体（可被解析为块）+ 用户函数（静默多出 procedure！） (DIFF=true) ===
  A  (current): {"blockStart":0,"closureDefs":0,"procedures":2,"topLevel":0,"diagnostics":0,"foreignCode":false,"foreignDefs":[],"stateSha":"d1fade2ec442"}
  A2 (+5 leg) : {"blockStart":2,"closureDefs":1,"procedures":1,"topLevel":0,"diagnostics":0,"foreignCode":false,"foreignDefs":[],"stateSha":"a54f4c31289c"}

=== Case C2: 真实 ecdh_point_add 闭包体 + 用户函数（现状误判 foreign-code 拒绝，加旧名正常解析） (DIFF=true) ===
  A  (current): {"blockStart":0,"closureDefs":0,"procedures":0,"topLevel":0,"diagnostics":1,"foreignCode":true,"foreignDefs":["ecdh_point_add","my_add"],"stateSha":"d7c0c3bcc5be"}
  A2 (+5 leg) : {"blockStart":16,"closureDefs":1,"procedures":1,"topLevel":0,"diagnostics":0,"foreignCode":false,"foreignDefs":[],"stateSha":"a54f4c31289c"}
```

---

## 反例或反证

### 反证 1：§226.3 的机制声明因果倒置
- **源码证据**：`src/services/ai-helper/reverse/code-to-workspace.ts:140-150` 与 `src/services/ai-helper/reverse/layout.ts:18-44`。
- 无题头（`traced.length === 0`）时，`names` 由闭包名单反选得出（`defs.filter(def => !closures.has(def.signature.name))`），随后 `locateBlockCode(lines, matchers, names)` 从 `start = 0` 找**最早**满足 `parsesToEnd` 的行。`parsesToEnd` 遇到 `def foo(` 时，**只要 `names.has('foo')` 为真就放行**。
- 因此，并非「`locateBlockCode` 先把块代码区起点定在闭包 `def` 之后，闭包名单只影响块代码区内分类」；相反，**闭包名单直接决定 `locateBlockCode` 是否把某个 `def` 当成前缀剥离**。
- 在 `ECDH.py` 中，`def ecdh_point_add`（L1）与 `def ecdh_point_mul`（L18）之后恰好紧跟仍在现行名单里的 `def ecdh_shared_secret`（L28）；`ECDSA.py` 中 `def ecdsa_point_add/mul`（L5/L22）之后紧跟 `def ecdsa_sign`（L32）与 `def ecdsa_verify`（L72）。**仅因后面有仍在现行名单里的闭包垫底，`parsesToEnd` 才被迫把 `blockStart` 推到旧闭包之后**。

### 反例 2：最小复现（三类输入均导致 A vs A2 分叉）
1. **Case A（真实 `ECDH.py` 删题头 + 调换函数顺序）**：把 `ecdh_shared_secret` 移到 `ecdh_point_add/mul` 之前。
   - **A（现状）**：`blockStart=18`，`ecdh_point_add/mul` 落入块代码区被当 procedure 解析，因体内含未识别语句触发 `foreign-code` 拒绝（`procedures=0, diagnostics=1`）。
   - **A2（现状+5旧名）**：`blockStart=43`，`closureDefs=3`，完整反解析出 `ECDH_Shared`（`procedures=1, diagnostics=0`）。
2. **Case C1（最小静默多出 procedure 复现，`blockStart=0`）**：
   ```python
   def ecdh_point_add(x, y):
       return x + y

   def my_add(a: int, b: int) -> int:
       return a + b
   ```
   - **A（现状）**：`blockStart=0, closureDefs=0, procedures=2, diagnostics=0`（**0 诊断静默把 `ecdh_point_add` 变成 procedure 块**）。
   - **A2（现状+5旧名）**：`blockStart=2, closureDefs=1, procedures=1, diagnostics=0`（正确剥离旧闭包，只保留 `my_add`）。
3. **Case C2（真实 `ecdh_point_add` 闭包体 + `my_add`）**：
   - **A（现状）**：`blockStart=0, procedures=0, foreignCode=true`（整份误拒）。
   - **A2（现状+5旧名）**：`blockStart=16, closureDefs=1, procedures=1, diagnostics=0`（正常解析）。

### 反证 3：单测判据与 fixture 覆盖漏洞
- **空转对照**：`PLAIN_CASES` 里的 `Falcon-1024-Verify`、`Falcon-FullChain` 在 `b0d691c~1` 输出中**不含** 5 个旧闭包名中的任何一个，拿它们证明「缺旧名无影响」属于无效覆盖。
- **两边都错**：`Falcon-SamplerZ` 的 A/B 相同是「两边同样 16 条 `unresolved` / 两边同样 `foreign-code` 拒绝」，不能作为「兼容无缺口」的正向证据。
- **断言漏项**：`tests/unit/ai-helper-reverse-legacy-closures.test.ts:109-115`（删题头用例）只断言 `digest` 相等与 `diagnostics === 0`，**未断言 `procedures > 0` 与 `foreignCode === false`**。

---

## §226 表述修正建议

1. **修正机制表述（§226.3）**：删去「`locateBlockCode` 把块代码区起点定在这些 def 之后；闭包名单只影响块代码区内的 def 分类」；改为如实说明：`locateBlockCode` 依赖 `names = defs \ closures`，仅当被删旧闭包之后仍存在至少一个**仍在现行 `closure-names.json` 中的闭包 `def`**（或 `import`/`from`/`class`）时，`blockStart` 才会被推到旧闭包之后。
2. **收窄「不可复现」的范围**：明确限定为「在 `b0d691c~1` 原样生成的 `ECDH.py`、`ECDSA.py`（因 `ecdh_shared_secret` / `ecdsa_sign` 垫底）上不可复现；一旦旧代码被用户删题头并重排函数顺序、或仅保留旧闭包与用户函数而无现行闭包垫底，缺口可稳定复现（表现为整份误拒 `foreign-code` 或 0 诊断静默多出 procedure）」。
3. **剔除空转样本的夸大计数**：§226.3 表格与正文应标明 `Falcon-1024-Verify` 与 `Falcon-FullChain` 不含 5 个被删旧名，有效检验样本实际为 2 例（`ECDH`、`ECDSA`）+ 1 例已知调用形态破坏（`Falcon-SamplerZ`）。

---

## 阻塞清单

1. **§226.3 机制陈述与源码实现矛盾**：`layout.ts:18-44` 与 `code-to-workspace.ts:140-150` 明确表明 `locateBlockCode` 依赖 `names`（受闭包名单影响），且 Case A / C1 / C2 已实测推翻「旧名缺失不影响反解析结果」的普遍结论。在收窄结论与修正机制描述前，不应以「无任何可观测收益」关闭旧名兼容议题。

---

## 非阻塞建议

1. 补强 `tests/unit/ai-helper-reverse-legacy-closures.test.ts:109-115` 删题头用例，增加 `expect(current.procedures).toBeGreaterThan(0)` 与 `expect(current.foreignCode).toBe(false)`。
2. 若决定仍不做旧名别名，应在 `RESULTS.md` §226.4 与 `tests/fixtures/legacy-closure-names/MANIFEST.md` 中把「不做」的理由从「不可复现 / 零收益」改为「仅在用户手工删题头并重排/裁剪闭包时触发，接受该边界风险」。
