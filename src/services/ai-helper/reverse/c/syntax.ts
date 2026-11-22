/**
 * C 子集的词法/语法常量表。
 *
 * 这些集合是「声明支持什么」的唯一来源：超出集合的构造要么被解析器按 `unsupported`
 * 记录，要么在词法层直接报错。改动任何一个都会改变 V1/V4 读数，必须同步样本基线与文档
 * （`proposals/C-ASSEMBLER-SLICE.md`）。
 */

export const TYPE_KEYWORDS: ReadonlySet<string> = new Set([
  'void', 'char', 'short', 'int', 'long', 'float', 'double', 'signed', 'unsigned',
  'uint8_t', 'uint16_t', 'uint32_t', 'uint64_t', 'int8_t', 'int16_t', 'int32_t', 'int64_t',
  'size_t', 'bool', '_Bool', 'uintptr_t',
  // C3.24：这三个名字此前只能经 `typedef` 到达（类型表里早有它们，声明层却不认），直接写
  // `ssize_t` 会在解析层报「无法识别声明类型」、整条函数被丢。它们与 `uintptr_t` 同一族。
  'ssize_t', 'ptrdiff_t', 'intptr_t',
]);

export const QUALIFIERS: ReadonlySet<string> = new Set([
  'const', 'static', 'volatile', 'register', 'inline', 'extern',
]);

export const UNSUPPORTED_DECL_KEYWORDS: ReadonlySet<string> = new Set([
  'struct', 'union', 'enum', 'typedef',
]);

/**
 * 一次声明允许落成列表槽位的绝对元素上限（C3.10 / C3.43）。
 *
 * 与 `MAX_LIST_ITEMS` 同量级：块模型对「数组长度」本身没有上限，但摊平多维数组、结构体
 * 数组都要在浏览器里按维度乘积预分配槽位（`Array.from({ length: total })`）。只判
 * `total <= 0x7fffffff` 时，`int a[46340][46340];` 这类声明能通过判据并分配二十多亿个槽位，
 * 直接 OOM / RangeError。上限集中在这里定义，判据与分配点共用同一个数。
 */
export const MAX_ARRAY_ELEMENTS = 65536;

/**
 * 多维数组摊平后的一维长度（C 行主序的总元素数）：`[H][W][D]` → `H*W*D`。
 *
 * 只在 `canFlattenDims` 已经确认每一维都是正整数字面量之后调用；乘法按 JS 的 number 算，
 * 是否超过 `MAX_ARRAY_ELEMENTS` 由调用方那道判据负责。
 */
export function flatArrayLength(dims: ReadonlyArray<number>): number {
  return dims.reduce((total, dim) => total * dim, 1);
}

/**
 * 窄类型：C 会按声明宽度截断，块模型只有 32 位整数。
 * 出现隐式截断时报 `semantic-drift`，不假装等价。
 */
export const NARROW_TYPES: ReadonlySet<string> = new Set([
  'uint8_t', 'int8_t', 'char', 'unsigned char', 'uint16_t', 'int16_t', 'short',
  // C3.24 第三轮：这张表的键是**归一后**的类型名，多词写法与单词写法落同一个键
  // （`unsigned short int` / `short unsigned` → `unsigned short`，`signed char` 与
  // `signed short` 是归一后的规范名）。`short int` 归一到上面的 `short`，不重复登记。
  'unsigned short', 'signed short', 'signed char',
]);

/**
 * 窄类型与 `bool` 的取值范围（C3.41）：键与 `NARROW_TYPES` 一样是**归一后**的类型名。
 *
 * 只给「值一定落在范围内」的判据用：RHS 的声明类型范围装得进目标范围时，C 的赋值转换
 * 不改变值，不必补转换块。装不下（`int` → `uint8_t`）或读不出类型（调用、未登记变量）
 * 时才补。`bool` 是 0/1，任何窄类型都装得下。
 */
const NARROW_RANGES: ReadonlyMap<string, readonly [bigint, bigint]> = new Map([
  ['uint8_t', [0n, 255n]],
  ['unsigned char', [0n, 255n]],
  ['uint16_t', [0n, 65535n]],
  ['unsigned short', [0n, 65535n]],
  ['int8_t', [-128n, 127n]],
  ['char', [-128n, 127n]],
  ['signed char', [-128n, 127n]],
  ['int16_t', [-32768n, 32767n]],
  ['short', [-32768n, 32767n]],
  ['signed short', [-32768n, 32767n]],
  ['bool', [0n, 1n]],
]);

/** 这个（归一后的）类型的取值范围；不是整数类型或读不出来时返回 null。 */
export function narrowRangeOf(type: string): readonly [bigint, bigint] | null {
  return NARROW_RANGES.get(type) ?? null;
}

