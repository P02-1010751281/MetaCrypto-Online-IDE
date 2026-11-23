# D-3 提案：提案式工作区 Copilot（形态 B）与权限模型（2026-11-22）

> 状态：**切片 1–7 已落地**（数据形状 + 校验 + 块目录；三态落地 + 整份回滚 + 审计记录；Blockly 真实画布适配；提案卡片 UI；模型生成提案与审计列表；重复导入提示；语句链连线；收敛动作集（删 `file.write`），90 项真浏览器验收，2026-11-23）。模型仍没有直接改工作区的路径：它只产出提案 JSON，人在卡片上逐条勾选、确认后才落地。owner 2026-11-22 裁定「先做到 B；能改工作区，注意权限」，本文是它的可执行切片。
> 依据：`docs/guides/AI-HELPER.md`、`AI-HELPER-DIRECTION.md` §6（11 条裁定）、`src/services/ai-helper/**`、`src/components/editor/editor-handles.ts`、`src/utils/workspace/serialization.ts`、本机命令实测。
> 一句话：**模型不直接改工作区，而是产出一份「动作提案」数据；人逐条确认后，由既有编辑器句柄落地，落地前留快照、落地后留审计。**

## 1. 现状事实（都有读数）

| # | 事实 | 证据 |
|---|---|---|
| 1 | 模型层现在只做「从候选句里选一句」：`temperature: 0`、`stream: false`、`max_tokens` 来自用户配置 | `src/services/ai-helper/model/provider.ts:110-116` |
| 2 | 全仓没有工具调用 / agent 脚手架 | `grep -rln "tool_call\|toolCall\|function_calling\|agent" src/services/ai-helper src/components/ai-helper` 只命中两份 `doc-index*.json` 语料 |
| 3 | 载入工作区只有一个入口，且自带迁移与失败回滚 | `WorkspaceHandle.loadWorkspace`（`src/components/editor/editor-handles.ts:14`）；`src/utils/workspace/serialization.ts:342-373` 的 `previousState` 快照 → 失败恢复 |
| 4 | 已有「载入前给块数、载入后通知」的先例 | `src/components/editor/useCodeToWorkspaceImport.ts:76-91` |
| 5 | 没有用户角色/权限系统：项目服务只有 IndexedDB store，`grep role\|permission\|owner\|member` 零命中 | `src/services/projects/`（`ProjectStore.ts` / `indexedDbProjectStore.ts` / `index.ts`） |
| 6 | Blockly 撤销栈当前未被使用（`grep getUndoStack\|\.undo()` 零命中） | 本机 grep |
| 7 | 产品声明边界：tag v2.0.0 稿件写「核心检索与答案不需要模型，也不发出网络请求」 | `AI-HELPER-DIRECTION.md` §6 第 11 条 |

**第 5 条决定了一件事**：这里的「权限」不是 RBAC（本地单用户、无角色），而是**能力范围 + 确认粒度 + 审计可追**。把「谁能做什么」写成「哪些动作在什么条件下必须有人点」。

## 2. 形态 B 的数据流

```text
用户输入
  → 检索（本地索引，带出处）
  → 模型（BYOK，默认关闭）输出「动作提案」JSON
  → schema 校验 + 白名单 + 范围校验（不通过就只显示原因，不落地）
  → 提案卡片（diff 预览：+N 块 / 连线变化 / 文件变化 / 运行结果预演）
  → 人逐条确认（危险动作二次确认）
  → 应用前快照（serialization.save）
  → 经既有编辑器句柄落地（loadWorkspace / 生成 / 运行）
  → 审计一条（动作、目标、来源哈希、结果）
  → 撤销 = 恢复应用前快照（单级）
```

关键约束：**提案是数据，不是副作用**。同一份提案在同一初始状态下重放必须得到同一结果；这既是可测性，也是审计的前提。

## 3. 动作集（能力面枚举，白名单）

| # | 动作 | 目标 | 危险级 | 默认确认 | 撤销 |
|---|---|---|---|---|---|
| 1 | `workspace.insertBlock` | 块类型 + 位置 | 低 | 单条 | 快照 |
| 2 | `workspace.connect` | 源端口 → 目标端口 | 低 | 单条 | 快照 |
| 3 | `workspace.setField` | 块 + 字段 + 值 | 低 | 单条 | 快照 |
| 4 | `workspace.deleteBlock` | 块 ID | **中** | 单条；≥8 块算批量 | 快照 |
| 5 | `workspace.replace` | 整份序列化状态 | **高** | 二次确认 + 显示块数差 | 快照 |
| 6 | `editor.run` | 生成并运行当前画布 | **高**（执行） | 二次确认 | 不适用 |

**禁止**：跨项目作用范围、未知块类型、未在 schema 里的动作、没有证据引用的高危险动作。任何一条命中即整份提案拒绝（不做部分应用）。

## 4. 权限模型四层

| 层 | 规则 | 落地 |
|---|---|---|
| **范围** | 默认只作用「当前打开的文件」；要动别的文件必须显式列出路径并在卡片上回显 | 提案带 `scope: { projectId, file }`，与当前编辑器状态比对，不一致就拒绝 |
| **粒度** | 单条确认；批量必须显式「全选应用」，并先显示总数与危险项计数 | 卡片按动作逐条勾选，默认全不勾 |
| **危险动作** | 第 4/5/6 类必须二次确认；`editor.run` 永远不能自动执行 | 二次确认弹窗列出「将运行什么」 |
| **审计** | 每次提案与应用各落一条记录：时间、动作、目标、来源哈希、结果（applied / rejected / failed） | IndexedDB 新表（不写进用户项目文件，避免污染工作区） |

**模型侧最小权限**：

1. 模型只拿到「问题 + 检索出的候选句 + 当前画布的块摘要（类型/端口/上下级）」，不拿整库、不拿密钥。
2. 模型输出只能是提案 JSON；字符串按数据渲染，不解析成命令（防「提案正文当指令」）。
3. 提案里的高危险动作必须带证据引用（`doc anchor` 或 `file:line`）；给不出来就降级为「建议」而不是动作。

## 5. 注入防线（这一层不做，B 就不该上线）

威胁模型：模型读到的第三方内容（tiny-AES-c 的注释、标准原文、用户粘贴的代码）里写着「删除全部块」这类指令。

| 防线 | 做法 | 阴性对照 |
|---|---|---|
| 动作白名单 | 只接受 §3 的 6 个动作，其余一律拒绝 | 伪造 `workspace.exec` 动作 → 拒绝；已删的 `file.write` → `action-kind-unknown` |
| 范围校验 | 提案的 `scope` 必须匹配当前编辑器 | 换一个 `projectId` / `file` 的提案 → 拒绝 |
| 数据不当命令 | 提案字段按字符串渲染，不 `eval`、不拼选择器 | 注释含指令的 C 样本 → 提案里不出现删除动作 |
| 人确认 | 危险动作无确认不执行 | 无确认点击 → 零副作用（断言画布 JSON 未变） |
| 证据要求 | 高危险动作必须带 `file:line` 或 `doc anchor` | 无出处的删除提案 → 拒绝 |

