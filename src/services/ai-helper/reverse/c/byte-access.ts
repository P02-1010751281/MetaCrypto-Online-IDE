/**
 * C 线 C3.28 / C3.30 / C3.33：手写的字节序加载 / 存储循环 →
 * `u64_load` / `u64_store` / `u32_load` / `u32_store` / `u16_load` / `u16_store`。
 *
 * 参考实现里这两种循环到处都是（SHA-2 / SHA-3 / ChaCha 的 `load64_be`、`store64_le`，
 * SHA-256 的 `load32_be`、SM4 轮密钥的 `GET_ULONG_BE`），块模型有 64 位那一对（C3.22）、
 * 32 位那一对（C3.30）与 16 位那一对（C3.33），所以整段认出来落成一块，而不是把逐字节的
 * 移位与下标读写堆在画布上。生成代码也从循环变成 `crypto_load_u64_be(...)` /
 * `crypto_load_u32_be(...)` / `crypto_load_u16_be(...)` 这类 helper，与手写读取逐值相同。
 *
 * 两种写法同判：`for (int i = 0; i < W; i++)` 循环（C3.28 / C3.30）与把它摊平的 W 条连续
 * 赋值（C3.29 / C3.30，见 `byte-expanded.ts`）。W = 8 落 64 位族、W = 4 落
 * 32 位族、W = 2 落 16 位族（C3.33），判据逐字相同，只换宽度。
 *
 * 判据只认**规范形态**，差一点都不认（不猜）：
 *   - 循环是 `for (int i = 0; i < W; i++)`，体里正好一条语句；摊平写法是连续 W 条赋值，
 *     第 k 条必须正好搬 `p[k]`（下标升序、位移与序号对得上）；
 *   - 下标是 `p[i]` / `p[off + i]`（循环）或 `p[k]`（摊平），`p` 是 8 位元素的可写列表
 *     （指针形参 / 定长数组）；循环的偏移 `off` 必须是 32 位值（offset 槽是 Number 输入）；
 *   - 加载：`v = (v << 8) | p[i]`（BE）或 `v |= (uint64_t)p[i] << (8 * i)`（LE），紧邻前面
 *     必须有一条「声明并归零」的 `uint64_t v = 0;` / `uint32_t v = 0;` / `uint16_t v = 0;`——
 *     没有这一步归零，读到的就不是完整的 W 字节；16 位累积是窄类型，累积赋值上由 C3.8
 *     合成的窄化 `cast` 要先剥掉（见 `matchLoad`），吸收后按 `maskedLines` 认领；
 *   - 存储：`p[i] = (uint8_t)(v >> (8 * (W-1 - i)))`（BE）或 `v >> (8 * i)`（LE），`v` 的声明
 *     类型决定宽度；
 *   - 认不出就原样交回给普通映射（循环照旧落 `ctrl_range`），不在这里改语义。
 *
 * V1 归一：识别后工作区里没有那圈循环 / 那几条赋值，所以把它们的 AST 足迹记进
 * `stats.dropped`（加载那一条赋值由 load 赋值承接，扣掉一次）。字段级判据见 RESULTS
 * §110 / §111 / §112 / §114。
 */

import type { IrExpr, IrStmt } from '../ast/ir';
import { countStatement, mergeConstructCounts } from './counts';
import { matchExpandedLoad, matchExpandedStore } from './byte-expanded';
import {
  type Order,
  type Width,
  isByteCast,
  isByteList,
  isIntLiteral,
  uncast,
  widthOfName,
} from './byte-shared';
import type { MapStats, MappingCtx } from './ir-ctx';
import { cexprToIr } from './ir-expr';
import type { CExpr, CStmt } from './types';
import { normalizeType, wideOfExpr, wideOfType } from './wide';

type ForStmt = Extract<CStmt, { kind: 'for' }>;

