/**
 * C 线 C3.29 / C3.30 / C3.31 / C3.33：把字节序读取 / 写入**摊平**成连续赋值的形式。
 *
 * 循环写法见 `byte-access.ts`（C3.28 / C3.30 / C3.33）。有些参考实现为避开循环边界检查，直接写死：
 *
 *   64 位（8 条）  v = (v << 8) | p[0]; … v = (v << 8) | p[7];
 *                 v |= (uint64_t)p[0]; … v |= (uint64_t)p[7] << 56;
 *                 p[0] = (uint8_t)(v >> 56); … p[7] = (uint8_t)v;
 *   32 位（4 条）  v = (v << 8) | p[0]; … v = (v << 8) | p[3];
 *                 v |= (uint32_t)p[0]; … v |= (uint32_t)p[3] << 24;
 *                 p[0] = (uint8_t)(v >> 24); … p[3] = (uint8_t)v;
 *   16 位（2 条）  v = (v << 8) | p[0]; v = (v << 8) | p[1];
 *                 v |= (uint16_t)p[0]; v |= (uint16_t)p[1] << 8;
 *                 p[0] = (uint8_t)(v >> 8); p[1] = (uint8_t)v;
 *
 * 带偏移的写法同样认（C3.31）：`p[off + 0] … p[off + 3]`，要求每条用的是**同一个** `off`
 * 表达式，且 `off` 读得出 32 位（offset 槽是 Number 输入）。
 *
 * 判据只认规范形态：第 k 条的下标必须升序对得上序号（正好搬 `p[k]` / `p[off + k]`），位序由
 * 整段一起判定（BE 位移递减 `8 * (W-1) - 8k`、LE 递增 `8k`，两者不会混），加载的累积变量已在
 * 调用方判过「声明并归零」。16 位累积赋值上由 C3.8 合成的窄化 `cast` 先剥掉再看位形；
 * 差一点就整段不认，交回普通映射。
 */

import type { MappingCtx } from './ir-ctx';
import {
  type ByteIndex,
  type Order,
  type Width,
  constEval,
  indexSpec,
  isByteCast,
  isIntLiteral,
  shapeKey,
  uncast,
  widthOfName,
} from './byte-shared';
import type { CExpr, CStmt } from './types';

interface LoadHit extends ByteIndex {
  order: Order;
}

interface StoreHit extends ByteIndex {
  value: string;
  shift: number;
}

/** LE 展开加载的一项：`p[k] << (8 * k)`；k = 0 时允许省掉位移（`v |= (uint32_t)p[0];`）。 */
function expandedLeShift(expr: CExpr, k: number): LoadHit | null {
  if (expr.kind === 'bin' && expr.op === '<<') {
    if (constEval(expr.right) !== 8 * k) return null;
    const byte = indexSpec(uncast(expr.left), k);
    return byte ? { order: 'LE', ...byte } : null;
  }
  if (k !== 0) return null;
  const byte = indexSpec(uncast(expr), 0);
  return byte ? { order: 'LE', ...byte } : null;
}

/** 展开加载的值：`(v << 8) | p[k]`（BE）或 `v | (uint32_t)p[k] << (8 * k)`（LE）。 */
function expandedLoadValue(expr: CExpr, k: number, acc: string): LoadHit | null {
  if (expr.kind !== 'bin' || expr.op !== '|') return null;
  const shifted = expr.left;
  // BE：`(v << 8) | p[k]`。
  if (shifted.kind === 'bin' && shifted.op === '<<' && isIntLiteral(shifted.right, 8)
    && shifted.left.kind === 'ident' && shifted.left.name === acc) {
    const byte = indexSpec(uncast(expr.right), k);
    return byte ? { order: 'BE', ...byte } : null;
  }
  // LE：`v | (uint32_t)p[k] << (8 * k)`。
  if (shifted.kind === 'ident' && shifted.name === acc) return expandedLeShift(expr.right, k);
  return null;
}

