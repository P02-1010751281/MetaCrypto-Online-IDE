# MetaCrypto Online IDE 系统架构

本文件只写结构事实。规则与禁令见 `RULES.md`。

## 总体架构

```mermaid
flowchart TB
    TAURI["Tauri 桌面壳层"]
    subgraph VUE["Vue 3 前端应用"]
        VA["Views / App.vue"]
        SB["EditorSidebar<br/>(项目 / 文件 / 函数 / 查文档 / 查块)"]
        subgraph COMP["components/"]
            BEV["BlocklyEditor.vue"]
            CPV["CodePreviewer.vue"]
        end
        subgraph CMPO["composables/"]
            LC["locale/"]
            GT["generator.ts"]
            UEP["useEditorProject.ts"]
            UPD["useProjectDB.ts"]
        end
        subgraph UTL["utils/"]
            WC["workspace/"]
            TC["toolbox-config.ts"]
            MG["migration/"]
        end
        subgraph BLK["Blockly 核心"]
            BKS["blocks/ · 38 个有定义的子目录"]
            GNS["generators/ · javascript 与 python"]
        end
        VA & SB --> COMP
        VA & SB --> CMPO
        VA --> UTL
        COMP & CMPO & UTL --> BLK
    end
    TAURI --> VUE
    VUE --> IDB["IndexedDB<br/>projects: workspace + 元数据"]
```

## 目录与职责

```
src/
├── main.ts, App.vue, app.css, vite-env.d.ts   应用壳
├── assets/        静态资源
├── blocks/        Blockly 块定义，39 个子目录
├── components/    Vue 组件（含 ai-helper/、editor/、docs/）
├── composables/   逻辑复用（locale/、generator.ts、useEditorProject.ts、useProjectDB.ts）
├── constants/     类型常量与配置
├── generated/     构建期生成物（doc-titles.json）
├── generators/    javascript/ 与 python/，镜像 blocks/
├── router/  runtime/  services/  styles/  utils/  views/
```

`blocks/` 子目录：`argon2` `array` `ascon` `bitwise` `ccm` `cmac` `ctrl` `data` `drbg` `ecc` `ecdh` `ecdsa` `eddsa` `falcon` `gcm` `gmdrbg` `grid` `hash` `hkdf` `int16` `int32` `int64` `logic` `mldsa` `numtheory` `pbkdf2` `post-quantum` `procedure` `rsa` `sbox` `sha1` `sha512` `sm2enc` `sm2sig` `sm9` `symmetric` `x25519` `xts` `zuc`；`grid/` 无 `index.ts`，是已知技术债。

## 分层与依赖方向

依赖单向流动：`generators` → `blocks` → `constants`。`runtime` 与 `services` 不在这条链上，由 `components` 与 `composables` 调用。

- `generators` 引用 `blocks`：`src/generators/javascript/procedure/blocks.ts:7`
- `blocks` 引用 `constants`：`src/blocks/data/number.ts:8`
- 反向引用为零：`grep -rn "from '@cc/generators" src/blocks` 无输出

包边界用 `@cc/*` 别名表达，映射在 `vite.config.ts:11` 与 `tsconfig.json` 的 `paths`。`blocks/`、`generators/`、`constants/`、`runtime/` 内部只用 `@cc/*` 与相对导入。改名或迁移目录时只改别名映射，不改包内文件。

## 工具链

Node.js `>=24.0.0`，Vue `^3.5.0`，Blockly `13.2.0`，Vite `^8.0.14`，TypeScript `^6.0.0`，Vitest `^5.0.0`，vue-router `^5.1.0`，Pyodide `^0.25.1`，Tauri 见 `src-tauri/Cargo.toml`。锁定文件为 `package-lock.json` 与 `src-tauri/Cargo.lock`。无 Pinia，状态由 `composables/` 内的 `ref`/`reactive` 承载。

## 模块边界与公开 API

| 入口 | 实现 | 调用点 |
|---|---|---|
| `generateCode(workspace, language)` | `composables/generator.ts` | `App.vue` |
| `initWorkspace` / `exportWorkspace` / `loadWorkspace` | `utils/workspace/index.ts` | `components/BlocklyEditor.vue` |
| `saveProject` / `getAllProjects` / `deleteProject` | `composables/useProjectDB.ts:66` | `composables/useEditorProject.ts` |
| `runCode(source, language)` | `runtime/run-code.ts` | `components/CodePreviewer.vue` |

worker 与主线程的消息约定在 `runtime/contracts/run-chain.ts`。

## 运行与部署入口

