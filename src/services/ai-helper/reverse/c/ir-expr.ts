/**
 * C 表达式 → IR 表达式。
 *
 * 覆盖 KeyExpansion 与同批样本实际用到的运算：算术、位运算、比较、逻辑、取负、取反、
 * 调用、下标、强制转换（`uint8_t` / `uint16_t` 落掩码块，其余透明传递、截断语义由解析层
 * 已报 `semantic-drift`）。
 * 不覆盖：自增自减出现在表达式位置、嵌套赋值、指针解引用/取址（解析层已判 unsupported）。
 * 位取反 `~` 落 32 位按位取反块，按无符号位型承接并逐处记漂移（C3.15）。
 *
 * C3.21 起按**声明类型**给 `uint64_t` / `int64_t` 落 64 位块；C3.22 起同一判据按声明的目标
 * ABI（LP64）承接 `long` / `size_t` 族：表达式的 64 位性自底向上
 * 由声明推出（`wide.ts`），宽度不匹配时插入显式转换块——32 位无符号零扩展、32 位有符号
 * 符号扩展、64 位截到 32 位、有无符号位型重解释。转换只走转换块，不靠生成器隐式强制。
 */

import type { IrBinOp, IrCompareOp, IrExpr } from '../ast/ir';
import type { CExpr } from './types';
import type { MappingCtx } from './ir-ctx';
import { exprText, reportDiag } from './ir-ctx';
import {
  asNumber, boolFromIr, canonicalIntText, helperText, isBooleanIr, signedNarrowCast, wideBoolTest,
} from './ir-value';
import { NARROW_CAST_MASKS } from './syntax';
import {
  byteWidthOfType, isBoolType, mergeWide, normalizeType, sign32OfExpr, wideOfExpr, wideTypeOf, type Wide,
} from './wide';

/** 算术与位运算：C 运算符 → IR 二元运算。比较与逻辑单列。 */
const ARITH: Record<string, IrBinOp> = {
  '+': 'ADD', '-': 'MINUS', '*': 'MULTIPLY', '/': 'DIVIDE', '%': 'MOD',
  '&': 'BIT_AND', '|': 'BIT_OR', '^': 'BIT_XOR', '<<': 'SHL', '>>': 'SHR',
};

export const COMPARE: Record<string, IrCompareOp> = {
  '==': 'EQ', '!=': 'NEQ', '<': 'LT', '>': 'GT', '<=': 'LTE', '>=': 'GTE',
};

/** C 的复合赋值 → IR 二元运算（下标目标用它合成 `a[i] = a[i] op x`）。 */
export const AUGMENT: Record<string, IrBinOp> = {
  '+=': 'ADD', '-=': 'MINUS', '*=': 'MULTIPLY', '/=': 'DIVIDE', '%=': 'MOD',
  '&=': 'BIT_AND', '|=': 'BIT_OR', '^=': 'BIT_XOR', '<<=': 'SHL', '>>=': 'SHR',
};

/** C 运算符 → 64 位运算块的 `OP` 字段值（块字段与 32 位族的命名不同，不能复用 `ARITH`）。 */
const WIDE_OPS: Record<string, string> = {
  '+': 'ADD', '-': 'SUB', '*': 'MUL', '/': 'DIV', '%': 'MOD',
  '&': 'AND', '|': 'OR', '^': 'XOR', '<<': 'SHL', '>>': 'SHR',
};

/** 真落出转换块的行号；入口层据此认领解析期的 `(uint64_t)` 截断漂移。 */
function markWideLine(ctx: MappingCtx, line: number): void {
  ctx.wideCastLines.add(line);
}