/** 表达式里有没有出现这个变量名（`p[i + i]` 这类下标不认）。 */
function mentions(expr: CExpr, name: string): boolean {
  switch (expr.kind) {
    case 'ident':
      return expr.name === name;
    case 'bin':
      return mentions(expr.left, name) || mentions(expr.right, name);
    case 'un':
      return mentions(expr.expr, name);
    case 'cast':
      return mentions(expr.expr, name);
    case 'index':
      return mentions(expr.base, name) || mentions(expr.index, name);
    case 'call':
      return expr.args.some((arg) => mentions(arg, name));
    case 'ternary':
      return mentions(expr.cond, name) || mentions(expr.then, name) || mentions(expr.else, name);
    case 'assign':
      return mentions(expr.target, name) || mentions(expr.value, name);
    case 'incdec':
      return mentions(expr.expr, name);
    default:
      return false;
  }
}

/** 式子是不是 `8 * i` / `i * 8`。 */
function isEightTimes(expr: CExpr, loopVar: string): boolean {
  if (expr.kind !== 'bin' || expr.op !== '*') return false;
  if (isIntLiteral(expr.left, 8)) return expr.right.kind === 'ident' && expr.right.name === loopVar;
  if (isIntLiteral(expr.right, 8)) return expr.left.kind === 'ident' && expr.left.name === loopVar;
  return false;
}

/** 式子是不是 `8 * (W-1 - i)`（BE 存储的位移）或 `8*(W-1) - 8 * i`。 */
function isBeStoreShift(expr: CExpr, loopVar: string, width: Width): boolean {
  const last = width - 1;
  if (expr.kind === 'bin' && expr.op === '*') {
    const inner = isIntLiteral(expr.left, 8) ? expr.right : isIntLiteral(expr.right, 8) ? expr.left : null;
    if (!inner || inner.kind !== 'bin' || inner.op !== '-') return false;
    return isIntLiteral(inner.left, last) && inner.right.kind === 'ident' && inner.right.name === loopVar;
  }
  if (expr.kind === 'bin' && expr.op === '-') {
    return isIntLiteral(expr.left, 8 * last) && isEightTimes(expr.right, loopVar);
  }
  return false;
}

/** `p[i]` / `p[off + i]`：列表名 + 基址偏移；`off` 缺失表示偏移 0。 */
function indexedByte(expr: CExpr, loopVar: string): { list: string; offset: CExpr | null } | null {
  if (expr.kind !== 'index' || expr.base.kind !== 'ident') return null;
  const list = expr.base.name;
  const at = expr.index;
  if (at.kind === 'ident') return at.name === loopVar ? { list, offset: null } : null;
  if (at.kind !== 'bin' || at.op !== '+') return null;
  if (at.right.kind === 'ident' && at.right.name === loopVar && !mentions(at.left, loopVar)) {
    return { list, offset: at.left };
  }
  if (at.left.kind === 'ident' && at.left.name === loopVar && !mentions(at.right, loopVar)) {
    return { list, offset: at.right };
  }
  return null;
}

/** 循环头：`for (int i = 0; i < W; i++)`，返回循环变量名。 */
function loopVariable(stmt: ForStmt, width: Width): string | null {
  const init = stmt.init;
  if (!init || init.kind !== 'decl' || init.decls.length !== 1) return null;
  const decl = init.decls[0];
  if (decl.arraySize != null || decl.initKind !== 'expr' || !isIntLiteral(decl.init as CExpr, 0)) return null;
  const cond = stmt.cond;
  if (!cond || cond.kind !== 'bin' || cond.op !== '<') return null;
  if (cond.left.kind !== 'ident' || cond.left.name !== decl.name || !isIntLiteral(cond.right, width)) return null;
  const incr = stmt.incr;
  if (!incr || incr.kind !== 'incdec' || incr.op !== '++') return null;
  if (incr.expr.kind !== 'ident' || incr.expr.name !== decl.name) return null;
  return decl.name;
}

/** 循环体里那条唯一语句的赋值表达式（`expr` 语句包着的 `assign`）。 */
function singleAssign(stmt: ForStmt): Extract<CExpr, { kind: 'assign' }> | null {
  const body = stmt.body;
  const only = body?.kind === 'compound' ? (body.body.length === 1 ? body.body[0] : null) : body;
  if (!only || only.kind !== 'expr' || only.expr.kind !== 'assign') return null;
  return only.expr;
}

