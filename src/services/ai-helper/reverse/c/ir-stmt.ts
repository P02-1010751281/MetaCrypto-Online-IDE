/**
 * C 语句 → IR 的「赋值与表达式语句」层。
 *
 * 从 `ir.ts` 拆出来只为守住单文件 500 行上限（C3.21 加完 64 位赋值与复合赋值后那个文件 511 行）。
 * 这一层只认识赋值目标（变量 / 下标）与复合赋值，不碰控制流；`ir.ts` 单向导入它，不反向。
 */

import type { IrExpr, IrStmt } from '../ast/ir';
import type { CExpr } from './types';
import type { MapStats, MappingCtx } from './ir-ctx';
import { bumpSynthBinop, reportDiag } from './ir-ctx';
import { AUGMENT, boolCastIr, cexprToIr } from './ir-expr';
import { boolFromIr, wideOpOf } from './ir-value';
import { isBoolType, normalizeType, wideOfElement, wideScalarOf } from './wide';

type AssignExpr = Extract<CExpr, { kind: 'assign' }>;

export function exprStmt(expr: CExpr, ctx: MappingCtx, stats: MapStats): IrStmt | null {
  if (expr.kind === 'assign') return assignStmt(expr, ctx, stats);
  if (expr.kind === 'call') {
    // C3.44 / C3.45：合成的语义只属于标准库那支——本翻译单元自己定义了同名函数时按普通调用走。
    if (expr.callee === 'memcpy' && !ctx.procedureNames.has('memcpy')) return memcpyStmt(expr, ctx, stats);
    if (expr.callee === 'memset' && !ctx.procedureNames.has('memset')) return memsetStmt(expr, ctx, stats);
    const call = cexprToIr(expr, ctx);
    if (call && call.kind === 'call') return { kind: 'call', name: call.name, args: call.args, line: expr.line };
    return null;
  }
  if (expr.kind === 'incdec') {
    if (expr.expr.kind !== 'ident') {
      return reportDiag(ctx, expr.line, 'incdec-target', '自增/自减只能作用于单个变量', '++/--');
    }
    // `i++` 是 C 的自增（不算二元运算），块模型用 `i = i + 1` 表达：记一次合成二元运算。
    bumpSynthBinop(stats, expr.op === '++' ? '+' : '-');
    // C3.26：`_Bool` 目标的 `b++` / `b--` 就是 `b = (_Bool)(b ± 1)`——不转换会得到 2 / −1。
    if (!ctx.arraySizes.has(expr.expr.name) && isBoolType(ctx.declaredTypes.get(expr.expr.name))) {
      const merged: IrExpr = {
        kind: 'binop',
        op: expr.op === '++' ? 'ADD' : 'MINUS',
        left: { kind: 'name', name: expr.expr.name, line: expr.line },
        right: { kind: 'num', value: '1', line: expr.line },
        line: expr.line,
      };
      return { kind: 'assign', target: expr.expr.name, value: boolFromIr(merged, expr.line, ctx), line: expr.line };
    }
    const wide = wideScalarOf(ctx, expr.expr.name);
    if (wide) {
      // C3.21：64 位目标的自增按 64 位加法回绕（`uint64_t` 到 2^64 归零），不留 32 位运算。
      const signed = wide === 'i64';
      return {
        kind: 'assign',
        target: expr.expr.name,
        value: {
          kind: 'int64op',
          op: expr.op === '++' ? 'ADD' : 'SUB',
          signed,
          left: { kind: 'name', name: expr.expr.name, line: expr.line },
          right: { kind: 'int64', value: '1', signed, line: expr.line },
          line: expr.line,
        },
        line: expr.line,
      };
    }
    return {
      kind: 'augassign',
      target: expr.expr.name,
      op: expr.op === '++' ? 'ADD' : 'MINUS',
      value: { kind: 'num', value: '1', line: expr.line },
      line: expr.line,
    };
  }
  if (expr.kind === 'unsupported-expr') return null; // 解析层已记
  return reportDiag(ctx, expr.line, 'expr-stmt', '这类表达式语句没有对应块', '…');
}