/** 显式宽度转换节点：`number` ↔ `u64` / `i64`，以及有无符号位型重解释。 */
function convert(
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
function retarget(value: IrExpr, from: Wide, to: Wide | null, line: number, ctx: MappingCtx): IrExpr {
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

/**
 * 表达式 → IR；`want` 是**上下文要求**的 64 位类型（32 位上下文传 null）。
 *
 * C3.27：`valueCtx`（默认 true）表示这个位置要的是 C 的**值**——比较 / 逻辑结果在 C 里是
 * 0/1 的 int，而比较块输出 Boolean（直接交出去是 `True`，也接不进 Number 输入）。这里统一
 * 收成 `1 / 0` 条件块。条件位置（`if` / `while` / `&&` / `||` / `!` / 三元测试 / `_Bool`
 * 归一）传 false，让比较块原样接到布尔口上，不多包一层。
 */
export function cexprToIr(
  expr: CExpr,
  ctx: MappingCtx,
  want: Wide | null = null,
  valueCtx = true,
): IrExpr | null {
  if (expr.kind === 'num') {
    // 字面量的类型由上下文决定：64 位目标下按原文精确落 64 位字面量（不经 `Number`），
    // 32 位目标下沿用既有口径（>2^53 走 `data_value` 的原文）。
    return want ? wideLiteral(expr, want) : { kind: 'num', value: helperText(expr), line: expr.line };
  }
  const wide = wideOfExpr(expr, ctx);
  if (wide) {
    const mapped = wideExprToIr(expr, ctx, wide);
    return mapped ? retarget(mapped, wide, want, expr.line, ctx) : null;
  }
  const plain = plainExprToIr(expr, ctx);
  if (!plain) return null;
  if (want) return widen(plain, expr, ctx, want);
  return valueCtx ? asNumber(plain, expr.line) : plain;
}

/**
 * 输出类型是 `Number` 的 IR 节点对应的块（`math_number` / `math_arithmetic` / `bit_operation` /
 * `bit_not32` / `math_round` …）。块模型的连接检查按输出类型拦，这些块接不进布尔口——
 * C 的 `while (1)`、`if (x & 1)` 都要先在映射层转成 `≠ 0`。
 */
const NUMBER_VALUE_KINDS = new Set<string>([
  'num', 'binop', 'neg', 'bitnot', 'floor', 'length', 'constrain', 'int32load', 'int16load',
]);

/**
 * 需要一个布尔值的语境（`if` / `while` / `for` 的比较 / `&&` / `||` / `!` 的操作数）。
 *
 * C 的条件规则只有一条：值等于 0 为假，否则为真。块模型的条件口是 `Boolean`，所以这里要
 * 把三类值分开处理：
 *   - **已经是布尔输出**（比较 / 逻辑 / `!`）直接当条件；
 *   - **字面量**折成 `logic_boolean`（`while (1)` 生成 `while True:`，不是 `1 != 0`）；
 *   - **`Number` 输出的表达式**落 `≠ 0`：`math_number` / `bit_operation` 接进布尔口会被连接
 *     检查拒绝（载入直接抛错，面板报「载入失败」），不能靠生成器的真值语义兜底；
 *   - **变量 / 下标 / 调用**原样承接：这些块没有输出检查（`variables_get` 等），Python / JS 的
 *     整数真值与 C 相同，多包一层 `≠ 0` 只会改生成代码的形状而不改读数。
 *
 * 64 位值不能先截到 32 位再判真假：`0x100000000` 截完是 0，C 里却是真。这里把它显式落成
 * `≠ 0` 的 64 位比较；合成出来的比较块 C 里没有，记进 `synthCompares`（V1 归一要减掉）。
 */
export function boolIr(expr: CExpr, ctx: MappingCtx): IrExpr | null {
  const wide = wideOfExpr(expr, ctx);
  if (wide) {
    const value = cexprToIr(expr, ctx, wide);
    if (!value) return null;
    ctx.synthCompares += 1;
    return wideBoolTest(value, wide, expr.line);
  }
  const value = cexprToIr(expr, ctx, null, false);
  if (!value) return null;
  if (isBooleanIr(value)) return value;
  if (value.kind === 'num' && expr.kind === 'num') {
    // 字面量按 C 的规则折成真 / 假；`expr.value` 是解析器读出的整数，不是原文文本。
    return { kind: 'bool', value: expr.value !== 0, line: expr.line };
  }
  if (!NUMBER_VALUE_KINDS.has(value.kind)) return value;
  ctx.synthCompares += 1;
  return {
    kind: 'compare',
    op: 'NEQ',
    left: value,
    right: { kind: 'num', value: '0', line: expr.line },
    line: expr.line,
  };
}

/**
 * C3.26：值 → `_Bool`（0/1）的显式 / 隐式转换。
 *
 * C 的规则只有一条：值等于 0 得 0，否则得 1（整数族逐值相同）。块模型里落
 * `logic_ternary`——条件是 `≠ 0`（32 位比较；64 位值走 `u64_compare` / `i64_compare`，
 * 先截到 32 位再判会把 `0x100000000` 读成假），两支是 1 / 0。
 *
 * 已经是布尔输出的值（比较 / 逻辑 / `!`）直接当条件：`1 if a < b else 0` 就是 C 的 `_Bool`，
 * 生成的打印值也从 `True` 变回 1。合成出来的比较块记进 `synthCompares`，V1 归一扣掉。
 */
export function boolCastIr(expr: CExpr, ctx: MappingCtx): IrExpr | null {
  const wide = wideOfExpr(expr, ctx);
  const line = expr.line;
  if (!wide) {
    const value = cexprToIr(expr, ctx, null, false);
    if (!value) return null;
    ctx.boolCastLines.add(line);
    return boolFromIr(value, line, ctx);
  }
  const value = cexprToIr(expr, ctx, wide);
  if (!value) return null;
  ctx.boolCastLines.add(line);
  ctx.synthCompares += 1;
  return {
    kind: 'ifexp',
    test: wideBoolTest(value, wide, line),
    then: { kind: 'num', value: '1', line },
    otherwise: { kind: 'num', value: '0', line },
    line,
  };
}

/** 32 位值接到 64 位槽上：无符号零扩展、有符号符号扩展。 */
function widen(raw: IrExpr, expr: CExpr, ctx: MappingCtx, want: Wide): IrExpr {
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
function wideLiteral(expr: Extract<CExpr, { kind: 'num' }>, wide: Wide): IrExpr {
  return { kind: 'int64', value: canonicalIntText(expr), signed: wide === 'i64', line: expr.line };
}

function wideExprToIr(expr: CExpr, ctx: MappingCtx, wide: Wide): IrExpr | null {
  switch (expr.kind) {
    case 'num':
      return wideLiteral(expr, wide);
    case 'ident':
      return { kind: 'name', name: expr.name, line: expr.line };
    case 'cast': {
      // 转成 64 位：目标类型就是这块表达式的宽度，内层按目标宽度转换（加宽由转换块表达）。
      const inner = cexprToIr(expr.expr, ctx, wide);
      if (!inner) return null;
      markWideLine(ctx, expr.line);
      return inner;
    }
    case 'call':
      return callToIr(expr, ctx);
    case 'index':
      // 64 位元素数组：元素值本身就是 64 位（列表里存的是精确十进制），原样读出即可。
      return indexToIr(expr, ctx);
    case 'bin':
      return wideBinToIr(expr, ctx, wide);
    case 'un':
      return wideUnaryToIr(expr, ctx, wide);
    case 'ternary': {
      // C3.36：条件口按 C 的「非零为真」承接（`logic_ternary` 的 IF 是 `Boolean`），与
      // `if` / `while` / `&&` / `!` 同一条判据：字面量折真值、`Number` 输出包 `≠ 0`。
      const test = boolIr(expr.cond, ctx);
      const then = test ? cexprToIr(expr.then, ctx, wide) : null;
      const otherwise = then ? cexprToIr(expr.else, ctx, wide) : null;
      if (!test || !then || !otherwise) return null;
      return { kind: 'ifexp', test, then, otherwise, line: expr.line };
    }
    default:
      return null;
  }
}

function wideBinToIr(expr: Extract<CExpr, { kind: 'bin' }>, ctx: MappingCtx, wide: Wide): IrExpr | null {
  const op = WIDE_OPS[expr.op];
  if (!op) return reportDiag(ctx, expr.line, 'wide-binop', `没有对应 64 位运算符块：${expr.op}`, expr.op);
  // 两侧都按这一块的宽度转换：C 的常用算术转换里 uint64_t 赢，`i64 + u32` 走 int64，
  // 32 位一侧由转换块显式接到 64 位槽上。
  const left = cexprToIr(expr.left, ctx, wide);
  const right = left ? cexprToIr(expr.right, ctx, wide) : null;
  if (!left || !right) return null;
  return { kind: 'int64op', op, signed: wide === 'i64', left, right, line: expr.line };
}

function wideUnaryToIr(expr: Extract<CExpr, { kind: 'un' }>, ctx: MappingCtx, wide: Wide): IrExpr | null {
  const operand = cexprToIr(expr.expr, ctx, wide);
  if (!operand) return null;
  if (expr.op === '~') return { kind: 'int64not', signed: wide === 'i64', value: operand, line: expr.line };
  if (expr.op === '+') return operand;
  if (expr.op === '-') {
    // C 的 `-x` 是二补数取负：`0 - x`，在 64 位里回绕到 2^64−x（有符号侧回读为负值）。
    return {
      kind: 'int64op',
      op: 'SUB',
      signed: wide === 'i64',
      left: { kind: 'int64', value: '0', signed: wide === 'i64', line: expr.line },
      right: operand,
      line: expr.line,
    };
  }
  return reportDiag(ctx, expr.line, 'unary', `没有对应一元运算块：${expr.op}`, expr.op);
}

function plainExprToIr(expr: CExpr, ctx: MappingCtx): IrExpr | null {
  switch (expr.kind) {
    case 'num':
      return { kind: 'num', value: helperText(expr), line: expr.line };
    case 'ident':
      return { kind: 'name', name: expr.name, line: expr.line };
    case 'bin':
      return binToIr(expr, ctx);
    case 'un':
      return unaryToIr(expr, ctx);
    case 'cast': {
      // C3.26：`(_Bool)x` / `(bool)x` 不是截位，是「与 0 比较」——落条件块，值是 0/1。
      // 放在最前：这条判据与窄化互斥（`bool` 不在窄化表里），先判省掉一遍宽度推理。
      if (isBoolType(expr.type)) return boolCastIr(expr.expr, ctx);
      // C3.7：`(uint8_t)x` / `(uint16_t)x` 的值语义就是取低 8 / 16 位，落 `x & 掩码`。
      // 块模型的按位与两支生成器都是 32 位二补数（Python 侧先 `& 0xFFFFFFFF`），负值也
      // 与 C 的截断一致；因此这一支不需要额外诊断。有符号窄化与 32 位类型仍按原来的
      // 「透明传递 + 解析层 drift」处理：它们不是掩码能表达的。
      // C3.21：内层若已是 64 位值，`cexprToIr` 不给 `want` 就在这里截到 32 位（转换块）。
      const innerWide = wideOfExpr(expr.expr, ctx);
      const inner = cexprToIr(expr.expr, ctx);
      if (!inner) return null;
      if (innerWide) markWideLine(ctx, expr.line);
      // 查表按归一后的类型名：C3.24 起 `(unsigned char)` / `(unsigned short)` 这类多词写法
      // 与 `(uint8_t)` / `(uint16_t)` 落同一个掩码。
      const mask = NARROW_CAST_MASKS.get(normalizeType(expr.type));
      if (!mask) return signedNarrowCast(expr.type, expr.line, inner, ctx);
      // 掩码块是工作区里多出来的二元运算，C 的构造计数里没有：记进 V1 归一（`synthBinops`）。
      // 行号同时留给入口层：只有真落了掩码块的行，才认领对应的窄化漂移。
      ctx.maskCasts += 1;
      ctx.maskedLines.add(expr.line);
      return {
        kind: 'binop',
        op: 'BIT_AND',
        left: inner,
        right: { kind: 'num', value: mask, line: expr.line },
        line: expr.line,
      };
    }
    case 'call':
      return callToIr(expr, ctx);
    case 'index':
      return indexToIr(expr, ctx);
    case 'ternary': {
      // C3.14：`c ? a : b` 与 Python 的条件表达式同构（两侧都只求值一支，短路语义相同），
      // 落 `logic_ternary` 的 IF/THEN/ELSE 三个输入。分支里有翻不出来的构造时由子表达式
      // 自己记诊断，这里整条丢弃——不拿相近的块顶替。
      // C3.36：条件走 `boolIr`，`x & 1 ? a : b` / `1 ? a : b` 不再把 `Number` 接进布尔口。
      const test = boolIr(expr.cond, ctx);
      const then = test ? cexprToIr(expr.then, ctx) : null;
      const otherwise = then ? cexprToIr(expr.else, ctx) : null;
      if (!test || !then || !otherwise) return null;
      return { kind: 'ifexp', test, then, otherwise, line: expr.line };
    }
    case 'incdec':
      return reportDiag(ctx, expr.line, 'incdec-expr', '自增/自减只能作为独立语句或 for 的步进，不能嵌在表达式里', '++/--');
    case 'assign':
      return reportDiag(ctx, expr.line, 'nested-assign', '赋值表达式（a = b 作为子表达式）不支持', '=');
    case 'unsupported-expr':
      // 解析层已在同一行记过一次 unsupported，这里不再重复。
      return null;
    default:
      return null;
  }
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
function sizeofToIr(expr: Extract<CExpr, { kind: 'call' }>, ctx: MappingCtx): IrExpr | null {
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
function foldWidth(ctx: MappingCtx, name: string, type: string, line: number): number | null {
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

function callToIr(expr: Extract<CExpr, { kind: 'call' }>, ctx: MappingCtx): IrExpr | null {
  // C3.51：`sizeof` 不是调用——编译期常量，先于「本翻译单元有没有定义」的处理。
  if (expr.callee === 'sizeof') return sizeofToIr(expr, ctx);
  // 只有本翻译单元里定义过的函数才落 procedure 调用块：宏（未展开）与外部函数在
  // 工作区里没有承接，造一个引用未定义名字的块只会让生成代码跑不起来。
  // 工作区里没有定义的过程不能落 procedure 调用块：Blockly 载入时会把不可用的
  // 过程名回落到画布上第一个已定义过程（实测 getSBoxValue 变 KeyExpansion），
  // 那就成了静默调用另一个函数。按「不猜」原则：诊断 + 不落块。
  if (ctx.macroNames.has(expr.callee)) {
    return reportDiag(
      ctx,
      expr.line,
      'macro-call',
      `函数式宏 ${expr.callee} 未展开，工作区里没有承接的块`,
      `${expr.callee}(…)`,
    );
  }
  if (!ctx.procedureNames.has(expr.callee)) {
    return reportDiag(
      ctx,
      expr.line,
      'unknown-callee',
      `调用 ${expr.callee} 在本翻译单元里没有定义，工作区里没有承接的块`,
      `${expr.callee}(…)`,
    );
  }
  // 实参按**形参的声明类型**转换：64 位形参位置上的 32 位值加宽、32 位形参位置上的 64 位
  // 值截断，都与 C 的赋值转换同向（截断的符号性口径见 `retarget`）。
  // `_Bool` 形参的 0/1 转换在函数入口做（见 `ir.ts` 的 `functionToIr`）：C 的转换语义挂在
  // 参数对象上，生成代码被 C 之外的调用方直接调用时入口这一层同样成立。
  const paramTypes = ctx.paramTypes.get(expr.callee);
  const args = expr.args.map((arg, index) => cexprToIr(arg, ctx, wideTypeOf(ctx, paramTypes?.[index], expr.line)));
  if (args.some((arg) => arg === null)) {
    return reportDiag(ctx, expr.line, 'call-arg', `调用的实参里有翻不出来的表达式：${expr.callee}(…)`, `${expr.callee}(…)`);
  }
  return { kind: 'call', name: expr.callee, args: args as IrExpr[], line: expr.line };
}

function indexToIr(expr: Extract<CExpr, { kind: 'index' }>, ctx: MappingCtx): IrExpr | null {
  // C3.10/C3.16：摊平后 `a[i][j]…` 已经是单个下标（`a[i*W + j]`）。走到这里的嵌套下标
  // 说明下标又落在一个下标结果上（如把一维取出来后继续取），块模型里会生成 `a[i][j]`
  // —— 一维列表的元素可能是整数，取下标会抛。宁可诊断，不落块。
  // C3.43：结构体数组的元素本身就是一层列表（`poly a[K]` / `polyvec`），这类下标带
  // `elemStruct` 标记，嵌套是模型内的形状，照常落块。
  if (expr.base.kind === 'index' && !expr.base.elemStruct) {
    return reportDiag(
      ctx,
      expr.line,
      'nested-index',
      '嵌套下标（下标又落在一个下标结果上）没有对应块：块模型只有定长一维列表',
      'a[…][…]',
    );
  }
  const value = cexprToIr(expr.base, ctx);
  const at = value ? cexprToIr(expr.index, ctx) : null;
  if (!value || !at) return null;
  return { kind: 'index', value, at, line: expr.line };
}

function binToIr(expr: Extract<CExpr, { kind: 'bin' }>, ctx: MappingCtx): IrExpr | null {
  if (expr.op === '&&' || expr.op === '||') {
    const left = boolIr(expr.left, ctx);
    const right = left ? boolIr(expr.right, ctx) : null;
    if (!left || !right) return null;
    return { kind: 'boolop', op: expr.op === '&&' ? 'AND' : 'OR', left, right, line: expr.line };
  }
  const cmp = COMPARE[expr.op];
  if (cmp) return compareToIr(expr, ctx, cmp);
  const op = ARITH[expr.op];
  if (!op) {
    return reportDiag(ctx, expr.line, 'binop', `没有对应运算符块：${expr.op}`, expr.op);
  }
  const left = cexprToIr(expr.left, ctx);
  const right = left ? cexprToIr(expr.right, ctx) : null;
  if (!left || !right) return null;
  if (op === 'DIVIDE') {
    // C 的整数除法向零截断；块模型只有真除法，`Rcon[i / Nk]` 会算出浮点下标（Pyodide 里
    // 直接 TypeError）。落成 `floor(a / b)`：被除数非负（下标 / 长度这类用法）时与 C 逐值
    // 相同，有负数且不整除时向负方向多退一格，因此逐处记 semantic-drift。
    reportDiag(
      ctx,
      expr.line,
      'int-division',
      '整数除法按向下取整落块：C 向零截断，仅当被除数或除数为负数且不整除时结果不同',
      `${exprText(left)} / ${exprText(right)}`,
      'semantic-drift',
    );
    return { kind: 'floor', value: { kind: 'binop', op, left, right, line: expr.line }, line: expr.line };
  }
  return { kind: 'binop', op, left, right, line: expr.line };
}

/**
 * 比较：任一侧是 64 位值时落 `u64_compare` / `i64_compare`（有符号与无符号的序不同），
 * 两侧按同一个宽度转换；否则沿用 32 位的 `logic_compare`。
 */
function compareToIr(expr: Extract<CExpr, { kind: 'bin' }>, ctx: MappingCtx, op: IrCompareOp): IrExpr | null {
  const wide = mergeWide(wideOfExpr(expr.left, ctx), wideOfExpr(expr.right, ctx));
  if (wide) {
    const left = cexprToIr(expr.left, ctx, wide);
    const right = left ? cexprToIr(expr.right, ctx, wide) : null;
    if (!left || !right) return null;
    return { kind: 'int64compare', op, signed: wide === 'i64', left, right, line: expr.line };
  }
  const left = cexprToIr(expr.left, ctx);
  const right = left ? cexprToIr(expr.right, ctx) : null;
  if (!left || !right) return null;
  return { kind: 'compare', op, left, right, line: expr.line };
}

function unaryToIr(expr: Extract<CExpr, { kind: 'un' }>, ctx: MappingCtx): IrExpr | null {
  // C3.10/C3.16：解析层只在多维缓冲区上产出 `un('*')`，且只有 `(*p)[i][j]…` 会被摊平后丢掉这一层。
  // 走到这里的 `*` 说明它没接双下标（`t = *p` 这类），块模型没有指针解引用可落。
  if (expr.op === '*') {
    return reportDiag(
      ctx,
      expr.line,
      'pointer-deref',
      '指针解引用只承接 (*p)[i][j]… 这种多维缓冲区下标形态，单用 *p 没有对应块',
      '*',
    );
  }
  const inner = expr.op === '!' ? boolIr(expr.expr, ctx) : cexprToIr(expr.expr, ctx);
  if (!inner) return null;
  if (expr.op === '!') return { kind: 'not', operand: inner, line: expr.line };
  if (expr.op === '-') return { kind: 'neg', operand: inner, line: expr.line };
  if (expr.op === '+') return inner;
  if (expr.op === '~') {
    // C3.15：`~` 落 32 位按位取反块。块模型按无符号位型承接（与 `>>` / `&` 同口径）：
    // C 的 `~` 对 int 的结果是负值，位型相同，所以只有把结果当有符号数用才会不同，
    // 逐处记一条 drift 说明条件，不假装等价。
    reportDiag(
      ctx,
      expr.line,
      'bitwise-not',
      '位取反按 32 位无符号承接：C 的 ~ 对 int 给出负值、位型相同，把结果当有符号数用（与负数比较、有符号右移 / 除法 / 取模、打印）时不同',
      '~',
      'semantic-drift',
    );
    return { kind: 'bitnot', operand: inner, line: expr.line };
  }
  return reportDiag(ctx, expr.line, 'bitwise-not', '位取反 ~ 没有对应块', '~');
}

