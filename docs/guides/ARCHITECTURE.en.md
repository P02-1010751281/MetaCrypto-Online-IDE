# MetaCrypto Online IDE System Architecture

This file records structural facts only. Rules and prohibitions live in `RULES.md`.

## Overall architecture

```mermaid
flowchart TB
    TAURI["Tauri desktop shell"]
    subgraph VUE["Vue 3 frontend"]
        VA["Views / App.vue"]
        SB["EditorSidebar<br/>(projects / files / functions / docs / blocks)"]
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
        subgraph BLK["Blockly core"]
            BKS["blocks/ · 38 subdirectories with definitions"]
            GNS["generators/ · javascript and python"]
        end
        VA & SB --> COMP
        VA & SB --> CMPO
        VA --> UTL
        COMP & CMPO & UTL --> BLK
    end
    TAURI --> VUE
    VUE --> IDB["IndexedDB<br/>projects: workspace + metadata"]
```

## Directories and responsibilities

```
src/
├── main.ts, App.vue, app.css, vite-env.d.ts   application shell
├── assets/        static assets
├── blocks/        Blockly block definitions, 39 subdirectories
├── components/    Vue components (incl. ai-helper/, editor/, docs/)
├── composables/   logic reuse (locale/, generator.ts, useEditorProject.ts, useProjectDB.ts)
├── constants/     type constants and config
├── generated/     build-time artifacts (doc-titles.json)
├── generators/    javascript/ and python/, mirroring blocks/
├── router/  runtime/  services/  styles/  utils/  views/
```

The 39 subdirectories under `blocks/`: `argon2` `array` `ascon` `bitwise` `ccm` `cmac` `ctrl` `data` `drbg` `ecc` `ecdh` `ecdsa` `eddsa` `falcon` `gcm` `gmdrbg` `grid` `hash` `hkdf` `int16` `int32` `int64` `logic` `mldsa` `numtheory` `pbkdf2` `post-quantum` `procedure` `rsa` `sbox` `sha1` `sha512` `sm2enc` `sm2sig` `sm9` `symmetric` `x25519` `xts` `zuc`. `grid/` has no `index.ts` and is registered technical debt.

## Layers and dependency direction

Dependencies flow one way: `generators` → `blocks` → `constants`. `runtime` and `services` sit outside this chain and are called by `components` and `composables`.

- `generators` references `blocks`: `src/generators/javascript/procedure/blocks.ts:7`
- `blocks` references `constants`: `src/blocks/data/number.ts:8`
- No reverse reference: `grep -rn "from '@cc/generators" src/blocks` returns nothing

Package boundaries are expressed with the `@cc/*` alias, mapped in `vite.config.ts:11` and in `tsconfig.json` `paths`. Files inside `blocks/`, `generators/`, `constants/` and `runtime/` use only `@cc/*` and relative imports. Renaming or moving directories requires changing the alias map only, not files inside the packages.

## Toolchain

Node.js `>=24.0.0`, Vue `^3.5.0`, Blockly `13.2.0`, Vite `^8.0.14`, TypeScript `^6.0.0`, Vitest `^5.0.0`, vue-router `^5.1.0`, Pyodide `^0.25.1`; Tauri in `src-tauri/Cargo.toml`. Lock files are `package-lock.json` and `src-tauri/Cargo.lock`. No Pinia; state lives in `ref`/`reactive` inside `composables/`.

## Module boundaries and public API

| Entry | Implementation | Call site |
|---|---|---|
| `generateCode(workspace, language)` | `composables/generator.ts` | `App.vue` |
| `initWorkspace` / `exportWorkspace` / `loadWorkspace` | `utils/workspace/index.ts` | `components/BlocklyEditor.vue` |
| `saveProject` / `getAllProjects` / `deleteProject` | `composables/useProjectDB.ts:66` | `composables/useEditorProject.ts` |
| `runCode(source, language)` | `runtime/run-code.ts` | `components/CodePreviewer.vue` |

The message contract between workers and the main thread is in `runtime/contracts/run-chain.ts`.

## Run and deploy entry points

| Form | Command | Result |
|---|---|---|
| Web dev | `npm run dev` | `http://localhost:3001` (`vite.config.ts:21`, `strictPort`) |
| Web build | `npm run build` | `dist/` |
| Desktop dev | `npm run tauri:dev` | Tauri window loading `devUrl` |
| Desktop build | `npm run tauri:build` | `src-tauri/target/release/` |

