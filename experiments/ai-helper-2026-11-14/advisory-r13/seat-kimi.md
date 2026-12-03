# R13 对抗审查席报告（Kimi）

- 固定点：HEAD = `1fb30168fd215c36b7df64036bb7e25d5674d384`，审查开始时工作区对 HEAD 干净（`git status --short` 无输出）。
- 审查中另一会话于 19:44 前后向 RESULTS.md 追加 §227.8（+31 行，非本席所为）；本席的源码与测试证据均取自 HEAD 内容，§227.8 的写入不影响 `src/`、`tests/`、`scripts/` 任何被审对象。
- 只读纪律：未修改仓库任何文件；一次性探针放在 `/tmp`（vitest.probe.config.ts、ai-helper-probe.test.ts、ai-helper-probe2.test.ts、ai-helper-probe.mjs 占位），仓库内新增文件只有本报告。

## 一、结论摘要（逐条）

### Q1 修复是否真的解决了故障？—— **成立**

机制链读源码确认（`src/services/ai-helper/reverse/code-to-workspace.ts`）：

```
:140  traced = defs.filter(isGeneratedProcedure)      // 题头痕迹
:141  closures = new Set(options.closures ?? payload.closures ?? [])
:142  names = options.procedureNames ?? (traced.length
:143    ? new Set(traced)                               // 有题头：闭包名单不参与
:144    : new Set(closures.size
:146      ? defs.filter(def => !closures.has(name))     // 无题头：defs \ closures
:147      : []))
:150  blockStart = locateBlockCode(lines, matchers, names)
```

- `locateBlockCode`（`layout.ts:39-44`）从第 0 行起找「能一路切到结尾的起点」，其中 `:27` 规定 `names` 之外的顶格 `def` 一律 return false。无题头时 `names = defs \ closures`，所以旧闭包名不在名单 ⇒ 旧闭包被当 procedure；若块代码区里除旧闭包外还有认不出的行，`:208` 的 foreign-code 门（`traced.length===0 && defs.length>0 && structural>0`）整份拒绝。两类故障的因果链与 0cca465 提交信息一致。
- 实测（探针 1）：ECDH fixture 删题头 + `ecdh_shared_secret` 提到最前，去掉 4 个 ECC 别名 → `{"diagnostics":1,"procedures":0,"foreignCode":true,"foreignDefs":["ecdh_shared_secret","ecdh_point_add","ecdh_point_mul","ECDH_Shared"]}`；名单含别名 → `{"diagnostics":0,"procedures":1,"foreignCode":false,"blockStart":43}`。修复精确打掉了故障。
- 最小例去掉别名 → `procedures=2, diagnostics=0`（旧故障：静默多块），含别名 → `procedures=1`。
- 正面边界也成立：别名只在第 3 段（无题头）生效。探针 1 第 4 条：ECDH 带题头、去掉别名 → 与含别名完全相同（procs=1 diag=0 blockStart=43），证明别名不改带题头路径、不参与代码生成。`reverse:closures:check` 实跑 `CLOSURE_CHECK ok names=322` RC=0。

即：不是「只让测试通过」——测试断言的行为差异在真实 `reverseCode` 链路上实测复现，且故障输入（旧版本真实生成物、用户删题头/重排的真实操作）与修复判据（名单内剥除）一一对应。

### Q2 别名在别处的副作用？—— **除反解析分流外无其他消费点（成立）；分流内的副作用已被作者声明且实测为真**

全仓 `closure-names.json` 消费点（grep `closure-names`、`payload.closures`、`options.closures`、`\.closures`，src/tests/scripts 全覆盖）：

- `src/services/ai-helper/reverse/payload.ts:42`（`?raw` 载入）、`:29-35`（结构校验）、`:45`（挂到 payload）；
- `src/services/ai-helper/reverse/code-to-workspace.ts:141,145-146`（唯一行为消费点）；
- `scripts/ai-helper-closures.ts:50-51,189-195`（采集与 check）；
- 10 个测试文件（tests/unit/ai-helper-reverse-*.test.ts）。

UI 侧 `CodeToWorkspaceDialog.vue:277,453` 只经 `loadFieldPayload()` 拿整份载荷，不单独读名单；C 线（reverse/c/）、AST 线（reverse/ast/）、core-syntax、generators、校验门禁均无 closures 引用。生成器侧 `grep ecdh_point_add src/generators/` 只命中 weierstrass.ts:5 的历史注释，无代码引用。

