/**
 * Python AST → IR 的公共底座（类型、运算表、节点读取小工具）。
 *
 * 拆出来只为守住「单文件 ≤ 500 行」：表达式与语句两块都要用这些工具，放在任何一边都会
 * 让另一边反向依赖。这里不含转换逻辑，改动风险低。
 */

import type { AstNode } from './dump';
import type { PrimitiveCall, PrimitiveIndex } from '../primitive-calls';

/** 一条不支持节点的诊断：`text` 是原文片段，`detail` 是为什么翻不了。 */
export interface IrDiag {
  text: string;
  line?: number;
  detail: string;
  /** 机器可读的诊断码（C 路用它钉 V4 清单；Python 路可留空）。 */
  code?: string;
  /**
   * `semantic-drift`：块已经出来了，但块模型的语义与原文不同（按位运算被强制 uint32、
   * range 的空区间会倒序执行）。与 `unsupported` 分开，面板才不会把它显示成「未识别」。
   */
  reason?: 'unsupported' | 'semantic-drift';
}

export type IrBinOp =
  | 'ADD'
  | 'MINUS'
  | 'MULTIPLY'
  | 'DIVIDE'
  | 'POWER'
  | 'MOD'
  | 'BIT_AND'
  | 'BIT_OR'
  | 'BIT_XOR'
  | 'SHL'
  | 'SHR';

export type IrCompareOp = 'EQ' | 'NEQ' | 'LT' | 'LTE' | 'GT' | 'GTE';