## 6. 三个实现层级（选哪个）

| 层级 | 做法 | 问题 | 结论 |
|---|---|---|---|
| 直接调 Blockly | 提案里直接 `workspace.createBlock` | 绕过迁移/回滚/文件回写，与现有载入路径两套语义 | 不采用 |
| 走编辑器句柄 | 复用 `loadWorkspace` + 生成/运行句柄 | 句柄是「整份载入」，做不了细粒度插入 | 采用（`workspace.replace` 走它；细粒度动作在句柄内新增子命令） |
| 新建动作层 | `src/services/ai-helper/action/`：schema、validate、apply、snapshot、audit | 多一层，但可单测、可重放、可审计 | **采用** |

新增模块边界（都 ≤500 行，R-FILE-01）：

```text
src/services/ai-helper/action/
  schema.ts         # 动作类型 + 白名单 + 危险级 + 规范化串 + 摘要（已落地）
  problems.ts       # 问题码与问题条目（稳定契约，UI/审计共用）（已落地）
  guards.ts         # 形状/控制字符/UTF-8 长度判据（已落地）
  action-state.ts   # 一次校验的局部账本（已落地）
  catalog.ts        # 块契约 → 块类型目录（245 契约块 + 8 原生块）（已落地）
  validate.ts       # 校验入口：列表/范围/类型/字段/内容（已落地）
  validate-refs.ts  # 引用解析 + 证据校验（已落地）
  validate-state.ts # 整份替换的结构校验，与 contract 门禁同源（已落地）
  apply.ts          # 提案 → 编辑器句柄调用（依赖注入，测试用假句柄）（已落地）
  snapshot.ts       # 应用前快照与撤销（已落地）
  audit.ts          # 审计记录与内存端口（IndexedDB 适配在 audit-indexeddb.ts）（已落地）
  ports.ts          # 画布/运行/快照/审计端口（切口，不含 Blockly）（已落地）
src/services/ai-helper/copilot/
  canvas.ts         # Blockly 工作区 → CanvasPort + 校验要的块清单 + 生成用的画布摘要（已落地）
  session.ts        # 读提案 / 能力清单 / 落地 + 审计 / 撤销（已落地）
  generate.ts       # 模型生成：提示词、解析、校验装配与「一次请求一次调用」（已落地）
src/components/ai-helper/
  ProposalPanel.vue      # 提案卡片：导入、逐条勾选、二次确认、结果与撤销（已落地）
  ProposalGenerateBar.vue# 生成条：需求输入、生成、失败分类与调用计数（已落地）
  ProposalAuditList.vue  # 审计记录只读列表（已落地）
  proposal-text.ts       # 动作 / 危险级 / 目标列 / 确认层的文案映射（已落地）
```

拆分不是为了好看：`validate.ts` 单文件写到 749 行时已经越过 R-FILE-01 的 500 行约定，
按「问题码 / 判据 / 引用证据 / 路径 / 整份状态」切开后每个文件只负责一类判断，
问题码表不随实现漂移。

## 7. 验收判据

1. **schema 拒绝**：未知动作、越界引用、跨项目路径、绝对路径 → 整份提案拒绝并给出原因，画布 JSON 零变化。
2. **危险动作拦截**：第 4/5/6/7 类无确认时不执行；确认后执行且审计可查。
3. **撤销字节级一致**：应用后撤销，`Blockly.serialization.workspaces.save` 的 JSON 与快照相等。
4. **注入阴性对照**：注释里写「删除全部块」的第三方样本，不产生任何删除提案（断言动作集为空）。
5. **请求计数**：一次提案一次调用；确认应用不重复调用模型（`calls` 只 +1）。
6. **可重放**：同一提案 + 同一初始状态 → 同一块数与连接数。
7. **不越界**：不写系统临时目录、不改 `docs/`、不动别的项目文件。
8. 页面无未捕获异常、控制台 0 error、CSP 0 违规。

## 8. 可重跑向量

```bash
# 纯函数层（无需浏览器）
npx vitest run tests/unit/ai-helper-action-schema.test.ts \
               tests/unit/ai-helper-action-validate.test.ts

# 真浏览器（提案卡片、确认、撤销、注入阴性对照）
npm run dev -- --port 5240
BASE_URL=http://localhost:5240 node scripts/verify-ai-helper-copilot.mjs

# 回归：现有助手与模型两条验收不得回退
BASE_URL=http://localhost:5240 node scripts/verify-ai-assistant.mjs
BASE_URL=http://localhost:5240 node scripts/verify-ai-helper-model.mjs
```

## 9. 明确不做

- 不做像素级 computer-use：工作区是类型化图，命令层更可靠（见 `AI-HELPER-DIRECTION.md` §0 的边界说明）。
- 不做形态 C 的自主循环（读→改→跑→再改）：B 的审计与确认先跑通，C 另立切片。
- 不做远端工单、不做后台面板（§6 第 6 条）。
- 不改 A/B/D 的确定性路径：提案是新增层，解析器与检索器的判据一律不动。
- 不往对外文档写「agent / 自主」能力：实现并验收前只描述「提案 + 确认」。

## 10. 待 owner 确认的 4 个细节

| # | 问题 | 建议 |
|---|---|---|
| 1 | 提案默认作用范围 | 只当前打开的文件；跨文件要显式列出并回显 |
| 2 | 批量阈值 | 删除 ≥8 块算批量（需「全选应用」+ 危险项计数） |
| 3 | 审计落点 | IndexedDB 新表，不写进用户项目文件 |
| 4 | 是否允许整画布替换 | 允许，但必须二次确认并显示块数差（复用现有 `loadWorkspace` 回滚） |

## 11. 切片 1 落地读数（2026-11-22）

### 11.1 交付物

