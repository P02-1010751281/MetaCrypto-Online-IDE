/**
 * C 线 C3.21 / C3.22：按**声明类型**判定 64 位整数。
 *
 * 目标 ABI 是显式口径（`C_TARGET_ABI = 'lp64'`），不做自动探测、没有 UI 开关：
 *   - 精确宽度类型 `uint64_t` / `int64_t`：所有 ABI 一致，64 位；
 *   - `long long` / `unsigned long long`：所有常见 ABI（ILP32 / LP64 / LLP64）都是 64 位；
 *   - `long` / `unsigned long` / `size_t` / `ssize_t` / `ptrdiff_t` / `intptr_t` / `uintptr_t`：
 *     宽度依目标 ABI，本判据按 **LP64** 判 64 位（`long` 与指针同宽 = 8 字节）。
 *
 * 这是**口径不是保证**：参考实现若按 ILP32（long / 指针 32 位）或 LLP64（long 32 位、指针
 * 64 位）编译，同一个类型名的读数会不同。首次判到这类「靠 ABI 假设才成立」的类型时，映射层
 * 记一条 `semantic-drift` 点名 LP64（每翻译单元一条，不按处刷屏），面板因此不会把假设说成事实。
 *
 * `typedef` 别名在解析层已换成基础类型（`typedef unsigned long uword;` → `uword` 按
 * `unsigned long` 判），多词写法（`unsigned long` / `unsigned long int` …）归一后落同一张表。
 * 从声明读不出来（未登记的类型名）时返回 null，由映射层记原诊断——不静默猜。
 *
 * 第二件事是 32 位值的**符号性**：把 32 位值接到 64 位块上时必须选一条转换——无符号零扩展
 * （`u64_from_u32`）、有符号符号扩展（`i64_from_i32`）——选错一个字节就错。判据同样只看声明：
 * `uint32_t` 无符号、`int32_t` 有符号、`char` 按 gcc 的有符号处理；从声明读不出来时返回 null，
 * 由映射层记一条漂移并按有符号处理，不静默猜。
 */

import { reportDiag } from './ir-ctx';
import type { MappingCtx } from './ir-ctx';
import type { CExpr } from './types';

/**
 * 判据声明的目标 ABI：LP64。
 *
 * **这是口径不是保证**，也不做自动探测：产品在浏览器 / Pyodide 里跑，宿主 ABI 与参考实现
 * 的编译目标无关，所以只能声明一条口径。改这一行等于改整条 C 线的类型宽度口径，文档
 * （`docs/guides/AI-HELPER*.md` 的 C 子集段落）必须同一轮同改。
 */
export const C_TARGET_ABI = 'lp64' as const;

/** 诊断里点名的 ABI 文案：与常量同源，避免两处写法漂移。 */
const ABI_LABEL = C_TARGET_ABI.toUpperCase();

/** 表达式/声明的 64 位类型。`u64` 无符号，`i64` 有符号二补数。 */
export type Wide = 'u64' | 'i64';

/** 32 位值的符号性。 */
export type Sign32 = 'unsigned' | 'signed';

const WIDE_BY_TYPE: ReadonlyMap<string, Wide> = new Map<string, Wide>([
  // 精确宽度类型：所有 ABI 一致。
  ['uint64_t', 'u64'],
  ['int64_t', 'i64'],
  // `long long`：所有常见 ABI 都是 64 位，不依赖目标 ABI。
  ['long long', 'i64'],
  ['signed long long', 'i64'],
  ['long long int', 'i64'],
  ['signed long long int', 'i64'],
  ['unsigned long long', 'u64'],
  ['unsigned long long int', 'u64'],
  ['long long unsigned', 'u64'],
  ['long long unsigned int', 'u64'],
  // `long` 与指针宽度类型：按声明的 LP64 口径判 64 位（ILP32 / LLP64 下不是）。
  ['long', 'i64'],
  ['signed long', 'i64'],
  ['long int', 'i64'],
  ['signed long int', 'i64'],
  ['unsigned long', 'u64'],
  ['unsigned long int', 'u64'],
  ['long unsigned', 'u64'],
  ['long unsigned int', 'u64'],
  ['size_t', 'u64'],
  ['ssize_t', 'i64'],
  ['ptrdiff_t', 'i64'],
  ['intptr_t', 'i64'],
  ['uintptr_t', 'u64'],
]);

