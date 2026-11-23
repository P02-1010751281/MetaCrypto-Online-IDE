/**
 * C AST → IR 的映射上下文与诊断小工具。
 *
 * 与 Python 路的 `ir-shared.ts` 同一条纪律：只认白名单里的构造，认不出的带行号记诊断，
 * 绝不拿相近的块顶替。C 路额外需要两样上下文——函数式宏名（调用它们要标「宏未展开」）
 * 与「合成赋值」计数（局部数组按 0 初始化产生的 variables_set，V1 归一要用）。
 */

import type { IrDiag, IrExpr } from '../ast/ir';
import type { ConstructCounts } from './types';
import type { Wide } from './types-ir';

export interface MappingCtx {
  diagnostics: IrDiag[];
  /** `#define f(...)` 这类函数式宏：块模型里没有承接，调用一律诊断后丢弃。 */
  macroNames: ReadonlySet<string>;
  /** 本翻译单元里已定义的函数：只有它们能落成 procedure 调用块。 */
  procedureNames: ReadonlySet<string>;
  /** 为「局部数组声明」合成的赋值条数（C 里没有对应赋值语句）。 */
  synthesized: number;
  /** 已声明数组变量的长度（用于把 `arr[i]` 标成列表读取；现在只做记录，不改块）。 */
  arraySizes: Map<string, number | null>;
  /**
   * 带「不支持多维数组」诊断的行号（C3.6）。
   *
   * 定长一维数组形参按「一维可写列表」承接，多维数组不能这么落（`s[i]` 会变成整数）。
   * 解析层已经把多维形态记成诊断，但 `CParam` 只留第一维长度、没有维度个数字段——补字段会
   * 破坏 C1 的「TS 解析器与 .mjs 原型逐字段相等」基线，所以映射层按诊断行号识别，两边都不动。
   */
  multiDimParamLines: ReadonlySet<number>;
  /**
   * 数组形参但长度读不出来的行号（C3.32）：`uint8_t a[]` / `uint8_t b[n][2]`。
   *
   * 这类形参不能按 `int` 承接（体内 `a[i]` 是缓冲区读写），也不能按 `int_list` 承接（块模型
   * 需要定长），所以注解仍回落 `bytes`。判据同样只能按解析层已记的诊断行号识别——`CParam`
   * 的 `arraySize` 对「标量」与「长度读不出」都是 `null`，补字段又会动 C1 parity 基线。
   * 已知边界：同一行上还写着标量形参时，那些标量也会跟着回落 `bytes`——这种函数本身已因
   * 数组形状读不出而不可用，不猜哪一个是数组。
   */
  unsizedParamLines: ReadonlySet<number>;
  /**
   * 落成「按位与掩码」的显式窄化转换条数（C3.7）。
   *
   * C 的转换不是二元运算，`ConstructCounts.binaryOps` 里没有它，但工作区会多出一个
   * `bit_operation AND`。V1 判据按「合成二元运算」同一口径折算（见 `ir.ts` 的 `synthBinops`）。
   */
  maskCasts: number;
  /**
   * 落成「取低位 + 符号扩展」三步的有符号窄化转换条数（C3.25）。
   *
   * 一处 `(int8_t)x` 会合成三个二元运算（`&` / `^` / `-`），C 的构造计数里都没有；
   * V1 归一把它们按 `synthBinops` 同一口径扣掉（见 `ir.ts`）。
   */
  signCasts: number;
  /**
   * 已声明变量的类型（C3.21）：局部、全局与形参共用一张表，按函数作用域进出时快照恢复。
   *
   * 块模型里的变量没有类型标签，64 位的判据只能从**声明**来：读 `uint64_t x` 要落 64 位
   * 运算块、读 `int32_t y` 要按符号扩展接到 64 位槽上。表里存的是声明原文（`uint64_t`、
   * `unsigned char`……），判据与归一在 `wide.ts`。
   */
  declaredTypes: Map<string, string>;
  /**
   * 已经给过「目标 ABI = LP64」说明（C3.22，每翻译单元一条）。
   *
   * `long` / `size_t` / 指针宽度类型在 LP64 下是 64 位，在 ILP32 / LLP64 下不是；判据按声明的
   * 口径走，说明只出一次，避免同一口径的表态把面板刷满。缺省视为未记过。
   */
  abiAssumed?: boolean;
  /**
   * `sizeof` 折成整数字面量的处数（C3.51）。
   *
   * C 侧把它算一次调用，块模型里是常量——V1 归一把它加回 `calls` 行，两侧才是同一口径。
   */
  sizeofFolds: number;
  /** 函数名 → 形参声明类型（与 `CParam` 同序）：调用点的实参按这个类型转换。 */
  paramTypes: Map<string, string[]>;
  /** 函数名 → 返回类型：调用表达式与返回口的 64 位性都由它判。 */
  returnTypes: Map<string, string>;
  /** 当前函数返回口的 64 位类型（`uint64_t` / `int64_t`）；其余函数为 null。 */
  returnWide: Wide | null;
  /**
   * 当前函数的返回类型是不是 `_Bool` / `bool`（C3.26）。
   *
   * 返回口要落「与 0 比较」的转换（`return a;` 在 `_Bool` 函数里得 0/1），判据与
   * `returnWide` 一样只看声明；两者互斥（`bool` 不是 64 位类型）。
   */
  returnBool: boolean;
  /**
   * 为「64 位值当布尔用」合成出的比较块条数（C3.21）。
   *
   * `if (x)` / `x && y` / `!x` 里的 64 位值在 C 里按非零判真；块模型里必须先落一个
   * `≠ 0` 的 64 位比较，否则截到 32 位后真假会变。C 的构造计数里没有这块，V1 归一要减掉。
   */
  synthCompares: number;
  /**
   * 落出 64 位显式转换的行号（C3.21）。
   *
   * 解析层对**每一处** `(uint64_t)` / `(int64_t)` 都记了一句「截断语义……（按 32 位整数）」——
   * 那是 32 位口径的描述，转换块落地后不再成立。入口层按这一行认领，不按文案一刀切：
   * 转换所在的语句若因别的构造被整条丢弃，转换块没到画布上，那条漂移就该留着。
   */
  wideCastLines: Set<number>;
  /**
   * 落出 `_Bool` 转换块的行号（C3.26）。
   *
   * 解析层对**每一处**显式转换都记一句「截断语义……（按 32 位整数）」，但 `(_Bool)` /
   * `(bool)` 现在落成 `≠ 0 → 1/0` 的条件块，那句话不再成立。入口层按这一行认领，不按
   * 文案一刀切：转换所在的语句若因别的构造整条丢弃，转换块没到画布上，漂移就该留着。
   */
  boolCastLines: Set<number>;
  /**
   * 真正落出掩码块的行号（C3.7 显式转换 + C3.8 隐式窄化共用）。
   *
   * 入口层只按「这一行确实有掩码块」认领诊断：转换所在的语句若因别的构造（如指针运算）被
   * 整条丢弃，掩码不会到画布上，那条「截断语义」的漂移也不该跟着消失——它解释的语句本来
   * 就没进来，靠入口层按文案一刀切会把「没落块」读成「已承接」。
   */
  maskedLines: Set<number>;
}

