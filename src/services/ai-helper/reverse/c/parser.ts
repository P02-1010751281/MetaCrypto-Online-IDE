/**
 * C 子集解析器的「赋值 / 三元 / 二元 / 一元 / 转换」半边：赋值（含复合赋值的窄化脱糖）→
 * 三元（默认仅诊断，C3.14 起入口可落块）→ 优先级爬升的二元 → 一元（含强制转换）。
 *
 * 继承自 `PostfixParser`（后缀与基本项层，见 `parser-postfix.ts`）；两半合成一个解析器实例，
 * 分开只为守住单文件 500 行上限。
 * `inferType`（在 `parser-base.ts`）只用于窄化判据：查不到声明就返回 null，不猜测。
 */

import type { DiagnosticBag } from './diagnostics';
import { PostfixParser } from './parser-postfix';
import { ASSIGN_OPS, BINARY_PRECEDENCE, floatCastMessage, implicitNarrowingMessage, narrowCastMessage, NARROW_CAST_MASKS, NARROW_TYPES, NARROWING_BIN_OPS, NON_INTEGRAL_TYPE_WORDS, QUALIFIERS, signedNarrowOf, TYPE_KEYWORDS } from './syntax';
import type { CExpr, ParseOptions, Token } from './types';
import { isFloatType, normalizeType } from './wide';

export class CParser extends PostfixParser {
  constructor(tokens: Token[], diagnostics: DiagnosticBag, options: ParseOptions = {}) {
    super(tokens, diagnostics, options);
  }

  protected parseExpression(): CExpr {
    return this.parseAssignment();
  }

  private parseAssignment(): CExpr {
    const left = this.parseTernary();
    const t = this.peek();
    if (t.type === 'punct' && ASSIGN_OPS.includes(t.value)) {
      this.next();
      const right = this.parseAssignment();
      if (t.value !== '=') {
        // C3.9：窄目标的复合赋值可能脱糖成 `t = (T)(t op x)`；不脱糖时保持原样。
        const narrowed = this.narrowCompoundAssign(t.line, left, t.value, right);
        if (narrowed) return narrowed;
        return { kind: 'assign', op: t.value, target: left, value: right, line: t.line };
      }
      // C3.8：隐式窄化的右值可能被包成合成 `cast`（入口开启时），其余情况原样返回。
      const value = this.checkNarrowing(t.line, this.inferType(left), right, 'assign') ?? right;
      return { kind: 'assign', op: '=', target: left, value, line: t.line };
    }
    return left;
  }

  /**
   * C3.9：窄目标的复合赋值 `t op= x`。C 语义是 `t = (T)(t op x)`——先按 32 位算，再按声明
   * 宽度截断；块模型只算不截断，低 8 位之外的值会留下来。
   *
   * 诊断照旧记一条 `implicit-narrowing`（site `compound`）；只有掩码选项开启时才脱糖成这条
   * 赋值。脱糖后的目标读取与合成 `cast` 都落在既有 IR 上（`cast → 按位与`，见 `ir-expr.ts`），
   * 映射层不需要第二套判据。默认解析返回 null：AST 形状、构造计数与 C1 parity 基线都不动。
   */
  private narrowCompoundAssign(line: number, target: CExpr, op: string, value: CExpr): CExpr | null {
    let current: CExpr;
    if (target.kind === 'ident') current = { kind: 'ident', name: target.name, line: target.line };
    else if (target.kind === 'index') current = { kind: 'index', base: target.base, index: target.index, line: target.line };
    else return null;
    const type = this.inferType(target);
    // C3.24：与声明口同一套判据——先归一再查表；文案也用归一后的名字（入口层按整句认领）。
    const narrowType = normalizeType(type);
    if (type == null || !NARROW_TYPES.has(narrowType)) return null;
    const binOp = op.slice(0, -1);
    if (!NARROWING_BIN_OPS.includes(binOp)) return null;
    this.diag.drift(line, 'implicit-narrowing', implicitNarrowingMessage('compound', narrowType));
    // C3.25：有符号窄化与无符号掩码同一口径——有可落块的目标就脱糖，映射层负责那三步算术。
    if (!this.maskNarrowing || (!NARROW_CAST_MASKS.get(narrowType) && !signedNarrowOf(narrowType))) return null;
    const merged: CExpr = { kind: 'bin', op: binOp, left: current, right: value, line };
    return {
      kind: 'assign',
      op: '=',
      target,
      value: { kind: 'cast', type: narrowType, expr: merged, line },
      line,
    };
  }

