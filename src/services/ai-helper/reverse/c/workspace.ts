/**
 * C 线 C3：整条入口（C 源码 → 工作区状态），面板调它。
 *
 * 与 C2 的分工：`parseC` 只给 AST 与读数，`cToIr` 只做 AST → IR 的翻译，这一层把两步
 * 接上产品已有的 `irToWorkspace`，并把**两处**诊断汇到面板能用的一份清单里：
 *   - 解析期（`parsed.diagnostics`）：子集外的声明、多级指针 / 不受支持的指针形态、预处理行、
 *     不定长数组……（单级指针形参与 `T *p = 数组名` 别名已承接，形参那一条在下面过滤掉）
 *   - 映射期（`mapping.ir.diagnostics`）：整函数吸收、宏未展开、局部数组未初始化、
 *     全局表超上限——这些是「块没搭出来」或「搭出来了但语义不同」。
 *
 * 解析器对语法错误是逐层恢复的（语句 → 函数体 → 顶层声明，C3.1）：恢复不了的部分
 * 已经以带行号的诊断落在 `parsed.diagnostics` 里。这一层仍接住最外层异常（词法错误、
 * 恢复逻辑的兜底失败），转成一句可读的失败原因——用户粘的是别人的代码，不能让面板
 * 拿到未捕获异常。
 */

import { irToWorkspace } from '../ast/blocks';
import type { SerializeDiagnostic, SerializedWorkspace } from '../serialize';
import { spliceLocalIncludes } from './includes';
import { parseC } from './index';
import { cToIr } from './ir';
import type { ExternalCFunction } from './ir';
import { implicitNarrowingMessage, NARROW_CAST_MASKS, narrowCastMessage, SIGNED_NARROW_CASTS } from './syntax';

/** 映射层已能落块的窄化目标：无符号掩码（C3.7 / C3.24）与有符号符号扩展（C3.25）。 */
const NARROWING_TARGETS: ReadonlyArray<string> = [
  ...NARROW_CAST_MASKS.keys(),
  ...SIGNED_NARROW_CASTS.keys(),
];

/** `(_Bool)` / `(bool)` 的解析期漂移文案（C3.26 起落成 0/1 条件块）。 */
const BOOL_CAST_MESSAGE = narrowCastMessage('bool');

/** 映射层已能落块的显式转换：它们那两句解析期漂移在入口层被精确过滤掉。 */
const SUPPORTED_CAST_MESSAGES: ReadonlySet<string> = new Set(
  NARROWING_TARGETS.map(narrowCastMessage),
);

/**
 * 已能落成掩码块的隐式窄化（C3.8 声明/赋值 + C3.9 复合赋值/返回口 + C3.14 三元右值），
 * 按同一句文案精确过滤。
 *
 * 判据只有「声明类型是窄类型且右值会按宽度截断」这一条——它由解析层算，这里只按文案
 * 认领，不重新推一遍；无符号落掩码、有符号落「取低位 + 符号扩展」（C3.25）。
 */
const SUPPORTED_IMPLICIT_MESSAGES: ReadonlySet<string> = new Set(
  NARROWING_TARGETS.flatMap((type) => [
    implicitNarrowingMessage('decl', type),
    implicitNarrowingMessage('assign', type),
    implicitNarrowingMessage('compound', type),
    implicitNarrowingMessage('return', type),
    implicitNarrowingMessage('ternary', type),
  ]),
);

export interface CWorkspaceOptions {
  /**
   * 本地 `#include "x.c"` 可按文件名找到的附带源码（C3.11）。键是文件名（`a.c` 或 `src/a.c`
   * 都按 `a.c` 找），值是该文件正文。不给时 `#include` 行为与之前逐字相同（预处理层记「未展开」）。
   */
  includes?: ReadonlyMap<string, string>;
  /** 主文件名：诊断里用来区分「主文件」与「被包含文件」。空串表示未命名。 */
  fileName?: string;
}

export interface CWorkspaceResult {
  state: SerializedWorkspace;
  /** 落进工作区的 procedure 数（被整函数吸收的函数也在内，它们只出签名）。 */
  functions: number;
  /** 顶层语句数（C 里是文件级声明落成的块）。 */
  topLevel: number;
  /** 实际并入的本地包含文件名（按并入顺序）；没开包含合并时是空数组。 */
  includes: string[];
  /** 语法错误等「连 AST 都没拿到」的原因；有值时 state 一定没有块。 */
  error?: string;
  /**
   * 解析层诊断（带构造码）。
   *
   * 为什么单列：序列化后的 `state.diagnostics` 只留 `reason` 与文案，构造码（`struct-array`
   * / `multi-dim-array` / `pointer` …）被丢掉；面板按一句文案展示没问题，但「哪个构造挡住
   * 多少文件」这种分母统计必须是机器可读的。这里原样回吐，不改序列化口径。
   */
  diagnosticCodes?: ReadonlyArray<{ line: number; kind: string; code: string; message: string }>;
  /** 源文件里解析到的函数个数（分母用：落成多少 / 解析到多少）。 */
  parsedFunctions?: number;
}

