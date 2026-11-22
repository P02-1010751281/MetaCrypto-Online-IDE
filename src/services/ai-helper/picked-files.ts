/**
 * 面板选文件后的读取（B 线主文件、附带 `.c`、项目目录、A/B 单入口共用）。
 *
 * 为什么不写在面板里：同一条规则现在有两个入口（「从文件开始」与「从代码生成工作区」），
 * 两处各写一遍就会各错一遍——上限写成 1 MB / 10 个、超限时静默跳过、读失败只吞不报，
 * 这些差别用户看不出来，只会在某个文件上莫名少一块。这里只做**纯读取**：
 *   · 只认 `name` / `relativePath` / `size` / `text()` 四样，与 `File` 解耦，单测不用造 DOM；
 *   · 超限、读失败与超出数量的文件**逐个记名字**返回，说成什么话由面板用 `uiFormat` 决定；
 *   · **身份是项目内相对路径**：目录选择时浏览器给 `webkitRelativePath`（`src/a.c`），
 *     单文件选择没有这一项，退回文件名。`src/a.c` 与 `test/a.c` 因此是两份文件，
 *     不会像早先那样在按文件名建的表里互相覆盖。
 *   · **C 文件角色与目录分工也在这里**（C3.49）：`cFileKind` 判源文件 / 头文件 / 无关，
 *     `pickDirectoryMain` 与 `splitDirectoryFiles` 把一次目录选择拆成主文件与附带文件。
 *     这些判据有三个消费点（项目面板、入口面板、包含上下文表），各写一遍就会各错一遍。
 */

import { extensionOf } from '@/services/ai-helper/intake';

/** 单个文件读取上限：参考实现通常几十 KB，超过 2 MB 多半是选错了文件。 */
export const MAX_PICKED_BYTES = 2 * 1024 * 1024;

/** 一次最多几个附带文件：一个参考实现拆成十来个文件已属少见，再多多半是选错了目录。 */
export const MAX_PICKED_FILES = 8;

/**
 * 项目目录一次最多读几个文件。
 *
 * 与附带文件的上限分开：目录选择是「整个参考实现」，Kyber 的 `ref/` 就有 11 个 `.c`
 * 加一堆头文件；沿用 8 会让用户看到「少了一半文件」而不知道是上限。上限本身仍要有：
 * 选错成家目录时不该把几万个文件读进内存。超出的部分逐个报出来，不静默丢。
 */
export const MAX_PROJECT_FILES = 64;

/** C 源文件扩展名：只有它们产出 block 文件，`.h` 只作上下文（与 C 的翻译单元一致）。 */
const C_SOURCE_EXTENSIONS: ReadonlySet<string> = new Set(['c', 'cc', 'cpp', 'cxx']);

/** C 头文件扩展名：读进来给 `#include` 当上下文，不产出 block 文件。 */
const C_HEADER_EXTENSIONS: ReadonlySet<string> = new Set(['h', 'hpp', 'hh', 'hxx']);

/** 一个文件名在 C 项目里的角色：源文件 / 头文件 / 与 C 无关。 */
export type CFileKind = 'source' | 'header' | 'other';

/**
 * 按扩展名判角色（只认最后一段里的点：`src/a.b/c.c` 是源文件，`a.c.bak` 不是）。
 *
 * 单拎出来是因为判据现在有**三个**消费点：项目面板的文件筛选、目录导入的主文件挑选、
 * 以及 `#include` 上下文表；三处各写一遍的话，某天 `.hh` 只在一处被当成头文件。
 */
export function cFileKind(name: string): CFileKind {
  const extension = extensionOf(name);
  if (C_SOURCE_EXTENSIONS.has(extension)) return 'source';
  if (C_HEADER_EXTENSIONS.has(extension)) return 'header';
  return 'other';
}

/** 路径最后一段（`src/a.c` → `a.c`）。 */
function pathBaseName(name: string): string {
  const index = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'));
  return index < 0 ? name : name.slice(index + 1);
}