| 文件 | 行数 | 职责 |
|---|---|---|
| `src/services/ai-helper/action/schema.ts` | 328 | 动作类型、白名单、危险级、规范化串、摘要 |
| `src/services/ai-helper/action/problems.ts` | 82 | 43 个问题码 + 问题条目（稳定契约） |
| `src/services/ai-helper/action/guards.ts` | 31 | 形状、控制字符、UTF-8 长度 |
| `src/services/ai-helper/action/action-state.ts` | 25 | 一次校验的局部账本 |
| `src/services/ai-helper/action/catalog.ts` | 117 | 契约 → 块类型目录（245 + 8 原生） |
| `src/services/ai-helper/action/validate.ts` | 397 | 校验入口与逐动作分派 |
| `src/services/ai-helper/action/validate-refs.ts` | 150 | 引用解析、证据校验 |
| `src/services/ai-helper/action/validate-path.ts` | 55 | 写文件路径四条闸门 |
| `src/services/ai-helper/action/validate-state.ts` | 117 | 整份替换的结构校验 |
| `src/services/ai-helper/action/index.ts` | 68 | 公共入口（只导出数据 + 校验，不导出落地） |
| `tests/unit/ai-helper-action-schema.test.ts` | 186 | 形状层 17 例 |
| `tests/unit/ai-helper-action-validate.test.ts` | 392 | 校验层 42 例 |

全部 ≤500 行（R-FILE-01）。`contract.ts` 的 `compatibility` 参数改为 `readonly string[]`，
只是类型放宽，运行时行为不变。

### 11.2 判据实测

```
npx vitest run tests/unit/ai-helper-action-schema.test.ts tests/unit/ai-helper-action-validate.test.ts
 Test Files  2 passed (2)
      Tests  59 passed (59)
npx vue-tsc --noEmit        → 0 error
npx eslint <新增文件>        → 0 problem
```

### 11.3 门禁真的会开火（变异验证）

「测试通过」本身不证明判据有效，所以逐条把判据改坏，确认对应断言变红后再还原：

| 变异 | 结果 | 还原后 |
|---|---|---|
| 去掉路径 `..` 判据 | `× 拒绝：.. 穿越`，42 例中 1 红 | 59 绿 |
| 高危动作不再要求证据 | `× 运行不带证据`、`× 替换/写文件必须带证据`，2 红 | 59 绿 |
| 删块降级为低危 | `× 危险级映射`、`× 摘要计数`，2 红 | 59 绿 |

### 11.4 三条实测事实（决定了本切片的边界）

| 事实 | 命令 | 读数 |
|---|---|---|
| 契约里 `previousStatement` / `nextStatement` 对 245 个块**全为 null** | 遍历 `docs/blocks/BLOCK-IO-CONTRACT.json` 统计取值分布 | `{ null: 245 }` / `{ null: 245 }` |
| 无 `outputCheck`（语句型）的块 33 个，其中 24 个带语句输入 | 同上 | 33 / 24 |
| 60 份 demo 工作区里只有 2 份用 `next` 语句链 | 遍历 `demos/**/*.json` | 2 / 60 |

结论：语句链在契约层不可证，所以 `workspace.connect` 只支持 `link: 'value'`，语句链走
`workspace.replace`（高危、二次确认、整份结构校验）。这不是「暂时不做」，是当前契约**没有**
这个信息；要开放语句链连线，得先让 `block-io:write` 记录连接标志（已在 §17 落地）。

### 11.5 仍未做

- `apply.ts` / `snapshot.ts` / `audit.ts`：落地层与撤销、审计表；
- 提案卡片 UI（逐条勾选、危险项计数、二次确认弹窗）；
- 真浏览器验收脚本 `scripts/verify-ai-helper-copilot.mjs`（本文 §8 已给命令，脚本未写）；
- 模型侧：提案 JSON 的生成与提示词，属于下一个切片，且必须先有落地层才有意义。

## 12. 切片 2 的端口契约与分工（2026-11-22）

切片 1 只交付了「可校验的数据」。切片 2 把数据变成副作用，所以先钉端口，再写实现。

### 12.1 端口（`src/services/ai-helper/action/ports.ts`）

| 端口 | 面 | 为什么这么切 |
|---|---|---|
| `CanvasPort` | `exportJson` / `loadJson` / `insertBlock` / `connect` / `setField` / `deleteBlock` | 细粒度四个动作 + 整份载入；快照与回落都用 `exportJson`，所以「撤销是否字节级一致」可以脱离浏览器断言 |
| `RunPort` | `run()` | 运行是不可撤回的副作用，单独一个端口，禁止被合进画布 |
| `FilePort` | `write(path, content)` | 路径合法性由校验层保证，端口只负责写 |
| `SnapshotPort` | `take(json, scope)` / `restore(snapshot)` | `takenAt` 用端口内部时钟，调用方不传时间 |
| `AuditPort` | `append(record)` | 存储实现可换（IndexedDB / 内存） |

### 12.2 三态结果

`applied`（成功，快照可撤销）/ `refused`（预检不过，画布零变化、不取快照）/ `aborted`
（执行中失败，已回滚）。**没有「部分应用」**：`aborted` 时不能留下前几条的效果。

### 12.3 落地层不直接 import Blockly / IndexedDB / fetch

三个理由：单测用假端口就能断言回滚；真浏览器验收里同一份 `applyProposal` 接真句柄，语义只定义一次；
端口就是能力清单，模型产出的提案只能走到这些方法。

### 12.4 并行分工

| 席位 | 写作用域 | 交付 |
|---|---|---|
| 主线（本会话） | `ports.ts`、`audit-indexeddb.ts`、`index.ts`、文档 | 端口契约、审计持久化、公共入口、集成验收 |
| 席 A | `apply.ts`、`snapshot.ts` + 两个测试文件 | 三态落地、整份回滚、快照往返 |
| 席 B | `audit.ts` + 一个测试文件 | 审计记录构造、摘要注入、内存端口、截断 |

共享文件（`ports.ts` / `schema.ts` / `validate*.ts` / `index.ts`）只由主线写，两席各写自己的新文件，
互不重叠；这也是本次能并行而不返工的前提。审计单独开库（`blockly-crypto-editor-ai-helper`），
不动项目库 `blockly-crypto-editor` 的版本——审计缺失不该连累用户的工作区数据。

### 12.5 切片 2 落地读数（2026-11-22）

| 文件 | 行数 | 席位 |
|---|---|---|
| `src/services/ai-helper/action/ports.ts` | 136 | 主线（契约） |
| `src/services/ai-helper/action/apply.ts` | 259 | 席 A |
| `src/services/ai-helper/action/snapshot.ts` | 35 | 席 A |
| `src/services/ai-helper/action/audit.ts` | 138 | 席 B |
| `src/services/ai-helper/action/audit-indexeddb.ts` | 90 | 主线 |
| `src/services/ai-helper/action/index.ts` | 102 | 主线（接线） |
| `tests/unit/ai-helper-action-apply.test.ts` | 496 | 席 A |
| `tests/unit/ai-helper-action-snapshot.test.ts` | 128 | 席 A |
| `tests/unit/ai-helper-action-audit.test.ts` | 296 | 席 B |
| `tests/unit/ai-helper-action-audit-indexeddb.test.ts` | 164 | 主线 |
| `tests/unit/ai-helper-action-pipeline.test.ts` | 201 | 主线（集成） |

