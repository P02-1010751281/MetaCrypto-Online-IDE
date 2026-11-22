/**
 * 本地 `#include "x.c"` 的文本级合并（C 线 C3.11）。
 *
 * 为什么需要：真实参考实现常把一个算法拆成几个文件——`yi-aes-ecb.c` 只写密钥扩展与 10 轮
 * 编排，轮函数在 `#include "jia-aes-round.c"` 里。不合并，主文件里的 `sub_bytes(...)` 就是
 * 「在本翻译单元里没有定义」，调用点整条丢块；合并后两侧函数集同处一份 AST，调用照常落块。
 *
 * 合并发生在**文本层**（与 C 预处理同构）：把被包含文件的正文替换掉那一行 `#include`，再把
 * 合并后的每一行记回「来自哪个文件的第几行」（`origin`）。解析器因此不用改一行——它照旧只看
 * 一份文本；诊断的行号由入口层按 `origin` 映像回原文件，面板才不会把 `jia` 的第 30 行说成
 * 主文件的第 30 行。
 *
 * 边界：只认 `#include "…"` 的双引号形式（尖括号是系统头，没有正文可并）；正文由调用方按
 * 文件名提供（浏览器里没有文件系统，由面板的「附带文件」给）；成环、重复包含、层数过深各有
 * 一条诊断，不静默——重复包含按 C 预处理也会重复展开，而这里只并一次。
 */

/** 合并后某一行（0 基）的来源：文件名 + 该文件内的 1 基行号。 */
export interface IncludeOrigin {
  file: string;
  line: number;
}

export interface IncludeDiagnostic {
  file: string;
  line: number;
  kind: 'unsupported' | 'semantic-drift';
  code: string;
  message: string;
  snippet: string;
}

export interface SpliceResult {
  /** 合并后的源码：`#include "x.c"` 那一行被替换成被包含文件的正文。 */
  text: string;
  /** 与 `text` 的行一一对应（0 基）。 */
  origin: IncludeOrigin[];
  /** 实际并入的文件名，按并入顺序（不含主文件）。 */
  files: string[];
  /** 合并期诊断：成环 / 重复 / 层数过深。找不到正文的包含不记在这里（留给预处理层报「未展开」）。 */
  diagnostics: IncludeDiagnostic[];
}

/**
 * 一整行的本地包含：`#  include   "x.c"   // 注释` 也算（尖括号不算：系统头没有正文）。
 *
 * 行尾注释是 C 预处理允许的写法——它取完引号里的文件名后忽略余下内容，真实参考实现里
 * `#include "jia-aes-round.c"  // 轮函数` 相当常见。旧口径要求整行只有包含，这类行会停在
 * 「未展开」。注释只认**同一行内能闭合**的形态；跨行块注释（`/*` 到下一行才闭合）仍不认，
 * 判据按行是最省事也最可预测的做法。
 */
const INCLUDE_LINE_RE = /^\s*#\s*include\s*"([^"]+)"\s*(?:(?:\/\/.*)|(?:\/\*.*?\*\/))*\s*$/;

/**
 * 一行是不是本地包含：是则给出文件名原文（含可能的目录前缀），不是则 `null`。
 *
 * 面板「要不要露出附带文件」与合并层调用的是**同一个函数**：一条宽松正则对一条严格正则，
 * 迟早出现「面板要了文件、合并却不认」。
 */
export function parseLocalIncludeLine(line: string): string | null {
  const match = INCLUDE_LINE_RE.exec(line);
  return match ? match[1] : null;
}

/** 源码里是否出现本地包含（面板据此决定要不要露出「附带 .c 文件」一行）。 */
export function hasLocalInclude(source: string): boolean {
  return source.split(/\r?\n/).some((line) => parseLocalIncludeLine(line) !== null);
}

/** 递归层数上限：正常项目的本地包含链远低于此，超过就当配置错误报出来，不无限递归。 */
const MAX_INCLUDE_DEPTH = 8;

/**
 * 只取文件名部分：`src/a.c` 与 `a.c` 都按 `a.c` 找附带文件。
 *
 * 这是**兜底键**：项目的包含表由 `cProjectToWorkspaces` 按「同目录 → 全路径 → 同名」
 * 逐级建好（C3.48），这里取到的 `a.c` 只在同目录没有命中时才会被用到。
 */
export function includeBaseName(spec: string): string {
  const parts = spec.split(/[\\/]/);
  return parts[parts.length - 1] || spec;
}

/**
 * 把主文件里的本地包含按文本替换的方式并进来。
 *
 * @param main 主文件正文
 * @param mainName 主文件名（诊断与 `origin` 用它区分来源；空串表示「未命名的主文件」）
 * @param resolve 按文件名取被包含文件的正文；取不到返回 `undefined`，那一行原样保留
 */
export function spliceLocalIncludes(
  main: string,
  mainName: string,
  resolve: (spec: string) => string | undefined,
): SpliceResult {
  const text: string[] = [];
  const origin: IncludeOrigin[] = [];
  const files: string[] = [];
  const diagnostics: IncludeDiagnostic[] = [];
  const included = new Set<string>();

  function emit(line: string, from: IncludeOrigin): void {
    text.push(line);
    origin.push(from);
  }

  function walk(source: string, file: string, stack: readonly string[], depth: number): void {
    const lines = source.split(/\r?\n/);
    lines.forEach((line, index) => {
      const at = index + 1;
      const from: IncludeOrigin = { file, line: at };
      const spec = parseLocalIncludeLine(line);
      if (spec === null) {
        emit(line, from);
        return;
      }
      const key = includeBaseName(spec);
      if (stack.includes(key)) {
        emit(line, from);
        diagnostics.push({
          file,
          line: at,
          kind: 'unsupported',
          code: 'include-cycle',
          message: `本地包含成环，未展开：${key}`,
          snippet: line.trim().slice(0, 120),
        });
        return;
      }
      const body = resolve(key) ?? resolve(spec);
      if (body === undefined) {
        // 正文没给：原样留着，预处理层照旧记一条「预处理行未展开」，用户看得到缺的是哪个文件。
        emit(line, from);
        return;
      }
      if (included.has(key)) {
        // C 的 `#include` 是纯文本包含，同一份文件包含两次就会展开两次，几乎必然撞上
        // 重复定义（函数、`typedef`、表）——gcc 在这一行直接报 redefinition。这里只并一次、
        // 并把「C 里会报重复定义」写在诊断里：块照常可用，语义差异不静默。
        emit('', from);
        diagnostics.push({
          file,
          line: at,
          kind: 'semantic-drift',
          code: 'include-duplicate',
          message: `重复包含只并入一次：${key}（C 里会重复展开，通常报重复定义）`,
          snippet: line.trim().slice(0, 120),
        });
        return;
      }
      if (depth >= MAX_INCLUDE_DEPTH) {
        emit(line, from);
        diagnostics.push({
          file,
          line: at,
          kind: 'unsupported',
          code: 'include-depth',
          message: `本地包含层数超过 ${MAX_INCLUDE_DEPTH} 层，未展开：${key}`,
          snippet: line.trim().slice(0, 120),
        });
        return;
      }
      included.add(key);
      files.push(key);
      walk(body, key, [...stack, key], depth + 1);
    });
  }

  walk(main, mainName, mainName ? [mainName] : [], 0);
  return { text: text.join('\n'), origin, files, diagnostics };
}