/**
 * 判据依赖目标 ABI 的类型名（LP64 下 64 位，ILP32 / LLP64 下不同）。
 *
 * 只有这些类型触发「LP64 口径」说明：`long long` / `unsigned long long` 在所有常见 ABI 上
 * 都是 64 位，`uint64_t` / `int64_t` 是精确宽度类型，都不算假设。
 */
const LP64_DEPENDENT: ReadonlySet<string> = new Set([
  'long', 'signed long', 'long int', 'signed long int',
  'unsigned long', 'unsigned long int', 'long unsigned', 'long unsigned int',
  'size_t', 'ssize_t', 'ptrdiff_t', 'intptr_t', 'uintptr_t',
]);

const QUALIFIER = /\b(?:const|static|volatile|register|inline|extern)\b/g;

/** 类型名里的整数关键字的全集：只有整串都是这些词时才做词序归一（指针、别名原样返回）。 */
const INT_TYPE_WORDS: ReadonlySet<string> = new Set([
  'char', 'short', 'int', 'long', 'signed', 'unsigned', 'bool', '_Bool',
]);

/**
 * 整数类型名的**词序归一**（C3.24）：C 允许多种等价写法，表里只登记一种。
 *
 * `unsigned short int` / `short unsigned` / `short unsigned int` 都是同一个类型；`short int` 就是
 * `short`，`signed int` 就是 `int`，`long int` 就是 `long`，`signed` 在没和 `char` 组合时等于
 * `int`。不归一会让同一类型的不同写法落到不同判据上——实测 `(unsigned short int)` 因为表里没有
 * 这个词序而透明传递，C 却截到 16 位。
 *
 * 只在整串词都属于整数关键字时归一：`long double`、`unsigned char *`、`uint8_t`、`size_t` 都原样
 * 返回，由调用方的表去判。`bool` / `_Bool` 归到 `bool`（两者在 32 位有符号表里同键）。
 */
function canonicalIntType(name: string): string {
  const words = name.split(' ');
  if (!words.every((word) => INT_TYPE_WORDS.has(word))) return name;
  const count = (word: string) => words.filter((item) => item === word).length;
  const signedCount = count('signed');
  const unsignedCount = count('unsigned');
  const chars = count('char');
  const shorts = count('short');
  const ints = count('int');
  const longs = count('long');
  const bools = count('bool') + count('_Bool');

  // C 的组合约束：违反的写法不是合法类型，**原样返回**（判据表查不到 → 不猜）。
  // 反例：`unsigned long long long`（三个 long）、`signed unsigned int`、`char short`、
  // `char int`、`short long`、`bool int`。
  if (signedCount > 1 || unsignedCount > 1 || chars > 1 || shorts > 1 || ints > 1 || longs > 2) return name;
  if (signedCount > 0 && unsignedCount > 0) return name;
  if (chars > 0 && (shorts > 0 || longs > 0 || ints > 0)) return name;
  if (shorts > 0 && longs > 0) return name;
  if (bools > 0) return bools === 1 && words.length === 1 ? 'bool' : name;

  const unsigned = unsignedCount > 0;
  if (chars > 0) return unsigned ? 'unsigned char' : signedCount > 0 ? 'signed char' : 'char';
  if (shorts > 0) return unsigned ? 'unsigned short' : signedCount > 0 ? 'signed short' : 'short';
  if (longs >= 2) return unsigned ? 'unsigned long long' : 'long long';
  if (longs === 1) return unsigned ? 'unsigned long' : 'long';
  return unsigned ? 'unsigned' : 'int';
}

/** 类型名归一：去限定符、压空格、整数类型按标准词序归一（`const short unsigned int` → `unsigned short`）。 */
export function normalizeType(type: string | null | undefined): string {
  if (!type) return '';
  const cleaned = type.replace(QUALIFIER, ' ').replace(/\s+/g, ' ').trim();
  return canonicalIntType(cleaned);
}