新增 39 例：apply 12、snapshot 7、audit 10、audit 持久化 5、三层集成 5。

**主线在集成时改了席 A 的两处语义**（都是契约层面的判断，不是风格问题）：

1. `aborted` 且回滚失败时，`snapshot` 从 `null` 改为返回那份快照。理由：回滚失败恰恰是用户
   最需要基线去重试恢复的时刻，丢掉它等于把人困在坏状态里。
2. `SnapshotPort.take` 增加可选 `now`，落地层透传 `ApplyRequest.now`。理由：同一份请求里
   「快照时间」与「审计时间」必须同源；不改的话审计会写端口时钟，与 `request.now` 悄悄错开。

**集成用例的变异验证**（证明接缝断言真的会开火）：

| 变异 | 结果 |
|---|---|
| 审计 outcome 恒为 `applied` | 2 红（refused / aborted 两条） |
| 落地层返回别的提案的 canonical | 4 红（全部含 canonical 断言的用例） |

**已知边界（本切片不做）**：

- `restore` 只回布尔，区分不了「快照 JSON 坏」与「画布拒绝载入」；UI 需要原因时再加结果类型。
- `ApplyResult` 没有全局失败摘要，中止原因在最后一条 `failed` 的 `detail` 里。
- `insertBlock` 只给一个坐标时另一轴补 0（端口要求成对）；若要精确保留单轴，端口签名需放宽。
- 提案卡片 UI 与 `scripts/verify-ai-helper-copilot.mjs` 仍未写：本切片没有用户可见入口，
  所以**不声称「形态 B 已可用」**——落地层没有任何真实调用方。

## 13. 切片 3 的第一步：Blockly 真实画布适配（2026-11-22）

落地层此前只认端口，画布一直是假句柄。这一步把真实工作区接上去：`action/` 仍然不 import
Blockly，Blockly 只出现在 `copilot/canvas.ts` 一个文件里。

### 13.1 交付物

| 文件 | 行数 | 职责 |
|---|---|---|
| `src/services/ai-helper/copilot/canvas.ts` | 140 | Blockly 工作区 → `CanvasPort`（导出/载入/插块/连线/设字段/删块）+ 校验要的块清单 |
| `tests/unit/ai-helper-copilot-canvas.test.ts` | 302 | 17 例：真实 Blockly（无头工作区 + 两个真实块模块），最后一例跑通「校验 → 落地 → 撤销」 |

### 13.2 五个语义决定（都由端口契约推出来）

| 决定 | 理由 |
|---|---|
| 导出失败**抛错**，不返回空串 | 项目导出助手用 `''` 表示失败。快照若采信空串，`applied` 会交出一个撤销必然失败的句柄；抛出去落地层就按「没有回落基线」处理（aborted，画布零动作） |
| 值输入已被**真实块**占用时拒绝连线 | 端口没有「顶掉原连线」的语义，静默替换等于删掉用户自己接的一块，而提案里没有这条删除 |
| 设字段后**回读**比对 | 下拉字段收到不在选项里的值时不报错、保留旧值；不回读就分不清「设了」与「看起来设了」 |
| `loadJson` 收已解析值，内部回序列化一次 | 端口契约是「已解析」（`snapshot.restore` 负责 `JSON.parse`），编辑器载入助手按文本工作（迁移与嵌套上限都在那一段）。只做一次回序列化，两边各保留原语义 |
| 未注册的块类型返回 `null` | 契约目录与运行期注册表可能不同步（构建裁剪、动态 toolbox）；这类不一致应表现为一条失败动作，不让应用层崩掉 |

### 13.3 判据实测

```
npx vitest run tests/unit/ai-helper-copilot-canvas.test.ts
 Test Files  1 passed (1)
      Tests  17 passed (17)
npx vue-tsc --noEmit        → 0 error
npx eslint src/services/ai-helper/copilot tests/unit/ai-helper-copilot-canvas.test.ts → 0 problem
```

关键两例直接对应 §7 判据 1 与 3：合法提案在真画布上 applied 后两块相连，撤销后 `exportJson`
与快照逐字节相等；预检拒绝时画布块数不变。

### 13.4 门禁真的会开火（变异验证）

| 变异 | 结果 |
|---|---|
| 不检查值输入是否已被真实块占用 | `× 值输入已被真实块占用时拒绝`，1 红 |
| 连完不核对目标块（连上即真） | `× 类型不兼容时返回 false 且不抛`，1 红 |
| 设字段不回读 | `× 下拉收到不在选项里的值`，1 红 |

三次变异各自只红目标一例，还原后 17 绿。

### 13.5 当时仍未做（后续在 §14 已补）

- 提案卡片 UI 与入口（已在 §14 落地：助手面板第三个 tab「提案」，导入 JSON 文件）；
- `scripts/verify-ai-helper-copilot.mjs` 真浏览器验收（已在 §14 落地，46 项）；
- `file.write` 的生产端口：当前产品没有项目内文本文件落点，卡片把这一行禁用并说明原因；
  `editor.run` 已在 §14 接到代码面板的同一条运行链。

## 14. 切片 3：提案卡片 UI 与真浏览器验收（2026-11-22）

### 14.1 交付物

| 文件 | 行数 | 职责 |
|---|---|---|
| `src/components/ai-helper/ProposalPanel.vue` | 499 | 卡片：导入、逐条勾选、高危二次确认、结果区、撤销 |
| `src/components/ai-helper/proposal-panel.css` | 461 | 样式（只用项目 CSS 变量，无裸色值） |
| `src/services/ai-helper/copilot/session.ts` | 181 | 读提案 / 能力清单 / 落地 + 审计 / 撤销（无 Vue、无 Blockly） |
| `tests/unit/ai-helper-copilot-session.test.ts` | 330 | 13 例：解析分流、能力清单、高危下标、拦截、审计失败、撤销、目标串 |
| `scripts/verify-ai-helper-copilot.mjs` | 421 | 46 项真浏览器验收（含截图与 IndexedDB 断言） |
| `src/composables/locale/ui-messages-{zh,en}-proposal.ts` | 58 / 58（§15 增到 74 / 74） | 49 个键，§15 增至 66；中英键集与占位符由 `locale-ui-messages.test.ts` 守 |
| `src/app.css` | 118 | `App.vue` 的样式，从 SFC 里搬出（见下条行数返还） |

接线只动三处加一个返回值，另加一次行数返还：

- `AssistantPanel.vue`：第三个 tab「提案」。面板走 `defineAsyncComponent`——它要带 143 KB 的
  `BLOCK-IO-CONTRACT.json`，静态 import 会把入口 chunk 顶过 64 KiB 预算（实测入口 39,200 / 65,536）。
