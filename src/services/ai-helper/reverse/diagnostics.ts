/**
 * 两条反解析路径共用的诊断文案（模板路径 `core/` 与 AST 路径 `ast/`）。
 *
 * 同一段代码在两条路径上必须说同一句话：面板只显示文本时，措辞不同会让用户以为遇到两个
 * 问题。文案里一律写清**缺的是哪个原语**或**哪条限制还没实现**，而不是笼统的「不支持」。
 */

/**
 * 推导式只在「简单变量赋值的右侧」展开成「空列表 + 循环 + append」。
 *
 * 展开成三条语句后就没有值了（结果是就地追加进目标变量的），所以放在 return、函数实参、
 * 嵌套表达式或二元表达式的一部分时没有对应的块结构——这不是「缺原语」，是落点限制。
 */
export const COMP_ASSIGN_ONLY =
  '推导式只支持放在简单变量赋值右侧（target = [表达式 for 变量 in ...]）：展开成「空列表 + 循环 + append」后没有值，放进 return 或其它表达式里没有对应的块结构';

/**
 * 多个生成器 / 多个 if 的嵌套展开还没实现。
 *
 * 生成器全是字面量 range 且没有 if 时仍是静态笛卡尔积（既有行为）；其余多生成器形态要
 * 展开成嵌套循环，本轮只做了单生成器，所以报出来而不是硬凑。
 */
export const COMP_NESTED =
  '多生成器嵌套展开未实现：生成器多于一个且不全是「字面量 range、无 if」时，需要展开成嵌套循环（含 if 时还要在每层循环体里加条件），本轮只支持单生成器推导式';

/**
 * 非 Python 形态（B 线 B1b）：整份文件短路成零块时的那一条诊断。
 *
 * 面板另有一句提示（`codeToWorkspaceUnsupportedJs`），但服务层的诊断本身不能留空：
 * 脚本、导出与其它调用方只看 `state.diagnostics`，空文本等于「什么也没说」。
 * 首行源码作为 `text`（与解析期诊断的 snippet 口径一致），这句话作为 `detail`。
 */
export function nonPythonSourceMessage(language: string): string {
  const label = language === 'javascript' ? 'JavaScript' : language;
  return `这段代码是 ${label} 形态：反解析只承接本平台生成的 Python 与 C 子集，不会载入任何块`;
}

/** 生成器分句本身认不出：只支持「单个变量 in range(...) 或 列表表达式」这一种形态。 */
export const COMP_GENERATOR =
  '推导式的生成器只支持「变量 in range(...)」或「变量 in 列表表达式」，且只支持单个循环变量';

/** 展开后的项数超过列表块上限（只对静态展开生效；动态展开由循环次数决定）。 */
export const compTooLong = (count: number): string => `推导式展开后过长（${count} 项，上限 64）`;

/** range 的参数个数超出块模型：一参走 ctrl_iterate，两/三参（步长 1）走 ctrl_range。 */
export const RANGE_ARITY =
  'range 只接 1–3 个参数：循环块只有「次数」（ctrl_iterate）与「起点/独占终点」（ctrl_range）两种形态';

/** 步长不是 1：`ctrl_range` 是 `range(FROM, TO)` 的两参形态，没有步长输入。 */
export const RANGE_STEP =
  '只支持步长为 1 的 range：ctrl_range 生成 range(FROM, TO)，块上没有步长输入';

/** 带步长的切片：`arr_slice` 只有起点与长度两个输入。 */
export const SLICE_STEP = '带步长的切片没有对应块：arr_slice 只有起点与长度，没有步长';

/** 切片终点小于起点（两个字面量）：块要求长度非负，而 Python 返回空列表。 */
export const SLICE_LENGTH = '切片终点小于起点：arr_slice 的长度必须非负，Python 返回空列表';

/** 切片起终点一正一负（两个字面量）：负起点会先按长度归一，`j - i` 不再是元素个数。 */
export const SLICE_SIGN =
  '切片起终点一正一负：arr_slice 的负起点会先按长度归一，`j - i` 不再是元素个数';

/**
 * 两参切片里至少一端不是字面量：长度只能写成 `j - i`。
 *
 * `j - i` 只在两端**同号**时是元素个数；两端异号时负起点会先按长度归一（例如
 * `a[-2:j]`，运行期 `j = 3`：Python 得 `a[len-2:3]`，`j - i` 却把起点当成了 -2），块与原文
 * 语义不同。反向解析没有运行期的符号判定，所以出块但必须记一条 `semantic-drift`。
 */
export const SLICE_DYNAMIC_SIGN =
  '两参切片至少一端不是字面量：负起点会先按长度归一，`j - i` 在两端异号时不再是元素个数（缺运行期的符号判定），块出来的语义可能与原文不同';
