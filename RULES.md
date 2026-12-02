# RULES.md — MetaCrypto Online IDE 工程行为准则

## 1. 概览与范围

- **适用项目**：MetaCrypto Online IDE（npm 包名 `metacrypto-online-ide`）。
- **生效范围**：`src/`、`tests/`、`scripts/`、配置文件。
- **优先级**：本文件高于历史习惯与个人偏好；与全局 `~/.agents/AGENTS.md` 冲突时以本文件为准。
- **许可**：AGPL-3.0，`LICENSE` 与 `LICENSE.txt` 逐字节一致。

## 2. 元规则

- **R-META-01** 修改本文件单独成一笔提交，不与业务改动混提；提交说明写变更理由、影响范围与需同步修改的文件。核对：`git show --stat <commit>` 只含本文件。
- **R-META-02** 临时违反规则时，在提交说明或审查报告写「规则豁免」、规则编号、原因与恢复时间，并经 owner 确认。核对：声明能指到具体提交或报告段落；无声明视为绕过门禁。
- **R-META-03** 质疑规则先提本文件的修改，合入前遵守现行规则。删除任务给待删项加 `@deprecated` 并写迁移路径，不算「擅自改动相邻代码」。

## 3. 文件组织

- **R-FILE-01** Vue 组件文件只导出一个组件；工具文件内函数属同一领域；单文件上限 500 行。超限须拆分，或在审查报告登记技术债并写拆分口径；新增文件不得一落地就超限。
  核对（输出为空即通过）：`find src \( -name '*.ts' -o -name '*.vue' \) -print0 | xargs -0 wc -l | grep -v '^ *[0-9]* *\(total\|总计\)$' | awk '$1>500'`
- **R-FILE-02** Vue 组件用 PascalCase（`CryptoBlockEditor.vue`），TypeScript 模块用 camelCase（`codeGenerator.ts`），类型定义加 `.types.ts`；`src/constants/` 用 camelCase，不加强制后缀。核对：人工比对同目录文件名形态。
- **R-FILE-03** 新文件放入职责对应目录；`src/` 根只放 `main.ts`、`App.vue`、`vite-env.d.ts`、`app.css`。目录清单见结构文档。核对：`git status --porcelain -uall` 的新增文件不出现在 `src/` 根。

## 4. 依赖与可见性约束

- **R-MODULE-01** 新增文件不得比所在子树的现有最深段更深；确需再深一级在审查报告写理由。核对（输出为空即通过）：`find src/blocks -name '*.ts' | awk -F/ 'NF>5'`
- **R-MODULE-02** 每个**块类目**子目录经 `index.ts` 统一导出，外部从 `index.ts` 导入。共享工具目录（`src/blocks/grid/` 只有 `grid-editor.ts`，被 sbox 与 data 直接按文件导入）不适用。核对（只应输出 `grid/`）：`for d in src/blocks/*/; do [ -f "$d/index.ts" ] || echo "缺 index.ts: $d"; done`
- **R-MODULE-03** 方向为 `generators` → `blocks` → `constants`，禁止反向与循环。结构事实见结构文档，本文件只给核对命令：`npm run cycles:check`。
- **R-MODULE-04** `blocks/`、`generators/`、`constants/`、`runtime/` 内部只用 `@cc/*` 与相对导入，不用应用级 `@/*`。`@cc/*` 是这几个包与宿主之间的唯一接口；宿主换名或迁移目录时只改别名映射，不改包内文件。
  正向核对（输出为空即通过）：`grep -rn "from '@/" src/blocks src/generators src/constants src/runtime --include='*.ts'`
  反向（应用层引用包内）现有 2 处，登记为技术债：`grep -rln "from '@cc/" src --include='*.ts' --include='*.vue' | grep -v '^src/blocks/\|^src/generators/\|^src/constants/\|^src/runtime/'`

## 5. 风格与命名

- **R-CODE-01** `npm run lint:check` 退出码 0。禁止用 `// eslint-disable` 抑制警告；确需抑制时写明理由。
- **R-CODE-02** `tsconfig.json` 保持 `strict: true`。禁止 `as any`、`@ts-ignore`、`@ts-nocheck`；需绕过时用 `unknown` 加类型守卫。核对：`npm run type-check` 退出码 0。
- **R-CODE-03** 布尔量以 `is`、`has`、`can`、`should` 开头；回调以 `on` 或 `handle` 开头；常量用 UPPER_SNAKE_CASE。
- **R-CODE-04** 默认不写注释。删掉后行为仍能从代码推断，或该约束能写成 lint、类型、测试、脚本，就删掉。保留两类：外部协议或平台的限制；工具与公开契约的要求。禁止辩解式注释（为什么没走另一条路、这次修复为何合理）：这类句子会过期且不可校验。脚本头部注释不超过 3 行，只写用途与指向判据文档的链接。核对：`python3 ~/.agents/skills/gated-review/scripts/comment-audit.py scripts/`
- **R-CODE-05** 中文文档与 `.en.md` 孪生在同一次改动里同步，不留单语过期版本。核对：`git status --porcelain` 中同一目录的 `.md` 与 `.en.md` 成对出现。

## 6. 测试与门禁

- **R-TEST-01** 合入前以下命令全部退出码 0：