function emptyState(diagnostics: SerializeDiagnostic[] = []): SerializedWorkspace {
  return {
    blocks: { languageVersion: 0, blocks: [] },
    variables: [],
    diagnostics,
  };
}

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

/**
 * 把合并坐标（合并后文本的行号）里的诊断映回原文件。
 *
 * 只有真的并入了附带文件才做这件事：单文件输入的诊断一个字段都不动，既有断言与面板读数
 * 逐字相同。来自被包含文件的诊断把文件名写进 `detail`——面板只显示「第 N 行」，不注明文件
 * 的话用户会去主文件里找那一行。
 */
function remapDiagnostic(
  diagnostic: SerializeDiagnostic,
  origin: ReadonlyArray<{ file: string; line: number }> | undefined,
  mainName: string,
): SerializeDiagnostic {
  if (!origin) return diagnostic;
  const from = diagnostic.line ? origin[diagnostic.line - 1] : undefined;
  if (!from) return diagnostic;
  const detail = diagnostic.detail ?? '';
  const includedFile = from.file !== '' && from.file !== mainName;
  return {
    ...diagnostic,
    line: from.line,
    detail: includedFile ? `文件 ${from.file}：${detail}` : detail,
  };
}

/** 解析 + 本地包含合并的结果。多文件项目要「先全部解析、再逐文件映射」，所以拆成两步。 */
interface PreparedSource {
  readonly mainName: string;
  readonly parsed: ReturnType<typeof parseC>;
  readonly spliced: ReturnType<typeof spliceLocalIncludes> | null;
}

interface PrepareFailure {
  /** 连 AST 都没拿到时的返回：与单文件入口同一形状，调用方直接交给面板。 */
  readonly failure: CWorkspaceResult;
}

function prepareSource(source: string, options: CWorkspaceOptions): PreparedSource | PrepareFailure {
  const mainName = options.fileName?.trim() ?? '';
  // C3.11：本地包含先并成一份文本，再交给解析器；`origin` 供诊断映回原文件。
  const spliced = options.includes && options.includes.size > 0
    ? spliceLocalIncludes(source, mainName, (spec) => options.includes?.get(spec))
    : null;
  try {
    // C3.2：函数式宏先按预处理语义展开（`getSBoxValue(x)` → `(sbox[(x)])`），
    // 否则每条宏调用语句只能整条丢弃。`parseC` 默认不展开，C1 的 parity 判据不受影响。
    // C3.8：隐式窄化也按「取低位」落掩码块，同样只在这个入口打开（`parseC` 默认口径不动）。
    // C3.10/C3.16：多维数组按 C 的行主序摊平成一维列表（`a[r][c]` → `a[r*W + c]`），只用这个入口打开。
    // C3.11：本地 `#include "x.c"` 在进解析器之前就并成一份文本（附带文件由调用方给）。
    // C3.14：三元表达式落 `logic_ternary`（默认口径仍把它当成子集外，见 ParseOptions）。
    // C3.38：单字段数组结构体按它的数组成员摊平（`p->c[i]` → `p[i]`，字段长度可引用宏）。
    // C3.39：数组长度按整数常量表达式求值（`uint8_t buf[ETA*N/4]` 折成一个具体长度）。
    // C3.52：`sizeof` 的操作数按多词类型名 / `typedef` 别名承接（`sizeof(unsigned int)`）。
    const parsed = parseC(spliced?.text ?? source, {
      expandMacros: true,
      maskNarrowing: true,
      flattenMultiDim: true,
      ternaryExpr: true,
      flattenStructs: true,
      constArrayLengths: true,
      sizeofTypeNames: true,
    });
    return { mainName, parsed, spliced };
  } catch (cause) {
    return {
      failure: {
        state: emptyState(),
        functions: 0,
        topLevel: 0,
        includes: spliced?.files ?? [],
        error: messageOf(cause),
      },
    };
  }
}

function isPrepared(value: PreparedSource | PrepareFailure): value is PreparedSource {
  return 'parsed' in value;
}

