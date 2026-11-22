/**
 * C 子集解析器的**声明与作用域层**类型：解析选项、变量表、typedef 别名、结构体布局。
 *
 * 拆自 `types.ts`（R-FILE-01：单文件 ≤500 行）；公共入口仍是 `types.ts`。
 */

import type { DefineRecord } from './types-stmt';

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
