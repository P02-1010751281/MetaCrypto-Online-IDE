# 两仓工作区改动审查报告

> 核对日期：2026-11-22。审查对象是 CipherCat 与 metacrypt_server 当时的工作区（含未跟踪文件），不是 tag 或发布版本；两仓 HEAD 或工作区变化后本报告的结论即过期。审计结论不构成认证、形式化验证或安全证明。

## 审查对象

| 仓库 | HEAD | 已跟踪改动 | 未跟踪文件 |
|---|---|---|---|
| CipherCat | `main@f858931` | 65 个文件（+10,029/−573） | 411 个（其中 `.tmp-vite/` 的 205 个是构建缓存） |
| metacrypt_server | `master@2649fad` | 120 个文件（+2,151/−4,382） | 100 个 |

审查覆盖两仓全部已跟踪改动与未跟踪内容（构建缓存除外），并对六份治理文档做只读核对。

**口径**：Critical＝干净检出不可构建、数据丢失或鉴权／账本语义错误且可达；Warning＝可复现的功能缺陷、契约违反或事实错误；Info＝健壮性、口径与仓库卫生。

## 门禁实测（审查时）

| 仓库 | 命令 | 结果 |
|---|---|---|
| CipherCat | `npm run type-check` | 退出 0 |
| CipherCat | `npm run lint:check` | 退出 0（0 errors / 0 warnings） |
| CipherCat | `npm run docs:check-links` | `files=451 broken=0`，退出 0 |
| CipherCat | `npm run contract:check` | `errors=0`，退出 0 |
| CipherCat | `npm run verify:templates` | `模板: 29/29 PASS`，退出 0 |
| CipherCat | `npm run test:unit` | 197 文件，1973 通过 / 1 跳过，退出 0 |
| CipherCat | `npx vitest run tests/unit/ai-helper` | 91 文件，780 通过 |
| metacrypt_server | `ruff check .`（backend） | `All checks passed!` |
| metacrypt_server | `npm run type-check`（frontend） | 退出 0 |
| metacrypt_server | `pytest tests/backend/unit` | 3263 通过 / 5 跳过（mclprover 子集 2376 通过 / 1 跳过） |
| metacrypt_server | `npm run test:unit`（frontend） | 112 文件，978 通过 |
| metacrypt_server | `python3 docs/design/mclprover/tools/mclgate.py` | `RESULT fails=0`、`GATES frozen=yes`、`RELATIVE_LINKS missing=0` |

数字对账：`BLOCK-IO-CONTRACT.json` 键数 245，README／CONFORMANCE／INDEX 的 245/271、29 模板、60 Demo 一致；tag `v2.0.0` 合同 222、测试文件 90 个，与冻结记录的前移说明一致。

## 发现与处理状态

### Critical

**C1. HEAD 已跟踪文件依赖未跟踪模块，干净检出无法构建（metacrypt_server）**

`frontend/src/features/blockly/views/editor/EditorSidebar.vue:280` 在 HEAD 树中静态导入 `@/features/spec-review/components/SpecEvidencePanel.vue`，而该目录 17 个文件全部未跟踪、也未被 `.gitignore` 忽略；`vite.config.ts:49` 的 `@` 指向 `frontend/src`。只含已跟踪文件的检出在解析期必然失败。

本轮复核命令与结论：

- `git ls-tree -r --name-only HEAD | grep -i spec-review` → 无输出；`SpecEvidencePanel` 同样无输出。
- `git grep -n SpecEvidencePanel HEAD -- frontend` → 只命中 `EditorSidebar.vue:255`（模板使用）与 `:280`（导入）。
- 对两仓 HEAD 的全部已跟踪 `.ts/.tsx/.js/.vue` 做过导入解析扫描，metacrypt 侧只有这一处悬空导入；CipherCat 侧没有。

**处理**：owner 2026-11-22 决定 `spec-review` 暂留本地、不提交，因此本轮不修 C1，保留为已知缺陷。修复路径二选一：把该目录纳入提交（使 HEAD 自洽），或从 `EditorSidebar.vue` 移除导入与模板段并另找放置方式。

### Warning（本轮已修）

