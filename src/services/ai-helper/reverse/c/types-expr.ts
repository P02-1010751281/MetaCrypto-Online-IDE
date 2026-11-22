/**
 * C 子集解析器的**表达式层**类型：词法 token、诊断、表达式节点与初值组。
 *
 * 词表与 `experiments/ai-helper-2026-11-14/p3/lib/c-parse.mjs` 逐字段一致：C1 的验收判据
 * 是「同一份输入，TS 版与 .mjs 原型的输出对象深相等」，所以这里不为「更漂亮的类型」改名、
 * 也不合并节点种类。节点的 `kind` 值就是 V1 构造计数的判据（见 `counts.ts`）。
 *
 * 拆自 `types.ts`（R-FILE-01：单文件 ≤500 行）；公共入口仍是 `types.ts`，调用方不必改。
 */

export type DiagnosticKind = 'unsupported' | 'semantic-drift';

export interface CDiagnostic {
  stage: 'V1';
  line: number;
  kind: DiagnosticKind;
  code: string;
  message: string;
  snippet: string;
}

/**
 * `floatnum` 是浮点字面量（C3.58）：`1.5` / `2.` / `1e3` / `.5` / `1.5e-3f` / `0x1p3`。
 *
 * 必须与 `num` 分开：浮点字面量不在子集里，`parseInt` 会把 `1e3` 读成 1000、把 `2.5` 读成 2，
 * 静默改值比报一条诊断糟得多。词法层只负责切出一个完整 token，判据仍归解析层。
 */
export type TokenType = 'punct' | 'ident' | 'num' | 'floatnum' | 'preproc' | 'str' | 'char' | 'eof';

export interface Token {
  type: TokenType;
  value: string;
  line: number;
}

/** 字面量：`value` 是数值，`text` 是源码原文（十六进制、字符常量都保留）。 */
export interface NumExpr {
  kind: 'num';
  value: number;
  text: string;
  line: number;
}

export interface IdentExpr {
  kind: 'ident';
  name: string;
  line: number;
}

export interface BinExpr {
  kind: 'bin';
  op: string;
  left: CExpr;
  right: CExpr;
  line: number;
}

export interface UnExpr {
  kind: 'un';
  op: string;
  expr: CExpr;
  line: number;
}

export interface IncDecExpr {
  kind: 'incdec';
  op: string;
  prefix: boolean;
  expr: CExpr;
  line: number;
}

export interface CastExpr {
  kind: 'cast';
  type: string;
  expr: CExpr;
  line: number;
}

export interface CallExpr {
  kind: 'call';
  callee: string;
  args: CExpr[];
  line: number;
}

export interface IndexExpr {
  kind: 'index';
  base: CExpr;
  index: CExpr;
  line: number;
  /**
   * C3.43：这次下标取出来的是「结构体值」（列表），成员链靠它继续解析
   * （`pv.vec[i].coeffs[j]` 里 `.coeffs` 落在 `pv.vec[i]` 上）。
   */
  elemStruct?: string;
}

export interface AssignExpr {
  kind: 'assign';
  op: string;
  target: CExpr;
  value: CExpr;
  line: number;
}

/**
 * 三元表达式（C3.14）：`cond ? a : b`。
 *
 * 只在 `ternaryExpr` 打开时产出；默认口径仍是 `unsupported-expr`（C1 parity 的基线不动）。
 * 值语义与 Python 的条件表达式同构，落 `logic_ternary`（IF/THEN/ELSE 三个输入）。
 */
export interface TernaryExpr {
  kind: 'ternary';
  cond: CExpr;
  then: CExpr;
  else: CExpr;
  line: number;
}

/** 子集外的表达式：保留 `construct` 以便 V4 诊断定位，不参与结构映射。 */
export interface UnsupportedExpr {
  kind: 'unsupported-expr';
  construct: string;
  line: number;
}

export type CExpr =
  | NumExpr
  | IdentExpr
  | BinExpr
  | UnExpr
  | IncDecExpr
  | CastExpr
  | CallExpr
  | IndexExpr
  | AssignExpr
  | TernaryExpr
  | UnsupportedExpr;

export interface InitList {
  kind: 'initlist';
  elements: CExpr[];
}

/**
 * 解析期的**一层花括号组**（C3.17）：`{{1, 2}, {3, 4}}` 的外层与内层各是一组。
 *
 * 它只在声明初值里出现，且只活到摊平为止——`parseDeclarators` 会先按声明的维度把它摊成
 * 一维的 `InitList`（`init-list.ts`），所以 `CDecl.init` 里永远没有 `initgroup` 节点，
 * 下游 IR / 落块 / 计数都不用认识它（`.mjs` 原型也不产出它）。
 */
export interface InitGroup {
  kind: 'initgroup';
  elements: Array<CExpr | InitGroup>;
  line: number;
}