/** 项目内相对路径的层数（`a.c` = 1、`src/a.c` = 2）。 */
function pathDepth(name: string): number {
  return name.split(/[\\/]/).filter(Boolean).length;
}

/**
 * 目录导入时哪一份源文件进主输入框。
 *
 * 不按 `main` 函数判：那是项目入口的判据（`reversedProjectToRecord` 用符号表回答），
 * 这一层只决定「先给用户看哪一份」——入口仍然由判据层按 `main` 符号或第一个源文件定。
 * 所以这里的规则是展示口径：名为 `main.*` 的源文件优先，其次路径最浅，最后按字典序，
 * 保证同一个目录每次选中同一份（浏览器的 `FileList` 顺序不承诺稳定）。
 */
export function pickDirectoryMain(names: readonly string[]): string | null {
  const sources = names.filter((name) => cFileKind(name) === 'source');
  if (!sources.length) return null;
  const rank = (name: string): [number, number, string] => [
    pathBaseName(name).replace(/\.[^.]*$/, '').toLowerCase() === 'main' ? 0 : 1,
    pathDepth(name),
    name,
  ];
  return [...sources].sort((left, right) => {
    const [a, b, c] = rank(left);
    const [d, e, f] = rank(right);
    return a - d || b - e || c.localeCompare(f);
  })[0] ?? null;
}

export interface DirectorySplit {
  /** 进主输入框的那一份（没有 `.c` 时是 `null`：只有头文件的目录走不了 B 线）。 */
  readonly main: PickedCompanion | null;
  /** 其余文件（含 `.h` 与别的 `.c`），路由时一并带走。 */
  readonly companions: readonly PickedCompanion[];
}

/**
 * 目录导入的分工：主文件 + 附带文件。
 *
 * 不在这里判「能不能解析」：那份职责在判据层（`.h` 只作上下文、`.c` 各出一个 block 文件）。
 * 这里只把一次目录选择拆成路由载荷的两半，并保留项目内相对路径当身份（C3.48）。
 *
 * `mainName` 是用户在清单里点的那一份（C3.50）。只在它**确实是清单里的源文件**时才采纳：
 * 头文件不产出 block 文件，写错的路径也不该悄悄给一份空主文件——两种情况都退回默认口径，
 * 与「没点过」逐字相同。默认口径本身（`main.*` → 最浅 → 字典序）只回答「先展示谁」，
 * 项目入口仍由 `main` 符号决定。
 */
export function splitDirectoryFiles(
  picked: Pick<PickedFiles, 'names' | 'texts'>,
  mainName?: string,
): DirectorySplit {
  const explicit = mainName !== undefined
    && picked.names.includes(mainName)
    && cFileKind(mainName) === 'source'
    ? mainName
    : null;
  const chosen = explicit ?? pickDirectoryMain(picked.names);
  if (!chosen) return { main: null, companions: [] };
  const textOf = (name: string): string => picked.texts.get(name) ?? '';
  return {
    main: { name: chosen, text: textOf(chosen) },
    companions: picked.names
      .filter((name) => name !== chosen)
      .map((name) => ({ name, text: textOf(name) })),
  };
}

/** 与 `File` 解耦的最小形状：测试传假对象即可，不必造 DOM。 */
export interface PickedFile {
  readonly name: string;
  /** 目录选择时浏览器给的相对路径（单测用它代替 `webkitRelativePath`）。 */
  readonly relativePath?: string;
  /**
   * 浏览器原生字段 `File.webkitRelativePath`：目录选择时是 `src/a.c`，单文件选择为空串。
   *
   * 面板直接把 `File` 交给读取层（`Array.from(input.files)`），所以身份必须**先看它**：
   * 只看 `relativePath` 的话，真浏览器里 `File` 上没有这个字段，目录里的同名文件又会
   * 按文件名塌成一份（实测 `src/arith.c` 与 `test/arith.c` 互相覆盖）。
   */
  readonly webkitRelativePath?: string;
  readonly size: number;
  text(): Promise<string>;
}