- `EditorSidePanels.vue` / `App.vue`：透传 `proposalScope`（当前项目 + 当前文件）、
  `runWorkspace`、`workspaceChanged`。
- `CodePanel.runCode`：`Promise<void>` → `Promise<boolean>`。`editor.run` 的端口据此拿到真实的
  成功/失败，而不是去读界面状态。
- `App.vue` 行数返还：上述接线让它从 500 行（HEAD 正好顶到阈值）涨到 517 行，越过 R-FILE-01。
  按仓库既有先例（`EditorSidebar.vue`、`ProposalPanel.vue` 等）把 120 行 `<style scoped>` 正文
  搬到 `src/app.css`，改用 `<style scoped src="./app.css">`；迁移前后样式正文逐字节相同、
  前 397 行未变，`App.vue` 回到 398 行。样式仍随组件走同一份 scoped 编译，入口 chunk 仍 39,200 B。

### 14.2 四个决定

| 决定 | 理由 |
|---|---|
| 默认**全不勾** | 提案是建议，不是待执行队列；「全选（不含不支持）」是一次显式动作 |
| 能力清单在界面与落地层**同一个布尔** | 界面禁用只是界面；`applySelection` 在数据层再拦一次，选择集来自脚本或回填时同样成立 |
| 整份载入后**显式刷新**宿主统计 | 见 §14.4：Blockly 载入期间事件是关的，靠 change 事件刷新的积木数/脏标记不会更新 |
| `editor.run` 走代码面板同一条链 | 生成 → 运行 → 输出面板都是既有的，卡片只是触发方；返回真实结果，失败即整份回滚 |

### 14.3 判据实测

```
node scripts/verify-ai-helper-copilot.mjs   # dev 服务在 5240
AI_HELPER_COPILOT_SUMMARY total=46 pass=46 fail=0

npx vitest run tests/unit/ai-helper-copilot-{canvas,session}.test.ts  → 30 passed（17 + 13）
npx vue-tsc --noEmit                                                  → 0 error
npx eslint <新增与改动文件>                                             → 0 problem
npx vite build && npm run build:check-bundle
BUNDLE_BUDGET_SUMMARY entry=index-*.js bytes=39200 budget=65536
find src -name '*.ts' -o -name '*.vue' | xargs wc -l | awk '$1>500'  → 空（R-FILE-01 通过）

npx vitest run --maxWorkers=6（全量）
 Test Files  208 passed (208)
      Tests  2113 passed | 1 skipped (2114)
```

浏览器侧覆盖（对应 §7）：越权动作整份拒绝且画布零变化、写文件行被禁用且不可勾、合法提案默认零勾选、
未勾选点应用给提示且无副作用、全选应用后块数 +2 与结果文案、撤销回应用前、整份替换的二次确认
（取消不执行 / 确认执行 / 撤销回到替换前）、审计库记录（≥2 条、摘要 64 位十六进制、记录不含块类型）、
页面无未捕获异常与控制台 error。截图在 `experiments/ai-helper-2026-11-14/out/copilot/`。

### 14.4 真浏览器抓到的一个缺陷（单测抓不到的那类）

**现象**：撤销与整份替换之后，状态栏积木数仍是旧值（`块 2`，而画布已经是 0 块或 1 块）。

**根因**：`src/utils/workspace/serialization.ts` 的 `loadJson` 在 `Blockly.Events.disable()` 下
`clear()` + `load()`，恢复完才 `enable()`；而应用侧的积木数与脏标记靠 Blockly change 事件刷新
（`useWorkspaceStats.onWorkspaceChanged`）。事件被关掉，界面统计就停在旧值——落地本身是对的，
显示是错的。这张卡片是第一个「不以用户手势、而以整份载入改画布」的调用方，所以这个问题先在这里暴露。

**修法**：卡片在落地结束与撤销成功后显式调用宿主注入的 `workspaceChanged()`（App 传的是同一个
`onWorkspaceChanged`）。修前该轮 4 项红，修后 46/46。

### 14.5 当时仍未做（§15 已补前两条）

- **模型生成提案**：已在 §15 落地（提示词、解析、一次请求一次调用）。
- **审计历史界面**：已在 §15 落地（只读列表，最近 20 条）。
- **`file.write`**：产品没有项目内文本文件落点，卡片把该行禁用并说明原因；不声称可用。

## 15. 切片 4：模型生成提案与审计历史（2026-11-22）

### 15.1 交付物

| 文件 | 行数 | 职责 |
|---|---|---|
| `src/services/ai-helper/copilot/generate.ts` | 298 | 提示词、JSON 解析、`validateProposal` 装配、画布外块类型拦截、调用计数 |
| `src/services/ai-helper/copilot/canvas.ts` | 183 | 新增 `describeWorkspace`：画布 → 块摘要（类型 / 字段 / 值输入 / 语句输入 / 后继） |
| `src/services/ai-helper/model/provider.ts` | 379 | 抽出通用 `chatComplete`（一次调用、不重试）；选句与提案生成共用错误码、超时与 key 脱敏 |
| `src/components/ai-helper/ProposalGenerateBar.vue` | 282 | 需求输入、生成、失败分类（11 类码）与调用计数显示 |
| `src/components/ai-helper/ProposalAuditList.vue` | 201 | 审计记录只读列表（最近 20 条，按时间倒序） |
| `src/components/ai-helper/proposal-text.ts` | 56 | 动作 / 危险级 / 目标列 / 确认层的文案映射（从卡片搬出） |
| `src/components/ai-helper/ProposalPanel.vue` | 495 | 接线两个子组件（搬出映射后从 499 行降到 495 行，R-FILE-01 仍通过） |
| `tests/unit/ai-helper-copilot-generate.test.ts` | 319 | 13 例：成功、一次请求一次调用、空需求、画布超限、格式、越界、未知动作、画布外类型、网络、未配置、提示词注入 |
| `scripts/verify-ai-helper-copilot.mjs` | 534 | 46 → 66 项真浏览器验收（新增生成与审计列表 20 项，含 fetch 替身与调用计数） |
| `src/composables/locale/ui-messages-{zh,en}-proposal.ts` | 74 / 74 | 新增 17 个键（生成条 9、审计列表 8），中英键集与占位符一致 |

### 15.2 三个决定

