/**
 * C 子集解析器（reverse 的 C 线 C1 切片）的 AST 与公共类型。
 *
 * 词表与 `experiments/ai-helper-2026-11-14/p3/lib/c-parse.mjs` 逐字段一致：C1 的验收判据
 * 是「同一份输入，TS 版与 .mjs 原型的输出对象深相等」，所以这里不为「更漂亮的类型」改名、
 * 也不合并节点种类。节点的 `kind` 值就是 V1 构造计数的判据（见 `counts.ts`）。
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

export interface ParseOptions {
  /**
   * 整函数被单个块吸收的样本：只解析签名，函数体按配对括号跳过并记 `bodySkipped`。
   * 这不是「分析通过」——调用方必须把跳过读成未核。
   */
  opaqueFunctions?: ReadonlySet<string>;
  /**
   * 展开函数式宏（C3 入口开启，C3.2）：`#define f(x) …` 的调用点按 C 预处理语义替换成宏体。
   * 默认关闭——C1 的 parity 判据拿这份读数与 `.mjs` 原型逐字段比对，原型不做替换；
   * 开启后 `constructCounts` 反映的是展开后的结构（调用变下标读）。
   */
  expandMacros?: boolean;
  /**
   * 把无符号窄类型的**隐式转换**包成合成 `cast` 节点（C3.8，工作区入口开启）。
   *
   * `uint8_t x = a + b` 在 C 里会被截到 8 位；开启后右值包一层 `cast(uint8_t)`，
   * 映射层复用 C3.7 的「cast → 按位与掩码」路径，两边逐值相同。默认关闭——C1 的 parity
   * 判据拿默认读数与 `.mjs` 原型逐字段比对，原型不合成节点；开启后 `constructCounts.casts`
   * 会多出这些合成转换（与 `expandMacros` 一样，读数是「转换后结构」的口径）。
   * 诊断不随选项改变：`implicit-narrowing` 照样由解析层记下，入口层按同一句文案过滤。
   */
  maskNarrowing?: boolean;
  /**
   * 把多维数组按 C 的行主序**摊平**成一维（C3.10 两维、C3.16 任意维，工作区入口开启）。
   *
   * C 的 `T a[H][W]` 是 `H*W` 个连续元素，`a[r][c]` 与 `a[r*W + c]` 是同一个左值；块模型
   * 只有定长一维列表，摊平是逐值等价的改写，不是近似。开启后：多维声明记 `arrayDims`、
   * `arraySize` 给摊平总长；`a[r][c]` / `(*p)[r][c]` 落成 `a[r*W + c]`（两个下标都是字面量时
   * 直接折成一个数），常量算术后剩下的 `*W`/`+` 是真实二元运算，计入 AST 构造计数。
   *
   * 默认关闭——C1 的 parity 判据拿默认读数与 `.mjs` 原型逐字段比对，原型不摊平。开启时
   * 「不支持指针运算 *」不再记在多维缓冲区的 `(*p)` 上（它已被承接），其余 `*` / `&` 不变。
   */
  flattenMultiDim?: boolean;
  /**
   * 把三元表达式 `cond ? a : b` 解析成 `ternary` 节点（C3.14，工作区入口开启）。
   *
   * 值语义与 Python 的条件表达式同构，映射层落 `logic_ternary`（IF/THEN/ELSE）。
   * 默认关闭——C1 的 parity 判据拿默认读数与 `.mjs` 原型逐字段比对，原型把三元当成
   * 「子集外」；关闭时与之前逐字相同（一条 `ternary` 诊断 + `unsupported-expr`）。
   */
  ternaryExpr?: boolean;
  /**
   * 把「唯一字段是定长数组」的结构体按其数组摊平（C3.38，工作区入口开启）。
   *
   * `typedef struct { int16_t c[N]; } poly;` 在内存里就是 `int16_t c[N]`——单字段数组
   * 结构体没有 padding 可藏，所以 `poly v;` 按长度 N 的列表承接，`v.c[i]` / `p->c[i]`
   * 摊平成 `v[i]` / `p[i]`，把列表整个传出去（`ntt(p->c)`）传的也是同一个列表对象。
   *
   * 默认关闭——C1 的 parity 判据拿默认读数与 `.mjs` 原型逐字段比对，原型把 `struct`
   * 当成子集外（一条 `aggregate-type` 诊断 + 整段跳过）。边界：只有「单字段 + 数组 +
   * 元素是标量」这一档；多字段、联合体、嵌套结构体字段与结构体数组仍按 unsupported 诊断。
   */
  flattenStructs?: boolean;
  /**
   * 数组长度按 C 的整数常量表达式求值（C3.39，工作区入口开启）。
   *
   * 真实第三方代码里长度常写成算式（`uint8_t buf[ETA*N/4]`、`r[POLYBYTES*K]`）。开启后
   * 声明符、形参与 `typedef` 别名的长度都走 `arrayLengthOf`：整数字面量、对象式宏、以及
   * 它们的算术 / 位移 / 位运算组合折成一个具体长度。求不出来的（变量、`sizeof`、函数式
   * 宏）照旧一条 `nonliteral-array-size` 诊断，长度落 null。
   *
   * 默认关闭——C1 的 parity 判据拿默认读数与 `.mjs` 原型逐字段比对，原型只认字面量。
   */
  constArrayLengths?: boolean;
  /**
   * 对象式宏表（C3.38 / C3.39）：结构体字段与数组长度按预处理的宏表求值
   * （`int16_t c[KYBER_N]`、`uint8_t buf[ETA*N/4]`）。
   *
   * 结构体字段上只随 `flattenStructs` 生效；数组长度上只随 `constArrayLengths` 生效。
   */
  macroTable?: ReadonlyMap<string, DefineRecord>;
  /**
   * `sizeof` 的操作数是**多词类型名**或 `typedef` 标量别名时也按类型名承接（C3.52，工作区入口开启）。
   *
   * `sizeof(unsigned int)` / `sizeof(long int)` / `sizeof(const uint8_t)` 与
   * `sizeof(uint8_t)` 是同一件事（编译期常量），但词法上不是一个 token：修前解析器把
   * `unsigned` 当变量名、`int` 当第二个 token，报语法错误并整条语句丢弃。开启后 `sizeof(`
   * 之后先按 C 的类型名语法扫一遍（限定符跳过、`typedef` 别名换基础类型），扫出整型类型名
   * 就换成**同一个** `call(sizeof, [ident])` 形状，宽度判据仍在映射层（`wide.ts` 的表），
   * 解析层不另存一份宽度。
   *
   * 默认关闭——C1 的 parity 判据拿默认读数与 `.mjs` 原型逐字段比对，原型不认多词类型名。
   * 只认整型：`sizeof(void)` / `sizeof(float)` / `sizeof(T *)` 不在这里折，留给映射层
   * 记「宽度不可知」的诊断（指针 / 浮点在块模型里没有值表示，折成 8 就是编造）。
   */
  sizeofTypeNames?: boolean;
}