/** 加载循环 → 字节序与列表；认不出返回 null。 */
function matchLoad(
  stmt: ForStmt,
  acc: string,
  width: Width,
): { order: Order; list: string; offset: CExpr | null } | null {
  const loopVar = loopVariable(stmt, width);
  if (!loopVar) return null;
  const assign = singleAssign(stmt);
  if (!assign || assign.target.kind !== 'ident' || assign.target.name !== acc) return null;
  // 16 位累积变量是窄类型：`v = (v << 8) | p[i]` 在解析层会被包一层隐式窄化转换
  // （C3.8 合成 cast），判据要先剥掉它再看位形；那层转换由整段识别承接（见下方认领）。
  const value = uncast(assign.value);
  if (value.kind !== 'bin') return null;
  // BE：`v = (v << 8) | p[i]`。
  if (assign.op === '=' && value.op === '|') {
    const shifted = value.left;
    if (shifted.kind === 'bin' && shifted.op === '<<' && isIntLiteral(shifted.right, 8)
      && shifted.left.kind === 'ident' && shifted.left.name === acc) {
      const byte = indexedByte(uncast(value.right), loopVar);
      return byte ? { order: 'BE', list: byte.list, offset: byte.offset } : null;
    }
    // LE 的另一个写法：`v = v | ((uint64_t)p[i] << (8 * i))`。
    if (value.left.kind === 'ident' && value.left.name === acc) return leShift(value.right, loopVar);
    return null;
  }
  // LE：`v |= (uint64_t)p[i] << (8 * i)`。
  if (assign.op === '|=') return leShift(value, loopVar);
  return null;
}

/** `byte << (8 * i)` → LE 读取。 */
function leShift(expr: CExpr, loopVar: string): { order: Order; list: string; offset: CExpr | null } | null {
  if (expr.kind !== 'bin' || expr.op !== '<<' || !isEightTimes(expr.right, loopVar)) return null;
  const byte = indexedByte(uncast(expr.left), loopVar);
  return byte ? { order: 'LE', list: byte.list, offset: byte.offset } : null;
}

/** 存储循环 → 字节序、列表与宽度；认不出返回 null。 */
function matchStore(
  stmt: ForStmt,
  ctx: MappingCtx,
): { order: Order; list: string; offset: CExpr | null; value: string; width: Width } | null {
  // 宽度由写入值的声明类型决定：`uint64_t` 8 个字节、`uint32_t` 4 个。
  const probe = singleAssign(stmt);
  if (!probe || probe.op !== '=' || probe.value.kind !== 'cast') return null;
  const inner0 = uncast(probe.value);
  if (inner0.kind !== 'bin' || inner0.op !== '>>' || inner0.left.kind !== 'ident') return null;
  const width = widthOfName(ctx.declaredTypes.get(inner0.left.name));
  if (!width) return null;
  const loopVar = loopVariable(stmt, width);
  if (!loopVar) return null;
  const assign = probe;
  if (assign.target.kind !== 'index') return null;
  const target = indexedByte(assign.target, loopVar);
  if (!target || !isByteCast(assign.value)) return null;
  const inner = uncast(assign.value);
  if (inner.kind !== 'bin' || inner.op !== '>>' || inner.left.kind !== 'ident') return null;
  const value = inner.left.name;
  if (isBeStoreShift(inner.right, loopVar, width)) {
    return { order: 'BE', list: target.list, offset: target.offset, value, width };
  }
  if (isEightTimes(inner.right, loopVar)) {
    return { order: 'LE', list: target.list, offset: target.offset, value, width };
  }
  return null;
}

/**
 * 被吃掉的那几条语句里的显式转换由整段识别承接了，登记到既有的认领集合：
 * `(uint64_t)` / `(uint32_t)` 走 `wideCastLines`（加宽由 load 的 helper 做），`(uint8_t)` 走
 * `maskedLines`（截断由 store 的 `& 0xFF` 做）。不登记的话，面板上会留下
 * 「显式转换……没有对应」——而那段根本没落在画布上，读者会以为转换丢了。
 */