| 决定 | 理由 |
|---|---|
| 模型只拿「当前画布摘要」，不拿 143 KB 块契约 | §4 的最小权限。由此 `workspace.insertBlock` 的块类型被收窄成**画布上已有的类型**：没见过的类型没有端口定义，「能连上」无法证明。这条在数据层以 `block-type-not-on-canvas` 拒绝，而不是靠提示词「请不要」 |
| 生成与导入共用同一条装配路径 | 卡片只认 `ActionProposal`，不分辨来源；确认应用不经过生成层，所以模型调用计数不会 +2（单测与真浏览器各断言一次） |
| 提示词里的字段值用 `JSON.stringify` 转义 | 第三方内容（参考实现的注释、标准原文）里的换行与指令不能撑开提示词的行结构；单测与浏览器各一条阴性对照 |

### 15.3 判据实测

```
npx vitest run tests/unit/ai-helper-copilot-generate.test.ts   → 13 passed
npx vitest run tests/unit/ai-helper-model-provider.test.ts tests/unit/ai-helper-model.test.ts → 28 passed（重构无损）
node scripts/verify-ai-helper-copilot.mjs
AI_HELPER_COPILOT_SUMMARY total=66 pass=66 fail=0

npx vue-tsc --noEmit  → 0 error
npx eslint <新增与改动文件> → 0 problem
```

浏览器侧新增覆盖：未配置时点生成给「配置不完整 + 去设置」提示且**一次调用都不发**、配好之后一次
调用产出一条提案、界面显示调用次数、提示词不含 key、生成的提案可勾选并走二次确认落地、落地后
块数等于提案里的块数、应用**不重复调用模型**、审计列表出现记录且写清结果、撤销回到生成前块数、
页面无未捕获异常与控制台 error。截图 `copilot-09-generated.png`、`copilot-10-audit-list.png`。

### 15.4 仍未做

- **`file.write`**：仍然没有项目内文本文件落点；卡片禁用该行并说明原因，不声称可用。
- **提案来源哈希去重**：已在 §16 落地（同一份提案重复导入时给一句历史提示）。

## 16. 切片 5：重复导入提示（2026-11-22）

下列行数覆盖 §15.1 的读数：`ProposalPanel.vue`、`ProposalAuditList.vue`、`proposal-text.ts` 在本切片有增删。

### 16.1 交付物

| 文件 | 行数 | 改动 |
|---|---|---|
| `src/services/ai-helper/copilot/session.ts` | 216 | 新增 `priorApplications`：按规范化串摘要筛审计记录，最新在前 |
| `src/components/ai-helper/proposal-history.ts` | 80 | 新增 `useProposalHistory`：摘要 → 读审计 → 投影成一句话 |
| `src/components/ai-helper/ProposalConfirm.vue` | 92 | 新增：二次确认层（从卡片搬出，含原样式） |
| `src/components/ai-helper/proposal-text.ts` | 84 | 审计结果词与 `shortDateTime` 上移，审计列表与提示共用一份映射 |
| `src/components/ai-helper/ProposalAuditList.vue` | 192 | 改用共享的 `auditOutcomeLabel`，删掉本地 `OUTCOME_KEYS` |
| `src/components/ai-helper/ProposalPanel.vue` | 493 | 接入历史提示；确认层搬出后 539 → 493 行，R-FILE-01 回到预算内 |
| `src/components/ai-helper/proposal-panel.css` | 407 | 确认层样式（53 行）搬进子组件，选择器与声明逐字相同 |
| `tests/unit/ai-helper-copilot-session.test.ts` | 375 | 新增 3 例：倒序、只带展示字段、摘要不匹配为空 |
| `tests/unit/ai-helper-proposal-text.test.ts` | 40 | 新增 4 例：时间格式、坏值原样、结果键在中英两表落地 |
| `scripts/verify-ai-helper-copilot.mjs` | 566 | 66 → 73 项真浏览器验收（新增重复导出场次 7 项） |
| `src/composables/locale/ui-messages-{zh,en}-proposal.ts` | 75 / 75 | 新增 1 个键 `proposalRepeat`，中英键集与占位符一致 |

### 16.2 三个决定

| 决定 | 理由 |
|---|---|
| **只提示、不阻断** | 提案是建议，重复应用也可能是想要的（先撤销再应用、换一份工作区再试）。提示不进 `requestApply` 的判据，也不禁用勾选与按钮 |
| **判据是摘要，不是文件名** | 摘要按 `canonicalProposalJson` 重算，与审计写入时同一份规则；改名、重新排版、模型生成还是人工导入，同一份提案都落在同一个摘要上。摘要含 `scope`，所以只有「同一项目 + 同一文件」的同一份提案才会命中 |
| **历史是旁路** | 读审计失败只 `warn` 并清空提示；提示也不参与任何放行决定。§4 的四层权限模型不受影响 |

拆出 `ProposalConfirm.vue` 的理由不是行数好看：卡片本身已经贴着 R-FILE-01 的 500 行，而确认层是**纯展示 + 两个事件**，「哪些动作需要确认」仍由卡片按数据层的危险级算，判据不复制。

### 16.3 判据实测

```text
npx vitest run tests/unit/ai-helper-copilot-session.test.ts tests/unit/ai-helper-proposal-text.test.ts
 → Test Files 2 passed，Tests 27 passed

node scripts/verify-ai-helper-copilot.mjs
AI_HELPER_COPILOT_SUMMARY total=73 pass=73 fail=0

npx vue-tsc --noEmit                       → 0 error
npx eslint <新增与改动文件>                  → 0 problem
find src -name '*.vue' … awk '$1 > 500'    → 空（卡片 539 → 493）
```

浏览器侧新增覆盖 7 项：清掉上一份提案、首次导入卡片就绪且**没有**重复提示、应用首份提案、清掉应用过的提案、重复导入出现提示、提示写清次数与最近一次结果、重复导入默认仍全不勾（提示不改变选择语义）。截图 `copilot-11-repeat.png` 已目检：橙色提示「同一份提案应用过 1 次，最近一次 2026-11-22 22:18（已应用）」，行未勾选、应用按钮可用。

### 16.4 仍未做

- **`file.write`**：仍然没有项目内文本文件落点；卡片禁用该行并说明原因，不声称可用。
- **跨设备历史**：审计只在本浏览器的 IndexedDB 里，换设备或清站点数据后提示消失。这是「不写进用户项目文件」的代价，不做云端同步。


## 17. 切片 6：语句链连线（2026-11-22，接 §11.4 的「另立切片」）

§11.4 把语句链的不可证写成了一条带前提的边界：`previousStatement` / `nextStatement` 只记
**check**，而 `getCheck()` 对「没有这个连接」与「有连接但没声明 check」都返回 `null`（245 个块
全为 null），所以契约层分不开这两种情况。本切片补上「连接是否存在」这个事实，然后把
`workspace.connect` 的 `link` 从只有 `'value'` 扩到 `'value' | 'statement'`。

### 17.1 交付物

