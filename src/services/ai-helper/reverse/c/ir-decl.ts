/**
 * C AST → IR 的声明层：标准 S 盒表的识别与全局/局部数组声明的映射。
 *
 * 从 `ir.ts` 拆出来只为守住单文件 500 行上限（C3.11 加完「大数组零初值」后那个文件 512 行）。
 * 这一层只认识声明与表数据，不碰语句与表达式控制流；`ir.ts` 单向导入它，不反向。
 */

import type { IrExpr, IrStmt } from '../ast/ir';
import { SBOX_PRESETS } from '@cc/constants/sbox-presets';
import { MAX_LIST_ITEMS } from '../ast/ir-shared';
import { normalizeInitElements, shapeOfArray } from './init-values';
import { MAX_ARRAY_ELEMENTS } from './syntax';
import { boolCastIr, cexprToIr } from './ir-expr';
import { reportDiag } from './ir-ctx';
import type { MapStats, MappingCtx } from './ir-ctx';
import type { CDecl, CExpr } from './types';
import { isBoolType, wideTypeOf } from './wide';

/** 标准 S 盒表的长度：`sbox` 块是 16×16 网格，生成 1D 时正好 256 项。 */
const SBOX_TABLE_SIZE = 256;

/**
 * 256 项字节表是否与某个已登记标准表**逐字节相同**（C3.4）。
 *
 * 判据只有字节相等这一条：相同就说明这张表就是标准里那张表，落 `sbox` 预设块不是猜；
 * 差一个字节、含非整数字面量、长度不是 256 都返回 null，交回原有口径（列表上限诊断）。
 */
function matchedSboxPreset(elements: CExpr[]): string | null {
  if (elements.length !== SBOX_TABLE_SIZE) return null;
  const bytes: string[] = [];
  for (const element of elements) {
    if (element.kind !== 'num') return null;
    if (!Number.isInteger(element.value) || element.value < 0 || element.value > 255) return null;
    bytes.push(element.value.toString(16).padStart(2, '0'));
  }
  const joined = bytes.join(',');
  for (const [name, table] of Object.entries(SBOX_PRESETS)) {
    if (table.join(',') === joined) return name;
  }
  return null;
}

/** 表声明 → 「赋值给变量」的 IR；不是标准表时返回 null，由调用方按原口径处理。 */
export function sboxAssignFrom(name: string, elements: CExpr[], line: number): IrStmt | null {
  const preset = matchedSboxPreset(elements);
  if (!preset) return null;
  return { kind: 'assign', target: name, value: { kind: 'sboxTable', preset, line }, line };
}