/** 路由载荷里的附带文件：`useIntakeRoute`、`EditorSidePanels`、面板三处共用这一个形状。 */
export interface PickedCompanion {
  readonly name: string;
  readonly text: string;
}

export interface PickedFiles {
  /** 成功读到的文件身份（相对路径优先），按用户选择的顺序（面板用它拼「附带 N 个：…」）。 */
  readonly names: readonly string[];
  readonly texts: ReadonlyMap<string, string>;
  /** 超过单文件上限而没读的文件。 */
  readonly tooLarge: readonly string[];
  /** 读正文失败的文件与原因。 */
  readonly failed: readonly { readonly name: string; readonly message: string }[];
  /** 超过数量上限、根本没读的文件（不是静默丢弃：面板要说一句）。 */
  readonly ignored: readonly string[];
}

/**
 * 文件身份：目录选择用相对路径，单文件/多选退回家名。
 *
 * 统一在读取层定：面板与判据层都拿这个值当 Map 的键，谁再自己 `split('/')` 一次，
 * 就会又出现「同一个文件在两处叫不同名字」。
 */
export function pickedFileIdentity(
  file: Pick<PickedFile, 'name'> & Partial<Pick<PickedFile, 'relativePath' | 'webkitRelativePath'>>,
): string {
  // 反斜杠来自桌面端（Windows 目录选择）；前导 `/` 来自绝对路径，都不能进身份。
  const relative = String(file.relativePath || file.webkitRelativePath || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  return relative || file.name;
}

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

export interface CollectPickedOptions {
  /** 最多读几个文件；缺省 `MAX_PICKED_FILES`（项目目录传 `MAX_PROJECT_FILES`）。 */
  readonly maxFiles?: number;
}

/**
 * 逐个读正文；超限的跳过、读失败的记下来，其余照常返回。
 *
 * 不抛异常：一次选择里有几个文件读不出来，不该让整批作废——面板把 `tooLarge` / `failed` /
 * `ignored` 各报一句，用户能看出缺了哪个，也不会以为「一个都没读进来」。
 */
export async function collectPickedFiles(
  files: readonly PickedFile[],
  options: CollectPickedOptions = {},
): Promise<PickedFiles> {
  const maxFiles = Math.max(1, options.maxFiles ?? MAX_PICKED_FILES);
  const names: string[] = [];
  const texts = new Map<string, string>();
  const tooLarge: string[] = [];
  const failed: { name: string; message: string }[] = [];
  const ignored: string[] = [];
  const seen = new Set<string>();
  for (const [index, file] of files.entries()) {
    const identity = pickedFileIdentity(file);
    if (index >= maxFiles) {
      // 超限不再读正文：读一遍再丢，选错目录时要等几万个文件读完。
      if (!ignored.includes(identity)) ignored.push(identity);
      continue;
    }
    // 同一个文件被选两次（目录里又有软链接、或用户先选文件再选目录）：读一次就够。
    if (seen.has(identity)) continue;
    seen.add(identity);
    if (file.size > MAX_PICKED_BYTES) {
      tooLarge.push(identity);
      continue;
    }
    try {
      texts.set(identity, await file.text());
      names.push(identity);
    } catch (cause) {
      failed.push({ name: identity, message: messageOf(cause) });
    }
  }
  return { names, texts, tooLarge, failed, ignored };
}

/**
 * 单入口路由过来的附带文件 → 面板要的两样（名字清单 + 按文件名建的表）。
 *
 * 单拎出来是因为它是「路由」与「面板」之间的唯一接口：漏了这一步，面板会把主文件解析成
 * 一堆「调用在本翻译单元里没有定义」，而用户明明已经选过被包含的文件。空/未给时给空表，
 * 面板据此回到「没有附带文件」的原口径。
 */
export function seedCompanionTexts(companions?: readonly PickedCompanion[]): {
  names: string[];
  texts: Map<string, string>;
} {
  const texts = new Map<string, string>();
  const names: string[] = [];
  for (const companion of companions ?? []) {
    texts.set(companion.name, companion.text);
    names.push(companion.name);
  }
  return { names, texts };
}