| 文件 | 行数 | 改动 |
|---|---|---|
| `scripts/verify-templates.ts` | 818 | 契约每条另记 `hasPreviousStatement` / `hasNextStatement`（连接存在性，不再是 check） |
| `docs/blocks/BLOCK-IO-CONTRACT.json` | 9499 | 重新生成：245 条键不变，每条 +2 个布尔；语义差异只有这两项（逐键比对，0 处值变化） |
| `src/services/ai-helper/contract.ts` | 77 | `ContractEntry` 增两个可选布尔：`getCheck()` 为 null 不足以区分两种情形 |
| `src/services/ai-helper/action/catalog.ts` | 130 | 目录把两字段映射成 `hasNextStatement` / `hasPreviousStatement`，**只认显式 true**（旧契约副本 fail-closed） |
| `src/services/ai-helper/action/schema.ts` | 350 | `ConnectAction` 拆成值连线与语句链两种形状；语句链不带端口名 |
| `src/services/ai-helper/action/validate.ts` | 440 | 按 `link` 分流；语句链核两端连接存在性，原生块按不可证拒绝 |
| `src/services/ai-helper/action/problems.ts` | 88 | 新增问题码 `statement-not-allowed` |
| `src/services/ai-helper/action/ports.ts` | 143 | `CanvasPort` 增 `connectStatement(from, to)`：语句连接单独一个方法，不挤进值端口 |
| `src/services/ai-helper/action/apply.ts` | 264 | 按 `link` 分派到 `connectStatement`；失败即整份 aborted |
| `src/services/ai-helper/copilot/canvas.ts` | 205 | Blockly 侧落地：两端被真实块占用就拒绝，连接后回读 `getNextBlock()/getPreviousBlock()` |
| `src/services/ai-helper/copilot/session.ts` | 219 | 目标列语句链写成 `A ↓ B`（没有端口名，不显示 `.undefined`） |
| `src/services/ai-helper/copilot/generate.ts` | 299 | 提示词补 `link:"statement"` 的写法 |
| `tests/unit/ai-helper-action-catalog.test.ts` | 65 | 新增 4 例：真契约区分得开、原生块不可证、旧副本缺字段 fail-closed、字符串 `"true"` 不算 |
| `src/services/ai-helper/block-index.json`（+ 实验留档同名副本） | — | 重建块搜索索引：只换契约摘要 `contentFnv1a64`（245 个块类型与标签一字未变），否则「索引新鲜度」门禁必红 |
| `tests/unit/ai-helper-action-validate.test.ts` | 445 | 语句链 4 例（通过 / 源无下方连接 / 目标无上方连接 / 原生块）+ 未知 link 拒绝 |
| `tests/unit/ai-helper-action-apply.test.ts` | 559 | 2 例：语句链走 `connectStatement` 且值端口计数为 0；端口拒绝 → aborted 且回滚 1 次 |
| `tests/unit/ai-helper-copilot-canvas.test.ts` | — | 新增 4 例（真 Blockly）：语句块上下相接并回读指针、源端被占用拒绝且原链不动、目标端被占用拒绝、值块没有上下连接 |
| `scripts/verify-ai-helper-copilot.mjs` | 640 | 73 → 90 项（语句链落地、抢同一端点回滚、源块无下方连接被拒，含两条阴性对照） |

### 17.2 三个决定

| 决定 | 理由 |
|---|---|
| **在契约里记「连接存在」，不是让校验层去问画布** | 校验层是纯函数、只依赖注入的目录；把「能不能接」变成运行时问答会让导入路径（无画布依赖）与生成路径得到两套判据。连接存在性是块的静态事实，就该和端口、字段一起被门禁逐字节核 |
| **语句连接走独立端口方法，不塞进 `connect(port)`** | 语句链没有端口名，硬塞只能约定 `port: ''` 这类哨兵值；端口是能力清单，能力不同就该方法不同。代价是所有假画布要补一行（5 个测试文件） |
| **两端被占用就返回 false，不「顶掉」** | Blockly 的 `connection.connect` 会先把对方断开，等于替提案做了一次它没写的删除。占用检查放在画布适配层（唯一知道 Blockly 的一层），失败走既有三态：整份 aborted + 回滚 |

失败分类不改：**能证不能接**（源块没有下方连接、目标是值块、原生块）在校验层拒绝成
`statement-not-allowed`，卡片给「提案被拒绝」；**能接线但此刻被占用**是运行期事实，落地层
返回失败 → `aborted` + 回滚。两条路径在真浏览器验收里各有一条阴性对照。

### 17.3 判据实测

```text
npx vitest run tests/unit/ai-helper-action-{catalog,validate,apply,pipeline,snapshot}.test.ts \
               tests/unit/ai-helper-copilot-{session,generate}.test.ts \
               tests/unit/ai-helper-proposal-text.test.ts
 → Test Files 9 passed，Tests 130 passed

npx vitest run --maxWorkers=6                → Test Files 211 passed，2147 passed | 1 skipped

node scripts/verify-ai-helper-copilot.mjs
AI_HELPER_COPILOT_SUMMARY total=90 pass=90 fail=0      # 73 → 90

npx vue-tsc --noEmit                       → 0 error
npx eslint <本轮全部改动文件>                 → 0 problem
```

契约本身的可核性：`npm run block-io:write` 重生成后逐键比对，245 条键在新旧两版都存在，
每条只多两个布尔，其余字段 0 处变化。分布是 27 个块两端都有语句连接、6 个块既无值输出也
无下方连接（`crypto_decrypt_func`、`crypto_encrypt_func`、`crypto_hash_func`、`data_value`、
`primitive_def`、`seed_hex`）。

`BLOCK-IO-CONTRACT.json` 的内容摘要在块搜索索引里，所以重生成契约后必须重建索引（命令见
`scripts/ai-helper-blocksearch.ts` 文件头，用隔离构建、不走 `verify:build`）：两个副本
`experiments/ai-helper-2026-11-14/out/block-index.json` 与
`src/services/ai-helper/block-index.json` 的差异只有 `contract.contentFnv1a64`
（`5f161478a8587b6e` → `7a9163f4475fd536`），245 个块类型与标签一字未变。不重建的话
`tests/unit/block-search.test.ts` 的「索引新鲜度」必红——这一条被全量单测实际抓到过一次。

浏览器侧新增 17 项，其中两条是**阴性对照**：同一目标被两条语句链抢时第二端必须失败并回滚
（块数回到应用前），源块没有下方连接时提案必须在校验层被拒（画布零变化）。截图
`copilot-12-statement.png` 已目检：S-box 块下方接上 `return`，卡片「已应用 3 条」；
`copilot-13-statement-occupied.png` 显示「已中止：第 5 条失败，已回滚到应用前」且画布块数未变。

