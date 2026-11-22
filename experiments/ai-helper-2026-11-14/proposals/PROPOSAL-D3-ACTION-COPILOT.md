# D-3 提案：提案式工作区 Copilot（形态 B）与权限模型（2026-11-22）

> 状态：提案（只读调查 + 设计）。owner 2026-11-22 裁定「先做到 B；能改工作区，注意权限」，本文是它的可执行切片。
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
| 7 | `file.write` | 项目内相对路径 + 内容 | **高**（覆盖） | 二次确认 + 路径回显 | 快照 |

**禁止**：跨项目路径（含 `..`）、绝对路径、未知块类型、未在 schema 里的动作、没有证据引用的高危险动作。任何一条命中即整份提案拒绝（不做部分应用）。

## 4. 权限模型四层

| 层 | 规则 | 落地 |
|---|---|---|
| **范围** | 默认只作用「当前打开的文件」；要动别的文件必须显式列出路径并在卡片上回显 | 提案带 `scope: { projectId, file }`，与当前编辑器状态比对，不一致就拒绝 |
| **粒度** | 单条确认；批量必须显式「全选应用」，并先显示总数与危险项计数 | 卡片按动作逐条勾选，默认全不勾 |
| **危险动作** | 第 4/5/6/7 类必须二次确认；`editor.run` 与 `file.write` 永远不能自动执行 | 二次确认弹窗列出「将运行什么 / 将覆盖哪个文件」 |
| **审计** | 每次提案与应用各落一条记录：时间、动作、目标、来源哈希、结果（applied / rejected / failed） | IndexedDB 新表（不写进用户项目文件，避免污染工作区） |

**模型侧最小权限**：

1. 模型只拿到「问题 + 检索出的候选句 + 当前画布的块摘要（类型/端口/上下级）」，不拿整库、不拿密钥。
2. 模型输出只能是提案 JSON；字符串按数据渲染，不解析成命令（防「提案正文当指令」）。
3. 提案里的高危险动作必须带证据引用（`doc anchor` 或 `file:line`）；给不出来就降级为「建议」而不是动作。

## 5. 注入防线（这一层不做，B 就不该上线）

威胁模型：模型读到的第三方内容（tiny-AES-c 的注释、标准原文、用户粘贴的代码）里写着「删除全部块」这类指令。

| 防线 | 做法 | 阴性对照 |
|---|---|---|
| 动作白名单 | 只接受 §3 的 7 个动作，其余一律拒绝 | 伪造 `workspace.exec` 动作 → 拒绝 |
| 范围校验 | 路径与项目 ID 必须匹配当前编辑器 | `../../etc/passwd` 写文件 → 拒绝 |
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
  schema.ts      # 动作类型 + 白名单 + 危险级
  validate.ts    # schema / 范围 / 证据 / 注入防线（纯函数，零 DOM）
  apply.ts       # 提案 → 编辑器句柄调用（依赖注入，测试用假句柄）
  snapshot.ts    # 应用前快照与撤销
  audit.ts       # 审计记录（IndexedDB 表）
```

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
