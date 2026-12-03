# MetaCrypto Online IDE development guide


## Environment setup

Environment setup and browser acceptance are documented in the [Setup and acceptance guide](./SETUP.en.md). This page focuses on the developer workflow and code changes.

Minimal startup commands:

```bash
npm install          # 安装依赖
npm run dev          # 启动开发服务器 → http://localhost:3001
npm run build        # 构建生产版本
npm run build:check-bundle # Check the first-screen entry size
npm run tauri:dev    # Tauri 桌面开发模式
npm run tauri:build  # Tauri 打包
npm run test:unit    # Vitest unit tests
```

> **Note**: The project uses executable harnesses for template and demo verification. They cover structure, code generation and selected vectors; they are not CAVP/CMVP validation or formal verification.

---

## How to add a new Blockly block

Using the addition of a post-quantum basic block as an example, the full workflow is as follows:

### Step 1: Define the block

Create a file under `src/blocks/<category>/`, placing it in the directory matching its category:

```text
src/blocks/post-quantum/basic/your-block.ts
```

Follow the existing naming conventions and block definition patterns:

```typescript
import * as Blockly from 'blockly/core';
import { TYPE_BYTES, TYPE_INT_LIST } from '@/constants/block-types';

// 1. 在文件顶部声明块类型常量
export const YOUR_BLOCK_TYPES = ['pq_your_block'] as const;
export type YourBlockType = (typeof YOUR_BLOCK_TYPES)[number];

// 2. 通过 Blockly.Blocks 注册块定义
Blockly.Blocks['pq_your_block'] = {
  init: function () {
    this.appendValueInput('INPUT')
      .setCheck(TYPE_BYTES)  // 使用类型常量，而非 null
      .appendField('YourBlock(');
    this.appendDummyInput().appendField(')');
    this.setInputsInline(true);
    this.setOutput(true, TYPE_INT_LIST);  // 输出类型
    this.setColour(230);             // 后量子类目色号
    this.setTooltip('Your block description');
    this.setHelpUrl('https://...');
  },
};
```

**Naming conventions**:
- Block type name: `<category>_<block_name>` in lowercase snake_case, e.g. `pq_bytes_to_bits`
- File naming: lowercase snake_case matching the block type, e.g. `bytes-to-bits.ts` or `encoding.ts`
- Exported constants: uppercase snake_case, e.g. `ENCODING_BLOCK_TYPES`

> See the existing implementation: `src/blocks/post-quantum/basic/encoding.ts`

### Step 2: Register in the category's index.ts

Export the new file and merge the types in the `index.ts` of the owning category:

```typescript
// src/blocks/post-quantum/basic/index.ts
export * from './your-block';

import { YOUR_BLOCK_TYPES, type YourBlockType } from './your-block';
import { OTHER_BLOCK_TYPES, type OtherBlockType } from './other';

export const PQ_BASIC_BLOCK_TYPES = [
  ...YOUR_BLOCK_TYPES,
  ...OTHER_BLOCK_TYPES,
] as const;

export type PqBasicBlockType = YourBlockType | OtherBlockType;
```

### Step 3: Add to the toolbox configuration

In `src/utils/toolbox-config.ts`, if the block type is newly defined, import it and add it to the `contents` array of the corresponding category:

```typescript
import { YOUR_BLOCK_TYPES } from '@/blocks/post-quantum/basic/your-block';

// 在 postquantumBasic 类目的 contents 中追加
const postquantumBasic = {
  kind: "category",
  name: msg.CRYPTO_CATEGORY_POSTQUANTUM_BASIC || "Post-Quantum Basic",
  colour: "#5C5CA6",
  contents: [
    ...PQ_BASIC_BLOCK_TYPES.map((type) => ({ kind: "block" as const, type })),
  ],
};
```

> Note: If the block type is already included in the `PQ_BASIC_BLOCK_TYPES` union type (exported from the parent index.ts), the existing code usually picks it up automatically, and no manual changes to `toolbox-config.ts` are needed.

### Step 4: Add the JavaScript code generator

Create the corresponding file under `src/generators/javascript/<category>/`:

```typescript
// src/generators/javascript/postquantum/basic/your-block.ts
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

javascriptGenerator.forBlock['pq_your_block'] = function (block: Block): [string, number] {
  const input = javascriptGenerator.valueToCode(block, 'INPUT', Order.ATOMIC) || 'input';

  const funcName = javascriptGenerator.provideFunction_('yourFunction', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(data) {',
    '  // 你的实现逻辑',
    '  return data;',
    '}'
  ]);

  return [`${funcName}(${input})`, Order.ATOMIC];
};
```