/**
 * 映射阶段兜底（A3）：`prepareSource` 的 try 只包住解析，`cToIr` / `irToWorkspace` 抛错时
 * 异常会一路穿到面板（或被上层笼统地读成「解析失败」）。这里把整段映射包住，返回与解析
 * 失败同一形状，并在 `error` 里带阶段前缀——用户能分清是「读不懂」还是「读懂了但拼不出」。
 */
function renderSafely(prepared: PreparedSource, externals: readonly ExternalCFunction[]): CWorkspaceResult {
  try {
    return renderWorkspace(prepared, externals);
  } catch (cause) {
    return {
      state: emptyState(),
      functions: 0,
      topLevel: 0,
      includes: prepared.spliced?.files ?? [],
      error: `映射工作区失败：${messageOf(cause)}`,
    };
  }
}

function renderWorkspace(prepared: PreparedSource, externals: readonly ExternalCFunction[]): CWorkspaceResult {
  const { mainName, parsed, spliced } = prepared;
  const mapping = cToIr(parsed, externals);
  const state = irToWorkspace(mapping.ir);

  // 解析期诊断排在映射期之前：先讲「这段没读进来」，再讲「读进来了但块表达不了」。
  // C3.5：单级指针形参（`uint8_t* p`）已按「一维可写列表」承接，解析层那条
  // 「不支持指针参数」在映射后不再成立，入口层按消息精确过滤掉它；多级指针
  // （`**`）与指针局部变量 / 指针返回类型仍是真诊断，保留。
  // C3.7：`(uint8_t)` / `(uint16_t)` 已落成「按位与掩码」块，那两句漂移同理过滤；
  // 有符号窄化与 32 位类型的转换仍按原诊断保留。
  // C3.8：`uint8_t x = <算术表达式>` / `x[i] = <算术表达式>` 的隐式截断已按掩码落块，
  // 那两句漂移同口径过滤；`int8_t` / `char` 等有符号窄化仍留在面板上。
  // C3.9：`t op= x` 与窄返回类型的 `return <算术表达式>` 同理（各自一句文案）。
  // 认领有证据：只有**这一行真的落了掩码块**（`maskedLines`）才过滤。按文案一刀切会把
  // 「语句因别的构造被整条丢弃、掩码根本没到画布」也读成已承接（实测 `kokke-mixcolumns`
  // 的 5 条就是被指针运算丢弃的 `Tm = …`）。
  const masked = mapping.maskedLines;
  // C3.21：`(uint64_t)` / `(int64_t)` 已落成显式转换块（加宽或截断），解析层那句
  // 「截断语义……按 32 位整数」不再成立；只在这一行真的落了转换块时认领。
  const wideCasts = mapping.wideCastLines;
  // C3.26：`(_Bool)` / `(bool)` 落成「与 0 比较」的 0/1 条件块，那句「截断语义」同样不再
  // 成立；判据与上面两条一致——只认「这一行真落了转换块」。
  const boolCasts = mapping.boolCastLines;
  const parseDiagnostics: SerializeDiagnostic[] = parsed.diagnostics
    .filter((diag) => !(diag.code === 'pointer' && diag.message === '不支持指针参数'))
    .filter((diag) => !(
      diag.code === 'narrow-cast' && masked.has(diag.line) && SUPPORTED_CAST_MESSAGES.has(diag.message)
    ))
    .filter((diag) => !(
      diag.code === 'implicit-narrowing' && masked.has(diag.line) && SUPPORTED_IMPLICIT_MESSAGES.has(diag.message)
    ))
    .filter((diag) => !(diag.code === 'narrow-cast' && wideCasts.has(diag.line)))
    .filter((diag) => !(
      diag.code === 'narrow-cast' && boolCasts.has(diag.line) && diag.message === BOOL_CAST_MESSAGE
    ))
    .map((diag) => ({
      text: diag.snippet || diag.message,
      reason: diag.kind,
      line: diag.line,
      detail: diag.message,
    }));
  // 合并期诊断（成环 / 重复 / 层数过深）已经在「哪个文件的第几行」上，不再走映像。
  const spliceDiagnostics: SerializeDiagnostic[] = (spliced?.diagnostics ?? []).map((diag) => ({
    text: diag.snippet || diag.message,
    reason: diag.kind,
    line: diag.line,
    detail: diag.file ? `文件 ${diag.file}：${diag.message}` : diag.message,
  }));
  state.diagnostics = [
    ...spliceDiagnostics,
    ...parseDiagnostics.map((diag) => remapDiagnostic(diag, spliced?.origin, mainName)),
    ...state.diagnostics.map((diag) => remapDiagnostic(diag, spliced?.origin, mainName)),
  ];

  return {
    state,
    functions: mapping.ir.procedures.length,
    topLevel: mapping.ir.topLevel.length,
    includes: spliced?.files ?? [],
    parsedFunctions: parsed.constructCounts?.functions ?? 0,
    diagnosticCodes: parsed.diagnostics.map((diag) => ({
      line: diag.line,
      kind: diag.kind,
      code: diag.code,
      message: diag.message,
    })),
  };
}