/** 声明类型是否「靠 LP64 假设才是 64 位」。 */
export function isLp64DependentType(type: string | null | undefined): boolean {
  return LP64_DEPENDENT.has(normalizeType(type));
}

/**
 * 声明类型是不是浮点族（C3.57）：`float` / `double` / 限定了的 `long double` 与 `typedef` 别名。
 *
 * 只看词面（归一后按词判），不做 typedef 表查询——调用方拿到的是 `DeclSpec.baseType`，别名在那里
 * 已经换成了基础类型。C 线不承接浮点**值**，这个判据只用于「声明了浮点承载对象」的漂移诊断；
 * `sizeof(float)` 走的是类型名扫描，不经过这里。
 */
export function isFloatType(type: string | null | undefined): boolean {
  return normalizeType(type).split(' ').some((word) => word === 'float' || word === 'double');
}

/**
 * 声明类型 → 字节宽度（C3.51，`sizeof` 折叠用；C3.56 起含浮点）。
 *
 * 这张表只服务两处：`sizeof` 折叠（`ir-expr.ts`）与结构体布局（`parser-base.ts` 的
 * `scalarLayoutOf`）。它**不表示块模型能承接这些类型的值**——C 线仍不做浮点运算，
 * `(float)` / `(double)` 转换照旧在子集外逐条诊断；这里登记 `float` / `double` 是因为
 * `sizeof(float)` 与「含浮点字段的结构体布局」都是编译期字节数，与能否生成浮点块无关。
 *
 * `float` = 4、`double` = 8 按 IEEE-754 单/双精度与常见 ABI（LP64 / LLP64 / ILP32 相同）；
 * `long double` 不登记——扩展精度的宽度与对齐按平台而异（x86-64 是 16 / 16，ARM 上是 16 / 8），
 * 折一个数就是替目标平台猜。指针同理：`sizeof(T*)` 是 8（LP64），但块模型里没有指针值，
 * 返回 null 让调用方记诊断。`long` / `size_t` 一族按声明的 LP64 口径（`C_TARGET_ABI`），
 * 调用方先走 `wideTypeOf` 记一次口径说明，与本文件其它判据同源。
 */
const BYTES_BY_TYPE: ReadonlyMap<string, number> = new Map<string, number>([
  ['uint8_t', 1], ['int8_t', 1], ['char', 1], ['signed char', 1], ['unsigned char', 1], ['bool', 1],
  ['uint16_t', 2], ['int16_t', 2], ['short', 2], ['signed short', 2], ['unsigned short', 2],
  ['uint32_t', 4], ['int32_t', 4], ['int', 4], ['signed int', 4], ['unsigned', 4], ['unsigned int', 4],
  ['uint64_t', 8], ['int64_t', 8],
  ['long', 8], ['signed long', 8], ['long int', 8], ['signed long int', 8],
  ['unsigned long', 8], ['long unsigned', 8], ['unsigned long int', 8], ['long unsigned int', 8],
  ['long long', 8], ['signed long long', 8], ['long long int', 8], ['signed long long int', 8],
  ['unsigned long long', 8], ['long long unsigned', 8], ['unsigned long long int', 8],
  ['long long unsigned int', 8],
  ['size_t', 8], ['ssize_t', 8], ['ptrdiff_t', 8], ['intptr_t', 8], ['uintptr_t', 8],
  // 浮点：只在 `sizeof` 布局里用（见上面的说明），不表示能承接浮点值。
  ['float', 4], ['double', 8],
]);

/** 声明类型 → 字节宽度；表外（指针、`long double`、结构体、读不出来的类型名）返回 null，不猜。 */
export function byteWidthOfType(type: string | null | undefined): number | null {
  return BYTES_BY_TYPE.get(normalizeType(type)) ?? null;
}

/** 声明类型 → 64 位类型；不在表里（含读不出来的类型名）时返回 null。 */
export function wideOfType(type: string | null | undefined): Wide | null {
  return WIDE_BY_TYPE.get(normalizeType(type)) ?? null;
}

