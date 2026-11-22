/**
 * 花括号初始值的摊平（C3.17）：`T a[H][W] = {{1, 2}, {3, 4}}` 按 C 的行主序摊成
 * 一维 `{1, 2, 3, 4}`。
 *
 * 判据只有一条：花括号必须与声明维度**逐层对齐**（第 1 层花括号给第 1 维、第 2 层给第 2 维……）。
 * 对齐时摊平是逐值等价的改写——C 里 `T a[H][W]` 就是 H*W 个连续元素，`a[r][c]` 与
 * `a[r*W + c]` 是同一个左值；缺的元素按 C 的规则补 0（C11 6.7.9p21：未显式初始化的子对象
 * 按 0 初始化），多的元素按 C 的规则丢弃（gcc 报 `excess elements`，对象只取前面那些）。
 *
 * 花括号与维度没有逐层对齐的「部分省略」（`{1, {2, 3}}`）不在这里猜：C11 6.7.9p20 的规则
 * 要按当前正在初始化的子对象往回找，落成一条诊断、整条初值不落块，比猜错值安全。
 */

import { MAX_ARRAY_ELEMENTS } from './syntax';
import type { CExpr, InitGroup } from './types';

export type InitIssueCode = 'init-brace-mixed' | 'init-excess' | 'init-brace-depth' | 'init-too-large';

export interface InitIssue {
  code: InitIssueCode;
  message: string;
  line: number;
}

export interface FlattenedInit {
  /** 摊平后的一维元素（长度 = 各维乘积）；`null` 表示形状不可解释，初值整条不落块。 */
  elements: CExpr[] | null;
  issues: InitIssue[];
}

/** 花括号冗余包裹单个标量（C 允许 `{x}` 包一个数组元素）：逐层剥到只剩一个标量。 */
function unwrapScalar(element: CExpr | InitGroup): CExpr | null {
  if (element.kind !== 'initgroup') return element;
  if (element.elements.length !== 1) return null;
  return unwrapScalar(element.elements[0] as CExpr | InitGroup);
}

/** 顶层出现嵌套花括号；默认口径（不开摊平）据此说清「需要工作区入口」。 */
export function hasNestedGroups(group: InitGroup): boolean {
  return group.elements.some((element) => element.kind === 'initgroup');
}

export function flattenInitializer(group: InitGroup, dims: readonly number[]): FlattenedInit {
  const issues: InitIssue[] = [];
  if (dims.length === 0) {
    return {
      elements: null,
      issues: [{ code: 'init-brace-mixed', message: '声明维度为空，无法摊平初始值', line: group.line }],
    };
  }
  const total = dims.reduce((product, dim) => product * dim, 1);
  // 分配前先守绝对元素上限：`int a[46340][46340] = {1}` 的 dims 乘积能到二十多亿，
  // 只判 `<= 0x7fffffff` 会在这里直接分配巨量槽位。超限与形状不可解释同一口径——整条初值
  // 不落块、留一条诊断，不猜一个更小的形状。
  if (total > MAX_ARRAY_ELEMENTS) {
    return {
      elements: null,
      issues: [{
        code: 'init-too-large',
        message: `初始值摊平后 ${total} 项，超过上限 ${MAX_ARRAY_ELEMENTS}，初值不落块`,
        line: group.line,
      }],
    };
  }
  const flat: Array<CExpr | null> = Array.from({ length: total }, () => null);

  /** 从 `start` 起填一个形状为 `dims[level..]` 的子对象；形状不可解释时返回 false。 */
  const fill = (elements: Array<CExpr | InitGroup>, level: number, start: number): boolean => {
    const width = dims[level] as number;
    // 本层元素占 `cell` 个标量（最后一层是 1）；本层整块占 `size` 个标量。
    const cell = dims.slice(level + 1).reduce((product, dim) => product * dim, 1);
    const size = width * cell;
    let cursor = start;
    for (const element of elements) {
      if (element.kind === 'initgroup' && level < dims.length - 1) {
        // 一组花括号初始化一个子对象；C 的省略规则要求它落在该层的子对象边界上。
        const offset = cursor - start;
        if (offset >= size) {
          issues.push({
            code: 'init-excess',
            message: '初始值花括号组比声明维度多：多出的组按 C 的规则丢弃',
            line: element.line,
          });
          break;
        }
        if (offset % cell !== 0) {
          issues.push({
            code: 'init-brace-mixed',
            message: '初始值花括号与声明维度没有逐层对齐（部分省略），摊平没有确定的对应关系',
            line: element.line,
          });
          return false;
        }
        if (!fill(element.elements, level + 1, cursor)) return false;
        cursor += cell;
        continue;
      }
      // 标量（或末层冗余包裹单值的花括号）：按 C 的行主序填下一个位置。
      const scalar = element.kind === 'initgroup' ? unwrapScalar(element) : element;
      if (scalar === null) {
        issues.push({
          code: 'init-brace-depth',
          message: `第 ${level + 1} 维的元素应是单个值，实际是一组 ${(element as InitGroup).elements.length} 项的花括号`,
          line: element.line,
        });
        return false;
      }
      if (cursor - start >= size) {
        issues.push({
          code: 'init-excess',
          message: '初始值元素比声明维度多：多出的元素按 C 的规则丢弃（gcc 报 excess elements）',
          line: scalar.line,
        });
        break;
      }
      flat[cursor] = scalar;
      cursor += 1;
    }
    return true;
  };

  if (!fill(group.elements, 0, 0)) return { elements: null, issues };
  // 没有写到的位置按 C 的规则补 0（行尾、整行、甚至整片都可以省略）。
  const zero: CExpr = { kind: 'num', value: 0, text: '0', line: group.line };
  return { elements: flat.map((item) => item ?? zero), issues };
}