  private parseTernary(): CExpr {
    const cond = this.parseBinary(1);
    if (this.atPunct('?')) {
      const line = this.next().line;
      if (this.ternaryExpr) {
        // C3.14：`cond ? a : b` 与 Python 的条件表达式同构，值语义相同（两侧都只求值一支）。
        // 两个分支按 C 的文法：中间是完整表达式，后面是条件表达式，这里都按表达式解析——
        // 与关闭时的跳读路径一致，不额外放宽优先级。
        const then = this.parseExpression();
        this.expectPunct(':');
        const otherwise = this.parseExpression();
        return { kind: 'ternary', cond, then, else: otherwise, line };
      }
      this.diag.unsupported(line, 'ternary', '三元表达式按诊断记录（块有 logic_ternary，默认口径不落块）');
      this.parseExpression();
      this.expectPunct(':');
      this.parseExpression();
      return { kind: 'unsupported-expr', construct: 'ternary', line };
    }
    return cond;
  }

  private parseBinary(minPrec: number): CExpr {
    let left = this.parseUnary();
    while (true) {
      const t = this.peek();
      if (t.type !== 'punct') break;
      const prec = BINARY_PRECEDENCE.get(t.value);
      if (prec == null || prec < minPrec) break;
      this.next();
      const right = this.parseBinary(prec + 1);
      left = { kind: 'bin', op: t.value, left, right, line: t.line };
    }
    return left;
  }

  private parseUnary(): CExpr {
    const t = this.peek();
    if (t.type === 'punct') {
      if (t.value === '!' || t.value === '-' || t.value === '+' || t.value === '~') {
        this.next();
        return { kind: 'un', op: t.value, expr: this.parseUnary(), line: t.line };
      }
      if (t.value === '++' || t.value === '--') {
        this.next();
        const expr = this.parseUnary();
        return { kind: 'incdec', op: t.value, prefix: true, expr, line: t.line };
      }
      if (t.value === '*' || t.value === '&') {
        // C3.10/C3.16：`(*p)[i][j]…` 是多维缓冲区（`state_t* p`，`state_t = T[H][W]…`）唯一的
        // 承接形态。`*` 落成 `un` 节点交给 postfix 的全下标判据摊平，这里不再记「不支持指针运算」。
        // 其余 `*` / `&` 仍是子集外的构造，照旧诊断。
        if (t.value === '*' && this.peek(1).type === 'ident' && this.isFlatPointer(this.peek(1).value)) {
          this.next();
          return { kind: 'un', op: '*', expr: this.parseUnary(), line: t.line };
        }
        if (t.value === '&' && this.flattenStructs) {
          // C3.43：取址只对「列表型」操作数承接——结构体、结构体数组、结构体数组元素。
          // 块模型里它们本来就是同一个列表对象，`&x` 等价于 `x`；标量取址仍不支持。
          this.next();
          const operand = this.parseUnary();
          if (this.isListLike(operand)) return operand;
          this.diag.unsupported(t.line, 'pointer', '不支持指针运算 &');
          return { kind: 'unsupported-expr', construct: 'pointer', line: t.line };
        }
        this.diag.unsupported(t.line, 'pointer', `不支持指针运算 ${t.value}`);
        this.next();
        // 操作数仍要吃掉：`(*state)[i][j]` 若停在 `*` 就返回，括号闭合会失败，
        // 一条指针语句会升级成整个函数的语法错误（C3.1 实测的起点）。
        this.parseUnary();
        return { kind: 'unsupported-expr', construct: 'pointer', line: t.line };
      }
      if (t.value === '(') {
        // 强制转换 vs 括号表达式（C3.24）：类型名可以是多词写法（`(unsigned long)`、
        // `(long long)`、`(unsigned short int)`、`(unsigned long int)`）、带限定符
        // （`(const uint8_t)`），也可以是被 typedef 过的标量别名（`(uword)`）。判据只看
        // 「扫出来的类型名是否紧跟 `)`」，扫不出来就退回括号表达式，行为与本片之前一致。
        const cast = this.matchCastType();
        if (cast) {
          for (let i = 0; i < cast.length; i += 1) this.next();
          const expr = this.parseUnary();
          // 解析层照旧记这条漂移（C1 的 parity 按逐字段相等钉死）；`uint8_t` / `uint16_t` /
          // `unsigned char` / `unsigned short` 已在映射层落成掩码块，64 位目标落成转换块，
          // 入口层按同一句话把它们过滤掉。
          this.diag.drift(t.line, 'narrow-cast', narrowCastMessage(cast.type));
          return { kind: 'cast', type: cast.type, expr, line: t.line };
        }
        // C3.58：浮点转换 `(float)` / `(double)` / `(long double)`。`matchCastType` 只收整数族，
        // 修前这类写法退回括号表达式、再被后面的操作数顶成语法错误——指不到「浮点值不在子集」。
        // 操作数仍要吃掉（`(float)x` 的 `x`），否则一条转换会升级成整条语句的语法错误。
        const floatCast = this.matchFloatCastType();
        if (floatCast) {
          for (let i = 0; i < floatCast.length; i += 1) this.next();
          this.parseUnary();
          this.diag.unsupported(t.line, 'float-cast', floatCastMessage(floatCast.type));
          return { kind: 'unsupported-expr', construct: 'float-cast', line: t.line };
        }
      }
    }
    return this.parsePostfix();
  }