export type IrExpr =
  | { kind: 'num'; value: string; line?: number }
  | { kind: 'str'; value: string; line?: number }
  | { kind: 'bool'; value: boolean; line?: number }
  | { kind: 'none'; line?: number }
  | { kind: 'name'; name: string; line?: number }
  | { kind: 'binop'; op: IrBinOp; left: IrExpr; right: IrExpr; line?: number }
  | { kind: 'neg'; operand: IrExpr; line?: number }
  | { kind: 'not'; operand: IrExpr; line?: number }
  /**
   * 32 位按位取反（C 线 C3.15）：`bit_not32` 块。取值口径是「32 位无符号位型」——
   * C 的 `~` 对 int 给出负值，位型相同；只有把结果当有符号数用（与负数比较、有符号
   * 右移 / 除法 / 取模、打印）时不同，映射层逐处记 `semantic-drift`。Python 路不产出。
   */
  | { kind: 'bitnot'; operand: IrExpr; line?: number }
  | { kind: 'compare'; op: IrCompareOp; left: IrExpr; right: IrExpr; line?: number }
  | { kind: 'boolop'; op: 'AND' | 'OR'; left: IrExpr; right: IrExpr; line?: number }
  | { kind: 'call'; name: string; args: IrExpr[]; line?: number }
  /** 已知原语调用：块类型与输入槽在 IR 里就固定下来，`blocks.ts` 直接按槽接线。 */
  | { kind: 'primitive'; primitive: PrimitiveCall; args: IrExpr[]; line?: number }
  | { kind: 'list'; items: IrExpr[]; line?: number }
  /**
   * `[item] * count`：原生 `lists_repeat` 块（Python 生成就是 `[0] * 176`）。
   *
   * C 路用它给「超过列表字面量上限的定长数组」合成零初值（C3.11）：`uint8_t rk[176]` 在 C 里
   * 是一段连续内存，写成 176 项字面量既超 `MAX_LIST_ITEMS` 也让画布没法看，而 `[0] * 176`
   * 一个块就够，逐值等价。Python 路不产出这个节点。
   */
  | { kind: 'listRepeat'; item: IrExpr; count: number; line?: number }
  /**
   * 与已登记标准表**逐字节相同**的 256 项字节表（C 线 C3.4）：直接落一个 `sbox` 块，
   * 不走 `lists_create_with`。判据是字节相等而不是「看起来像 S 盒」，所以表名可追溯；
   * 不一致的 256 项表仍按列表上限留诊断，不猜。
   */
  | { kind: 'sboxTable'; preset: string; line?: number }
  /**
   * 超过列表字面量上限、元素全是整数字面量的表（C3.19）：落既有 `data_int_list` 块，数据以
   * **十进制文本**进 `extraState`，不经过 `Number`——>2^53 的 `uint64_t` 表也不丢精度。
   * `shape` 只是展示与自洽校验用的元数据，生成代码始终是扁平列表。
   */
  | { kind: 'intList'; data: string; shape: string; line?: number }
  | { kind: 'index'; value: IrExpr; at: IrExpr; line?: number }
  /**
   * 64 位整数字面量（C 线 C3.21）：`value` 是规范十进制原文，落 `u64_number` / `i64_number`
   * 的 `NUM` 字段。不经过 `Number`——`0xFFFFFFFFFFFFFFFF` 逐字保留为
   * `18446744073709551615`。Python AST 路不产出这个节点。
   */
  | { kind: 'int64'; value: string; signed: boolean; line?: number }
  /** 64 位算术/位运算：`op` 是块字段值（`ADD` / `SUB` / `MUL` / `DIV` / `MOD` / `AND` / `OR` / `XOR` / `SHL` / `SHR`）。 */
  | { kind: 'int64op'; op: string; signed: boolean; left: IrExpr; right: IrExpr; line?: number }
  /** 64 位按位取反（`~`）：`u64_not` / `i64_not`。 */
  | { kind: 'int64not'; signed: boolean; value: IrExpr; line?: number }
  /** 64 位比较：`u64_compare` / `i64_compare`；`op` 与 `logic_compare` 的字段值同名。 */
  | { kind: 'int64compare'; op: IrCompareOp; signed: boolean; left: IrExpr; right: IrExpr; line?: number }
  /**
   * 显式宽度转换（C3.21）：32 位 `number` ↔ `u64` / `i64`，以及有无符号位型重解释。
   * 转换只走这一种节点，生成器侧对应 `u64_from_u32` / `u32_from_u64` / `i64_from_i32` /
   * `i32_from_i64` / `u64_from_i64` / `i64_from_u64` 六个块。
   */
  | { kind: 'int64conv'; from: 'number' | 'u64' | 'i64'; to: 'number' | 'u64' | 'i64'; value: IrExpr; line?: number }
  /**
   * 64 位字节序加载（C 线 C3.28）：手写的 `for (i = 0; i < 8; i++) v = (v << 8) | p[i]`
   * 这类循环整段认出来，落 `u64_load` 一块。只由 C 路产出，Python AST 路不产出。
   */
  | { kind: 'int64load'; order: 'BE' | 'LE'; list: IrExpr; offset: IrExpr; line?: number }
  /**
   * 32 位字节序加载（C 线 C3.30）：`for (i = 0; i < 4; i++) v = (v << 8) | p[i]` 或摊平的
   * 4 条赋值整段认出来，落 `u32_load` 一块（值域 `[0, 2^32)`，在块模型里是 `Number`）。
   */
  | { kind: 'int32load'; order: 'BE' | 'LE'; list: IrExpr; offset: IrExpr; line?: number }
  /**
   * 16 位字节序加载（C 线 C3.33）：`for (i = 0; i < 2; i++) v = (v << 8) | p[i]` 或摊平的
   * 2 条赋值整段认出来，落 `u16_load` 一块（值域 `[0, 2^16)`，在块模型里是 `Number`）。
   */
  | { kind: 'int16load'; order: 'BE' | 'LE'; list: IrExpr; offset: IrExpr; line?: number }
  /** `len(x)`：原生列表长度块（`blocks.ts` 落 `lists_length`，Python 生成就是 `len(...)`）。 */
  | { kind: 'length'; value: IrExpr; line?: number }
  /**
   * `min(max(value, low), high)`：Blockly 原生 `math_constrain`。切片长度用它钳到
   * `[0, len(源)]`，这样 `a[i:]` 的三种起点与 `a[i:j]` 的 `j < i` 都不再会算出负长度；
   * `a[i:j]` 两端异号的残余漂移另报 `SLICE_DYNAMIC_SIGN`。
   */
  | { kind: 'constrain'; value: IrExpr; low: IrExpr; high: IrExpr; line?: number }
  | { kind: 'ifexp'; test: IrExpr; then: IrExpr; otherwise: IrExpr; line?: number }
  /**
   * `floor(x)`：原生 `math_round` 的 ROUNDDOWN（Python 生成 `math.floor(...)`）。C 路用它把
   * 整数除法 `a / b` 落成 `floor(a / b)`——块模型只有真除法，`Rcon[i / Nk]` 这类下标会算出
   * 浮点。C 的整数除法是向零截断，与向下取整只在「有负数且不整除」时不同，映射期另报
   * `int-division` 诊断；Python 路不产出这个节点。
   */
  | { kind: 'floor'; value: IrExpr; line?: number };