副作用实测（探针 2）：用户自己的 `def ecdh_point_add(a, b): return a+b` 在含别名时 `procedures=0, diagnostics=0`——**被静默剥掉且无诊断**，去掉别名则 `procedures=1`。该副作用与 0cca465 提交信息及 `legacy-closure-audit/README.md:64` 的声明一致（「与旧版本行为一致」），属已披露的取舍，不是新问题。

### Q3 测试能否捕获回归？—— **核心断言有效（成立），但有一条空转对照和一条弱断言**

`tests/unit/ai-helper-reverse-legacy-closures.test.ts` 逐条核：

1. **「最小例」阴性对照（:147-156）真实有效**。它把别名从名单里抽掉喂回真实 `reverseCode`（变异打在真实消费点 `payload.closures`，不是改源码再假装）。探针 1 进一步证明敏感性钉在别名本身：只删 `ecdh_point_add` 一个名字即复现 `procedures=2`；删无关名字 `aes_add_round_key` 不影响（`procedures=1`）。这排除了「任何名单扰动都会翻转」的廉价对照。
2. **:119-121「ships the five legacy names as aliases」不是自证式**。审查时实测：322 条名单里 `ecdh_shared_secret`、`ecdsa_sign` 等 procedure 名确实在列（脚本注释自述采集层兜底且未隔离 procedure 名），所以「名单含某名 ≠ 该名会被分流判对」的可能性真实存在，这条断言有独立信息量。但它是五条断言里最弱的一条——只验存在性，不验行为；行为由 1、3 两条覆盖，可接受。
3. **:158-164 Falcon-1024-Verify / Falcon-FullChain 是作者自己标明的「空转对照」**，实测确认空转：两份 fixture `grep -c falconSamplerZ` 均为 0，4 个 ECC 别名也不出现；且 fixture 带题头路径/删题头后 `{{SECRET…}}` 均不在 `defs` 里，别名在不在名单结果都相同。它们只防「名单扩充把无关东西弄坏」，对别名必要性零分辨力。作者已在测试名里写明「空转对照」，不算欺骗，但占了两条用例。
4. **:166-175 Falcon-SamplerZ 条是有效边界锁**：`falconSamplerZ` 是闭包工厂（`return {"sampler_z": sampler_z}`），带题头 16 procedures + 有诊断，删题头整份 foreign-code。探针 2 补证：sampler_z 最小例（闭包工厂+用户函数、无题头）含别名 `procedures=1 diag=0`，去别名 `foreignCode=true`——第 5 个别名同样承重。

### Q4 还缺什么判据？—— 只列真正缺失的

1. **fixture 新鲜度没有门禁**。MANIFEST.md 给了 sha256 表与 `regenerate.sh`（`LEGACY_OUT_DIR=/tmp/cc-regen` 比对模式），但 `package.json` 门禁链（verify:all / reverse:closures:check）不含它；fixture 被手改或 26c3a08 树重生成漂移时无任何 check 会红。这是唯一一条「红不了的判据」级缺口。
2. **5 条别名与「旧生成器真实输出过该名」的对应关系没有自动锁**。`scripts/ai-helper-closures.ts:53-68` 的 LEGACY_CLOSURES 注释写了映射，但脚本的 check 档只比对名单整体，不验证「这 5 个名字确实在 26c3a08 的生成器/演示输出里出现过」。若有人往 LEGACY_CLOSURES 里塞进一个从未存在过的名字（扩大静默剥除面），现有门禁与测试都不会拦。regenerate.sh 已能从固定 rev 重生成，在它之上加一条「5 个旧名 ∈ 旧生成输出」的断言即可闭合。

不涉及「凑数项」：题头路径有别名/无别名等价已由探针覆盖；副作用已由作者声明且实测吻合；「用户同名函数被剥掉」是修复的既定代价而非缺陷。

## 二、复现命令与输出

