/**
 * C 子集解析器的公共底座：词法游标、作用域表、typedef 别名表与诊断袋。
 *
 * 三个子类按语法层次继承（声明层 → 语句层 → 表达式层），每层一件事，
 * 单文件因此都留在 500 行以内；基类不含解析逻辑，改动风险低。
 */

import type { DiagnosticBag } from './diagnostics';
import { evalIntegerConstantExpression } from './constant-expr';
import { byteWidthOfType, isFloatType } from './wide';
import type { CExpr, CParam, CStmt, DefineRecord, ParseOptions, StructAlias, Token, TypeAlias, VarInfo } from './types';

/** 向上取整到 `align` 的倍数（结构体字段与末尾填充共用）。 */
function alignUp(value: number, align: number): number {
  return Math.ceil(value / align) * align;
}

export abstract class ParserBase {
  protected readonly tokens: Token[];
  protected pos = 0;
  protected readonly diag: DiagnosticBag;
  protected readonly scopes: Array<Map<string, VarInfo>> = [new Map()];
  protected readonly typeAliases = new Map<string, TypeAlias>();
  /** C3.38：已登记的「单字段数组结构体」别名（`typedef struct {...} poly;`）。 */
  protected readonly structAliases = new Map<string, StructAlias>();
  /**
   * 本翻译单元里**先声明或先定义**的函数的返回类型（C3.41）。
   *
   * 只给窄化判据用：`uint8_t x = f();` 里 `f` 的返回类型是 `uint8_t` 时，值域装得进目标，
   * 不必补一个恒等掩码块；读不到（未声明、原型在没并进来的头里）时按「可能超范围」处理。
   * 与 `returnType` 同源（`spec.baseType`，`typedef` 别名已换成基础类型）。
   */
  protected readonly functionReturnTypes = new Map<string, string>();
  /**
   * 本翻译单元里**先声明或先定义**的函数的形参声明（C3.42）。
   *
   * 只给调用点的实参转换用：C 里实参进入函数前按形参的声明类型转换一次，而块模型的调用块
   * 把实参原样传进去。读不到签名时（原型在没并进来的头里、实现写在本翻译单元后面而调用处
   * 没有声明）不补转换，也不猜——C 自己也要求先声明。
   */
  protected readonly functionParams = new Map<string, readonly CParam[]>();
  protected readonly opaqueFunctions: ReadonlySet<string>;
  /** C3.8：隐式窄化是否包成合成 `cast`（默认关，只有工作区入口打开）。 */
  protected readonly maskNarrowing: boolean;
  /** C3.10/C3.16：多维数组是否按行主序摊平成一维（默认关，只有工作区入口打开）。 */
  protected readonly flattenMultiDim: boolean;
  /** C3.38：单字段数组结构体是否按其数组摊平（默认关，只有工作区入口打开）。 */
  protected readonly flattenStructs: boolean;
  /** C3.39：数组长度是否按整数常量表达式求值（默认关，只有工作区入口打开）。 */
  protected readonly constArrayLengths: boolean;
  /** C3.38/C3.39：数组长度依赖的对象式宏表（由 `parseC` 从预处理层带入）。 */
  protected readonly macroTable: ReadonlyMap<string, DefineRecord> | null;
  /** C3.14：三元表达式是否解析成 `ternary` 节点（默认关，只有工作区入口打开）。 */
  protected readonly ternaryExpr: boolean;
  /** C3.52：`sizeof` 的操作数是否按多词类型名 / `typedef` 别名承接（默认关，只有工作区入口打开）。 */
  protected readonly sizeofTypeNames: boolean;
  /**
   * 当前函数的声明返回类型（C3.9）：`return` 语句据此判断返回口是否按窄宽度截断。
   *
   * 由声明层在进入函数体前设置、退出时复原（嵌套只可能来自内联块，本来就没有第二层函数）；
   * 顶层声明之间保持 null，所以文件级的 `return` 不会被误判成某个函数的返回口。
   */
  protected returnType: string | null = null;

  constructor(tokens: Token[], diagnostics: DiagnosticBag, options: ParseOptions = {}) {
    this.tokens = tokens;
    this.diag = diagnostics;
    this.opaqueFunctions = options.opaqueFunctions ?? new Set<string>();
    this.maskNarrowing = options.maskNarrowing === true;
    this.flattenMultiDim = options.flattenMultiDim === true;
    this.ternaryExpr = options.ternaryExpr === true;
    this.sizeofTypeNames = options.sizeofTypeNames === true;
    this.flattenStructs = options.flattenStructs === true;
    this.constArrayLengths = options.constArrayLengths === true;
    this.macroTable = options.macroTable ?? null;
  }