export type IrStmt =
  | { kind: 'assign'; target: string; value: IrExpr; line?: number }
  /**
   * `list[at] = value`：C 的下标赋值。落到原生 `lists_setIndex`（0-based，本项目生成器已覆盖），
   * Python 路不产出这种语句（它的下标赋值在 AST 层就不支持），因此是纯增量。
   */
  | { kind: 'setIndex'; list: IrExpr; at: IrExpr; value: IrExpr; line?: number }
  | { kind: 'augassign'; target: string; op: IrBinOp; value: IrExpr; line?: number }
  | { kind: 'call'; name: string; args: IrExpr[]; line?: number }
  /** 64 位字节序存储（C3.28）：`for (i = 0; i < 8; i++) p[i] = (uint8_t)(v >> …)` → `u64_store`。 */
  | { kind: 'int64store'; order: 'BE' | 'LE'; list: IrExpr; offset: IrExpr; value: IrExpr; line?: number }
  /** 32 位字节序存储（C3.30）：4 字节写回 → `u32_store`（值先归一到 `[0, 2^32)`）。 */
  | { kind: 'int32store'; order: 'BE' | 'LE'; list: IrExpr; offset: IrExpr; value: IrExpr; line?: number }
  /** 16 位字节序存储（C3.33）：2 字节写回 → `u16_store`（值先归一到 `[0, 2^16)`）。 */
  | { kind: 'int16store'; order: 'BE' | 'LE'; list: IrExpr; offset: IrExpr; value: IrExpr; line?: number }
  /** 语句位置的已知原语调用（块需要有前驱/后继连接才能进语句链）。 */
  | { kind: 'primitive'; primitive: PrimitiveCall; args: IrExpr[]; line?: number }
  | { kind: 'return'; value: IrExpr | null; line?: number }
  | {
      kind: 'if';
      branches: Array<{ test: IrExpr; body: IrStmt[] }>;
      orelse: IrStmt[];
      line?: number;
    }
  | { kind: 'for'; variable: string; from: IrExpr; to: IrExpr; body: IrStmt[]; line?: number }
  /** 单参数 `range(expr)`：Python「执行 expr 次」，块模型只有 ctrl_iterate 能逐字表达。 */
  | { kind: 'iterate'; variable: string; times: IrExpr; body: IrStmt[]; line?: number }
  /** 两/三参数 `range(a, b)`（步长 1）：`ctrl_range` 的 TO 是独占终点，与 Python 逐字对应。 */
  | { kind: 'range'; variable: string; from: IrExpr; to: IrExpr; body: IrStmt[]; line?: number }
  /** `for x in <列表表达式>`：原生 `controls_forEach`。 */
  | { kind: 'forEach'; variable: string; list: IrExpr; body: IrStmt[]; line?: number }
  /** `LIST.append(VALUE)`：`arr_append`（推导式展开的循环体就是它）。 */
  | { kind: 'append'; list: IrExpr; value: IrExpr; line?: number }
  | { kind: 'while'; test: IrExpr; body: IrStmt[]; line?: number }
  | { kind: 'flow'; flow: 'BREAK' | 'CONTINUE'; line?: number };

