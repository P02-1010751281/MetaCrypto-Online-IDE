/**
 * 多文件项目的文件清单纯函数。
 *
 * 状态放在 useProjectFiles 里，这里只做「给定输入算出新值」，
 * 便于单测覆盖迁移、重名、删入口等边界，视图层不重复这些判断。
 */
import type { ProjectFileRecord, ProjectRecord } from '@/services/projects/ProjectStore';

const DEFAULT_FILE_NAME = 'main.block.json';

/** 文件系统保留字符：目录层级要保留，这些字符不能进展示名。 */
const RESERVED_SEGMENT_RE = /[<>:"|?*\\]+/g;

/**
 * 去掉控制字符：正则里写 `\u0000-\u001f` 会触发 `no-control-regex`，改用码点判断。
 * 控制字符进文件名只会让文件栏看起来「少了一截」，没有可读性收益。
 */
function stripControlChars(value: string): string {
  return [...value]
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 0x20 && code !== 0x7f;
    })
    .join('');
}

/**
 * 把展示名里的路径段按项目根归一：`.` 丢掉、`..` 回退一级、越过根就夹在根上（C3.53）。
 *
 * 目录导入给的是 `webkitRelativePath`，本来就不会有 `..`；但项目记录也可能来自导入的 JSON、
 * 旧导出或手工编辑。修前只把 `..` 这一段丢掉，`src/../a.c` 于是显示成 `src/a.c`——把一份
 * 文件显示成另一份文件的路径，唯一名检查还会把它和真正的 `src/a.c` 判成重名（后者被改成
 * `-2`），两处都不对。归一是纯展示层的判断：文件名只用于展示与代码注释，不会去读磁盘；
 * 越过项目根的 `..` 夹在根上，免得文件栏里看起来要爬出项目。
 */
function normalizeSegments(raw: string): string[] {
  const result: string[] = [];
  for (const segment of String(raw || '').split(/[\\/]+/)) {
    const cleaned = stripControlChars(segment.trim()).replace(RESERVED_SEGMENT_RE, '-');
    if (!cleaned || cleaned === '.') continue;
    // 栈空时 `pop` 是空操作：`../x` 与 `a/../../x` 都夹在项目根上。
    if (cleaned === '..') {
      result.pop();
      continue;
    }
    result.push(cleaned);
  }
  return result;
}

/**
 * 规范化文件名：保留目录层级（项目内相对路径），剥掉绝对前缀、把 `.` / `..` 按项目根归一，
 * 补上 .block.json 后缀。
 *
 * 目录导入（C3.48）要保留层级：`src/a.c` 与 `test/a.c` 是两份文件，拍平成 `src-a.c` /
 * `test-a.c` 虽然也能区分，但用户在文件栏里就再也看不出目录结构，扫描十来个文件时很难认。
 * 文件名里的路径只用于展示与代码注释，不会真的去读磁盘；即便如此也不留 `..` 与绝对路径，
 * 免得「文件叫什么」和「能访问到哪」之间产生联想。
 */
export function normalizeFileName(raw: string, fallback = DEFAULT_FILE_NAME): string {
  const joined = normalizeSegments(raw).join('/');
  if (!joined) return fallback;
  return /\.(block\.)?(json|xml)$/i.test(joined) ? joined : `${joined}.block.json`;
}

/**
 * 入口修复的种类（C3.55）：读取记录时修掉的每一处不一致都要能说出来。
 *
 * 修前这里只有 `pickEntryFileId` 的静默兜底：记录里的 `entryFileId` 指向不存在的文件、
 * 或者 `isEntry` 标记与它对不上时，入口被悄悄换成另一个文件——文件栏里的「入口」徽标与
 * 生成顺序随之改指，用户看不到任何提示。读记录时归一仍然要做（旧记录与手工改过的 JSON
 * 都可能不一致），但每一处修复都带回调用方，由壳层提示一次。
 */
export type EntryRepairKind =
  /** 记录里的入口 id 不在文件清单里，入口回落到 isEntry 标记或第一个文件。 */
  | 'unknown-entry-id'
  /** 多个文件都带 isEntry 标记，只保留第一个。 */
  | 'multiple-entry-flags'
  /** 入口 id 有效但与 isEntry 标记指向的文件不是同一份，按入口 id 改标记。 */
  | 'entry-flag-mismatch'
  /** 清单里出现重复 fileId，只保留第一份（否则入口与写回都指向两份数据）。 */
  | 'duplicate-file-id'
  /**
   * 清单条目缺少可用 fileId（或整条不是对象），该条目被丢弃。
   *
   * 与「老项目没有 files」区分：那条迁移口径是记录本来就没有清单，不算不一致；这里记录
   * 声称有清单却一条都读不出来，不能静默用 workspace 顶替原清单。
   */
  | 'invalid-file-entries';