  /**
   * `(` 之后读一个整数类型名（C3.24）：多词写法、限定符与 `typedef` 标量别名都收。
   *
   * 返回归一后的类型文本与吃掉的 token 数（含开括号），扫不出来时返回 null，调用方退回
   * 括号表达式。三条判据：
   *   1. 只认词法上像类型名的序列——限定符跳过、`TYPE_KEYWORDS` 累加、`typedef` 标量别名
   *      用它的基础类型替换；遇到别的标识符就停。
   *   2. 序列必须紧跟 `)`：`(x + 1)` 里的 `x` 不是类型名，`(unsigned)` 后面跟 `x` 也不是转换。
   *   3. 只认整数族：`void` 与浮点族都不在这里。`void` 留在原来的括号表达式路径上（落到
   *      语法错误诊断）；`(float)` / `(double)` / `(long double)` 由 `matchFloatCastType`
   *      单独认（C3.58，报一条 `float-cast`）。不能因为收宽了判据就静默透明传递。`sizeof`
   *      那条路例外（C3.56 用 `allowFloat`）：它折的是字节数，不是承载浮点值。
   *
   * 数组别名（`typedef uint8_t state_t[4][4]`）不当转换目标：C 里转成数组类型不合法，
   * 这里不猜，仍按括号表达式处理。
   */
  protected matchCastType(allowFloat = false): { type: string; length: number } | null {
    const words: string[] = [];
    let offset = 1;
    while (true) {
      const t = this.peek(offset);
      if (t.type !== 'ident') break;
      if (QUALIFIERS.has(t.value)) { offset += 1; continue; }
      if (TYPE_KEYWORDS.has(t.value)) { words.push(t.value); offset += 1; continue; }
      const alias = this.typeAliases.get(t.value);
      if (alias && alias.dims.length === 0) { words.push(alias.baseType); offset += 1; continue; }
      break;
    }
    if (words.length === 0) return null;
    const closing = this.peek(offset);
    if (closing.type !== 'punct' || closing.value !== ')') return null;
    const type = normalizeType(words.join(' '));
    if (!type) return null;
    // C3.56：`sizeof(float)` / `sizeof(double)` 是编译期字节数，宽度由映射层的表给；
    // 转换目标仍只收整数族（浮点值不在块模型里），所以这条放行只给 `sizeof` 那条路。
    if (!allowFloat && type.split(' ').some((word) => NON_INTEGRAL_TYPE_WORDS.has(word))) return null;
    return { type, length: offset + 1 };
  }

  /**
   * C3.58：`(` 之后的**浮点**类型名（`(float)` / `(double)` / `(long double)`，含限定符与
   * `typedef` 别名）。与 `matchCastType` 同一套词法扫描，只是允许浮点词再把结果筛成浮点族；
   * 整数转换仍走 `matchCastType`，两条判据互不放宽。
   */
  private matchFloatCastType(): { type: string; length: number } | null {
    const scalar = this.matchCastType(true);
    return scalar && isFloatType(scalar.type) ? scalar : null;
  }

  /**
   * C3.42：调用点的实参转换（`PostfixParser` 的抽象方法，后缀层在 `callee(` 之后回调）。
   * C 里实参在进入函数前按**形参的声明类型**转换一次（`uint8_t`
   * 取模、`int8_t` 取低位再符号扩展），块模型的调用块把实参原样传进去——`take8(300)` 在
   * gcc 里进函数时已经是 44，修前生成代码里仍是 300。
   *
   * 只在 `maskNarrowing` 打开时合成同一个 `cast`；默认解析的 AST、构造计数与 C1 parity
   * 不动。指针 / 数组 / 结构体形参承接的是同一个列表，没有值转换，跳过；装得进目标范围的
   * 实参照 C3.41 的口径不补恒等掩码；形参签名读不到时不补，也不猜。
   */
  protected convertArguments(line: number, callee: string, args: CExpr[]): void {
    if (!this.maskNarrowing) return;
    const params = this.functionParams.get(callee);
    if (!params) return;
    const count = Math.min(args.length, params.length);
    for (let index = 0; index < count; index += 1) {
      const param = params[index];
      if (param.isPointer || param.arraySize != null || param.structName) continue;
      const narrowType = normalizeType(param.type);
      if (!NARROW_TYPES.has(narrowType)) continue;
      if (!NARROW_CAST_MASKS.get(narrowType) && !signedNarrowOf(narrowType)) continue;
      if (!this.rhsNeedsConversion(narrowType, args[index])) continue;
      args[index] = { kind: 'cast', type: narrowType, expr: args[index], line };
    }
  }
}