export function assignStmt(expr: AssignExpr, ctx: MappingCtx, stats: MapStats): IrStmt | null {
  const augment = AUGMENT[expr.op];
  if (expr.target.kind === 'ident') {
    // C3.26：`_Bool` 目标的赋值转换成 0/1；复合赋值在 C 里是 `b = (_Bool)(b op x)`，
    // 同样要把运算结果收成 0/1（`b += 3` 得 1，不是 4）。
    if (!ctx.arraySizes.has(expr.target.name) && isBoolType(ctx.declaredTypes.get(expr.target.name))) {
      if (expr.op === '=') {
        const value = boolCastIr(expr.value, ctx);
        return value ? { kind: 'assign', target: expr.target.name, value, line: expr.line } : null;
      }
      if (!augment) return reportDiag(ctx, expr.line, 'augassign', `不支持的复合赋值：${expr.op}`, expr.op);
      const right = cexprToIr(expr.value, ctx);
      if (!right) return null;
      bumpSynthBinop(stats, expr.op.slice(0, -1));
      const merged: IrExpr = {
        kind: 'binop',
        op: augment,
        left: { kind: 'name', name: expr.target.name, line: expr.line },
        right,
        line: expr.line,
      };
      return { kind: 'assign', target: expr.target.name, value: boolFromIr(merged, expr.line, ctx), line: expr.line };
    }
    // C3.21：目标变量声明为 64 位时，赋值与复合赋值都按 64 位宽度映射——右侧 32 位值
    // 由转换块加宽，复合赋值合成 64 位运算（`x += 1` 在 2^64 处回绕，与 C 相同）。
    const wide = wideScalarOf(ctx, expr.target.name);
    if (expr.op === '=') {
      const value = cexprToIr(expr.value, ctx, wide);
      if (!value) return null;
      return { kind: 'assign', target: expr.target.name, value, line: expr.line };
    }
    if (!augment) return reportDiag(ctx, expr.line, 'augassign', `不支持的复合赋值：${expr.op}`, expr.op);
    if (wide) {
      const blockOp = wideOpOf(augment);
      if (!blockOp) return reportDiag(ctx, expr.line, 'augassign', `不支持的复合赋值：${expr.op}`, expr.op);
      const value = cexprToIr(expr.value, ctx, wide);
      if (!value) return null;
      bumpSynthBinop(stats, expr.op.slice(0, -1));
      const signed = wide === 'i64';
      return {
        kind: 'assign',
        target: expr.target.name,
        value: {
          kind: 'int64op',
          op: blockOp,
          signed,
          left: { kind: 'name', name: expr.target.name, line: expr.line },
          right: value,
          line: expr.line,
        },
        line: expr.line,
      };
    }
    const value = cexprToIr(expr.value, ctx);
    if (!value) return null;
    bumpSynthBinop(stats, expr.op.slice(0, -1));
    return { kind: 'augassign', target: expr.target.name, op: augment, value, line: expr.line };
  }
  if (expr.target.kind === 'index') {
    // C3.21：`uint64_t w[2]` 的元素是 64 位——写入按元素类型转换（`w[0] = -1` 存的是
    // 2^64−1，不是 −1），复合赋值合成 64 位运算（读-改-写都在同一宽度里）。
    const elementWide = wideOfElement(expr.target, ctx);
    // C3.26：`_Bool` 数组的写回同样转换成 0/1（`v[0] = 5` 存的是 1）。
    const elementBool = expr.target.base.kind === 'ident'
      && ctx.arraySizes.has(expr.target.base.name)
      && isBoolType(ctx.declaredTypes.get(expr.target.base.name));
    const list = cexprToIr(expr.target.base, ctx);
    const at = list ? cexprToIr(expr.target.index, ctx) : null;
    if (!list || !at) return null;
    if (expr.op === '=') {
      const value = elementBool ? boolCastIr(expr.value, ctx) : cexprToIr(expr.value, ctx, elementWide);
      if (!value) return null;
      return { kind: 'setIndex', list, at, value, line: expr.line };
    }
    if (!augment) return reportDiag(ctx, expr.line, 'augassign', `不支持的复合赋值：${expr.op}`, expr.op);
    // `a[i] op= x` 等价于 `a[i] = a[i] op x`：读一次当前位置再写回。
    bumpSynthBinop(stats, expr.op.slice(0, -1));
    stats.indexAugmented += 1;
    if (elementBool) {
      const right = cexprToIr(expr.value, ctx);
      if (!right) return null;
      const current: IrExpr = { kind: 'index', value: list, at, line: expr.line };
      const merged: IrExpr = { kind: 'binop', op: augment, left: current, right, line: expr.line };
      return { kind: 'setIndex', list, at, value: boolFromIr(merged, expr.line, ctx), line: expr.line };
    }
    if (elementWide) {
      const blockOp = wideOpOf(augment);
      const current = blockOp ? cexprToIr(expr.target, ctx, elementWide) : null;
      const right = current ? cexprToIr(expr.value, ctx, elementWide) : null;
      if (!blockOp || !current || !right) {
        return reportDiag(ctx, expr.line, 'augassign', `不支持的复合赋值：${expr.op}`, expr.op);
      }
      return {
        kind: 'setIndex',
        list,
        at,
        value: { kind: 'int64op', op: blockOp, signed: elementWide === 'i64', left: current, right, line: expr.line },
        line: expr.line,
      };
    }
    const value = cexprToIr(expr.value, ctx);
    if (!value) return null;
    const current: IrExpr = { kind: 'index', value: list, at, line: expr.line };
    return {
      kind: 'setIndex',
      list,
      at,
      value: { kind: 'binop', op: augment, left: current, right: value, line: expr.line },
      line: expr.line,
    };
  }
  return reportDiag(ctx, expr.line, 'assign-target', '赋值目标不是变量或下标', '=');
}