  /** 表达式解析由子类实现（`parser.ts`）；基类只按语法位置调用它。 */
  protected abstract parseExpression(): CExpr;

  /** 解析一个块的语句序列（读到 `}` 为止）；实现在语句层（`parser-stmt.ts`）。 */
  protected abstract parseBlockBody(): CStmt[];

  protected peek(offset = 0): Token {
    return this.tokens[this.pos + offset];
  }

  protected next(): Token {
    return this.tokens[this.pos++];
  }

  protected at(type: Token['type'], value?: string): boolean {
    const t = this.peek();
    return t.type === type && (value === undefined || t.value === value);
  }

  protected atPunct(value: string): boolean {
    return this.at('punct', value);
  }

  protected atIdent(value: string): boolean {
    return this.at('ident', value);
  }

  protected expect(type: Token['type'], value?: string): Token {
    const t = this.peek();
    if (t.type !== type || (value !== undefined && t.value !== value)) {
      throw new Error(
        `语法错误：第 ${t.line} 行期望 ${type}${value ? ` ${value}` : ''}，实际 ${t.type} ${JSON.stringify(t.value)}`,
      );
    }
    return this.next();
  }

  protected expectPunct(value: string): Token {
    return this.expect('punct', value);
  }

  protected lookupVar(name: string): VarInfo | null {
    for (let s = this.scopes.length - 1; s >= 0; s -= 1) {
      const found = this.scopes[s].get(name);
      if (found) return found;
    }
    return null;
  }

  protected declare(name: string, info: VarInfo): void {
    this.scopes[this.scopes.length - 1].set(name, info);
  }

  /**
   * 表达式声明的类型：变量取其声明类型、下标取其数组/指针的元素类型。
   *
   * 只用于窄化判据（C3.8 / C3.41）：查不到声明就返回 null，由调用方按「读不出」处理，
   * 不猜一个类型。调用与复合表达式不在这里推断——它们的类型信息不由声明给出。
   */
  protected inferType(expr: CExpr | null): string | null {
    if (!expr) return null;
    if (expr.kind === 'index' && expr.base.kind === 'ident') {
      const v = this.lookupVar(expr.base.name);
      return v ? v.type : null;
    }
    if (expr.kind === 'ident') {
      const v = this.lookupVar(expr.name);
      return v ? v.type : null;
    }
    if (expr.kind === 'call') return this.functionReturnTypes.get(expr.callee) ?? null;
    return null;
  }

  /** 这个名字是否是已登记的类型名（`typedef` 别名，或 C3.38 的单字段数组结构体）。 */
  protected isTypeName(name: string): boolean {
    return this.typeAliases.has(name) || this.structAliases.has(name);
  }

  /**
   * 把数组长度表达式折成整数（C3.38 结构体字段 / C3.39 声明符、形参、别名）。
   *
   * 三档，逐档放开：字面量取原值；对象式宏名按预处理宏表求值（`int16_t c[KYBER_N]`）；
   * `constArrayLengths` 打开后，宏与字面量组成的算术 / 位移 / 位运算表达式也用同一套求值器
   * 折成一个数——C 里它本来就是整数常量表达式，与 `#if` 同口径（复用 `evalIntegerExpression`，
   * 除零、位移越界、函数式宏都算「求不出来」，不替它猜一个长度）。
   *
   * 求不出来返回 null——调用方按原口径记「长度不是字面量」一类诊断。
   */
  protected arrayLengthOf(expr: CExpr): number | null {
    if (expr.kind === 'num') {
      return Number.isSafeInteger(expr.value) && expr.value >= 0 ? expr.value : null;
    }
    if (!this.macroTable) return null;
    const text = this.constArrayLengths
      ? this.constExprText(expr)
      : (expr.kind === 'ident' ? expr.name : null);
    // 长度里的标识符必须是**已定义的对象式宏**，且宏体本身也求得出常量。`#if` 里未定义
    // 标识符按 0 算，数组长度不能照搬：`uint8_t a[n]` 的 `n` 是变量、`#define L (n * 2)`
    // 的宏体引用变量，折成 0 会静默造出一个零长度数组。守卫与 C3.40 的值位置共用同一份
    // （`evalIntegerConstantExpression`），这里只接结果。
    if (text === null) return null;
    const value = evalIntegerConstantExpression(text, this.macroTable);
    if (value === undefined || value < 0n) return null;
    const asNumber = Number(value);
    return Number.isSafeInteger(asNumber) ? asNumber : null;
  }