export interface EntryRepair {
  kind: EntryRepairKind;
  /**
   * 涉及的 fileId：未知入口是记录里的那个 id，重复是重复出现的 id，其余是标记过的文件；
   * `invalid-file-entries` 放被丢弃条目的可识别标识（有 name 用 name，没有则用 `#序号`）。
   */
  fileIds: string[];
  /** 修完之后实际生效的入口 id。 */
  entryFileId: string;
  /** 修完之后实际生效的入口展示名。 */
  entryName: string;
}

export interface NormalizedProject {
  files: ProjectFileRecord[];
  /** 归一的入口 id：清单非空时一定在 files 里。 */
  entryFileId: string;
  repairs: EntryRepair[];
}

function projectFileRecord(
  file: ProjectFileRecord,
  record: Pick<ProjectRecord, 'format'>,
): ProjectFileRecord {
  return {
    fileId: file.fileId,
    name: normalizeFileName(file.name),
    path: typeof file.path === 'string' && file.path ? file.path : undefined,
    workspace: typeof file.workspace === 'string' ? file.workspace : '',
    format: file.format ?? record.format ?? 'json',
    isEntry: Boolean(file.isEntry),
  };
}

/**
 * 取项目的文件清单与入口，并把清单内部的不一致修成自洽的一份（C3.55）。
 *
 * 修法固定四条：
 *   0. 缺 fileId 的条目丢弃并逐条报出（有 name 用 name，否则 `#序号`）——不静默消失；
 *   1. 重复 fileId 只留第一份——重复 id 会让「谁是入口」「写回哪份」都没有唯一答案；
 *   2. 入口优先级：记录里的 `entryFileId`（存在时）→ 唯一/第一个 `isEntry` 标记 → 第一个文件；
 *   3. 结果里**恰好一份**文件带 `isEntry`，与返回的 `entryFileId` 一致，落库后重开不再漂。
 *
 * 老项目只有 workspace、没有 files：视为「单文件 + 入口」，不算修复（这是迁移口径不是不一致）。
 * 但 `files` **非空却一条合法条目都没有**（缺 fileId、条目不是对象）不是迁移口径：那是记录
 * 声称有清单却读不出来，必须报一条 `invalid-file-entries` 并保留 workspace 兜底，不能静默
 * 换成单文件。清单里部分条目非法时同样逐条报出被丢弃的可识别标识（name 或序号）。
 */
export function normalizeProject(
  record: Pick<ProjectRecord, 'workspace' | 'files' | 'entryFileId' | 'format'>,
): NormalizedProject {
  const stored = Array.isArray(record.files) ? record.files : [];
  const seen = new Set<string>();
  const duplicateIds: string[] = [];
  const droppedEntries: string[] = [];
  const files: ProjectFileRecord[] = [];
  for (const [index, file] of stored.entries()) {
    if (!file || typeof file.fileId !== 'string' || !file.fileId) {
      const name = typeof (file as Partial<ProjectFileRecord> | null)?.name === 'string'
        ? (file as Partial<ProjectFileRecord>).name?.trim()
        : '';
      droppedEntries.push(name || `#${index + 1}`);
      continue;
    }
    if (seen.has(file.fileId)) {
      if (!duplicateIds.includes(file.fileId)) duplicateIds.push(file.fileId);
      continue;
    }
    seen.add(file.fileId);
    files.push(projectFileRecord(file, record));
  }
  if (files.length === 0) {
    return {
      files: [
        {
          fileId: 'file-main',
          name: DEFAULT_FILE_NAME,
          workspace: typeof record.workspace === 'string' ? record.workspace : '',
          format: record.format ?? 'json',
          isEntry: true,
        },
      ],
      entryFileId: 'file-main',
      repairs: droppedEntries.length > 0
        ? [{
          kind: 'invalid-file-entries',
          fileIds: droppedEntries,
          entryFileId: 'file-main',
          entryName: DEFAULT_FILE_NAME,
        }]
        : [],
    };
  }

  const stated = typeof record.entryFileId === 'string' && record.entryFileId ? record.entryFileId : '';
  const marked = files.filter((file) => file.isEntry);
  const statedValid = Boolean(stated) && seen.has(stated);
  const entry = statedValid ? stated : (marked[0]?.fileId ?? files[0].fileId);
  const entryName = files.find((file) => file.fileId === entry)?.name ?? DEFAULT_FILE_NAME;

  const repairs: EntryRepair[] = [];
  const repair = (kind: EntryRepairKind, fileIds: string[]): void => {
    repairs.push({ kind, fileIds, entryFileId: entry, entryName });
  };
  if (droppedEntries.length > 0) repair('invalid-file-entries', droppedEntries);
  if (duplicateIds.length > 0) repair('duplicate-file-id', duplicateIds);
  if (stated && !statedValid) repair('unknown-entry-id', [stated]);
  if (marked.length > 1) repair('multiple-entry-flags', marked.map((file) => file.fileId));
  // 单个标记且与有效入口 id 指向不同文件：以入口 id 为准，把标记改过去。
  if (statedValid && marked.length === 1 && marked[0].fileId !== stated) {
    repair('entry-flag-mismatch', [marked[0].fileId]);
  }

  return {
    files: files.map((file) => ({ ...file, isEntry: file.fileId === entry })),
    entryFileId: entry,
    repairs,
  };
}