function markAbsorbedCasts(expr: CExpr | null | undefined, ctx: MappingCtx): void {
  if (!expr) return;
  switch (expr.kind) {
    case 'cast': {
      const type = normalizeType(expr.type);
      if (wideOfType(type) || type === 'uint64_t' || type === 'uint32_t') ctx.wideCastLines.add(expr.line);
      else if (
        type === 'uint8_t' || type === 'unsigned char' || type === 'char' || type === 'signed char'
        // C3.33：16 位的隐式窄化（`uint16_t v = …` 的累积赋值）同样由 u16_load 整段承接，
        // 掩码不再单独落块，按 `maskedLines` 认领。
        || type === 'uint16_t' || type === 'unsigned short'
      ) {
        ctx.maskedLines.add(expr.line);
      }
      markAbsorbedCasts(expr.expr, ctx);
      break;
    }
    case 'bin':
      markAbsorbedCasts(expr.left, ctx);
      markAbsorbedCasts(expr.right, ctx);
      break;
    case 'un':
    case 'incdec':
      markAbsorbedCasts(expr.expr, ctx);
      break;
    case 'index':
      markAbsorbedCasts(expr.base, ctx);
      markAbsorbedCasts(expr.index, ctx);
      break;
    case 'call':
      expr.args.forEach((arg) => markAbsorbedCasts(arg, ctx));
      break;
    case 'ternary':
      markAbsorbedCasts(expr.cond, ctx);
      markAbsorbedCasts(expr.then, ctx);
      markAbsorbedCasts(expr.else, ctx);
      break;
    case 'assign':
      markAbsorbedCasts(expr.target, ctx);
      markAbsorbedCasts(expr.value, ctx);
      break;
    default:
      break;
  }
}

/** 语句级的 cast 遍历（循环头、体、声明初值都算）。 */
function markAbsorbedCastsIn(stmt: CStmt | null | undefined, ctx: MappingCtx): void {
  if (!stmt) return;
  switch (stmt.kind) {
    case 'compound':
      stmt.body.forEach((each) => markAbsorbedCastsIn(each, ctx));
      break;
    case 'decl':
      stmt.decls.forEach((decl) => markAbsorbedCasts(decl.init as CExpr | null, ctx));
      break;
    case 'expr':
      markAbsorbedCasts(stmt.expr, ctx);
      break;
    case 'for':
      markAbsorbedCastsIn(stmt.init, ctx);
      markAbsorbedCasts(stmt.cond, ctx);
      markAbsorbedCasts(stmt.incr, ctx);
      markAbsorbedCastsIn(stmt.body, ctx);
      break;
    case 'while':
      markAbsorbedCasts(stmt.cond, ctx);
      markAbsorbedCastsIn(stmt.body, ctx);
      break;
    case 'if':
      markAbsorbedCasts(stmt.cond, ctx);
      markAbsorbedCastsIn(stmt.then, ctx);
      markAbsorbedCastsIn(stmt.alternate, ctx);
      break;
    case 'return':
      markAbsorbedCasts(stmt.expr, ctx);
      break;
    default:
      break;
  }
}

/** 偏移量 → IR：只在读得出 32 位时认（offset 槽是 Number 输入）。 */
function offsetIr(offset: CExpr | null, line: number, ctx: MappingCtx): IrExpr | null {
  if (!offset) return { kind: 'num', value: '0', line };
  if (wideOfExpr(offset, ctx)) return null;
  return cexprToIr(offset, ctx);
}

/** 宽度 → 加载 / 存储的 IR 节点名：2 / 4 / 8 字节各对应一族块。 */
function loadNode(width: Width): 'int16load' | 'int32load' | 'int64load' {
  if (width === 8) return 'int64load';
  return width === 4 ? 'int32load' : 'int16load';
}

function storeNode(width: Width): 'int16store' | 'int32store' | 'int64store' {
  if (width === 8) return 'int64store';
  return width === 4 ? 'int32store' : 'int16store';
}

export interface ByteAccessMatch {
  ir: IrStmt[];
  /** 这一段识别吃掉了多少条 C 语句（加载：声明 + 循环或 W 条赋值；存储：循环或 W 条赋值）。 */
  consumed: number;
}