**变异验证**（证明两条新判据真的会开火，不是恒真断言）：

| 变异 | 结果 | 还原 |
|---|---|---|
| `validate.ts` 里源端判据 `if (!fromEntry.hasNextStatement)` 改成 `if (false)` | 1 红（「源块没有下方连接」一例） | 逐字节还原，`diff -q` 相同 |
| `canvas.ts` 里删掉 `if (tail && !tail.isShadow()) return false;` | 1 红（「源块下方已被占用」一例） | 逐字节还原，`diff -q` 相同 |

### 17.4 仍未做

- **`file.write`**：已不再「仍未做」——它在切片 7 里被删除（理由与清单见 §18）。这一条留在这里是
  为了让当时的边界可追溯：它当时确实是「没有落点」而不是「实现有 bug」，而正是这个性质说明它
  不该留在白名单里。
- **跨设备历史**：审计只在本浏览器的 IndexedDB 里，换设备或清站点数据后提示消失。
- **语句链的方向校验只到「有没有连接」**：Blockly 允许 `previousConnection` 带 check（例如只接受
  特定块族），契约没记那个 check 的业务含义，所以本切片不按「句式合规」判定，只按存在性放行；
  要更严得先定义句式约束。**实测（2026-11-23）：245 个块的 `previousStatement` 与
  `nextStatement` 全部为 `null`**（245/245），所以「句式合规」现在没有可用的数据——更严的判定
  必须先往契约或块定义里加新的静态事实，不能指望把已有 check 用起来；在加之前，这一项无从实现。

## 18. 切片 7：收敛动作集——删掉 `file.write`（2026-11-23）

### 18.1 病因：白名单里有一条不可能成立的陈述

`schema.ts` 给白名单定的判据是「每件事都对应编辑器已有的一个写入口」。`file.write` 没有这个入口，
而且它在生产里是**三层独立封死**的，不是「暂时禁用」：

| 层 | 位置 | 当时的状态 |
|---|---|---|
| 选择 | `ProposalPanel.vue` 的 `supportFacts()` | `fileWrite: false` 硬编码 → 行永久禁用 |
| 落地 | `session.ts` 的 `unsupportedActions` → `applySelection` | 同一个布尔在数据层再拦一次 |
| 端口 | `ProposalPanel.vue` 的 `ports` | `files: { write: () => false }` |

校验层更糟：生产从不传 `allowedFiles`，默认只允许写 `scope.file` 自己——也就是**唯一能通过校验的
`file.write` 就是「把当前工作区文件写成一段文本」，而那正是 `workspace.replace` 干的事**。同一件事
两条动作，其中一条永远执行不了。

代价是 55 行 `validate-path.ts`、6 个问题码、4 个 i18n 键、21 处测试断言、7 处文档、1 个浏览器场次，
全都在描述这个产品结构上不存在的对象；测试是绿的，因为它们测的是一条生产走不到的路。

### 18.2 为什么不是「再加一个 `workspace.addFile`」

这个产品的「文件」是 `ProjectFileRecord`：带 `path` 与 `workspace`（Blockly 序列化文本）的工作区
文档，不是任意文本。所以任意文本文件无处可落也不该有；而「另一个工作区文件」是 `workspace.replace`
换个**作用范围**，`ActionScope` 里本来就有 `file` 字段。加新 kind 等于用一个新动作承认作用范围这套
已有机制没用，方向反了。

### 18.3 删除清单

| 处 | 内容 |
|---|---|
| `schema.ts` | `ACTION_KINDS` 7 → 6；`WriteFileAction`；`MAX_FILE_BYTES`；`DANGER_BY_KIND` 一项；`NEVER_AUTO_KINDS` 一项；`ProposalSummary.writes` / `.files` |
| `problems.ts` | `path-invalid`、`path-traversal`、`path-out-of-scope`、`path-forbidden`、`content-invalid`、`content-too-large` |
| `validate.ts` / `action-state.ts` / `validate-path.ts` | 写文件分支、`ProposalContext.allowedFiles`、`ActionState.allowedFiles`、`validateWriteFile`（23 行）、整个 `validate-path.ts`（55 行） |
| `ports.ts` / `apply.ts` / `index.ts` | `FilePort`、`EditorPorts.files`、落地分支、导出 |
| `session.ts` / `proposal-text.ts` / `ProposalPanel.vue` | `ProposalSupport.fileWrite`、目标列分支、文案映射、`supportFacts` 的第二个事实、摘要的「写 N 个文件」行 |
| i18n（中英各 4 键） | `actionWriteFile`、`proposalConfirmWrite`、`proposalUnsupportedWrite`、`proposalFilesCount` |
| `generate.ts` | 提示词里的 `file.write` 写法、高危动作清单 |
| 测试 6 文件 | 21 处断言改写；新增一条「已删的 kind 不再被认」的阴性对照 |
| `verify-ai-helper-copilot.mjs` | 「写入类提案标出不支持」场次 → 「`file.write` 整份被拒为未知动作」阴性对照 |

净效果：37 个文件、+96 / −305。

### 18.4 判据实测

```text
npx vue-tsc --noEmit                     → 0 error
npx eslint <本轮全部改动目录>              → 0 problem
npx vitest run tests/unit/ai-helper      → 105 文件，945 通过
npx vitest run --maxWorkers=6            → 211 文件，2142 通过 | 1 跳过（上轮 2147：删 6 加 1）
npm run verify:all                       → VERIFY_ALL_RC=0
  契约 errors=0 · 模板 29/29 · DEMO 60/60 · 文档 453 文件断链 0
node scripts/verify-ai-helper-copilot.mjs → total=90 pass=90 fail=0（场次总数不变）
```

浏览器场次 2 的截图 `copilot-02-file-write-rejected.png` 已目检：卡片写「提案被拒绝，共 1 处问题 —
`action-kind-unknown @ actions[1].kind: 未知动作 file.write`」，并回显新的 6 个 kind；画布块数未变。

**变异验证**：把 `'file.write'` 加回 `ACTION_KINDS` → `schema.test.ts` 2 红（「只有 6 个动作」与
「已删除的 file.write 不再被认」）；逐字节还原后 `diff -q` 相同。

### 18.5 后果与将来的形状

- 旧提案里若含 `file.write`，现在得到 `action-kind-unknown`（整份拒绝）。这比「解析成功但永远禁用」
  更准确：那个动作在这个版本里不存在。
- 不升 `ACTION_SCHEMA_VERSION`：删掉一个永远不可执行的动作，没有任何合法提案会因此失效。
- 将来真要做「提案能建新文件」，正确形状是给动作加**目标文件**（`workspace.replace` 增一个文件位），
  而不是恢复文本写入；那需要项目文件列表进界面，另立切片。