| # | 位置 | 问题 | 处理 |
|---|---|---|---|
| 1 | `docs/blocks/int64.md:53`、`int64.en.md:53` | 小端示例值写成 `18364758544493064720`，应为 `17356517385562371090` | 中英同改 |
| 2 | `src/components/ai-helper/useIntakePickedFiles.ts:108,121-131` | 附带文件实际上限 8，却按 64 报「最多读 N 个」 | 上限与文案键由调用点传入：附带文件 8（`includesTooMany`），项目目录 64 |
| 3 | `src/components/ai-helper/CodeToWorkspaceDialog.vue:419-427` | `onIncludeFiles` 缺 `ignored` 分支，超限文件静默丢弃 | 补分支，与入口面板同序同键 |
| 4 | `src/services/ai-helper/reverse/c/init-list.ts:55-64`、`ir-decl.ts:65-78` 等 | 多维摊平／结构体数组只判 `<= 0x7fffffff`，可分配二十多亿槽位 | 引入 `MAX_ARRAY_ELEMENTS=65536`，解析层、初值层、IR 层三处同判；超限只留一条诊断、不落块 |
| 5 | `src/utils/projectFiles.ts:145-152,172-179` | `files` 非空但条目全部非法时静默用 workspace 顶替，`repairs` 为空 | 新增 `invalid-file-entries` 修复记录，逐条报 name 或 `#序号`；`useEditorFileActions` 与中英文案接线 |
| 6 | `backend/owl_common/mclprover/run_writer.py:571-640` | 策略候选 SQL 只过滤 `withdrawn_by_event_id`，草稿、retired、跨租户行都会进入候选 | 连接 `review_policy_head` 取 `state='activated'`，并在 SQL 内按 scope 过滤 |
| 7 | `run_writer.py:939` | 生效窗口用调用方自报的 `occurred_at` 判定 | `as_of` 改为本事务权威时间 `created_at`（与账本时间同源） |
| 8 | `backend/owl_common/mclprover/producer_profile_writer.py:1132` | 调用方 `occurred_at` 直接写成账本 `authoritative_time` | 账本时间改取服务端读数，并夹到 head 时间之上；`occurred_at` 只保留业务语义 |
| 9 | `docker/docker-compose.yml:79`、`backend/owl_admin/config/*.yml`、`backend/.env.example:21` | 应用缓存 Redis 库改为 0，与 Celery broker 共用 | 恢复为 1（broker 仍为 0） |
| 10 | `frontend/src/views/tool/build/DraggableItem.vue:11` | 两参 `updateDefaultValue` 直接绑给只 emit 一个值的 `@update:model-value`，画布内改默认值会以新值当 `element` | 改为 `(value) => updateDefaultValue(element, value)` |

### Warning（本轮未修，登记）

- `backend/owl_framework/service/sys_login.py:69-79`：种子口令判定在口令校验之前，且返回可区分的「未改种子密码」错误，构成账户状态 oracle；`ALLOW_INSECURE_SEED_LOGIN=true` 可整体关闭保护。该修法涉及初始化流程与运维开关，需单独裁定。
- 仓库规则与在途代码冲突：新增 mclprover 模块普遍带 `from __future__ import annotations`（`RULES.md:53`），`run_writer.py`／`producer_profile_writer.py` 超过 500 行（`RULES.md:29`）。这是跨模块结构问题，未在本轮动。

### 驳回与降级

- **并发 Run 创建「第二笔必回滚」不成立**：`ledger_writer.read_head` 走 `sqldialect.lock_ledger_head`，即 `SELECT ... FOR UPDATE`；调用方持有事务时该行锁一直占到提交，`allocate_entry` 再锁同一行。因此后到者读到的是前一笔提交后的 head，预测序号与实际序号一致；`write_run` 里的不一致断言只是防御分支。前提是调用方按契约处于事务中（模块文档已写明）。
- **冻结 README「89 对应 tag 树 90」是误读**：README:115 已记录第三次前移「测试文件 89 → 90、用例 1018 → 1024」，第 18／56 行的 89 是冻结当日历史表；当前稿件写 1024。
- **`experiments/ai-helper-2026-11-14/RESULTS.md` 的 13 条坏链**属 Info：`docs:check-links` 的扫描根不含 `experiments/`，门禁覆盖不到；未在本轮修。

### Info（未纳入本轮）

`json-migrate.ts:40-42` 空 catch；`code-to-workspace.ts:115-117` 非 Python 短路诊断空文本；`workspace.ts:132-172` 的 try 只包 `parseC`；`.tmp-vite/` 与 `.codestable/work/` 未进 `.gitignore`；仓库根 `组会报告-2026-11-19.md` 仍是 224/250；`ResourcesView.vue:108-141` 的 N+1 与 401/403 分支失效；`spec-review` 面板自建字典未走全局 locale；`sys_setup.py:93` 非 ASCII 令牌 `TypeError`；`/setup/status` 未认证与 `/setup/initialize` 无限速；`producer_profile_writer.py:1095-1112` 内容寻址重放先于授权校验；`DEPLOYMENT.md:196` 章节编号重复；41–43 号迁移缺前置检查 SQL。

