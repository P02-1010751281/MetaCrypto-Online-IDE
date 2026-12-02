/**
 * 演示工作区目录 —— Demo 面板的数据源。
 *
 * 构建期用 `import.meta.glob` 收集 `demos/**` 下的工作区 JSON，运行时按需加载文本；
 * `demos/tests.json` 与 `demos/evidence.json` 是回归登记表，不是工作区，会被排除。
 *
 * 打开演示只创建「当前项目里的可编辑副本」：不改构建制品、不回写 demos/ 下的文件。
 */

/** 演示工作区文本加载器（`?raw` 直接给原文，避免解析成 JSON 再序列化一次）。 */
const demoLoaders = import.meta.glob('/demos/**/*.json', {
  query: '?raw',
  import: 'default',
}) as Record<string, () => Promise<string>>;

/** 不是工作区的登记表：它们与工作区同目录，但不在 Demo 面板里列出。 */
const NON_WORKSPACE_FILES = new Set(['/demos/tests.json', '/demos/evidence.json']);

/** 演示分组：顶层演示通常是单块/少数块的结构展示，procedures/ 下是封装成函数的全链演示。 */
export type DemoGroup = 'atomic' | 'procedure';

export interface DemoEntry {
  /** 相对 demos/ 的路径，同时作为稳定 id（例如 `procedures/AES-Whole.json`）。 */
  id: string;
  /** 面板显示名：去掉目录与扩展名，保留算法自身的连字符写法。 */
  name: string;
  group: DemoGroup;
  /** 读取工作区原文；只在用户点击时调用。 */
  load: () => Promise<string>;
}

/** 全部演示工作区，按分组排序（顶层在前、procedures 在后），组内按名称排序。 */
export const DEMO_ENTRIES: readonly DemoEntry[] = Object.entries(demoLoaders)
  .filter(([path]) => !NON_WORKSPACE_FILES.has(path))
  .map(([path, load]) => {
    const id = path.replace(/^\/demos\//, '');
    const base = id.split('/').pop() ?? id;
    return {
      id,
      name: base.replace(/\.json$/, ''),
      group: (id.startsWith('procedures/') ? 'procedure' : 'atomic') as DemoGroup,
      load,
    };
  })
  .sort((a, b) => (a.group === b.group ? a.name.localeCompare(b.name) : a.group === 'atomic' ? -1 : 1));