`src-tauri/tauri.conf.json`: `identifier` is `com.metacrypto.editor`, `frontendDist` is `../dist`. No `.env`; configurable values are written through the UI into browser storage.

## Test layout

`tests/unit/` holds 226 `.test.ts` files, `tests/fixtures/` fixed inputs, `tests/unit/helpers/` helpers. `include` is `tests/**/*.test.ts`, `environment` is `node`. One layer only: `npx vitest run tests/unit/<file>`. Demo and template regression run under `npm run verify:all` and are not part of the unit layer.

## Configuration sources

`vite.config.ts` (build, aliases, dev server), `vite.verify.config.ts` (multi-entry verification build), `vitest.config.ts`, `tsconfig.json` (types and path mapping), `eslint.config.js`, `.dependency-cruiser.cjs` (circular dependencies), `src-tauri/tauri.conf.json` (desktop shell).

## Data storage and external services

IndexedDB, database `blockly-crypto-editor`, version 1 (`src/composables/useProjectDB.ts:4-5`), object store `projects`. A record holds `id`, `name`, `workspace` (serialized XML/JSON), `format`, `language`, `createdAt`, `updatedAt`; upgrades are handled in `onupgradeneeded`, and the app never deletes records automatically.

Model calls go through `services/ai-helper/model/`; the endpoint is user-configured (`baseUrl` in `config.ts`) with no built-in credentials. The timeout is `DEFAULT_TIMEOUT_MS` at 20 000 ms, aborted via `AbortController` (`provider.ts:299`); failures degrade to an error notice and do not block the editor. Document and block search run on local indexes and issue no network requests.

## End-to-end data flow

The call chain below is authoritative; no module keeps a second copy of this state:

```text
drag a block → change event (components/BlocklyEditor.vue:67) → emit('change') → onWorkspaceChanged in App.vue
  → saveStatus = 'unsaved' → 1500 ms debounce when autosave is on (useEditorProject.ts:216-220)
  → doSave() (useEditorProject.ts:152) → saveProject() (useProjectDB.ts:66) → IndexedDB writes projects
```

Branches and failure paths: manual save skips the debounce; a failed save records `'error'`; a failed open records `'load-error'` (`useEditorProject.ts:18`); with autosave off the status stays `'unsaved'` and nothing is written.

## State transitions

`EditorStatus` has four values (`src/composables/useEditorProject.ts:18`):

`saved` (save succeeded, load finished) → `unsaved`; `unsaved` (workspace changed) → `saved` or `error`; `error` (save failed) → `unsaved` or `saved`; `load-error` (open failed, e.g. a deep link to a missing project) → `saved`. Combinations not listed produce no transition; the state keeps its value.

## Generated artifacts

Overwritten by the next generation: `src/generated/doc-titles.json` (`npm run docs:titles`), `docs/blocks/BLOCK-IO-CONTRACT.json` (`npm run block-io:write`), `src/services/ai-helper/*-index.json` (`npm run docs:index` and friends). Already gitignored: `dist/`, `dist-verify/`, `public/pyodide/`, `spec-runs/candidates/`.

## Extension points

| To add | Where |
|---|---|
| A block | `src/blocks/<family>/` + `ALL_BLOCK_TYPES` in `src/blocks/index.ts` + both generators + the contract |
| A generator language | `src/generators/<lang>/` plus an alias in `vite.config.ts` |
| A sidebar panel | `src/components/editor/` plus `activePanel` in `EditorSidebar.vue` |
| A document category | `CATEGORY_LABELS` in `DocsView.vue` plus a directory under `docs/` |
| UI copy | add the Chinese and English keys together in `src/composables/locale/` |

## Cross-platform differences and routing

Web and desktop share IndexedDB. File import and export use the File API on Web and `dialog.save` with `fs.writeTextFile` on desktop; the switch lives in `utils/workspace/serialization.ts` and is decided by `window.__TAURI__`.

Three routes: `/` lets `HomeView` pick a destination by "last project → most recently modified → new"; `/editor/:id` is the editor; `/docs` is the document center. The project list is not a route; it is one of the mutually exclusive sidebar panels switched by `activePanel` in `EditorSidebar.vue`.