Then import it in `src/generators/javascript/<category>/index.ts`:

```typescript
import './basic/your-block';
```

### Step 5: Add the Python code generator

Create the corresponding file under `src/generators/python/<category>/` (the pattern is symmetric to the JS generator):

```typescript
// src/generators/python/postquantum/basic/your-block.ts
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';

pythonGenerator.forBlock['pq_your_block'] = function (block: Block): [string, number] {
  const input = pythonGenerator.valueToCode(block, 'INPUT', Order.ATOMIC) || 'input';

  const funcName = pythonGenerator.provideFunction_('your_function', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(data):',
    '    # 你的实现逻辑',
    '    return data',
  ]);

  return [funcName + '(' + input + ')', Order.ATOMIC];
};
```

Then import it in `src/generators/python/<category>/index.ts`:

```typescript
import './basic/your-block';
```

### Step 6: Add top-level generator imports

Make sure `src/generators/javascript/index.ts` and `src/generators/python/index.ts` import the corresponding category's `index.ts` (this is usually already the case, so no duplicate work is needed):

```typescript
// src/generators/javascript/index.ts
import './postquantum';  // 已导入 postquantum/index.ts → 递归导入所有子模块

// src/generators/python/index.ts
import './postquantum';  // 同上
```

### Step 7: Add internationalization translations

Add the translation keys for the block label and tooltip to both the `MESSAGES_ZH_HANS` and `MESSAGES_EN` objects in `src/composables/locale.ts`.

**Chinese** (`MESSAGES_ZH_HANS`):

```typescript
// 积木块标签
CRYPTO_YOUR_BLOCK: '你的积木',
CRYPTO_YOUR_BLOCK_TOOLTIP: '你的积木功能描述',
```

**English** (`MESSAGES_EN`):

```typescript
CRYPTO_YOUR_BLOCK: 'Your Block',
CRYPTO_YOUR_BLOCK_TOOLTIP: 'Description of your block',
```

**Referencing the translation in the block definition**:

```typescript
Blockly.Blocks['pq_your_block'] = {
  init: function () {
    // ...
    this.setTooltip(Blockly.Msg['CRYPTO_YOUR_BLOCK_TOOLTIP']);
  },
};
```

---

## Block category quick reference

| Category | blocks directory | generators JS directory | generators Python directory |
|------|------------|-------------------|----------------------|
| Control flow | `src/blocks/ctrl/` | `src/generators/javascript/ctrl/` | `src/generators/python/ctrl/` |
| Data & conversion | `src/blocks/data/` | `src/generators/javascript/data/` | `src/generators/python/data/` |
| Arrays | `src/blocks/array/` | `src/generators/javascript/array/` | `src/generators/python/array/` |
| Logic | `src/blocks/logic/` | `src/generators/javascript/logic/` | `src/generators/python/logic/` |
| Bitwise | `src/blocks/bitwise/` | `src/generators/javascript/bit/` | `src/generators/python/bit/` |
| S-Box | `src/blocks/sbox/` | `src/generators/javascript/sbox/` | `src/generators/python/sbox/` |
| Hash | `src/blocks/hash/` | `src/generators/javascript/hash/` | `src/generators/python/hash/` |
| Number theory | `src/blocks/numtheory/` | `src/generators/javascript/numtheory/` | `src/generators/python/numtheory/` |
| Elliptic curve | `src/blocks/ecc/` | `src/generators/javascript/ecc/` | `src/generators/python/ecc/` |
| Post-quantum | `src/blocks/post-quantum/` | `src/generators/javascript/postquantum/` | `src/generators/python/postquantum/` |
| Procedure | `src/blocks/procedure/` | `src/generators/javascript/procedure/` | `src/generators/python/procedure/` |

> Note: The blocks and generators directories are named slightly differently (`bitwise` vs `bit`, `post-quantum` vs `postquantum`); just follow the existing pattern.

---

## Build and type-check commands

```bash
npm run dev          # 开发服务器 (Vite)
npm run build        # 生产构建 (vue-tsc + Vite)
npm run build:check-bundle # First-screen entry regression check (64 KiB)
npm run preview      # 预览生产构建
npm run tauri:dev    # Tauri 桌面开发
npm run tauri:build  # Tauri 桌面打包
npm run lint:check   # ESLint 检查（不改文件）
npm run type-check   # vue-tsc 类型检查
npm run test:unit    # Vitest unit tests
npm run verify:all   # build verification output + 30 templates + 68 demos
npm run docs:check-links # 文档本地链接检查
npm run docs:mermaid:check # Mermaid syntax check for docs (parse only, no rendering)
npm run standards:check   # Standards metadata, PDF hash and errata checks
npm run cycles:check      # TypeScript/Vue circular-dependency check
```