/** 展开加载的第 k 条语句 → 字节序、列表与偏移；`|=` 与 `= v | …` 两种写法同判。 */
function expandedLoadStmt(stmt: CStmt | undefined, k: number, acc: string): LoadHit | null {
  if (!stmt || stmt.kind !== 'expr' || stmt.expr.kind !== 'assign') return null;
  const assign = stmt.expr;
  if (assign.target.kind !== 'ident' || assign.target.name !== acc) return null;
  // 16 位累积变量是窄类型：解析层会给累积赋值包一层隐式窄化转换（C3.8 合成 cast），
  // 先剥掉再看位形；那层转换由整段识别承接（`byte-access.ts` 的认领）。
  const value = uncast(assign.value);
  if (assign.op === '|=') return expandedLeShift(value, k);
  if (assign.op !== '=') return null;
  return expandedLoadValue(value, k, acc);
}

/** 偏移同构的判据：每条都得是同一个表达式（忽略行号）。 */
function offsetKeyOf(offset: CExpr | null): string {
  return offset ? shapeKey(offset) : '';
}

/** `width` 条连续赋值整体 → 展开加载；位序、下标、位移、偏移四者同时对得上才认。 */
export function matchExpandedLoad(
  stmts: CStmt[],
  start: number,
  acc: string,
  width: Width,
): LoadHit | null {
  const first = expandedLoadStmt(stmts[start], 0, acc);
  if (!first) return null;
  const offsetKey = offsetKeyOf(first.offset);
  for (let k = 1; k < width; k += 1) {
    const hit = expandedLoadStmt(stmts[start + k], k, acc);
    if (!hit || hit.order !== first.order || hit.list !== first.list) return null;
    if (offsetKeyOf(hit.offset) !== offsetKey) return null;
  }
  return first;
}

/** 展开存储的第 k 条：`p[k] = (uint8_t)(v >> shift)`；位移由整段判定 BE 还是 LE。 */
function expandedStoreStmt(stmt: CStmt | undefined, k: number): StoreHit | null {
  if (!stmt || stmt.kind !== 'expr' || stmt.expr.kind !== 'assign') return null;
  const assign = stmt.expr;
  if (assign.op !== '=' || assign.target.kind !== 'index') return null;
  const target = indexSpec(assign.target, k);
  if (!target || !isByteCast(assign.value)) return null;
  const inner = uncast(assign.value);
  if (inner.kind === 'ident') return { ...target, value: inner.name, shift: 0 };
  if (inner.kind !== 'bin' || inner.op !== '>>' || inner.left.kind !== 'ident') return null;
  const shift = constEval(inner.right);
  if (shift == null) return null;
  return { ...target, value: inner.left.name, shift };
}

/**
 * `width` 条连续赋值整体 → 展开存储；BE 位移递减 `8 * (W-1) - 8k`、LE 递增 `8k`。
 * 宽度由写入值的声明类型决定（`uint64_t` 8 个字节、`uint32_t` 4 个），别的类型不认。
 */
export function matchExpandedStore(
  stmts: CStmt[],
  start: number,
  ctx: MappingCtx,
): { order: Order; list: string; offset: CExpr | null; value: string; width: Width } | null {
  const first = expandedStoreStmt(stmts[start], 0);
  if (!first) return null;
  const width = widthOfName(ctx.declaredTypes.get(first.value));
  if (!width) return null;
  const offsetKey = offsetKeyOf(first.offset);
  const hits = [first];
  for (let k = 1; k < width; k += 1) {
    const hit = expandedStoreStmt(stmts[start + k], k);
    if (!hit) return null;
    hits.push(hit);
  }
  const { list, value } = first;
  if (!hits.every((hit) => hit.list === list && hit.value === value)) return null;
  if (!hits.every((hit) => offsetKeyOf(hit.offset) === offsetKey)) return null;
  const beLast = 8 * (width - 1);
  if (hits.every((hit, k) => hit.shift === beLast - 8 * k)) {
    return { order: 'BE', list, offset: first.offset, value, width };
  }
  if (hits.every((hit, k) => hit.shift === 8 * k)) {
    return { order: 'LE', list, offset: first.offset, value, width };
  }
  return null;
}