/**
 * 声明类型 → 64 位类型，并按需记一条「目标 ABI = LP64」说明。
 *
 * 判据本身仍只看声明；说明只在**首次**用到靠 ABI 假设才成立的类型时记一次（`ctx.abiAssumed`），
 * 不按处刷屏。读不出类型时什么都不记，维持原口径。
 */
export function wideTypeOf(ctx: MappingCtx, type: string | null | undefined, line?: number): Wide | null {
  const wide = wideOfType(type);
  if (wide && !ctx.abiAssumed && isLp64DependentType(type)) {
    ctx.abiAssumed = true;
    const name = normalizeType(type);
    reportDiag(
      ctx,
      line,
      'wide-abi-lp64',
      `按 ${ABI_LABEL} 口径：long 与指针同为 64 位（size_t / ssize_t / ptrdiff_t / intptr_t / uintptr_t 同宽）；参考实现若按 ILP32 / LLP64 编译，此处读数不同`,
      `${name} 按 ${ABI_LABEL} 判 64 位`,
      'semantic-drift',
    );
  }
  return wide;
}

/**
 * 32 位无符号类型：零扩展。
 *
 * `long` / `size_t` / `uintptr_t` 在 LP64 下是 64 位，已由 `WIDE_BY_TYPE` 承接，不在 32 位表里。
 */
const UNSIGNED_32: ReadonlySet<string> = new Set([
  'uint8_t', 'uint16_t', 'uint32_t',
  'unsigned char', 'unsigned short', 'unsigned int', 'unsigned',
]);

/** 32 位有符号类型：符号扩展。`char` 按 gcc 的实现（有符号）。 */
const SIGNED_32: ReadonlySet<string> = new Set([
  'int8_t', 'int16_t', 'int32_t', 'int', 'short', 'char', 'bool', '_Bool',
  'signed char', 'signed short', 'signed int', 'signed',
]);

/** 声明类型 → 32 位符号性；不是已知的 32 位整数类型时返回 null。 */
export function sign32OfType(type: string | null | undefined): Sign32 | null {
  const name = normalizeType(type);
  if (UNSIGNED_32.has(name)) return 'unsigned';
  if (SIGNED_32.has(name)) return 'signed';
  return null;
}

/**
 * 声明类型是不是 `_Bool` / `bool`（C3.26）。
 *
 * 两种写法归一后都是 `bool`（`canonicalIntType` 把 `_Bool` 折成 `bool`）。判据只看声明：
 * 值语义是「与 0 比较」，整数值逐值相同；指针不在子集，不从值上推断。
 */
export function isBoolType(type: string | null | undefined): boolean {
  return normalizeType(type) === 'bool';
}

/** 变量本身的 64 位类型；数组 / 指针别名这类列表型变量不是标量，返回 null。 */
export function wideScalarOf(ctx: MappingCtx, name: string, line?: number): Wide | null {
  if (ctx.arraySizes.has(name)) return null;
  return wideTypeOf(ctx, ctx.declaredTypes.get(name), line);
}

/** 下标目标的元素宽度（`uint64_t w[2]` 的元素是 64 位）；不是 64 位元素数组时返回 null。 */
export function wideOfElement(target: Extract<CExpr, { kind: 'index' }>, ctx: MappingCtx): Wide | null {
  if (target.base.kind !== 'ident') return null;
  const base = target.base.name;
  return ctx.arraySizes.has(base)
    ? wideTypeOf(ctx, ctx.declaredTypes.get(base), target.line)
    : null;
}

const COMPARE_OPS: ReadonlySet<string> = new Set(['==', '!=', '<', '>', '<=', '>=']);

/** 两个 64 位类型相遇时的结果：C 的常用算术转换里无符号 64 位赢（`unsigned long + long` → 无符号）。 */
export function mergeWide(a: Wide | null, b: Wide | null): Wide | null {
  if (a === 'u64' || b === 'u64') return 'u64';
  return a ?? b;
}