export function cSourceToWorkspace(source: string, options: CWorkspaceOptions = {}): CWorkspaceResult {
  // 单文件入口的包含表在这里解一次：面板交上来的是「附带文件」原表（键可能是相对路径），
  // 合并层只做 `map.get(写进 #include 的那个名字)`，不解析目录（C3.49）。
  const includes = options.includes && options.includes.size > 0
    ? includeMapFor(options.fileName?.trim() ?? '', options.includes)
    : options.includes;
  const prepared = prepareSource(source, { ...options, includes });
  if (!isPrepared(prepared)) return prepared.failure;
  return renderSafely(prepared, []);
}

/**
 * 多文件项目里的一个源文件。
 *
 * `name` 是**项目内相对路径**（`src/main.c`），不是裸文件名：目录导入时 `src/a.c` 与
 * `test/a.c` 是两份不同文件，裸文件名会把它们并成一份（后选的覆盖先选的，用户毫无察觉）。
 * 面板、诊断、项目符号、block 文件名都用这一份身份，谁也不再自己 `split('/')`。
 */
export interface CProjectSource {
  readonly name: string;
  readonly text: string;
}

export interface CProjectFileResult extends CWorkspaceResult {
  readonly name: string;
}

/**
 * 项目级函数符号：载入某个文件的画布**之前**必须先登记它们（`setProjectSymbols`）。
 *
 * 为什么必须是「载入前」：procedure 调用块的 NAME 下拉在载入时校验取值，项目里别的文件
 * 定义的函数不在当前画布的符号表里就会被回落到画布上第一个已定义过程（实测 `add_into`
 * 变成 `run`）——那是静默调用另一个函数，比丢语句更糟。
 */
export interface CProjectSymbol {
  readonly name: string;
  /** 定义它的项目内相对路径（与 `CProjectSource.name` 同值）。 */
  readonly file: string;
  readonly params: readonly string[];
  readonly returnType: string;
}

export interface CProjectResult {
  readonly files: CProjectFileResult[];
  /** 项目级问题：跨文件同名定义（C 里是重复定义，项目符号表按名字唯一，只留第一份）。 */
  readonly problems: readonly string[];
  /** 项目级符号表：载入画布前登记，跨文件调用才不会被下落成别的函数。 */
  readonly symbols: readonly CProjectSymbol[];
}

/**
 * 项目内相对路径的目录部分（`src/main.c` → `src`；无目录时是空串）。
 *
 * 只按 `/` 切：浏览器 `webkitRelativePath` 用 `/`，而反斜杠在 C 里是转义符，不能当分隔符。
 */
function projectDir(path: string): string {
  const index = path.lastIndexOf('/');
  return index < 0 ? '' : path.slice(0, index);
}

/** 项目内相对路径的文件名部分（`src/main.c` → `main.c`）。 */
function projectBaseName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

/**
 * 某个源文件能解析到的本地包含表。
 *
 * C 的 `#include "x.h"` 先在同目录里找，再走实现定义的搜索路径；浏览器里没有文件系统，
 * 这里按同一优先级建一张表（`spliceLocalIncludes` 只做 `map.get(名字)`）：
 *   1. **同目录**：`src/main.c` 的 `#include "arith.h"` 命中 `src/arith.h`
 *      （头文件与源文件同一套判据——`.h` 只是不产出 block 文件，不是找不到）；
 *   2. **原样路径**：`#include "src/arith.h"` 直接写全路径也能找到（含自身，成环由合并层报）；
 *   3. **其它目录的同名文件**：`test/arith.h` 兜底——用户只选了一个头文件时仍能展开；
 *   4. **单入口带来的头文件**（没有路径）：最后的兜底，与 C3.11 的口径一致。
 *
 * 第 1 步先写入，因此同目录的文件**永远压过**同名兜底：`src/arith.h` 与 `test/arith.h`
 * 同时存在时，`src/main.c` 拿到的一定是前者（`test/` 里那份只能被 `test/` 下的源文件
 * 按同目录命中，或按全路径命中）。
 */