/* ------------------------------------------------------------------------------------------------
 * C3.44 / C3.45：`memcpy` / `memset` 的定长字节操作 → 按下标循环
 * ---------------------------------------------------------------------------------------------- */

/**
 * 只有 8 位元素的数组，`memcpy` 的「拷字节」与「逐个元素赋值」才逐值相同；`memset` 同理
 * （它写的也是字节，元素更宽时一次写入会跨过多个元素）。
 */
const BYTE_ARRAY_TYPES = new Set(['char', 'signed char', 'unsigned char', 'uint8_t', 'int8_t']);

/** 8 位有符号元素：`memset(buf, 0xFF, n)` 存进去的值读出来是 −1，不是 255（gcc 把 `char` 当有符号）。 */
const SIGNED_BYTE_TYPES = new Set(['char', 'signed char', 'int8_t']);

/** 缓冲区引用：`buf` 或 `buf + 偏移`。 */
interface BufferRef {
  name: string;
  offset: CExpr | null;
}

function bufferRef(expr: CExpr): BufferRef | null {
  if (expr.kind === 'ident') return { name: expr.name, offset: null };
  if (expr.kind === 'bin' && expr.op === '+') {
    if (expr.left.kind === 'ident') return { name: expr.left.name, offset: expr.right };
    if (expr.right.kind === 'ident') return { name: expr.right.name, offset: expr.left };
  }
  return null;
}

/**
 * 合成循环变量的取号：C 里没有这个名字，逐条取一个新的。
 *
 * 共用同一个名字会在「循环里再 memcpy」时被内层覆盖外层循环变量（Python 的 for 变量是
 * 函数作用域），所以每承接一条就登记一次，保证同一函数里的合成循环互不同名。前缀区分来源
 * （`i_memcpy` / `i_memset`），两种操作嵌套时也不会撞名。
 */
function synthLoopVar(ctx: MappingCtx, prefix: string): string {
  for (let n = 1; ; n += 1) {
    const name = n === 1 ? `i_${prefix}` : `i_${prefix}${n}`;
    if (!ctx.declaredTypes.has(name) && !ctx.arraySizes.has(name)) {
      ctx.declaredTypes.set(name, 'int');
      return name;
    }
  }
}