/**
 * 显式转换里**不属于整数类型族**的写法（C3.24）：`(void)` 是丢弃值、`(float)` / `(double)`
 * 是浮点，都不在子集里。
 *
 * 判据用它把「收宽后的类型名扫描」挡回原来的括号表达式路径——这些转换不能因为扫得出
 * 类型名就被静默透明传递，否则浮点转换会在画布上消失、而面板一条诊断都没有。
 */
export const NON_INTEGRAL_TYPE_WORDS: ReadonlySet<string> = new Set(['void', 'float', 'double']);

/**
 * 能精确落成「按位与掩码」的显式窄化转换（C3.7 / C3.24）：类型 → 掩码。
 *
 * `(uint8_t)x` 在 C 里的值语义就是「取低 8 位」；块模型的按位与在 Python / JS 两支生成器
 * 里都是 32 位二补数（Python 侧先 `& 0xFFFFFFFF` 归一），因此 `x & 0xFF` 与 C 的截断逐值
 * 相同，负值也一致。有符号窄化（`int8_t` / `int16_t` / `char`）需要符号扩展，不是掩码能
 * 表达的，仍按 `semantic-drift` 留在解析层诊断里；32 位类型不改变位宽，不在本切片判据内。
 *
 * 键是**归一后的类型名**（`normalizeType` 之后）：C3.24 起多词写法 `(unsigned char)` /
 * `(unsigned short)` 与 `(uint8_t)` / `(uint16_t)` 落同一张表、同一个掩码。
 */
export const NARROW_CAST_MASKS: ReadonlyMap<string, string> = new Map([
  ['uint8_t', '255'],
  ['uint16_t', '65535'],
  ['unsigned char', '255'],
  ['unsigned short', '65535'],
]);

/** 有符号窄化的两步常量：取低 `mask` 位，再把最高位 `sign` 展开成符号。 */
export interface SignedNarrow {
  mask: string;
  sign: string;
}

/**
 * 有符号窄化的显式转换（C3.25）：`(int8_t)` / `(char)` / `(short)` …
 *
 * gcc 对越界值的实现就是「取低 n 位、再按第 n 位符号扩展」，两步都能用既有 32 位块表达：
 * `((x & mask) ^ sign) - sign`——先取低位，再把符号位翻成 0/1 并减去它（-128…127）。
 * 与无符号掩码同一套位模型（32 位二补数），负值也一致；解析层那条 `narrow-cast` 漂移由
 * 入口层按「这一行真落了块」认领。
 *
 * 键同样是**归一后的类型名**：`short int` → `short`、`signed short int` → `signed short`。
 * `char` 按 gcc 的有符号口径（与 `sign32OfType` 一致）。
 */
export const SIGNED_NARROW_CASTS: ReadonlyMap<string, SignedNarrow> = new Map([
  ['int8_t', { mask: '255', sign: '128' }],
  ['char', { mask: '255', sign: '128' }],
  ['signed char', { mask: '255', sign: '128' }],
  ['int16_t', { mask: '65535', sign: '32768' }],
  ['short', { mask: '65535', sign: '32768' }],
  ['signed short', { mask: '65535', sign: '32768' }],
]);

/** 这个（归一后的）类型是不是能按「取低位再符号扩展」落块的有符号窄类型。 */
export function signedNarrowOf(type: string): SignedNarrow | null {
  return SIGNED_NARROW_CASTS.get(type) ?? null;
}

/**
 * 显式转换的漂移文案：解析层写、入口层按同一句话精确过滤（C3.7 之后 `uint8_t` / `uint16_t`
 * 已能落块，这句话在那两种类型上不再成立）。文案本身就是判据，改它必须同步入口层。
 */
export function narrowCastMessage(type: string): string {
  return `显式转换 (${type}) 的截断语义在块模型里没有对应（按 32 位整数）`;
}

/**
 * 隐式窄化的四个发生点：声明初始化与赋值（C3.8）、复合赋值与返回口（C3.9）。
 *
 * 写成枚举而不是直接传中文，是因为这句话同时被解析层（写诊断）与入口层（按同一句话过滤）
 * 使用：文案就是判据，任何一边改了、另一边没跟着改，面板就会多显示或少显示一条漂移。
 */
export type ImplicitNarrowSite = 'decl' | 'assign' | 'compound' | 'return' | 'ternary';