/** 变量表条目：块模型只需要定长一维数组这一档，`isArray` 与 `arraySize` 一起看。 */
export interface VarInfo {
  type: string;
  isArray: boolean;
  arraySize: number | null;
  /**
   * 单级指针（C3.5 形参 / C3.18 `T *p = 数组名` 别名）；C3.10 用它区分「指向多维缓冲区」
   * 与「指向标量」。
   */
  isPointer?: boolean;
  /** 多维缓冲区的声明维度（C3.10/C3.16），只在 `flattenMultiDim` 打开时记录。 */
  dims?: number[] | null;
  /**
   * 声明类型是「单字段数组结构体」时记它的名字（C3.38）：成员访问 `v.c[i]` 靠它认出来，
   * 认出来之后摊平成 `v[i]`。只在该结构体别名已登记时出现。
   */
  structName?: string;
  /** C3.43：结构体数组（`poly a[K]`）或嵌套结构体（`polyvec`）按「列表的列表」承接。 */
  nested?: boolean;
  /** C3.43：嵌套列表的内层长度（一个结构体摊平后的元素数）。 */
  innerSize?: number;
  /** C3.43：变量本身是「结构体数组」（`poly a[K]`），元素是结构体值。 */
  structArray?: boolean;
}

/** `typedef` 别名：只支持「给已有标量/数组类型起别名」。 */
export interface TypeAlias {
  baseType: string;
  dims: Array<number | null>;
  line: number;
  source: string;
  /** C3.43：别名指向已登记结构体（`typedef keccak_state xof_state;`）。 */
  structName?: string;
  /** C3.43：别名指向嵌套结构体。 */
  nested?: boolean;
  outerSize?: number;
  innerSize?: number;
}

export interface DeclSpec {
  typeText: string;
  baseType: string;
  isStatic: boolean;
  isConst: boolean;
  unsupportedDecl: boolean;
  aliasDims: Array<number | null> | null;
  /**
   * 声明类型是已登记的「单字段数组结构体」时记它的名字（C3.38）；此时 `aliasDims` 就是
   * 那个字段的维度、`baseType` 是字段的元素类型。普通类型为 null。
   */
  structName: string | null;
  /** C3.43：嵌套结构体（`typedef struct { poly v[K]; } polyvec;`），`aliasDims` 为 null。 */
  structNested?: boolean;
  /** C3.43：嵌套结构体的外层容器长度（`polyvec v` 的 K）。 */
  structOuterSize?: number;
  /** C3.43：内层长度（一个 poly 摊平后的元素数）。 */
  structInnerSize?: number;
}

/**
 * 结构体字段（C3.43）：`<类型> <名字>[N]…;`。
 *
 * `baseType` 是标量基础类型；`structName` 非空表示字段本身是已登记结构体（数组）。
 * `offset` 只在 flat 布局（多字段按字段顺序摊平）里有意义。
 */
export interface StructField {
  name: string;
  baseType: string;
  dims: number[];
  structName?: string;
  offset: number;
}

/**
 * 已登记的结构体布局（C3.38 单字段 / C3.43 嵌套与多字段）。
 *
 * 两种布局：
 *   - flat：`poly { int16_t c[N]; }` 与 `keccak_state { uint64_t s[25]; unsigned int pos; }`
 *     ——按字段顺序摊成一条列表，字段用偏移访问。
 *   - nested：`polyvec { poly v[K]; }` ——列表的列表，第 i 个元素是一个 poly 列表。
 */
export interface StructAlias {
  name: string;
  fields: StructField[];
  /** flat 布局的总长度；nested 时是外层容器长度。 */
  totalSize: number;
  /** 单字段且字段是结构体数组 → 列表的列表。 */
  nested: boolean;
  /** nested 时内层一个结构体摊平后的长度。 */
  innerSize: number;
  line: number;
}
