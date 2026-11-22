/**
 * C AST → IR 的全局声明层：全局数组 / 常量表 / 标量初值。
 *
 * 从 `ir.ts` 拆出来只为守住单文件 500 行上限（C3.45 加完 `memset` 的归一计数后那个文件 512 行）。
 * 这一层只认识顶层声明与表数据，不碰语句与表达式控制流；`ir.ts` 单向导入它，不反向。
 */

import type { IrExpr, IrStmt } from '../ast/ir';
import { MAX_LIST_ITEMS } from '../ast/ir-shared';
import { sboxAssignFrom } from './ir-decl';
import { normalizeInitElements, shapeOfArray } from './init-values';
import type { MapStats, MappingCtx } from './ir-ctx';
import { reportDiag } from './ir-ctx';
import { boolCastIr, cexprToIr } from './ir-expr';
import type { CDecl, CExpr } from './types';
import { isBoolType, wideTypeOf } from './wide';

/**
 * 一条顶层声明 → IR：数组声明落「全 0 初值 / 列表字面量 / 大表数据块 / S 盒预设」，
 * 标量初值落一条赋值；没有初值的全局标量不产生语句（C 的零初始化由块模型默认值承担）。
 */
export function globalToIr(decl: CDecl, ctx: MappingCtx, stats: MapStats): IrStmt[] {
  ctx.declaredTypes.set(decl.name, decl.type);
  if (decl.pointerAlias) ctx.arraySizes.set(decl.name, null);
  if (decl.arraySize != null) {
    ctx.arraySizes.set(decl.name, decl.arraySize);
    if (decl.initUnsupported) return [];
    const init = decl.init;
    if (init && init.kind === 'initlist') {
      const sbox = sboxAssignFrom(decl.name, init.elements, decl.line);
      if (sbox) {
        stats.declInits += 1;
        return [sbox];
      }
      const normalized = normalizeInitElements(init.elements, decl.type);
      for (const drift of normalized.drifts) {
        reportDiag(ctx, decl.line, 'init-element-narrowing', drift, decl.name, 'semantic-drift');
      }
      if (init.elements.length > MAX_LIST_ITEMS) {
        // C3.19：同局部表——>64 项且元素全是整数字面量时落 `data_int_list`，不整表丢弃。
        if (normalized.values === null) {
          reportDiag(
            ctx,
            decl.line,
            'global-table',
            `全局表 ${decl.name} 有 ${init.elements.length} 项，元素不是整数字面量，表数据不落块`,
            decl.name,
          );
          return [];
        }
        stats.declInits += 1;
        return [{
          kind: 'assign',
          target: decl.name,
          value: {
            kind: 'intList',
            data: normalized.values.join(','),
            shape: shapeOfArray(decl),
            line: decl.line,
          },
          line: decl.line,
        }];
      }
      const items = normalized.exprs.map((element) => cexprToIr(element, ctx));
      if (items.some((item) => item === null)) return [];
      stats.declInits += 1;
      return [{
        kind: 'assign',
        target: decl.name,
        value: { kind: 'list', items: items as IrExpr[], line: decl.line },
        line: decl.line,
      }];
    }
    // C3.19：全局数组不写初值时 C 保证零初始化（static storage），与块模型的「全 0 初值」
    // 逐值相同——不记漂移，也不再像此前那样整条静默丢掉。
    ctx.synthesized += 1;
    if (decl.arraySize > MAX_LIST_ITEMS) {
      return [{
        kind: 'assign',
        target: decl.name,
        value: {
          kind: 'listRepeat',
          item: { kind: 'num', value: '0', line: decl.line },
          count: decl.arraySize,
          line: decl.line,
        },
        line: decl.line,
      }];
    }
    const zeros: IrExpr[] = Array.from({ length: decl.arraySize }, () => ({ kind: 'num', value: '0', line: decl.line }));
    return [{
      kind: 'assign',
      target: decl.name,
      value: { kind: 'list', items: zeros, line: decl.line },
      line: decl.line,
    }];
  }
  if (decl.init && decl.initKind === 'expr') {
    // C3.26：`_Bool` 全局初值同样落「与 0 比较」的 0/1 转换。
    const value = isBoolType(decl.type)
      ? boolCastIr(decl.init as CExpr, ctx)
      : cexprToIr(decl.init as CExpr, ctx, wideTypeOf(ctx, decl.type, decl.line));
    if (!value) return [];
    stats.declInits += 1;
    return [{ kind: 'assign', target: decl.name, value, line: decl.line }];
  }
  return [];
}
