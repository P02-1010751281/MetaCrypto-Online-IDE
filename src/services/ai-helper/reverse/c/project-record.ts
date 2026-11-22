/**
 * C 线项目级入口的落库形状：`CProjectResult` → 一条本机 `ProjectRecord`。
 *
 * 为什么单拎成一个纯函数：这条路径要同时满足三件事，任何一件写错都只有打开项目时才看得出来：
 *   - **一个源文件一个 block 文件**（`ProjectRecord.files`），不是把 N 个文件并成一份
 *     unity build——`static` 重名与宏重定义在合并口径下会撞；
 *   - **入口文件**注入 primitives、生成顺序排在最后。C 的入口是定义了 `main` 的那个源文件，
 *     没有 `main` 时退回第一个（库样式的参考实现）；
 *   - **旧读取方兼容**：`record.workspace` 写入口文件负载，只认单文件字段的读取方仍能打开。
 *
 * 不在这里做的事：不写库、不导航、不登记项目符号。写库与导航在壳层（`useCodeToWorkspaceImport`），
 * 符号登记在打开项目的载入路径（`useEditorFileActions.applyProject`）——两处在不同时机，
 * 混进来就又多一条「生成过才正确」的隐性依赖。
 */

import type { ProjectFileRecord, ProjectRecord } from '@/services/projects/ProjectStore';
import { normalizeFileName } from '@/utils/projectFiles';
import type { CProjectResult } from './workspace';

/** 来源标记的 kind：与 A 线试点工程的 `standards-to-project` 并列，按 kind 区分，不按项目名。 */
export const REVERSED_PROJECT_KIND = 'code-to-project';

/**
 * 面板「载入为项目」的载荷。
 *
 * 用 kind 与单文件载荷（`SerializedWorkspace`）区分：两者都从同一个 `apply` 事件出去，
 * 壳层只按 `kind` 分流，不需要面板再开一个事件、App 再多接一条绑定。
 */
export interface ReversedProjectPayload {
  readonly kind: 'reversed-project';
  readonly project: CProjectResult;
}

export function isReversedProjectPayload(value: unknown): value is ReversedProjectPayload {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { kind?: unknown }).kind === 'reversed-project' &&
    typeof (value as { project?: unknown }).project === 'object'
  );
}

/** 项目记录里放来源标记的元数据键（与试点工程同一个键，值里的 kind 不同）。 */
const AI_HELPER_META = 'aiHelper';

export interface ReversedProjectOptions {
  /** 项目名；缺省用入口源文件名。 */
  readonly name?: string;
  /** 生成时间（测试注入固定值）。 */
  readonly now?: Date;
}

/** 路径只留文件名：项目名与来源标记都用它（`src/main.c` → `main.c`）。 */
function baseName(path: string): string {
  const parts = String(path || '').split(/[\\/]/);
  return parts[parts.length - 1] || '';
}

/**
 * 入口源文件名：定义了 `main` 的源文件 → 第一个源文件。
 *
 * 不按文件名猜 `main.c`：参考实现里入口常叫 `kem.c`、`test.c`，按名字猜会错；`main`
 * 这个函数名才是 C 的入口判据。参考实现多数是库，本来没有 `main`（Kyber `ref/` 与
 * 夹具 `arith.c + main.c` 都没有），这时退回**第一个源文件**：入口在这里只决定两件事——
 * 打开项目时先看哪个文件、primitives 注入到哪个文件；跨文件调用不依赖它。
 *
 * 导出给面板用：落库与面板读数必须同一套判据，面板不重算。
 */
export function reversedProjectEntryName(result: CProjectResult): string {
  return result.symbols.find((symbol) => symbol.name === 'main')?.file ?? result.files[0]?.name ?? '';
}

function entryIndexOf(result: CProjectResult): number {
  const name = reversedProjectEntryName(result);
  const index = result.files.findIndex((file) => file.name === name);
  return index >= 0 ? index : 0;
}

/**
 * 把项目级解析结果落成一条本机项目记录（不带 id：主键由 IndexedDB 自增分配）。
 *
 * `fileId` 用下标生成而不是文件名：文件名用户可以改，改了不该让「哪个是入口」跟着漂。
 * `name` 保留项目内目录层级（`src/main.c.block.json`），`path` 记原相对路径（`src/main.c`）：
 * 目录导入时 `src/a.c` 与 `test/a.c` 是两份文件，拍平会让它们撞名。
 */
export function reversedProjectToRecord(
  result: CProjectResult,
  options: ReversedProjectOptions = {},
): ProjectRecord<number> {
  const now = options.now ?? new Date();
  const iso = now.toISOString();
  const entryIndex = entryIndexOf(result);
  const files: ProjectFileRecord[] = result.files.map((file, index) => ({
    fileId: `file-c${index}`,
    name: normalizeFileName(file.name),
    path: file.name,
    workspace: JSON.stringify(file.state),
    format: 'json',
    isEntry: index === entryIndex,
  }));
  const entry = files[entryIndex] ?? files[0];
  return {
    name: options.name?.trim() || baseName(result.files[entryIndex]?.name ?? '') || 'C 项目',
    language: 'python',
    createdAt: iso,
    updatedAt: iso,
    // 旧读取方只认单文件字段：写入口文件负载，与多文件清单指向同一份内容。
    workspace: entry?.workspace ?? '',
    format: 'json',
    files,
    entryFileId: entry?.fileId ?? '',
    metadata: {
      [AI_HELPER_META]: {
        kind: REVERSED_PROJECT_KIND,
        source: 'c',
        // 保留相对路径：来源标记要能回答「这个项目是哪些文件构成的」。
        sources: result.files.map((file) => file.name),
      },
    },
  };
}