/** 把一段语句的 AST 足迹并进 `dropped`；`subtract` 是被 represented 成块的赋值条数。 */
function absorbDropped(body: CStmt[], ctx: MappingCtx, stats: MapStats, subtract: number): void {
  const dropped = countStatement(body[0]);
  for (const each of body.slice(1)) mergeConstructCounts(dropped, countStatement(each));
  dropped.assignments -= subtract;
  body.forEach((each) => markAbsorbedCastsIn(each, ctx));
  mergeConstructCounts(stats.dropped, dropped);
}

/** 在语句序列的 `index` 处尝试识别一段字节序加载 / 存储；认不出返回 null。 */
export function matchByteAccess(
  stmts: CStmt[],
  index: number,
  ctx: MappingCtx,
  stats: MapStats,
): ByteAccessMatch | null {
  const stmt = stmts[index];
  if (!stmt) return null;
  // 加载：`uint64_t v = 0;` / `uint32_t v = 0;` + W 字节循环或 W 条展开赋值。
  if (stmt.kind === 'decl' && stmt.decls.length === 1) {
    const decl = stmt.decls[0];
    if (decl.arraySize != null || decl.initKind !== 'expr' || !isIntLiteral(decl.init as CExpr, 0)) return null;
    const width = widthOfName(decl.type);
    if (!width) return null;
    const next = stmts[index + 1];
    const loop = next?.kind === 'for' ? next : null;
    let hit: { order: Order; list: string; offset: CExpr | null } | null;
    let offset: IrExpr | null;
    let body: CStmt[];
    if (loop) {
      const loopHit = matchLoad(loop, decl.name, width);
      if (!loopHit) return null;
      hit = loopHit;
      offset = offsetIr(loopHit.offset, stmt.line, ctx);
      body = [loop];
    } else {
      hit = matchExpandedLoad(stmts, index + 1, decl.name, width);
      if (!hit) return null;
      offset = offsetIr(hit.offset, stmt.line, ctx);
      body = stmts.slice(index + 1, index + 1 + width);
      if (body.length !== width) return null;
    }
    if (!hit || !isByteList(ctx, hit.list) || !offset) return null;
    // 被吃掉的那条声明仍要给后面的 `return v;` 登记类型。
    ctx.declaredTypes.set(decl.name, decl.type);
    // V1：整段都不落块，足迹记进 dropped；`v = …` 这一条赋值由 load 赋值承接，扣掉一次。
    absorbDropped(body, ctx, stats, 1);
    const value: IrExpr = {
      kind: loadNode(width),
      order: hit.order,
      list: { kind: 'name', name: hit.list, line: stmt.line },
      offset,
      line: stmt.line,
    };
    return {
      ir: [{ kind: 'assign', target: decl.name, value, line: stmt.line }],
      consumed: 1 + body.length,
    };
  }
  // 存储：循环或 W 条展开赋值。
  if (stmt.kind === 'for') {
    const hit = matchStore(stmt, ctx);
    if (!hit || !isByteList(ctx, hit.list)) return null;
    const offset = offsetIr(hit.offset, stmt.line, ctx);
    if (!offset) return null;
    // V1：整圈循环都不落块，足迹全部记进 dropped。
    absorbDropped([stmt], ctx, stats, 0);
    const store: IrStmt = {
      kind: storeNode(hit.width),
      order: hit.order,
      list: { kind: 'name', name: hit.list, line: stmt.line },
      offset,
      value: { kind: 'name', name: hit.value, line: stmt.line },
      line: stmt.line,
    };
    return { ir: [store], consumed: 1 };
  }
  const store = matchExpandedStore(stmts, index, ctx);
  if (store && isByteList(ctx, store.list)) {
    const body = stmts.slice(index, index + store.width);
    if (body.length !== store.width) return null;
    const offset = offsetIr(store.offset, stmt.line, ctx);
    if (!offset) return null;
    absorbDropped(body, ctx, stats, 0);
    const node: IrStmt = {
      kind: storeNode(store.width),
      order: store.order,
      list: { kind: 'name', name: store.list, line: stmt.line },
      offset,
      value: { kind: 'name', name: store.value, line: stmt.line },
      line: stmt.line,
    };
    return { ir: [node], consumed: store.width };
  }
  return null;
}