export type DiagReason = 'unsupported' | 'semantic-drift';

export function reportDiag(
  ctx: MappingCtx,
  line: number | undefined,
  code: string,
  detail: string,
  text: string,
  reason: DiagReason = 'unsupported',
): null {
  ctx.diagnostics.push({ text, line, detail, code, reason });
  return null;
}

/** 表达式片段：诊断的 `text` 只要够定位，不复制整行源码。 */
export function exprText(expr: IrExpr | null): string {
  if (!expr) return '（空表达式）';
  switch (expr.kind) {
    case 'num': return expr.value;
    case 'name': return expr.name;
    case 'call': return `${expr.name}(…)`;
    case 'index': return `${exprText(expr.value)}[…]`;
    case 'binop': return `… ${expr.op} …`;
    case 'compare': return `… ${expr.op} …`;
    case 'boolop': return `… ${expr.op} …`;
    default: return `（${expr.kind}）`;
  }
}

/** 映射期的归一统计：V1 判据按这些数把工作区读数折算回 C 侧口径。 */
export interface MapStats {
  rangeInits: { declared: number; assigned: number };
  declInits: number;
  synthBinops: Record<string, number>;
  indexAugmented: number;
  /**
   * `memcpy` 承接成「按字节循环拷贝」的条数（C3.44）。
   *
   * 一条 `memcpy(dst, src, n)` 在 C 里是一次调用、没有循环；工作区里是 `ctrl_range` +
   * 一次下标读 + 一次下标写。V1 归一把这三样扣掉，C 侧读数才不用为它开新行。
   */
  synthRanges: number;
  /**
   * `memset` 承接成「定长填充循环」的条数（C3.45）。
   *
   * 与 `synthRanges` 分开记：一条 `memset` 只合成下标**写**（值是字面量，没有读），而 `memcpy`
   * 合成一次读加一次写——V1 归一里 `indexReads` 的折算系数不同，合成一个计数会算错。
   */
  memsetRanges: number;
  /** 被上面的循环吸收掉的 `memcpy` / `memset` 调用条数（工作区里没有过程调用块）。 */
  consumedCalls: number;
  dropped: ConstructCounts;
}

export function bumpSynthBinop(stats: MapStats, op: string, times = 1): void {
  stats.synthBinops[op] = (stats.synthBinops[op] ?? 0) + times;
}