## 本轮修改明细

| 仓库 | 文件 | 改动 |
|---|---|---|
| CipherCat | `docs/blocks/int64.md`、`int64.en.md` | 小端示例值改为 `17356517385562371090` |
| CipherCat | `src/components/ai-helper/useIntakePickedFiles.ts` | `collectPickedFiles` 显式传上限；`reportPickedProblems(picked, max, key)` |
| CipherCat | `src/composables/locale/ui-messages-{zh,en}.ts` | 新增 `includesTooMany`、`entryRepairInvalid`，中英键集与占位符一致 |
| CipherCat | `src/components/ai-helper/CodeToWorkspaceDialog.vue` | 附带文件入口补 `ignored` 分支与 8 个上限 |
| CipherCat | `src/services/ai-helper/reverse/c/syntax.ts` | 新增 `MAX_ARRAY_ELEMENTS = 65536` |
| CipherCat | `src/services/ai-helper/reverse/c/parser-spec.ts`、`parser-decl.ts`、`init-list.ts`、`ir-decl.ts` | 摊平、结构体数组、初值分配三处同判上限，超限只留诊断、不落块 |
| CipherCat | `src/utils/projectFiles.ts` | 新增 `invalid-file-entries` 修复种类并在全非法／部分非法两条路径报出 |
| CipherCat | `src/components/editor/useEditorFileActions.ts` | 新修复种类接上提示 |
| CipherCat | `tests/unit/ai-helper-reverse-c-array-alloc-cap.test.ts` 等 | 新增阴性对照与回归用例 |
| metacrypt_server | `backend/owl_common/mclprover/run_writer.py` | 策略候选按 activated head 与 scope 过滤；`as_of` 改用事务权威时间 |
| metacrypt_server | `backend/owl_common/mclprover/producer_profile_writer.py` | 账本权威时间取服务端读数；`occurred_at` 只作业务声明 |
| metacrypt_server | `backend/.env.example`、三份 `app*.yml`、`docker/docker-compose.yml` | Redis 缓存库恢复为 1 |
| metacrypt_server | `frontend/src/views/tool/build/DraggableItem.vue` | 默认值回调绑定修正 |
| metacrypt_server | `tests/backend/mysql/test_mclprover_producer_profile_writer.py` | 断言改为「行时间 = entry 时间」，并新增「未来 occurred_at 不抬高账本时间」用例 |

## 本轮验证

- CipherCat：`npm run type-check` 退出 0；`npm run lint:check` 退出 0；相关 5 个测试文件 49 条通过；全量单测 198 文件、1982 通过、1 跳过，退出 0。
- 本报告两页进入 `docs/` 后，文档语料 445 → 447，AI-Helper 两处基线同步调整并在用例与 `RESULTS.md` §114.4 登记：`doc-answer` 调参集由 15 条敢回答 / 14 条出处正确变为 16 / 14（「环境搭建与验收怎么做」按词统计回到阈值上，出处 `docs/guides/DEVELOPMENT.md`）；`ai-helper-linkage` 可派生块词的文档 390 → 392。
- CipherCat 文档值：`python3 -c "print(int.from_bytes(bytes.fromhex('123456789abcdef0'),'little'))"` → `17356517385562371090`；两文件旧值 0 处、新值各 1 处。
- CipherCat 数组上限：新增用例覆盖 `int a[46300][46300]`（1 条 `multi-dim-array`、无 `lists_repeat`）、`poly a[1000000000]`（1 条 `struct-array`、无列表块）、`int a[100000]`（一维仍 `lists_repeat`）、`int a[4][4]`（摊平下标 6）、`256×256`（恰在上限内）。
- metacrypt_server：`ruff check` 通过；`pytest tests/backend/unit/mclprover` → 2376 通过 / 1 跳过；前端 `npm run type-check` 退出 0。
- 策略 SQL：用同一条 SQL 在 SQLite 等价表上验证，候选只选出 global、同 tenant、同 project 三条 activated 行；草稿（无 head）、retired、revoked、跨租户、已撤回五类均被排除。
- 真库（MySQL／PostgreSQL）套件因本机无库而 skip；未另建干净 worktree 实跑构建，C1 的结论依据静态导入与跟踪清单。

## 未覆盖

metacrypt 前端浏览器回归与产物体积；spec-review UI 全链路；MySQL／PostgreSQL 真库迁移与写入口；`/setup/*` 与登录的 HTTP 实测；Docker 镜像重建；AI-HELPER 文档中「结果 12 条」「候选 5 句」「45 s 超时」三个常量未定位；C 子集行为读数未实跑；`paper/` 交付物未重审。

