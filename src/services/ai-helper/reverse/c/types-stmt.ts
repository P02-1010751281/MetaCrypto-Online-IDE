/**
 * C 子集解析器的**语句层**类型：声明、形参、函数、语句节点与解析结果。
 *
 * 拆自 `types.ts`（R-FILE-01：单文件 ≤500 行）；公共入口仍是 `types.ts`。
 */

import type { CDiagnostic, CExpr, InitList } from './types-expr';

export interface CDecl {
  name: string;
  line: number;
  type: string;
  /** 数组长度；`flattenMultiDim` 打开时多维数组给的是**摊平后的总长度**（`[H][W]` → `H*W`）。 */
  arraySize: number | null;
  /** 多维数组的声明维度（C3.10 两维、C3.16 任意维，只在 `flattenMultiDim` 打开时给出）。 */
  arrayDims?: number[];
  /** C3.43：结构体数组/嵌套结构体的声明维度（[外层, 内层]），初值按列表的列表生成。 */
  nestedDims?: number[];
  init: CExpr | InitList | null;
  initKind: 'list' | 'expr' | null;
  /**
   * 指针局部/全局变量按「别名」承接（C3.18）：`T *p = 数组名;` → `p = 数组名`，`p[i]` 读写
   * 的是同一段内存；`arraySize` 保持 null（它不是数组声明），映射层只落一条赋值。
   */
  pointerAlias?: true;
  /**
   * 初值存在但**没有确定的摊平对应关系**（C3.17：花括号与维度没有逐层对齐的混合省略）。
   *
   * 只在工作区入口打开、且形状不可解释时置位；映射层据此整条跳过该声明的赋值——
   * 不能退化成「按全 0 初值」的漂移文案，那会把「C 里是给定值」说成「C 里未初始化」。
   */
  initUnsupported?: true;
  isStatic: boolean;
}

export interface CParam {
  name: string;
  isPointer: boolean;
  type: string;
  isConst: boolean;
  arraySize: number | null;
  /** C3.43：结构体数组形参（`poly a[K]`）或嵌套结构体指针（`polyvec *r`）。 */
  nested?: boolean;
  /** C3.43：嵌套元素的内层长度。 */
  innerSize?: number;
  /** C3.43：形参本身是结构体数组（`poly a[K]`）。 */
  structArray?: boolean;
  /**
   * 多维缓冲区形参的声明维度（C3.10/C3.16）：`state_t* p`（别名 `[H][W]…`）与 `T x[H][W]…` 会带它。
   *
   * 只在 `flattenMultiDim` 打开时给出——默认口径（C1 parity 的逐字段基线）没有这个键，
   * `.mjs` 原型也不产出它，所以两边都不用改。
   */
  arrayDims?: number[];
  /** 形参声明类型是单字段数组结构体时记它的名字（C3.38）；`poly *a` 的 `a->c[i]` 靠它认。 */
  structName?: string;
  line: number;
}

export interface CFunction {
  name: string;
  line: number;
  returnType: string;
  isStatic: boolean;
  params: CParam[];
  body: CStmt[];
  /** 整函数被单个块吸收时只留签名：函数体未做结构解析。 */
  bodySkipped?: boolean;
  bodyLines?: number;
  /**
   * 函数体解析中断的原因（C3.1 逐层错误恢复）：有值时 `body` 一定为空，只保留签名。
   *
   * 与 `bodySkipped` 分开：那个是「样本声明整函数不参与映射」，这个是「解析出错、退到
   * 函数边界」。两者都只出签名，但诊断文案不同，面板据此区分。
   */
  bodyError?: string;
}

export interface CompoundStmt {
  kind: 'compound';
  body: CStmt[];
  line: number;
}

export interface ForStmt {
  kind: 'for';
  init: DeclStmt | ExprStmt | null;
  cond: CExpr | null;
  incr: CExpr | null;
  body: CStmt | null;
  line: number;
}

export interface IfStmt {
  kind: 'if';
  cond: CExpr;
  then: CStmt | null;
  alternate: CStmt | null;
  line: number;
}

export interface WhileStmt {
  kind: 'while';
  cond: CExpr;
  body: CStmt | null;
  line: number;
}

export interface ReturnStmt {
  kind: 'return';
  expr: CExpr | null;
  line: number;
}

export interface BreakStmt {
  kind: 'break';
  line: number;
}

export interface ContinueStmt {
  kind: 'continue';
  line: number;
}

export interface DeclStmt {
  kind: 'decl';
  decls: CDecl[];
  line: number;
}

export interface ExprStmt {
  kind: 'expr';
  expr: CExpr;
  line: number;
}

export interface UnsupportedStmt {
  kind: 'unsupported';
  construct: string;
  line: number;
}

export type CStmt =
  | CompoundStmt
  | ForStmt
  | IfStmt
  | WhileStmt
  | ReturnStmt
  | BreakStmt
  | ContinueStmt
  | DeclStmt
  | ExprStmt
  | UnsupportedStmt;

export interface PreprocLine {
  line: number;
  text: string;
}

export interface CProgram {
  functions: CFunction[];
  globals: CDecl[];
  preprocs: PreprocLine[];
}

export interface ConditionalRecord {
  line: number;
  kind: 'if' | 'ifdef' | 'ifndef' | 'elif' | 'else' | 'endif';
  expr: string;
  branchActive: boolean;
}

export interface DefineRecord {
  name: string;
  line: number;
  value: string;
  functionLike: boolean;
  params: string[];
}

/** 预处理层对外的两份读数：分支实际走向与已登记的宏。 */
export interface CPreprocessor {
  conditionals: ConditionalRecord[];
  defines: DefineRecord[];
}

export interface ConstructCounts {
  functions: number;
  params: number;
  returns: number;
  for: number;
  while: number;
  if: number;
  else: number;
  compound: number;
  assignments: number;
  declarations: number;
  arrayInitializers: number;
  subscriptReads: number;
  subscriptWrites: number;
  calls: number;
  casts: number;
  break: number;
  continue: number;
  binaryOps: number;
  binaryByOp: Record<string, number>;
}

export interface CallSite {
  callee: string;
  line: number;
  argc: number;
  fn: string;
}

export interface CParseResult extends CProgram {
  diagnostics: CDiagnostic[];
  constructCounts: ConstructCounts;
  callSites: CallSite[];
  preprocessor: CPreprocessor;
}