function resolveIncludeTable(
  files: readonly { name: string; text: string }[],
  mainName: string,
): Map<string, string> {
  const map = new Map<string, string>();
  const dir = projectDir(mainName);
  for (const item of files) {
    if (item.name === mainName || projectDir(item.name) !== dir) continue;
    const base = projectBaseName(item.name);
    if (!map.has(base)) map.set(base, item.text);
  }
  for (const item of files) {
    if (!map.has(item.name)) map.set(item.name, item.text);
  }
  for (const item of files) {
    const base = projectBaseName(item.name);
    if (!map.has(base)) map.set(base, item.text);
  }
  return map;
}

function projectIncludes(
  sourceName: string,
  sources: readonly CProjectSource[],
  headers: ReadonlyMap<string, string>,
): Map<string, string> {
  return resolveIncludeTable([
    ...sources.map((item) => ({ name: item.name, text: item.text })),
    ...[...headers].map(([name, text]) => ({ name, text })),
  ], sourceName);
}

/**
 * 单文件入口的包含表（C3.49）：面板给的是「附带文件」的原表，键可能是项目内相对路径。
 *
 * 与项目口径同一套解析顺序（同目录 → 原路径 → 同名）：目录导入把 `src/arith.h` 交给面板后，
 * 主文件里那句 `#include "arith.h"` 才找得到它。只给裸文件名时结果与原表逐字相同——
 * 老的单入口行为不变。
 */
export function includeMapFor(
  mainName: string,
  headers: ReadonlyMap<string, string>,
): Map<string, string> {
  return resolveIncludeTable([...headers].map(([name, text]) => ({ name, text })), mainName);
}

/**
 * 多文件项目入口（C3.46）：**先全部解析、再逐文件映射**，两遍扫描。
 *
 * 两遍的理由：C 的函数通过头文件在同一项目里互相可见，单个文件独立映射时「调用了别的
 * 文件里的函数」只能记成未定义。第一遍把每个文件的函数签名收齐，第二遍把**其余文件**的
 * 签名作为外部符号喂给映射层，调用点于是落成 procedure 调用块，形参与返回类型照常参与
 * 实参转换与 64 位判定。
 *
 * 边界：`static` 函数按 C 只在本文件可见，但这里不做可见性分析——同名时第一份胜出并在
 * `problems` 里记一条（C 里非 static 的同名定义本来就是重复定义）；`#include "x.c"` 仍按
 * 本地包含合并，所以同一份 `.c` 既被包含又被选进项目时会重复定义，同样记进 `problems`。
 * 文件名是**项目内相对路径**：`src/a.c` 与 `test/a.c` 是两个源文件、两个 block 文件，
 * 本地包含也先按同目录解析（见 `projectIncludes`）。
 */
export function cProjectToWorkspaces(
  sources: readonly CProjectSource[],
  options: CWorkspaceOptions = {},
): CProjectResult {
  // 每个源文件一套包含表：`#include "params.h"` 先在同目录里找，再按文件名回落。
  const headers = options.includes ?? new Map<string, string>();
  const prepared: (PreparedSource | null)[] = [];
  const failures: (CWorkspaceResult | null)[] = [];
  const problems: string[] = [];
  const signatures: { name: string; file: string; params: string[]; returnType: string }[] = [];
  for (const source of sources) {
    const includes = projectIncludes(source.name, sources, headers);
    const current = prepareSource(source.text, { ...options, fileName: source.name, includes });
    if (!isPrepared(current)) {
      prepared.push(null);
      failures.push(current.failure);
      continue;
    }
    prepared.push(current);
    failures.push(null);
    for (const fn of current.parsed.functions) {
      const duplicate = signatures.find((item) => item.name === fn.name);
      if (duplicate) {
        problems.push(
          `函数 ${fn.name} 在 ${duplicate.file} 与 ${source.name} 里都有定义：C 里是重复定义，项目符号表只留第一份`,
        );
        continue;
      }
      signatures.push({ name: fn.name, file: source.name, params: fn.params.map((param) => param.type), returnType: fn.returnType });
    }
  }
  // 第二遍：把其余文件的签名当外部符号喂进映射，调用点才落块。
  const files: CProjectFileResult[] = sources.map((source, index) => {
    const current = prepared[index];
    if (!current) {
      return { ...(failures[index] as CWorkspaceResult), name: source.name };
    }
    const externals = signatures
      .filter((item) => item.file !== source.name)
      .map((item) => ({ name: item.name, params: item.params, returnType: item.returnType }));
    return { ...renderSafely(current, externals), name: source.name };
  });
  return {
    files,
    problems,
    symbols: signatures.map((item) => ({
      name: item.name,
      file: item.file,
      params: item.params,
      returnType: item.returnType,
    })),
  };
}