```bash
npm run lint:check && npm run type-check && npm run test:unit && npm run build \
  && npm run build:check-bundle && npm run verify:all && npm run docs:check-links \
  && npm run cycles:check
```

  `verify:all` 已包含标准元数据、规格卡、契约、模板与演示回归，以及侧栏面板 chrome 的
  静态判据（`ui:chrome:check`，契约见 `src/styles/panel-chrome.css` 开头的 R1–R5）。
- **R-TEST-02** 改动行为补对应测试或演示回归。新增稳定公共 API 后为 `generators/`、`composables/`、`utils/` 补边界与异常用例。覆盖率门槛待测试面稳定后设定。
- **R-TEST-03** 测试名与注释说明「为什么是这条断言」，不只写「是什么」。
- **R-TEST-04** 标准目录记录版本、官方来源、向量来源、errata、实现状态与安全边界。通过演示或选定向量只表示功能回归通过，不得表述为 CAVP/ACVTS、CMVP/FIPS 140-3、常量时间或形式化验证通过。
- **R-TEST-05** 前端只做积木编辑、代码生成与用户试运行。随机性样本生成、统计测评、隔离执行与最终报告在 `metacrypt_server` 后端完成；前端结果不替代后端可信测评。
- **R-TEST-06** 已跟踪文件不得依赖未跟踪文件。核对：在干净 worktree 上跑 `npm run type-check`。

## 7. 安全、性能与日志

- **R-SEC-01** 密钥、IV、盐通过参数传入或从安全存储读取。核对：`grep -rn "0x[0-9A-F]\{32,\}" src/`。命中逐条判断：算法常量表、测试向量、标准曲线参数属合法数据，豁免在审查报告写明；真实密钥、IV、盐属违规。
- **R-SEC-02** 用户输入与外部响应的数据做类型与范围校验。数值进入受限类型时校验 `0 <= x < q`；字节与位互转校验容器类型与逐元素范围，不依赖 `Uint8Array` 截断。
- **R-PERF-01** 派生状态用 `computed` 缓存，大列表用 `v-memo` 或虚拟滚动。优化前取一次测量结果。
- **R-LOG-01** 生产构建移除 `console.log`、`console.debug`、`debugger`，保留 `console.warn`、`console.error`。
- **R-LOG-02** 不写空 catch。只在能重试、能降级或能给出可行动提示的层处理异常，其余原样抛出。能用条件判断处理的业务逻辑不包 try-catch。

## 8. 提交与发布

- **R-REL-01** 提交说明写清做了什么与为什么，不写「fix」「update」这类无信息量的标题。
- **R-REL-02** 主干为 `main`。版本号遵循语义化版本，与 `package.json`、`src-tauri/tauri.conf.json` 一致。
- **R-REL-03** 发布物由 `npm run build` 与 `npm run tauri:build` 产出。发布后只对已发布版本跑 fuzz 套件；确认的失败留回归用例。

## 9. 兼容与弃用

- **R-DEP-01** 废弃项加 JSDoc `@deprecated` 并写替代写法。核对：`grep -rn "@deprecated" src/`，每条命中须能找到迁移说明。
- **R-DEP-02** `v2.x` 中标记废弃的项最早在 `v3.0.0` 删除。
- **R-DEP-03** 破坏性变更给出弃用期、迁移路径与检测命令。

## 10. 禁令

| 编号 | 禁令 | 允许的替代做法 | 核对 |
|---|---|---|---|
| R-BAN-01 | 依赖全局变量或模块加载顺序 | 用 props、provide/inject、显式导入传依赖 | 代码审查 |
| R-BAN-02 | 用 `let` 声明模块级业务状态 | 用 Vue reactive 或 Pinia；模块级单例缓存、worker 计数、序号生成器不算业务状态 | `grep -rn "^let " src/ --include=*.ts`，新增即失败 |
| R-BAN-03 | 同一字面量在多处重复 | 出现 ≥3 处即提取为常量；测试向量、S 盒表、协议字段名豁免，豁免在审查报告写明 | `grep -rn "'<字面量>'" src/ \| wc -l` |
| R-BAN-04 | 绕过类型检查 | 用 `unknown` 加守卫；确需 `as any` 时写明理由并经 owner 确认 | `grep -rn "as any\|@ts-ignore\|@ts-nocheck" src/ \| wc -l`，新增即失败 |
| R-BAN-05 | 为单一调用点建抽象 | 内联；确有第二处使用再抽 | 代码审查 |
| R-BAN-06 | 静默失败 | 见 R-LOG-02 | 代码审查 |

**禁令基线（2026-11-27 实测，新增即失败，消除一处即缩减基线）**：R-BAN-02 = 28，R-BAN-04 = 6。

R-BAN-02 的 28 处多为模块级单例缓存与 worker 计数（`pythonWorker`、`outputChars`、`fileSeq`），不承载业务状态。R-BAN-04 的 6 处全是 Blockly `mutationToDom` 与 `gridData` 的私有字段访问，属第三方 API 未声明的类型缺口。

## 11. 未决

- **覆盖率门槛**：测试面稳定后再定，暂不写具体数值。
- **应用层引用 `@cc/*`**：现有 2 处（`src/components/CryptoFunctionPanel.vue`、`src/services/ai-helper/reverse/c/ir-decl.ts`），补门禁还是拆接口未定。
- **R-MODULE-01 深度命令**：`awk -F/ 'NF>5'` 与目录层级绑定，改目录结构后须同步调整。

---

**最后更新**：2026-11-27 | **下次审查**：2027-02-27