### UI copy and entry size

The `ui()` language packs are **per-language lazy-loaded chunks** (`src/composables/locale/ui-messages-zh.ts` / `ui-messages-en.ts`); the entry chunk only keeps the accessor. After the split the entry is 33587 bytes against a 65536 budget.

- Edit copy in those two files; it no longer competes for entry budget. Key parity, `{placeholder}` parity and "no CJK left in the English pack" are enforced by `tests/unit/locale-ui-messages.test.ts`.
- `ui()` returns **the key itself** before the pack is loaded, so never call it at module top level (the key would be captured before load). `src/main.ts` awaits `loadUIMessages()` before mounting, and `setLocale()` is async — do not treat a language switch as synchronous.
- Unit tests preload both languages via `tests/setup-ui-locale.ts`; individual cases need not load anything.

---

## Code style conventions

- **TypeScript**: strict mode, Vue 3 Composition API + `<script setup lang="ts">`
- **File naming**: PascalCase for Vue components, camelCase for TS modules
- **Block definition style**: register directly via `Blockly.Blocks['block_name']`, without wrapping in an extra abstraction layer
- **Generator style**: use `generator.forBlock['block_name']` + `generator.provideFunction_()` to inject helper functions
- **Import order**: standard library → third-party libraries → project-internal modules (alias `@/`)

For the complete engineering behavior guidelines, see [RULES.md](../../RULES.md), which covers file conventions, type conventions, naming conventions, and more.

---

## Testing

Run at least the following before submitting changes:

```bash
npm run lint:check
npm run type-check
npm run test:unit
npm run build
npm run build:check-bundle
npm run verify:all
npm run docs:check-links
npm run docs:mermaid:check
npm run standards:check
npm run cycles:check
```

`verify:all` loads all 30 function templates and executes the 68 demos registered in `demos/tests.json`, checking JavaScript and Python generation separately. Python subprocesses default to `python3` on Linux/macOS and `python` on Windows; set `METACRYPTO_PYTHON` when the interpreter has another name (the older `CIPHER_CAT_PYTHON` is still recognised). Browser checks remain useful for UI interaction, but they cannot replace trusted backend assessment.

Vitest currently covers `utils/markdown`, workspace migration, error handling and type compatibility. When stable public APIs are added under `utils/`, `composables/` or the generators, continue adding boundary and error cases. Randomness assessment belongs in the isolated `metacrypt_server` backend.

---

## Common tasks

### Modifying block appearance

Modify the `setColour()` setting in the block definition to change the color, or modify `setInputsInline()` / `setOutput()` to change how connections work.

### Adding a new code-generation language

1. Create a new language directory under `src/generators/`
2. Register a generation function for the new language for each block
3. Add a language enum in `src/constants/code-languages.ts`
4. Update the `generateCode()` function in `src/composables/generator.ts`

### Block type migration

If an old block type is renamed or deprecated, add a mapping entry to `BLOCK_TYPE_MIGRATION_MAP` in `src/utils/migration.ts`. This mapping automatically converts old block names when a workspace is loaded.

### Syncing core changes to metacrypt_server

The Blockly core is a **one-way mirror**: `scripts/sync-to-metacrypt.sh` treats MetaCrypto Online IDE as the authoritative source and fully overwrites `metacrypt_server/frontend/src/features/blockly/core/` (blocks, generators, constants and so on). Any change inside the mirrored tree must therefore land in MetaCrypto Online IDE first; metacrypt-only implementations belong in non-mirrored directories such as `features/blockly/algorithms/`, not in `core/`.

Before any write, the script runs two preflight checks and aborts if either trips:

1. the mirror target exports a name MetaCrypto Online IDE does not have — such an increment is guaranteed to be deleted by the sync (past incident: the group exports in `core/blocks/{hash,pq}/index.ts` were overwritten, making `build:prod` fail with `HASH_ALGORITHM_BLOCK_GROUPS is not exported`);
2. the mirrored tree has uncommitted changes.

If those changes are known to be disposable, re-run with `--overwrite-local`.

---

## Reference links

- [Blockly Developer Documentation](https://developers.google.com/blockly/guides/overview)
- [Vue 3 Documentation](https://vuejs.org/guide/introduction)
- [Tauri Documentation](https://v2.tauri.app/start/)
- [FIPS 202 (SHA-3)](../standards/fips202-SHA3/)
- [FIPS 203 (ML-KEM)](../standards/fips203-ML-KEM/)
- [FIPS 204 (ML-DSA)](../standards/fips204-ML-DSA/)