/** 缓冲区判据不成立时的一句话：`shape` 是形态/元素宽度，`bounds` 是越界。 */
interface BufferIssue {
  kind: 'shape' | 'bounds';
  message: string;
}

/**
 * `memcpy` / `memset` 共用的缓冲区判据：8 位元素、确实是数组或缓冲区形参、`偏移 + 长度` 不越界。
 *
 * 判据不成立时返回诊断文案，由调用方带上自己的诊断码与文案前缀记下（两种操作的说法不同）。
 * 越界的判据只在声明长度读得出来时成立：读不出来就按原样承接，不替它猜长度。
 */
function byteBufferIssue(ref: BufferRef, len: number, ctx: MappingCtx, label: string): BufferIssue | null {
  const declared = ctx.declaredTypes.get(ref.name);
  const type = normalizeType(declared);
  if (!type || !BYTE_ARRAY_TYPES.has(type)) {
    return { kind: 'shape', message: `${label} 只在 8 位元素数组上逐值等价：${ref.name} 的元素类型是 ${declared ?? '未知'}` };
  }
  if (!ctx.arraySizes.has(ref.name)) {
    return { kind: 'shape', message: `${ref.name} 不是数组或缓冲区形参，${label} 无从承接` };
  }
  const size = ctx.arraySizes.get(ref.name);
  const offset = ref.offset && ref.offset.kind === 'num' ? Number(ref.offset.value) : 0;
  if (size != null && offset + len > size) {
    return { kind: 'bounds', message: `${label} 写 ${ref.name}[${offset}…${offset + len}) 超出声明长度 ${size}` };
  }
  return null;
}

/**
 * `memcpy(dst, src, n)`：n 确定时与「d = 0…n-1 逐个 `dst[o1+d] = src[o2+d]`」逐值等价
 * （C 规定区域重叠是未定义行为，块模型不替它建模）。
 *
 * 只在 8 位元素数组上承接：元素更宽时 memcpy 拷的是字节、不是元素，套成下标读写会改语义。
 * 长度不是字面量、目标/源不是缓冲区形态、越出声明长度都不猜，逐条诊断后丢这条语句。
 */
function memcpyStmt(
  call: Extract<CExpr, { kind: 'call' }>,
  ctx: MappingCtx,
  stats: MapStats,
): IrStmt | null {
  const line = call.line;
  const shape = (detail: string): null => reportDiag(ctx, line, 'memcpy-shape', detail, 'memcpy(…)');
  if (call.args.length !== 3) return shape('只承接 memcpy(目标, 源, 长度) 三参数形式');
  const dst = bufferRef(call.args[0]);
  const src = bufferRef(call.args[1]);
  if (!dst || !src) {
    return shape('memcpy 的目标与源只承接「数组名」或「数组名 + 偏移」（`buf + 4`）');
  }
  const lenArg = call.args[2];
  const len = lenArg.kind === 'num' ? Number(lenArg.value) : Number.NaN;
  if (!Number.isInteger(len) || len < 1) {
    return shape('memcpy 的长度必须是正整数字面量（对象式宏会先按整数常量表达式求值）');
  }
  for (const ref of [dst, src]) {
    const issue = byteBufferIssue(ref, len, ctx, 'memcpy');
    if (issue) return reportDiag(ctx, line, `memcpy-${issue.kind}`, issue.message, 'memcpy(…)');
  }
  const dstOff = dst.offset ? cexprToIr(dst.offset, ctx) : null;
  const srcOff = src.offset ? cexprToIr(src.offset, ctx) : null;
  if ((dst.offset && !dstOff) || (src.offset && !srcOff)) return null; // 映射层已记
  const loopVar = synthLoopVar(ctx, 'memcpy');
  const step = (): IrExpr => ({ kind: 'name', name: loopVar, line });
  const at = (offset: IrExpr | null): IrExpr => (
    offset ? { kind: 'binop', op: 'ADD', left: offset, right: step(), line } : step()
  );
  const copy: IrStmt = {
    kind: 'setIndex',
    list: { kind: 'name', name: dst.name, line },
    at: at(dstOff),
    value: { kind: 'index', value: { kind: 'name', name: src.name, line }, at: at(srcOff), line },
    line,
  };
  stats.consumedCalls += 1;
  stats.synthRanges += 1;
  return {
    kind: 'range',
    variable: loopVar,
    from: { kind: 'num', value: '0', line },
    to: { kind: 'num', value: String(len), line },
    body: [copy],
    line,
  };
}