export const ARITHMETIC_OPS: Record<string, IrBinOp> = {
  Add: 'ADD',
  Sub: 'MINUS',
  Mult: 'MULTIPLY',
  Div: 'DIVIDE',
  Pow: 'POWER',
  Mod: 'MOD',
  BitAnd: 'BIT_AND',
  BitOr: 'BIT_OR',
  BitXor: 'BIT_XOR',
  LShift: 'SHL',
  RShift: 'SHR',
};

export const COMPARE_OPS: Record<string, IrCompareOp> = {
  Eq: 'EQ',
  NotEq: 'NEQ',
  Lt: 'LT',
  LtE: 'LTE',
  Gt: 'GT',
  GtE: 'GTE',
};

export const MAX_LIST_ITEMS = 64;

export interface Ctx {
  /** 本模块里定义过的函数名：调用这些才有对应的块。 */
  procedures: Set<string>;
  /** 已知原语调用索引（载荷里的块调用形态）。没有载荷时为空，退回到「只认 procedure」。 */
  primitives?: PrimitiveIndex;
  diagnostics: IrDiag[];
  /** 原文按行切开：诊断要把用户看到的那一行还给他。 */
  lines: string[];
  /**
   * 当前作用域里已出现过的名字（形参 + 已处理的赋值/循环变量）。推导式展开时循环变量与它们
   * 重名就要改名：Python 3 的推导式有独立作用域，展开会把循环变量泄漏到外层。
   */
  scope: Set<string>;
}

export function isNode(value: unknown): value is AstNode {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { _?: unknown })._ === 'string'
  );
}

export function child(node: AstNode, key: string): AstNode | null {
  const value = node[key];
  return isNode(value) ? value : null;
}

export function children(node: AstNode, key: string): AstNode[] {
  const value = node[key];
  if (!Array.isArray(value)) return [];
  return value.filter(isNode);
}

/**
 * 三种节点用三种字段名装名字：`Name.id`、`FunctionDef.name`、`arg.arg`。
 * 只读 `id` 会把所有函数当成匿名（§S3 首跑就是这么红的）。
 */
export function nameOf(node: AstNode | null): string {
  if (!node) return '';
  for (const key of ['id', 'name', 'arg']) {
    const value = node[key];
    if (typeof value === 'string') return value;
  }
  return '';
}

export function lineOf(node: AstNode): number | undefined {
  return typeof node.lineno === 'number' ? node.lineno : undefined;
}

/** 原文片段：诊断里必须给出用户写的那一行，而不是我们转出来的描述。 */
export function snippet(ctx: Ctx, node: AstNode): string {
  const start = lineOf(node);
  if (!start) return node._;
  const endRaw = typeof node.end_lineno === 'number' ? node.end_lineno : start;
  const end = Math.max(start, Math.min(endRaw, start + 3));
  const text = ctx.lines
    .slice(start - 1, end)
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' ');
  const clipped = text.length > 160 ? `${text.slice(0, 157)}...` : text;
  return clipped || node._;
}

export function report(ctx: Ctx, node: AstNode, detail: string): null {
  ctx.diagnostics.push({ text: snippet(ctx, node), line: lineOf(node), detail });
  return null;
}

/** 记一条「块出来了、语义不同」的诊断：不改变返回值，调用方照常产出块。 */
export function reportDrift(ctx: Ctx, node: AstNode, detail: string): void {
  ctx.diagnostics.push({
    text: snippet(ctx, node),
    line: lineOf(node),
    detail,
    reason: 'semantic-drift',
  });
}

/** 整数字面量折叠：`range(n)` 的右端点要减 1，能在字面量上折就别多搭一个块。 */
export function integerValue(expr: IrExpr): bigint | null {
  if (expr.kind !== 'num') return null;
  if (!/^-?\d+$/.test(expr.value)) return null;
  return BigInt(expr.value);
}

export function minusOne(expr: IrExpr): IrExpr {
  const value = integerValue(expr);
  if (value !== null) return { kind: 'num', value: (value - BigInt(1)).toString() };
  return {
    kind: 'binop',
    op: 'MINUS',
    left: expr,
    right: { kind: 'num', value: '1' },
  };
}

/** 表达式 → IR。翻不了就记一条诊断并返回 null（调用方负责让整条语句一起失败）。 */
