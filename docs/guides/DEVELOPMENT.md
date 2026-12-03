# MetaCrypto Online IDE 开发指南

## 环境搭建

环境准备和浏览器验收步骤见[环境搭建与验收指南](./SETUP.md)。本页只保留开发者工作流和代码修改步骤。

最小启动命令如下：

```bash
npm install          # 安装依赖
npm run dev          # 启动开发服务器 → http://localhost:3001
npm run build        # 构建生产版本
npm run build:check-bundle # 检查首屏入口体积
npm run tauri:dev    # Tauri 桌面开发模式
npm run tauri:build  # Tauri 打包
npm run test:unit    # Vitest 单元测试
```

> **注意**：项目使用可执行 harness 验证模板和 Demo；它覆盖结构、代码生成和选定向量，不等同于 CAVP/CMVP 或形式化验证。

---

## 如何添加一个新的 Blockly 积木块

以添加一个后量子基础积木块为例，完整流程如下：

### 第一步：定义积木块

在 `src/blocks/<category>/` 下创建文件，按照类别放入对应目录：

```text
src/blocks/post-quantum/basic/your-block.ts
```

遵循既有的命名规范和块定义模式：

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

**命名规范**：
- 块类型名：`<category>_<block_name>` 小写下划线，如 `pq_bytes_to_bits`
- 文件命名：与块类型对应的小写下划线，如 `bytes-to-bits.ts` 或 `encoding.ts`
- 导出常量：全大写下划线，如 `ENCODING_BLOCK_TYPES`

> 参考现有实现：`src/blocks/post-quantum/basic/encoding.ts`

### 第二步：注册到类目的 index.ts

在所属类目的 `index.ts` 中导出新文件并合并类型：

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

### 第三步：添加到工具箱配置

在 `src/utils/toolbox-config.ts` 中，如果块类型是新定义的，将其导入并添加到对应类目的 `contents` 数组：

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

> 注意：如果块类型已经包含在 `PQ_BASIC_BLOCK_TYPES` 联合类型中（已在父 index.ts 中导出），现有代码通常会自动包含，不需要单独干涉 `toolbox-config.ts`。

### 第四步：添加 JavaScript 代码生成器

在 `src/generators/javascript/<category>/` 下创建对应文件：

```typescript
// src/generators/javascript/postquantum/basic/your-block.ts
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

javascriptGenerator.forBlock['pq_your_block'] = function (block: Block): [string, number] {
  const input = javascriptGenerator.valueToCode(block, 'INPUT', Order.ATOMIC) || 'input';

  const funcName = javascriptGenerator.provideFunction_('yourFunction', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(data) {',
    '  // 实现逻辑',
    '  return data;',
    '}'
  ]);

  return [`${funcName}(${input})`, Order.ATOMIC];
};
```

然后在 `src/generators/javascript/<category>/index.ts` 中导入：

```typescript
import './basic/your-block';
```

### 第五步：添加 Python 代码生成器

在 `src/generators/python/<category>/` 下创建对应文件（模式与 JS 生成器对称）：

```typescript
// src/generators/python/postquantum/basic/your-block.ts
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';

pythonGenerator.forBlock['pq_your_block'] = function (block: Block): [string, number] {
  const input = pythonGenerator.valueToCode(block, 'INPUT', Order.ATOMIC) || 'input';

  const funcName = pythonGenerator.provideFunction_('your_function', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(data):',
    '    # 实现逻辑',
    '    return data',
  ]);

  return [funcName + '(' + input + ')', Order.ATOMIC];
};
```

然后在 `src/generators/python/<category>/index.ts` 中导入：

```typescript
import './basic/your-block';
```

### 第六步：生成器顶层导入

确保 `src/generators/javascript/index.ts` 和 `src/generators/python/index.ts` 已导入对应类目的 `index.ts`（通常已有，无需重复操作）：

```typescript
// src/generators/javascript/index.ts
import './postquantum';  // 已导入 postquantum/index.ts → 递归导入所有子模块

// src/generators/python/index.ts
import './postquantum';  // 同上
```

### 第七步：添加国际化翻译