## 复核状态

本轮由主线程加 4 名独立只读审查员（CipherCat 源码、metacrypt 后端、metacrypt 前端、两仓文档）完成，关键结论逐条复跑命令，并驳回 2 条（并发序号、冻结 README 计数）。未完成 gated-review 的七面 A／B 成对复核；仍建议独立复核的点：真库上的策略 head 行为、41–43 号迁移、`/setup` 端到端鉴权与限速、metacrypt 前端删除→替代的功能等价性。

## 状态更新（2026-11-22 17:40）

本节只追加，不回改上文；上文描述的是当日上午审查时的状态，下列条目此后已变化。逐条证据见 `.codestable/work/2026-11-22-session-handoff.md`（§2.2、§3.1、§3.3、§5）。

**已闭合**

| 原条目 | 现状 |
|---|---|
| Info 四项（`json-migrate` 空 catch、非 Python 短路空诊断、`workspace.ts` 的 try 范围、`RESULTS.md` 13 条坏链） | 全部修完并有用例/复扫证据（handoff §2.2），勿重做 |
| Warning「未修」第 1 条：`sys_login.py` 种子口令 oracle | 口令校验提到种子判定之前，错误口令不再拿到「请先访问 /setup」；新增回归用例，相关 4 个测试文件 17 条通过 |
| Info：`sys_setup.py` 非 ASCII 令牌 `TypeError` | `compare_digest` 两侧先 UTF-8 编码，按「令牌无效」拒绝；新增用例 |
| Info：`DEPLOYMENT.md` 章节编号重复 | 手动部署起各节后移一位（2→3…6→7），同步 3 条锚点 |
| Warning「未修」第 2 条的前半：mclprover 模块普遍带 `from __future__ import annotations` | 78 个文件全部删除该 import（存量清零），`RULES.md` 禁令改为脚本 + 空基线；全量后端单测 3273 通过、`ruff` 通过 |
| Info：`/setup/status` 未认证与 `/setup/initialize` 无限速 | 初始化加按来源 IP 的尝试计数（5 次 / 600 秒，先记账再判定，Redis 故障 fail-open 并留痕），`status()` 限定为三个布尔；新增 6 条用例（含 HTTP 级第 6 次报「尝试次数过多」）；限速窗口、失败计数与反代共用桶写进 `docs/API.md` 与 `docs/DEPLOYMENT.md` |
| Info：`ResourcesView.vue` 的 N+1 与 401/403 分支失效 | 改列表合同：`project_mapper.py` 的 SELECT 补 `algorithm_type` 独立列、`list_projects` 出 `algorithmType`；前端 `list()` 映射进 `metadata.algorithmType`、`unwrap` 抛出的错误带业务码；`ResourcesView` 删掉逐项 `projectStore.get`（实测 0 处）；新增字段写进 `docs/API.md` §2.3 |

**撤回／降级**

- 「41–43 号迁移缺前置检查 SQL」**不成立**，应从待办删除：41 号用 `information_schema` 判存在性，42 号 `CREATE TABLE IF NOT EXISTS` + `DROP TRIGGER IF EXISTS`，43 号同型。
- 「ruff 可表达该禁令」的替代方案**不成立**：`--select FA`／`UP010` 在 `target-version = "py311"` 下对 78 个违规文件全部不报，故用脚本 + 基线而非 ruff 规则。

**仍未闭合**

C1（`spec-review` 未提交，owner 定暂不提交）；`run_writer.py`／`producer_profile_writer.py` 超 500 行（owner 2026-11-22 定「暂缓」，已按技术债登记 42 个存量文件）。`.tmp-vite/` 与 `.codestable/work/` 已进 `.gitignore`（2026-11-22 17:45）。

文档单源同步已按 owner 2026-11-22 指示整树执行：`scripts/sync-docs-to-metacrypt.sh` 退出 0，并补齐脚本两处漏项（`docs/blocks/` 增加 `int16`／`int32`／`int64`；证据降级正则加上 `experiments/`）。同步后在本仓内按同一套链接规则扫描 metacrypt：`files=630 broken=34`，34 条全部落在未由该脚本同步的本仓自有文档——`docs/reviews/mclprover-design/` 31 条（MCLProver 复查线，另一会话在写）、`docs/standards/SPEC-CARD-MATRIX.md` 3 条指向 `../guides/SPEC-CARDS.md`（该指南只在元仓，未纳入同步清单）。这两处是否修取决于 metacrypt 要不要收纳对应文档，留给 owner 决定。