export function declsToIr(decls: CDecl[], ctx: MappingCtx, stats: MapStats): IrStmt[] {
  const out: IrStmt[] = [];
  for (const decl of decls) {
    // C3.21：声明类型先登记，体内对它的读写才知道要不要落 64 位块。
    // 指针别名（`T *p = buf`）是列表型变量，不能当 64 位标量。
    ctx.declaredTypes.set(decl.name, decl.type);
    if (decl.pointerAlias) ctx.arraySizes.set(decl.name, null);
    if (decl.nestedDims && decl.nestedDims.length >= 2) {
      // C3.43：结构体数组/嵌套结构体是「列表的列表」。最内层每个元素各生成一个
      // `listRepeat`（`[0] * N`），外层用 `list` 拼起来——不能用 `[inner] * K`，
      // 那在 Python 里是 K 个同一个列表的引用，写一个会改全部。
      const dims = decl.nestedDims;
      const outer = dims[0];
      if (decl.initUnsupported) continue;
      // 分配前守绝对元素上限：`poly a[1000000000]` 这类声明若走到这里，`build(0)` 会先
      // 按外层维度分配十亿个槽位。解析层已在声明处拒绝，这一道是给直接调用 `cToIr` 的
      // 路径兜底——超限不分配，留一条与解析层同风格的诊断。
      const totalSlots = dims.reduce((product, dim) => product * dim, 1);
      if (totalSlots > MAX_ARRAY_ELEMENTS) {
        reportDiag(
          ctx,
          decl.line,
          'struct-array-too-large',
          `结构体数组 ${decl.name} 元素过多（${totalSlots}，上限 ${MAX_ARRAY_ELEMENTS}），不落块`,
          decl.name,
        );
        continue;
      }
      if (decl.init != null) {
        reportDiag(
          ctx,
          decl.line,
          'struct-array-init',
          `结构体数组 ${decl.name} 的初值不在子集里，块模型按全 0 初值生成`,
          decl.name,
          'semantic-drift',
        );
      }
      const build = (level: number): IrExpr => {
        if (level === dims.length - 1) {
          return {
            kind: 'listRepeat',
            item: { kind: 'num', value: '0', line: decl.line },
            count: dims[level],
            line: decl.line,
          };
        }
        return {
          kind: 'list',
          items: Array.from({ length: dims[level] }, () => build(level + 1)),
          line: decl.line,
        };
      };
      out.push({
        kind: 'assign',
        target: decl.name,
        value: build(0),
        line: decl.line,
      });
      ctx.synthesized += 1;
      reportDiag(
        ctx,
        decl.line,
        'uninit-array',
        `局部结构体数组 ${decl.name}[${outer}] 在 C 里未初始化，块模型按全 0 初值生成`,
        decl.name,
        'semantic-drift',
      );
      continue;
    }
    if (decl.arraySize != null) {
      ctx.arraySizes.set(decl.name, decl.arraySize);
      // C3.17：花括号与维度没有逐层对齐的初值不落块——既不能猜成别的值，也不能落成
      // 「按全 0 初值」的漂移文案（C 里那是给定值，不是 indeterminate）。
      if (decl.initUnsupported) continue;
      const init = decl.init;
      if (init && init.kind === 'initlist') {
        const sbox = sboxAssignFrom(decl.name, init.elements, decl.line);
        if (sbox) {
          out.push(sbox);
          stats.declInits += 1;
          continue;
        }
        const normalized = normalizeInitElements(init.elements, decl.type);
        for (const drift of normalized.drifts) {
          reportDiag(ctx, decl.line, 'init-element-narrowing', drift, decl.name, 'semantic-drift');
        }
        if (init.elements.length > MAX_LIST_ITEMS) {
          // C3.19：超过列表字面量上限、元素全是整数字面量的表落 `data_int_list`——数据不进画布，
          // 十进制原文进 extraState（>2^53 也不丢精度），生成代码仍是扁平列表。
          if (normalized.values === null) {
            reportDiag(
              ctx,
              decl.line,
              'local-table',
              `局部表 ${decl.name} 有 ${init.elements.length} 项，元素不是整数字面量，不落块`,
              decl.name,
            );
            continue;
          }
          out.push({
            kind: 'assign',
            target: decl.name,
            value: {
              kind: 'intList',
              data: normalized.values.join(','),
              shape: shapeOfArray(decl),
              line: decl.line,
            },
            line: decl.line,
          });
          stats.declInits += 1;
          continue;
        }
        // C3.26：`_Bool` 数组的初值逐个转换成 0/1（字面量已由 `elementValue` 归一到 0/1，
        // 非字面量元素才需要落转换块）。
        const items = normalized.exprs.map((element) => (
          isBoolType(decl.type) && element.kind !== 'num' ? boolCastIr(element, ctx) : cexprToIr(element, ctx)
        ));
        if (items.some((item) => item === null)) continue;
        out.push({
          kind: 'assign',
          target: decl.name,
          value: { kind: 'list', items: items as IrExpr[], line: decl.line },
          line: decl.line,
        });
        stats.declInits += 1;
        continue;
      }
      if (decl.arraySize > MAX_LIST_ITEMS) {
        // C3.11：超过列表字面量上限的定长数组不再整条丢弃——`[0] * N` 一个块就够，
        // 与 256 项表落 `sbox` 预设是同一个思路：数据不进画布，语义照旧。
        // 未初始化仍是漂移（C 里是 indeterminate），与 ≤64 项那条文案逐字相同。
        out.push({
          kind: 'assign',
          target: decl.name,
          value: {
            kind: 'listRepeat',
            item: { kind: 'num', value: '0', line: decl.line },
            count: decl.arraySize,
            line: decl.line,
          },
          line: decl.line,
        });
        ctx.synthesized += 1;
        reportDiag(
          ctx,
          decl.line,
          'uninit-array',
          `局部数组 ${decl.name}[${decl.arraySize}] 在 C 里未初始化，块模型按全 0 初值生成`,
          decl.name,
          'semantic-drift',
        );
        continue;
      }
      const zeros: IrExpr[] = Array.from({ length: decl.arraySize }, () => ({ kind: 'num', value: '0', line: decl.line }));
      out.push({
        kind: 'assign',
        target: decl.name,
        value: { kind: 'list', items: zeros, line: decl.line },
        line: decl.line,
      });
      ctx.synthesized += 1;
      reportDiag(
        ctx,
        decl.line,
        'uninit-array',
        `局部数组 ${decl.name}[${decl.arraySize}] 在 C 里未初始化，块模型按全 0 初值生成`,
        decl.name,
        'semantic-drift',
      );
      continue;
    }
    if (decl.initKind === 'expr' && decl.init) {
      // C3.21：初值按声明的 64 位类型映射（`uint64_t x = 0xFFFFFFFFFFFFFFFF` 不经过 Number）。
      // C3.26：`_Bool` 初值落「与 0 比较」的 0/1 转换（`_Bool b = 5;` 是 1，不是 5）。
      const value = isBoolType(decl.type)
        ? boolCastIr(decl.init as CExpr, ctx)
        : cexprToIr(decl.init as CExpr, ctx, wideTypeOf(ctx, decl.type, decl.line));
      if (!value) continue;
      out.push({ kind: 'assign', target: decl.name, value, line: decl.line });
      stats.declInits += 1;
    }
  }
  return out;
}