在 `src/composables/locale.ts` 的 `MESSAGES_ZH_HANS` 和 `MESSAGES_EN` 对象中同时添加积木块标签和工具提示的翻译键。

**中文**（`MESSAGES_ZH_HANS`）：

```typescript
// 积木块标签
CRYPTO_YOUR_BLOCK: '你的积木',
CRYPTO_YOUR_BLOCK_TOOLTIP: '你的积木功能描述',
```

**英文**（`MESSAGES_EN`）：

```typescript
CRYPTO_YOUR_BLOCK: 'Your Block',
CRYPTO_YOUR_BLOCK_TOOLTIP: 'Description of your block',
```

**在块定义中引用翻译**：

```typescript
Blockly.Blocks['pq_your_block'] = {
  init: function () {
    // ...
    this.setTooltip(Blockly.Msg['CRYPTO_YOUR_BLOCK_TOOLTIP']);
  },
};
```

---

## 积木块类目速查

| 类目 | blocks 目录 | generators JS 目录 | generators Python 目录 |
|------|------------|-------------------|----------------------|
| 控制流 | `src/blocks/ctrl/` | `src/generators/javascript/ctrl/` | `src/generators/python/ctrl/` |
| 数据与转换 | `src/blocks/data/` | `src/generators/javascript/data/` | `src/generators/python/data/` |
| 数组 | `src/blocks/array/` | `src/generators/javascript/array/` | `src/generators/python/array/` |
| 逻辑 | `src/blocks/logic/` | `src/generators/javascript/logic/` | `src/generators/python/logic/` |
| 位运算 | `src/blocks/bitwise/` | `src/generators/javascript/bit/` | `src/generators/python/bit/` |
| S-Box | `src/blocks/sbox/` | `src/generators/javascript/sbox/` | `src/generators/python/sbox/` |
| 哈希 | `src/blocks/hash/` | `src/generators/javascript/hash/` | `src/generators/python/hash/` |
| 数论 | `src/blocks/numtheory/` | `src/generators/javascript/numtheory/` | `src/generators/python/numtheory/` |
| 椭圆曲线 | `src/blocks/ecc/` | `src/generators/javascript/ecc/` | `src/generators/python/ecc/` |
| 后量子 | `src/blocks/post-quantum/` | `src/generators/javascript/postquantum/` | `src/generators/python/postquantum/` |
| 函数封装 | `src/blocks/procedure/` | `src/generators/javascript/procedure/` | `src/generators/python/procedure/` |

> 注意：blocks 目录和 generators 目录的命名略有不同（`bitwise` vs `bit`, `post-quantum` vs `postquantum`），遵循现有模式即可。

---

## 构建与类型检查命令

```bash
npm run dev          # 开发服务器 (Vite)
npm run build        # 生产构建 (vue-tsc + Vite)
npm run build:check-bundle # 首屏入口体积回归检查（64 KiB）
npm run preview      # 预览生产构建
npm run tauri:dev    # Tauri 桌面开发
npm run tauri:build  # Tauri 桌面打包
npm run lint:check   # ESLint 检查（不改文件）
npm run type-check   # vue-tsc 类型检查
npm run test:unit    # Vitest 单元测试
npm run verify:all   # 构建验证产物 + 30 个模板 + 68 个 Demo
npm run docs:check-links # 文档本地链接检查
npm run docs:mermaid:check # 文档 mermaid 语法检查（只解析，不渲染）
npm run standards:check   # 标准元数据、PDF 哈希和 Errata 检查
npm run cycles:check      # TypeScript/Vue 循环依赖检查
```

### 界面文案与入口体积

`ui()` 的语言包是**按语言懒加载的 chunk**（`src/composables/locale/ui-messages-zh.ts` / `ui-messages-en.ts`），入口 chunk 只留访问器。拆分后入口从 65523 字节降到 33587 字节，预算仍是 65536。