/**
 * `memset(buf, 值, n)`：值确定时与「buf[o+i] = 值（i = 0…n−1）」逐值相同。
 *
 * 长度单位是**字节**，只有元素恰好 1 字节时它才等于元素个数——这条限制与 `memcpy` 同源，
 * 所以元素更宽时不做「按宽度换算」（`memset(st, 0, 32)` 在 `uint64_t st[4]` 上是 4 个零
 * 元素，不是 32 个），逐条诊断。
 *
 * 填充值只认 0–255 的整数字面量：变量要按字节取模、且块模型里每轮都会重算一次它的表达式，
 * C 只算一次——两者都可能不同，不猜。长度不是字面量、目标不是缓冲区形态、越出声明长度同样诊断。
 */
function memsetStmt(
  call: Extract<CExpr, { kind: 'call' }>,
  ctx: MappingCtx,
  stats: MapStats,
): IrStmt | null {
  const line = call.line;
  const shape = (detail: string): null => reportDiag(ctx, line, 'memset-shape', detail, 'memset(…)');
  if (call.args.length !== 3) return shape('只承接 memset(目标, 填充值, 长度) 三参数形式');
  const dst = bufferRef(call.args[0]);
  if (!dst) return shape('memset 的目标只承接「数组名」或「数组名 + 偏移」（`buf + 4`）');
  const valueArg = call.args[1];
  const value = valueArg.kind === 'num' ? Number(valueArg.value) : Number.NaN;
  if (!Number.isInteger(value) || value < 0 || value > 255) {
    return shape('memset 的填充值必须是 0–255 的整数字面量（变量按字节取模、且块模型每轮重算一次，C 只算一次）');
  }
  const lenArg = call.args[2];
  const len = lenArg.kind === 'num' ? Number(lenArg.value) : Number.NaN;
  if (!Number.isInteger(len) || len < 1) {
    return shape('memset 的长度必须是正整数字面量（对象式宏会先按整数常量表达式求值）');
  }
  const issue = byteBufferIssue(dst, len, ctx, 'memset');
  if (issue) return reportDiag(ctx, line, `memset-${issue.kind}`, issue.message, 'memset(…)');
  const offset = dst.offset ? cexprToIr(dst.offset, ctx) : null;
  if (dst.offset && !offset) return null; // 映射层已记
  // 填充的是**字节**：有符号 8 位元素上 0xFF 读出来是 −1，块模型没有「按位型重解释」，
  // 直接把字面量折成对应的负值，两边逐值相同。
  const elementType = normalizeType(ctx.declaredTypes.get(dst.name));
  const stored = SIGNED_BYTE_TYPES.has(elementType) && value > 127 ? value - 256 : value;
  const loopVar = synthLoopVar(ctx, 'memset');
  const step: IrExpr = { kind: 'name', name: loopVar, line };
  const at: IrExpr = offset ? { kind: 'binop', op: 'ADD', left: offset, right: step, line } : step;
  const fill: IrStmt = {
    kind: 'setIndex',
    list: { kind: 'name', name: dst.name, line },
    at,
    value: { kind: 'num', value: String(stored), line },
    line,
  };
  stats.consumedCalls += 1;
  stats.memsetRanges += 1;
  return {
    kind: 'range',
    variable: loopVar,
    from: { kind: 'num', value: '0', line },
    to: { kind: 'num', value: String(len), line },
    body: [fill],
    line,
  };
}