| 形态 | 命令 | 结果 |
|---|---|---|
| Web 开发 | `npm run dev` | `http://localhost:3001`（`vite.config.ts:21`，`strictPort`） |
| Web 构建 | `npm run build` | `dist/` |
| 桌面开发 | `npm run tauri:dev` | Tauri 窗口，加载 `devUrl` |
| 桌面构建 | `npm run tauri:build` | `src-tauri/target/release/` |

`src-tauri/tauri.conf.json`：`identifier` 为 `com.metacrypto.editor`，`frontendDist` 为 `../dist`。无 `.env`，可配置项经界面写入浏览器存储。

## 测试布局

`tests/unit/` 226 个 `.test.ts`，`tests/fixtures/` 固定输入，`tests/unit/helpers/` 辅助。`include` 为 `tests/**/*.test.ts`，`environment` 为 `node`。只跑单层：`npx vitest run tests/unit/<file>`。演示与模板回归在 `npm run verify:all`，不属单元测试层。

## 配置来源

`vite.config.ts`（构建、别名、开发服务器）、`vite.verify.config.ts`（多入口验证构建）、`vitest.config.ts`、`tsconfig.json`（类型与路径映射）、`eslint.config.js`、`.dependency-cruiser.cjs`（循环依赖）、`src-tauri/tauri.conf.json`（桌面壳）。

## 数据存储与外部服务

IndexedDB，库名 `blockly-crypto-editor`，版本 1（`src/composables/useProjectDB.ts:4-5`），对象存储 `projects`。记录含 `id`、`name`、`workspace`（序列化 XML/JSON）、`format`、`language`、`createdAt`、`updatedAt`；升版在 `onupgradeneeded` 内处理，应用不自动删除记录，备份与清理归属用户。

模型调用经 `services/ai-helper/model/`，端点由用户配置（`config.ts` 的 `baseUrl`），无内置凭据。超时 `DEFAULT_TIMEOUT_MS` 为 20 000 ms，用 `AbortController` 中断（`provider.ts:299`），失败降级为错误提示，不阻断编辑器其余功能。文档与块检索在本地索引上运行，不发网络请求。

## 端到端数据流

权威来源是下面的调用链，各模块不另存状态副本：

```text
拖拽积木 → change 事件（components/BlocklyEditor.vue:67）→ emit('change') → App.vue 的 onWorkspaceChanged
  → saveStatus = 'unsaved' → 自动保存开启时 1500 ms 防抖（useEditorProject.ts:216-220）
  → doSave()（useEditorProject.ts:152）→ saveProject()（useProjectDB.ts:66）→ IndexedDB 写 projects
```

分支与失败路径：手动保存跳过防抖；保存失败记 `'error'`；打开项目失败记 `'load-error'`（`useEditorProject.ts:18`）；自动保存关闭时只标 `'unsaved'`，不写库。

## 状态迁移

`EditorStatus` 四个取值（`src/composables/useEditorProject.ts:18`）：

`saved`（保存成功、加载完成）→ `unsaved`；`unsaved`（工作区变更）→ `saved` 或 `error`；`error`（保存失败）→ `unsaved` 或 `saved`；`load-error`（打开失败，如深链指向不存在的项目）→ `saved`。未列组合不迁移，保持原值。

## 生成物目录

手改会被下次生成覆盖：`src/generated/doc-titles.json`（`npm run docs:titles`）、`docs/blocks/BLOCK-IO-CONTRACT.json`（`npm run block-io:write`）、`src/services/ai-helper/*-index.json`（`npm run docs:index` 等）。已 gitignore：`dist/`、`dist-verify/`、`public/pyodide/`、`spec-runs/candidates/`。

## 扩展点

| 要加什么 | 落点 |
|---|---|
| 新积木块 | `src/blocks/<family>/` + `src/blocks/index.ts` 的 `ALL_BLOCK_TYPES` + 双生成器 + 契约 |
| 新语言生成器 | `src/generators/<lang>/`，并在 `vite.config.ts` 加别名 |
| 新侧栏面板 | `src/components/editor/` + `EditorSidebar.vue` 的 `activePanel` |
| 新文档类目 | `DocsView.vue` 的 `CATEGORY_LABELS` 与 `docs/` 目录 |
| 新界面文案 | `src/composables/locale/` 的中英键成对添加 |

## 跨平台差异与路由

Web 与桌面共用 IndexedDB；文件导入导出在 Web 走 File API、桌面走 `dialog.save` 与 `fs.writeTextFile`，切换在 `utils/workspace/serialization.ts`，判定用 `window.__TAURI__`。

路由三条：`/` 由 `HomeView` 按「上次项目 → 最近修改 → 新建」决定去处；`/editor/:id` 是编辑器主界面；`/docs` 是文档中心。项目列表不是独立路由，它是侧栏互斥面板之一，由 `EditorSidebar.vue` 的 `activePanel` 切换。