- 增改文案直接改这两个文件，不再顶入口预算；中英键集、`{占位符}` 集合与「英文里不许残留中文」由 `tests/unit/locale-ui-messages.test.ts` 守。
- `ui()` 在语言包到位前返回**键名本身**，所以不要在模块顶层调用它（会在加载完成前就把键名捕获进常量）。启动链在 `src/main.ts` 里先 `await loadUIMessages()` 再挂载；切换语言是 `setLocale()` 的 await，不要当成同步调用。
- 单测由 `tests/setup-ui-locale.ts` 预取两种语言，用例里不必自己加载。

---

## 代码风格约定

- **TypeScript**: 严格模式，Vue 3 Composition API + `<script setup lang="ts">`
- **文件命名**: Vue 组件 PascalCase，TS 模块 camelCase
- **块定义风格**: 使用 `Blockly.Blocks['block_name']` 直接注册，不封装额外抽象层
- **生成器风格**: 使用 `generator.forBlock['block_name']` + `generator.provideFunction_()` 注入辅助函数
- **导入顺序**: 标准库 → 第三方库 → 项目内部模块 (alias `@/`)

完整的工程行为准则见 [RULES.md](../../RULES.md)，包括文件规范、类型规范和命名约定。

---

## 测试

提交前至少运行：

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

`verify:all` 会加载全部 30 个函数模板，并执行 `demos/tests.json` 注册的 68 个 Demo；其中会分别检查 JavaScript 和 Python 生成结果。Python 子进程默认在 Linux/macOS 使用 `python3`，Windows 使用 `python`，也可通过 `METACRYPTO_PYTHON` 指定解释器（旧名 `CIPHER_CAT_PYTHON` 仍然识别）。浏览器手动检查仍用于 UI 交互，但不能替代平台后端随机性测评。

当前 Vitest 单元测试覆盖 `utils/markdown`、工作区迁移、错误处理和类型兼容规则；新增稳定的 `utils/`、`composables/` 或生成器公共 API 后，应继续补充边界/异常用例。随机性测评则在 `metacrypt_server` 后端隔离环境中执行。

---

## 常见任务

### 修改积木块外观

修改块定义中的 `setColour()` 设置色号，或修改 `setInputsInline()` / `setOutput()` 改变连接方式。

### 添加新的代码生成语言

1. 在 `src/generators/` 下创建新语言目录
2. 为每个积木块注册对应语言的生成函数
3. 在 `src/constants/code-languages.ts` 添加语言枚举
4. 更新 `src/composables/generator.ts` 中的 `generateCode()` 函数

### 积木块类型迁移

如果重命名或废弃了旧积木块类型，需要在 `src/utils/migration.ts` 的 `BLOCK_TYPE_MIGRATION_MAP` 中添加映射记录。该映射会在工作区加载时自动转换旧块名。

### 把核心改动同步到 metacrypt_server

Blockly 核心是**单向镜像**：`scripts/sync-to-metacrypt.sh` 以 MetaCrypto Online IDE 为权威源，全量覆盖 `metacrypt_server/frontend/src/features/blockly/core/`（blocks、generators、constants 等）。所以镜像区里的任何改动都必须先在 MetaCrypto Online IDE 落地；metacrypt 专属的实现放到 `features/blockly/algorithms/` 这类非镜像目录，不要长在 `core/` 里。

脚本在任何写操作之前做两项预检，任一命中就中止：

1. 镜像目标存在 MetaCrypto Online IDE 没有的导出名——这类增量同步后必然被删（历史事故：`core/blocks/{hash,pq}/index.ts` 的分组导出被覆盖，导致 `build:prod` 报 `HASH_ALGORITHM_BLOCK_GROUPS is not exported`）；
2. 镜像区工作树有未提交改动。

确认这些改动可以丢弃时，加 `--overwrite-local` 强跑。

---

## 参考链接

- [Blockly 开发者文档](https://developers.google.com/blockly/guides/overview)
- [Vue 3 文档](https://vuejs.org/guide/introduction)
- [Tauri 文档](https://v2.tauri.app/start/)
- [FIPS 202 (SHA-3)](../standards/fips202-SHA3/)
- [FIPS 203 (ML-KEM)](../standards/fips203-ML-KEM/)
- [FIPS 204 (ML-DSA)](../standards/fips204-ML-DSA/)