/**
 * 取项目的文件清单：老项目只有 workspace，视为「单文件 + 入口」。
 * 迁移只发生在读取时，不写回旧记录，避免打开列表页就触发写库。
 *
 * 只需要清单、不关心修复明细的读取方用这个；需要把入口修复提示给用户的走 `normalizeProject`。
 */
export function normalizeProjectFiles(
  record: Pick<ProjectRecord, 'workspace' | 'files' | 'entryFileId' | 'format'>,
): ProjectFileRecord[] {
  return normalizeProject(record).files;
}

/** 入口文件 id：显式指定 → isEntry 标记 → 第一个文件。 */
export function pickEntryFileId(files: ProjectFileRecord[], preferred?: string): string {
  if (preferred && files.some((file) => file.fileId === preferred)) return preferred;
  const marked = files.find((file) => file.isEntry);
  return (marked ?? files[0])?.fileId ?? '';
}

/** 生成不重名的文件名（helper.block.json → helper-2.block.json）。 */
export function uniqueFileName(files: ProjectFileRecord[], base: string): string {
  const target = normalizeFileName(base);
  const taken = new Set(files.map((file) => file.name.toLowerCase()));
  if (!taken.has(target.toLowerCase())) return target;
  const match = /^(.*?)(\.block\.(?:json|xml))$/i.exec(target);
  const stem = match ? match[1] : target;
  const ext = match ? match[2] : '';
  for (let index = 2; index < 1000; index += 1) {
    const candidate = `${stem}-${index}${ext}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return `${stem}-${Date.now()}${ext}`;
}

let fileSeq = 0;

/** 新建一个空文件（不改变入口标记）。 */
export function createProjectFile(files: ProjectFileRecord[], base = 'untitled'): ProjectFileRecord {
  fileSeq += 1;
  return {
    fileId: `file-${Date.now().toString(36)}-${fileSeq}`,
    name: uniqueFileName(files, base),
    workspace: '',
    format: 'json',
    isEntry: false,
  };
}

/** 重命名：只改展示名，重名时自动加序号。返回新数组。 */
export function renameProjectFile(
  files: ProjectFileRecord[],
  fileId: string,
  nextName: string,
): ProjectFileRecord[] {
  const others = files.filter((file) => file.fileId !== fileId);
  const name = uniqueFileName(others, normalizeFileName(nextName));
  return files.map((file) => (file.fileId === fileId ? { ...file, name } : file));
}

/**
 * 删除文件后的新状态。入口文件被删时，入口顺延到第一个剩余文件。
 * 返回 null 表示这是最后一个文件，不允许删除。
 */
export function removeProjectFile(
  files: ProjectFileRecord[],
  fileId: string,
): { files: ProjectFileRecord[]; entryFileId: string } | null {
  if (files.length <= 1) return null;
  const next = files.filter((file) => file.fileId !== fileId);
  return { files: next, entryFileId: pickEntryFileId(next) };
}

/** 标记入口文件（同时清掉其它文件的 isEntry）。 */
export function markEntryFile(files: ProjectFileRecord[], fileId: string): ProjectFileRecord[] {
  return files.map((file) => ({ ...file, isEntry: file.fileId === fileId }));
}

/** 把某个文件的 workspace 负载替换为新内容。 */
export function updateFileWorkspace(
  files: ProjectFileRecord[],
  fileId: string,
  workspace: string,
  format?: 'json' | 'xml',
): ProjectFileRecord[] {
  return files.map((file) =>
    file.fileId === fileId
      ? { ...file, workspace, ...(format ? { format } : {}) }
      : file,
  );
}