function mergeSign(a: Sign32 | null, b: Sign32 | null): Sign32 | null {
  if (a === 'unsigned' || b === 'unsigned') return 'unsigned';
  if (a === 'signed' && b === 'signed') return 'signed';
  return null;
}

/**
 * 表达式的 64 位类型（自底向上，只看声明不看值）。
 *
 * `-x` / `~x` 随操作数；算术与位运算按 C 的常用算术转换合并；比较与逻辑运算的结果是
 * 布尔，永远不是 64 位——但它的**操作数**可以是（`u64_compare` 由此而来）。
 */
export function wideOfExpr(expr: CExpr, ctx: MappingCtx): Wide | null {
  switch (expr.kind) {
    case 'ident':
      // 数组 / 指针别名 / 数组形参是「列表」，不是标量：它的声明类型是**元素**类型，
      // 照它把变量本身当 64 位标量会生成 `u32_from_u64(列表)` 这种接不上的块。
      return wideScalarOf(ctx, expr.name, expr.line);
    case 'cast':
      return wideTypeOf(ctx, expr.type, expr.line);
    case 'call':
      return wideTypeOf(ctx, ctx.returnTypes.get(expr.callee), expr.line);
    case 'bin': {
      if (COMPARE_OPS.has(expr.op) || expr.op === '&&' || expr.op === '||') return null;
      return mergeWide(wideOfExpr(expr.left, ctx), wideOfExpr(expr.right, ctx));
    }
    case 'un':
      return expr.op === '!' ? null : wideOfExpr(expr.expr, ctx);
    case 'ternary':
      return mergeWide(wideOfExpr(expr.then, ctx), wideOfExpr(expr.else, ctx));
    // 64 位元素数组的读取：`uint64_t w[2]` 的元素在列表里就是精确的 64 位值，读出来仍是
    // 64 位（不再按 32 位截一遍）。其它下标（字节表、字节缓冲区）是 32 位列表元素。
    case 'index':
      return wideOfElement(expr, ctx);
    // 字面量的类型由上下文决定（`uint64_t x = 1` 里的 1 在 C 里是 int，但转换到 u64 由
    // 目标类型决定，值不变）。
    case 'num':
    default:
      return null;
  }
}

/** 表达式的 32 位符号性（转换用）；读不出来时返回 null。 */
export function sign32OfExpr(expr: CExpr, ctx: MappingCtx): Sign32 | null {
  switch (expr.kind) {
    case 'num':
      // C 的十进制整数字面量默认是 int（有符号）；十六进制大到装不下 int 时是 unsigned，
      // 这里不做值域推断，按有符号处理——调用方只在「目标 64 位」的转换里用它。
      return 'signed';
    case 'ident':
      return sign32OfType(ctx.declaredTypes.get(expr.name));
    case 'index':
      // 数组元素的类型就是声明类型（`uint8_t t[256]` 的元素是无符号字节）。
      return expr.base.kind === 'ident' ? sign32OfType(ctx.declaredTypes.get(expr.base.name)) : null;
    case 'cast':
      return sign32OfType(expr.type);
    case 'call':
      // C3.51：`sizeof` 折成常量，值域非负——C 里它的类型是 `size_t`（无符号），LP64 与 ILP32 都是。
      // 不认这一条就会把 `prf(buf, sizeof(buf), …)` 的常量实参说成「符号性无法判定」。
      if (expr.callee === 'sizeof') return 'unsigned';
      return sign32OfType(ctx.returnTypes.get(expr.callee));
    case 'un':
      // `-x` / `~x` / `+x` 的符号性随操作数；`!x` 是 0/1 的有符号整数。
      return expr.op === '!' ? 'signed' : sign32OfExpr(expr.expr, ctx);
    case 'ternary':
      return mergeSign(sign32OfExpr(expr.then, ctx), sign32OfExpr(expr.else, ctx));
    case 'bin': {
      if (expr.op === '&&' || expr.op === '||') return 'signed';
      if (COMPARE_OPS.has(expr.op)) return 'signed';
      return mergeSign(sign32OfExpr(expr.left, ctx), sign32OfExpr(expr.right, ctx));
    }
    default:
      return null;
  }
}