```bash
# 固定点
git rev-parse HEAD          # 1fb30168fd215c36b7df64036bb7e25d5674d384
git status --short          # （开始时无输出）

# 正式回归测试
npx vitest run tests/unit/ai-helper-reverse-legacy-closures.test.ts
#  Test Files  1 passed (1)
#       Tests  7 passed (7)   Duration 3.00s

# 门禁：名单新鲜度
npm run reverse:closures:check
#  CLOSURE_CHECK ok names=322   RC=0

# 名单对账（322 = 317 + 5；运行时与存档逐字相同）
python3 -c "import json; c=json.load(open('src/services/ai-helper/reverse/closure-names.json'))['closures']; print(len(c))"
# 322
cmp src/services/ai-helper/reverse/closure-names.json experiments/ai-helper-2026-11-14/out/closure-names.json && echo runtime==archive
# runtime==archive

# 旧名不在现行生成器（只有历史注释）
grep -rn "ecdh_point_add\|ecdsa_point_add" src/generators/
# src/generators/python/ecc/weierstrass.ts:5: * （ecdh_point_add/ecdh_point_mul 与 ecdsa_point_add/ecdsa_point_mul），

# fixture 与 MANIFEST sha256 对账（5/5 一致）
sha256sum tests/fixtures/legacy-closure-names/*.py
# 96bf6c4a… ECDH.py / 5d9a7624… ECDSA.py / 622857bf… Falcon-1024-Verify.py
# 879689d8… Falcon-FullChain.py / e5fdf01e… Falcon-SamplerZ.py   ← 与 MANIFEST 逐字一致

# 空转对照实测：两份 Falcon fixture 不含第 5 个别名
grep -c "falconSamplerZ" tests/fixtures/legacy-closure-names/Falcon-{1024-Verify,FullChain}.py
# 0 / 0
```

一次性探针（放 /tmp，用 /tmp/vitest.probe.config.ts 起 vitest，仓库 root + 全套别名，环境 jsdom）：

```
# 探针 1（ai-helper-probe.test.ts，4 条全过）
[probe] minus ecdh_point_add → {"diagnostics":0,"procedures":2,"foreignCode":false,...}
[probe] minus unrelated aes_add_round_key → {"diagnostics":0,"procedures":1,...,"blockStart":2,"closureDefs":1}
[probe] reordered ECDH minus legacy → {"diagnostics":1,"procedures":0,"foreignCode":true,
        "foreignDefs":["ecdh_shared_secret","ecdh_point_add","ecdh_point_mul","ECDH_Shared"],...}
[probe] reordered ECDH with legacy → {"diagnostics":0,"procedures":1,"foreignCode":false,"blockStart":43,"closureDefs":3}
[probe] ECDH with headers, minus legacy → {"diagnostics":0,"procedures":1,"foreignCode":false,"blockStart":43}

# 探针 2（ai-helper-probe2.test.ts，2 条全过）
[probe2] user fn named ecdh_point_add, WITH alias → {"diagnostics":0,"procedures":0,"topLevel":1,...}   ← 副作用：静默剥除
[probe2] user fn named ecdh_point_add, WITHOUT legacy → {"diagnostics":0,"procedures":1,"topLevel":1}
[probe2] sampler_z minimal WITH alias → {"diagnostics":0,"procedures":1,...}
[probe2] sampler_z minimal WITHOUT legacy → {"diagnostics":1,"procedures":0,"foreignCode":true}
```

关键源码锚点：

- `src/services/ai-helper/reverse/code-to-workspace.ts:140-148`（三段优先级 names）、`:150`（locateBlockCode 调用）、`:208-226`（foreign-code 门：`traced.length===0 && defs.length>0 && structural>0`）
- `src/services/ai-helper/reverse/layout.ts:27`（`names` 外 def → return false）、`:39-44`（locateBlockCode）、`:97-100`（isGeneratedProcedure 题头判据）
- `scripts/ai-helper-closures.ts:53-68`（LEGACY_CLOSURES 常量与映射注释）、`:192-195`（别名并入与 procedure 冲突检查）
- `src/services/ai-helper/reverse/payload.ts:42`、`:45`（唯一载入点）

## 三、阻塞项

无。修复在固定点 HEAD 上对两类已声明故障（静默多块、误拒 foreign-code）均实测成立，回归测试的阴性对照钉在别名本身。

## 四、非阻塞建议

1. 把 `legacy-closure-audit/regenerate.sh` 的校验档（`LEGACY_OUT_DIR=/tmp/cc-regen` + sha256 比对）挂进某条现有 check 或独立脚本进 verify:all，堵「fixture 被手改无人知」。
2. 在 regenerate.sh 或 closures check 里加一条「LEGACY_CLOSURES 每个名字都出现在 26c3a08 树的真实生成输出里」的断言，防别名名单被无依据扩充。
3. 测试 :158-164 两条空转对照可在注释里补一句「别名有无结果相同已实测」，或改为「去掉别名结果不变」的显式断言，让空转从阅读负担变成主动证伪。
