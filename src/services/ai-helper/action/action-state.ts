/**
 * 校验过程中在动作之间传递的状态。
 *
 * 它是**一次校验的局部账本**，不是长期状态：记录已经声明过的局部 id、画布上已有块的类型、
 * 允许写的文件清单，以及到目前为止收集到的问题。动作按顺序处理，所以「只能引用前面声明过的
 * 块」这条规则由这里的 `localIds` 加当前下标共同表达。
 */

import type { BlockCatalog } from './schema';
import type { ProposalProblem } from './problems';

export interface ActionState {
  /** 原始动作数组：解析 `$id` 时要回看被引用的那一条。 */
  readonly actions: readonly unknown[];
  /** 局部 id → 声明它的动作下标。 */
  readonly localIds: Map<string, number>;
  /** 画布已有块 id → 块类型。 */
  readonly existing: Map<string, string>;
  readonly catalog: BlockCatalog;
  /** `file.write` 允许写的相对路径。 */
  readonly allowedFiles: readonly string[];
  /** 可回查的定位串集合；null 表示调用方没有提供，只核形状。 */
  readonly knownLocators: ReadonlySet<string> | null;
  readonly problems: ProposalProblem[];
}