  /**
   * 已登记结构体在目标 ABI（LP64，自然对齐）下的字节布局（C3.54）。
   *
   * C 的 `sizeof(结构体)` 不是「字段字节数之和」：每个字段按自身对齐补齐，结构体末尾再按
   * 最大对齐取整。块模型里结构体是按字段顺序摊成的**一条列表**，没有填充槽，所以这个数只能
   * 从字段布局算，不能拿摊平元素数乘首字段宽度顶替——`uint8_t a[3]; uint32_t b;` 摊平是 4 个
   * 元素，C 的 sizeof 是 8；旧路径在结构体变量上正是这么静的算错的。
   *
   * 宽度按类型表取（LP64 下 `uint64_t` 8、`unsigned int` 4、`int16_t` 2、`uint8_t` 1；
   * C3.56 起 `float` 4、`double` 8——这两个只是**布局宽度**，C 线仍不承接浮点值），字段是
   * 已登记结构体时递归（C3.43 的嵌套只到两层）。宽度表读不出来（指针 / `long double` /
   * 未知类型）就返回 null，调用方记诊断、不猜。这是口径不是保证：参考实现若按 ILP32 / LLP64
   * 或带 `-fpack-struct` 编译，读数不同——与 C3.22 的 LP64 说明同源。
   */
  protected structLayoutOf(
    typeName: string,
    seen: ReadonlySet<string> = new Set<string>(),
  ): { size: number; align: number } | null {
    const alias = this.structAliases.get(typeName);
    if (!alias || seen.has(typeName)) return null;
    const path = new Set(seen).add(typeName);
    let offset = 0;
    let maxAlign = 1;
    for (const field of alias.fields) {
      const element = field.structName
        ? this.structLayoutOf(field.structName, path)
        : this.scalarLayoutOf(field.baseType);
      if (!element) return null;
      const count = field.dims.reduce((acc, dim) => acc * dim, 1);
      offset = alignUp(offset, element.align) + element.size * count;
      maxAlign = Math.max(maxAlign, element.align);
    }
    const size = alignUp(offset, maxAlign);
    if (!Number.isSafeInteger(size) || size <= 0 || size > 0xffffffff) return null;
    return { size, align: maxAlign };
  }

  /**
   * 已登记结构体是否含浮点字段（C3.57，含嵌套结构体）。
   *
   * 只服务声明层的一条漂移：结构体值按字段顺序摊成一条整数列表，含浮点字段时那几格按整数
   * 承载。与 `structLayoutOf` 同一张别名表、同一套递归；遇到环返回 false，不重复展开。
   */
  protected structHasFloatFields(
    typeName: string,
    seen: ReadonlySet<string> = new Set<string>(),
  ): boolean {
    const alias = this.structAliases.get(typeName);
    if (!alias || seen.has(typeName)) return false;
    const path = new Set(seen).add(typeName);
    return alias.fields.some(
      (field) => isFloatType(field.baseType)
        || (field.structName != null && this.structHasFloatFields(field.structName, path)),
    );
  }

  /** 标量字段的字节宽度与对齐（LP64 整数族）：宽度表读不出来时返回 null。 */
  private scalarLayoutOf(type: string): { size: number; align: number } | null {
    const size = byteWidthOfType(type);
    if (size === null || size <= 0) return null;
    return { size, align: Math.min(size, 8) };
  }

  /**
   * 把常量表达式节点还原成可交给求值器的文本（C3.39）。
   *
   * 每个双目/单目节点都显式加括号，所以还原文本的优先级与 AST 逐字一致，不需要在这一层
   * 再维护一张表（求值器的优先级表已经是唯一一份）。子集外的节点（调用、下标、强制转换、
   * 三元、`++`）返回 null——它们不是整数常量表达式。
   */
  private constExprText(expr: CExpr): string | null {
    switch (expr.kind) {
      case 'num':
        return Number.isInteger(expr.value) ? String(expr.value) : null;
      case 'ident':
        return expr.name;
      case 'un': {
        const inner = this.constExprText(expr.expr);
        return inner === null ? null : `(${expr.op}${inner})`;
      }
      case 'bin': {
        const left = this.constExprText(expr.left);
        const right = this.constExprText(expr.right);
        return left === null || right === null ? null : `(${left}) ${expr.op} (${right})`;
      }
      default:
        return null;
    }
  }
}