/**
 * 隐式窄化的漂移文案。各发生点的句式不同，因此逐条写死而不是拼模板：
 *   - `decl` / `assign`（C3.8）：`uint8_t x = <算术表达式>`，截断发生在「右侧」；
 *   - `compound`（C3.9）：`t op= x` 在 C 里等价于 `t = (T)(t op x)`，截断发生在运算结果上；
 *   - `return`（C3.9）：窄返回类型的函数把返回值按声明宽度截断；
 *   - `ternary`（C3.14）：窄目标的右值是三元表达式，C 先把两支的公共类型转换到目标宽度。
 *
 * C3.8 / C3.9 起，`NARROW_CAST_MASKS` 里的无符号窄类型已在工作区入口落成掩码块，这几句话
 * 在那些类型上被入口层按原文过滤；有符号窄化仍是真漂移，照旧显示。
 */
export function implicitNarrowingMessage(site: ImplicitNarrowSite, type: string): string {
  switch (site) {
    case 'decl':
    case 'assign': {
      const siteText = site === 'decl' ? '声明初始化' : '赋值';
      return `${siteText}：${type} 右侧是算术表达式，C 会按声明宽度截断，块模型按 32 位整数`;
    }
    case 'compound':
      return `复合赋值：${type} 的运算结果在 C 里按声明宽度截断，块模型按 32 位整数`;
    case 'ternary':
      return `三元表达式：${type} 的结果在 C 里按声明宽度截断，块模型按 32 位整数`;
    default:
      return `返回：${type} 的返回值在 C 里按声明宽度截断，块模型按 32 位整数`;
  }
}

/**
 * C3.57：浮点值不在子集——声明出来的**承载对象**（变量、形参、返回值）会落成块，而块模型只有
 * 32 位整数。
 *
 * C3.56 把 `float` / `double` 的**字节宽度**登记进了 `sizeof` 折叠与结构体布局，那是编译期的数；
 * 但把浮点值本身接过来是另一件事：`float x = 1.5` 在块里只剩整数部分，舍入、累加误差、`NaN`
 * / `±Inf` 都没有对应。修前这类声明一条诊断都没有——变量按整数落块，面板读起来像「已承接」。
 *
 * 文案由解析层写、入口层原样透传（这一条在映射后仍成立，不收口）；`label` 已含「浮点变量 x」
 * 这类定位词，`type` 是声明里的类型文本。
 */
export function floatValueMessage(label: string, type: string): string {
  return `${label}（${type}）：C 里是 IEEE-754 浮点，块模型按 32 位整数承载；小数部分、浮点舍入与溢出行为都没有对应`;
}

/**
 * C3.57：结构体变量含浮点字段的漂移文案（C3.56 起 `float` / `double` 字段有布局宽度，但字段
 * 值仍按整数列表承载）。
 */
export function floatFieldMessage(label: string, structName: string): string {
  return `${label} 的结构体 ${structName} 含浮点字段：C 里是 IEEE-754 浮点，块模型按 32 位整数列表承载；浮点字段的小数部分与舍入都没有对应`;
}

/**
 * C3.58：浮点字面量的诊断文案。`text` 是词法层切出的完整原文，指数、前后缀与十六进制写法
 * 原样带出来（`1e3` / `.5` / `1.5e-3f` / `0x1p3`），面板照抄即可定位。
 */
export function floatLiteralMessage(text: string): string {
  return `浮点字面量 ${text} 不在子集`;
}

/**
 * C3.58：浮点转换 `(float)` / `(double)` / `(long double)` 的诊断文案。
 *
 * 与 `floatValueMessage`（声明了承载对象）同因不同口：这里是显式转换本身没有对应块——
 * 目标类型是浮点，块模型只有 32 位整数，转出来的值无处安放。
 */
export function floatCastMessage(type: string): string {
  return `显式转换 (${type}) 的目标是浮点：块模型按 32 位整数承载，小数部分与舍入都没有对应`;
}

/** 会让窄类型右侧发生隐式截断的二元运算。 */
export const NARROWING_BIN_OPS: readonly string[] = [
  '+', '-', '*', '/', '%', '^', '&', '|', '<<', '>>',
];

export const PUNCT3: readonly string[] = ['<<=', '>>='];

export const PUNCT2: readonly string[] = [
  '<<', '>>', '<=', '>=', '==', '!=', '&&', '||', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=',
  '++', '--', '->',
];

/** 单字符标点按字符串包含判断（与原型一致）。 */
export const PUNCT1 = '{}()[];,=<>+-*/%^&|~!?:.';

export const ASSIGN_OPS: readonly string[] = [
  '=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=',
];

/** 优先级爬升表：数字越大结合越紧（C 的优先级）。 */
export const BINARY_PRECEDENCE: ReadonlyMap<string, number> = new Map([
  ['||', 1], ['&&', 2], ['|', 3], ['^', 4], ['&', 5],
  ['==', 6], ['!=', 6], ['<', 7], ['>', 7], ['<=', 7], ['>=', 7],
  ['<<', 8], ['>>', 8], ['+', 9], ['-', 9], ['*', 10], ['/', 10], ['%', 10],
]);
