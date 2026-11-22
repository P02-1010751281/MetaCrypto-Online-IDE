/**
 * C 表达式映射里的**宽度与常量折叠**辅助：32 位 ↔ 64 位转换块、`sizeof` 宽度折叠。
 *
 * 这些都是叶子函数（不递归回 `cexprToIr`），拆出来是为了让 `ir-expr.ts` 守住
 * R-FILE-01 的 500 行上限；公共入口仍是 `ir-expr.ts`。
 */

import type { IrExpr } from '../ast/ir';
import type { CExpr } from './types';
import type { MappingCtx } from './ir-ctx';
import { exprText, reportDiag } from './ir-ctx';
import { asNumber, canonicalIntText } from './ir-value';
import { byteWidthOfType, normalizeType, sign32OfExpr, wideTypeOf, type Wide } from './wide';

/** 真落出转换块的行号；入口层据此认领解析期的 `(uint64_t)` 截断漂移。 */
export function markWideLine(ctx: MappingCtx, line: number): void {
  ctx.wideCastLines.add(line);
}

/** 显式宽度转换节点：`number` ↔ `u64` / `i64`，以及有无符号位型重解释。 */
export function convert(
  from: 'number' | Wide,
  to: 'number' | Wide,
  value: IrExpr,
  line: number,
  ctx: MappingCtx,
): IrExpr {
  markWideLine(ctx, line);
  return { kind: 'int64conv', from, to, value, line };
}

/** 把已映射的 64 位值按目标宽度转换；目标与来源相同时原样返回。 */
export function retarget(value: IrExpr, from: Wide, to: Wide | null, line: number, ctx: MappingCtx): IrExpr {
  if (to === from) return value;
  if (to === null) {
    // 64 位值落进 32 位上下文：无符号是取低 32 位（精确）；有符号按二补数截断，
    // C 标准对越界值是 implementation-defined，gcc 的实现在这里已经当作口径（RESULTS 记账）。
    if (from === 'i64') {
      reportDiag(
        ctx,
        line,
        'wide-narrow-signed',
        '64 位值（int64_t / long 等）落进 32 位上下文：C 对越界转换是 implementation-defined，块模型按二补数截断低 32 位（与 gcc 相同）',
        exprText(value),
        'semantic-drift',
      );
    }
    return convert(from, 'number', value, line, ctx);
  }
  return convert(from, to, value, line, ctx);
}

/** 32 位值接到 64 位槽上：无符号零扩展、有符号符号扩展。 */
export function widen(raw: IrExpr, expr: CExpr, ctx: MappingCtx, want: Wide): IrExpr {
  const value = asNumber(raw, expr.line);
  const sign = sign32OfExpr(expr, ctx);
  if (sign === null) {
    // 从声明读不出符号性（表达式里混了无以判定的子项）：按 C 的 int 默认处理并说明，不静默猜。
    reportDiag(
      ctx,
      expr.line,
      'wide-source-sign',
      '32 位值的符号性无法从声明判定，按有符号数符号扩展承接',
      exprText(value),
      'semantic-drift',
    );
  }
  if (want === 'u64') {
    return sign === 'unsigned'
      ? convert('number', 'u64', value, expr.line, ctx)
      : convert('i64', 'u64', convert('number', 'i64', value, expr.line, ctx), expr.line, ctx);
  }
  return sign === 'unsigned'
    ? convert('u64', 'i64', convert('number', 'u64', value, expr.line, ctx), expr.line, ctx)
    : convert('number', 'i64', value, expr.line, ctx);
}

/** 64 位字面量：原文去后缀后转规范十进制，不经过 `Number`（>2^53 也不丢位）。 */
export function wideLiteral(expr: Extract<CExpr, { kind: 'num' }>, wide: Wide): IrExpr {
  return { kind: 'int64', value: canonicalIntText(expr), signed: wide === 'i64', line: expr.line };
}


/**
 * C3.51：`sizeof` 折叠成整数字面量。
 *
 * C 里它取的是**类型**的字节数（编译期常量，不求值操作数），能折的前提是宽度在网表里：
 *
 *   - 已声明数组（含摊平的结构体数组）：元素数 × 元素类型宽度；
 *   - 已声明标量：声明类型宽度；
 *   - 单 token 的内建类型名：`sizeof(uint8_t)` 与 `sizeof(x)` 的 AST 形状相同（都是
 *     `call(sizeof, [ident])`），按 C 的命名空间规则**变量优先**——同名时变量遮住 typedef。
 *
 * 不折的形态各记一条诊断：指针形参 / 未定长数组（`arraySizes` 里是 null，块模型里它是列表，
 * 而 C 的 `sizeof(指针)` 是 8，折成元素宽度会静默改值）、表达式操作数、没有登记字节宽度的
 * 类型（指针 / `long double` / `void` / 未登记的类型名）。
 */
export function sizeofToIr(expr: Extract<CExpr, { kind: 'call' }>, ctx: MappingCtx): IrExpr | null {
  if (expr.args.length !== 1) {
    return reportDiag(ctx, expr.line, 'sizeof-args', 'sizeof 只承接一个操作数', 'sizeof(…)');
  }
  const arg = expr.args[0];
  if (arg.kind !== 'ident') {
    return reportDiag(
      ctx,
      expr.line,
      'sizeof-operand',
      'sizeof 只承接变量名或类型名：下标 / 成员 / 解引用这类表达式操作数没有对应块',
      'sizeof(…)',
    );
  }
  const declared = ctx.declaredTypes.get(arg.name);
  if (declared !== undefined) {
    const elements = ctx.arraySizes.get(arg.name);
    if (elements === null) {
      return reportDiag(
        ctx,
        expr.line,
        'sizeof-unsized',
        `sizeof(${arg.name}) 的长度读不出来（指针形参或未定长数组），不按元素宽度折`,
        `sizeof(${arg.name})`,
      );
    }
    const width = foldWidth(ctx, arg.name, declared, expr.line);
    if (width === null) return null;
    ctx.sizeofFolds += 1;
    return { kind: 'num', value: String((elements ?? 1) * width), line: expr.line };
  }
  // 变量表里没有：按类型名读（`sizeof(uint8_t)`）。typedef 名不在表里时走诊断，不猜。
  const width = foldWidth(ctx, arg.name, arg.name, expr.line);
  if (width === null) return null;
  ctx.sizeofFolds += 1;
  return { kind: 'num', value: String(width), line: expr.line };
}

/** 类型宽度；折不出来时记诊断并返回 null。先走 64 位判据，`long` / `size_t` 的 LP64 说明同源。 */
export function foldWidth(ctx: MappingCtx, name: string, type: string, line: number): number | null {
  wideTypeOf(ctx, type, line);
  const width = byteWidthOfType(type);
  if (width === null) {
    reportDiag(
      ctx,
      line,
      'sizeof-type',
      `sizeof(${name}) 的类型「${normalizeType(type)}」没有登记字节宽度（void / 指针 / long double / 未登记的类型名），不猜`,
      `sizeof(${name})`,
    );
    return null;
  }
  return width;
}
