/**
 * C 子集解析器的「后缀与基本项」半边：函数调用（含 `sizeof` 类型名与调用点实参转换的挂点）、
 * 下标（多维缓冲区摊平）、自增自减、结构体成员访问，以及字面量/标识符/括号这些基本项。
 *
 * 继承自 `StmtParser`（语句层），自身被 `CParser` 继承以补上赋值/三元/二元/一元/转换。
 * 分文件只为守住单文件 500 行上限；表达式解析通过基类的抽象方法 `parseExpression` 回调，
 * 避免与 `parser.ts` 成环。调用点实参转换 `convertArguments` 由子类实现——它的判据依赖
 * 声明层的窄化表，留在 `CParser` 里。
 */

import { StmtParser } from './parser-stmt';
import { flatArrayLength, floatLiteralMessage } from './syntax';
import type { CExpr, VarInfo } from './types';

export abstract class PostfixParser extends StmtParser {
  /**
   * C3.42：调用点的实参转换。后缀层只负责在 `callee(` 之后回调一次；判据（形参声明、
   * `maskNarrowing`、窄化表与右值范围）都在实现类里，这里不重复。
   */
  protected abstract convertArguments(line: number, callee: string, args: CExpr[]): void;

  /**
   * `(` 之后的整数类型名扫描（含 `sizeof` 放行浮点的那条路）。实现在 `CParser`：强制转换与
   * `sizeof` 类型名共用同一条词法判据，放在一起才不会再分叉。
   */
  protected abstract matchCastType(allowFloat?: boolean): { type: string; length: number } | null;

  /**
   * C3.52：`sizeof(` 之后扫一个**整型**类型名（多词写法 + 限定符 + `typedef` 标量别名）。
   *
   * 与 `matchCastType` 同一套词法判据，两处放宽：`sizeof(x)` 与强制转换不同，`x` 可能是
   * 变量——C 的命名空间规则里变量遮住 typedef，所以名字在作用域里已经是变量时返回 null，
   * 交回「调用」路径按变量承接（`sizeof(buf)` 折元素数 × 元素宽度）；C3.56 起还收
   * `float` / `double`（`sizeof(float)` / `sizeof(double)` 与带限定符的写法），因为它们是
   * 编译期字节数，宽度由映射层的类型表给。指针类型（`sizeof(void *)`）仍返回 null：块模型里
   * 没有指针值，按元素宽度编造比不翻更糟，留给映射层记诊断。
   */
  private matchSizeofTypeName(): SizeofOperand | null {
    const first = this.peek(1);
    if (first.type === 'ident') {
      const info = this.lookupVar(first.value);
      if (info?.structName) {
        // C3.54：结构体变量的 `sizeof` 按 C 的存储布局算（元素数 × 首字段宽度在多字段
        // 结构体上是错的：`uint8_t a[3]; uint32_t b;` 摊平 4 个元素、C 的 sizeof 是 8）。
        const closing = this.peek(2);
        if (closing.type !== 'punct' || closing.value !== ')') return null;
        const count = info.structArray ? info.arraySize : 1;
        if (count == null) return null;
        return { type: info.structName, display: first.value, length: 3, struct: true, count };
      }
      if (info) return null;
    }
    const scalar = this.matchCastType(true);
    if (scalar) return { ...scalar, display: scalar.type, struct: false, count: 1 };
    // 已登记的结构体别名（单 token）：`sizeof(poly)`。`matchCastType` 只收 `typedef` 标量
    // 别名与内建整型，结构体别名不在它的表里，这里单独认一次，后面按布局折。
    const name = this.peek(1);
    if (name.type !== 'ident' || !this.structAliases.has(name.value)) return null;
    const closing = this.peek(2);
    if (closing.type !== 'punct' || closing.value !== ')') return null;
    return { type: name.value, display: name.value, length: 3, struct: true, count: 1 };
  }

  /** C3.54：把结构体操作数折成整数字面量；布局读不出来时记一条诊断并返回 null。 */
  private foldStructSizeof(operand: SizeofOperand, line: number): CExpr | null {
    const layout = this.structLayoutOf(operand.type);
    const size = layout ? layout.size * operand.count : null;
    if (size !== null && Number.isSafeInteger(size) && size > 0 && size <= 0xffffffff) {
      return { kind: 'num', value: size, text: String(size), line };
    }
    this.diag.unsupported(
      line,
      'sizeof-struct',
      `sizeof(${operand.display}) 的结构体布局读不出来（字段类型未知、嵌套过深或超出 32 位），不折`,
    );
    return null;
  }

  protected parsePostfix(): CExpr {
    let expr = this.parsePrimary();
    /** C3.38：这一串后缀里已经摊平过一次成员访问（防止 `a.c.c` 被连摊两次）。 */
    let structFlattened = false;
    while (true) {
      const t = this.peek();
      if (t.type !== 'punct') break;
      if (t.value === '(') {
        // C3.52：`sizeof(unsigned int)` —— 多词类型名与 `typedef` 标量别名按类型名承接。
        // 修前 `unsigned` 被当成变量名、`int` 变成第二个 token，解析器报语法错误并整条
        // 语句丢弃；这里先按 C 的类型名语法扫一遍，扫出来就换成与 `sizeof(uint8_t)` 同一个
        // `call(sizeof, [ident])` 形状，宽度仍由映射层的表判（解析层不另存宽度）。
        // C3.54：结构体（类型名或变量）的 `sizeof` 按 C 的存储布局当场折成数字——块模型里
        // 结构体是摊平的一条列表，没有填充槽，交给映射层只会按「元素数 × 首字段宽度」算错。
        if (expr.kind === 'ident' && expr.name === 'sizeof' && this.sizeofTypeNames) {
          const operand = this.matchSizeofTypeName();
          if (operand) {
            for (let i = 0; i < operand.length; i += 1) this.next();
            if (operand.struct) {
              const folded = this.foldStructSizeof(operand, t.line);
              expr = folded ?? { kind: 'unsupported-expr', construct: 'sizeof', line: t.line };
              continue;
            }
            expr = {
              kind: 'call',
              callee: 'sizeof',
              args: [{ kind: 'ident', name: operand.type, line: t.line }],
              line: t.line,
            };
            continue;
          }
        }
        // 调用（callee 可能是 ident 或别的表达式）
        this.next();
        const args: CExpr[] = [];
        if (!this.atPunct(')')) {
          while (true) {
            args.push(this.parseExpression());
            if (this.atPunct(',')) { this.next(); continue; }
            break;
          }
        }
        this.expectPunct(')');
        if (expr.kind !== 'ident') {
          this.diag.unsupported(t.line, 'indirect-call', '不支持函数指针/间接调用');
          expr = { kind: 'unsupported-expr', construct: 'indirect-call', line: t.line };
          continue;
        }
        // C3.42：实参按形参的声明类型转换一次（C 的赋值转换发生在进入函数之前）。
        this.convertArguments(t.line, expr.name, args);
        expr = { kind: 'call', callee: expr.name, args, line: t.line };
        continue;
      }
      if (t.value === '[') {
        this.next();
        const index = this.parseExpression();
        this.expectPunct(']');
        const buffer = this.flatBufferOf(expr);
        if (buffer) {
          // C3.10/C3.16：C 的 `T a[H][W]…` 是连续内存，`a[i][j]…` 与摊平后的
          // `a[(i*W + j)*D + …]` 是同一个左值——按行主序摊平到一维列表是逐值等价的改写。
          // 少一个下标（取一整行 / 一层）没有对应块。
          const indices: CExpr[] = [index];
          let complete = true;
          while (indices.length < buffer.dims.length) {
            if (!this.atPunct('[')) {
              this.diag.unsupported(t.line, 'multi-dim-partial', '多维数组只承接全下标读写（`a[i][j]…`），少一个下标没有对应块');
              complete = false;
              break;
            }
            this.next();
            indices.push(this.parseExpression());
            this.expectPunct(']');
          }
          if (!complete) {
            expr = { kind: 'unsupported-expr', construct: 'multi-dim-partial', line: t.line };
            continue;
          }
          expr = {
            kind: 'index',
            base: { kind: 'ident', name: buffer.name, line: buffer.line },
            index: flatIndex(indices, buffer.dims, t.line),
            line: t.line,
          };
          continue;
        }
        // C3.43：结构体数组/嵌套结构体的元素是「结构体值」（一层列表），标记出来，
        // 后续 `.field` 才知道拿哪个布局继续解析。
        const indexed: CExpr = { kind: 'index', base: expr, index, line: t.line };
        if (expr.kind === 'ident') {
          const info = this.lookupVar(expr.name);
          if (info?.structName) {
            const alias = this.structAliases.get(info.structName);
            // 结构体数组的元素 / 指向结构体数组的指针，取出的是结构体值；
            // 嵌套结构体（`polyvec pv`）取的是它的字段元素。
            if (info.structArray || (info.isPointer === true && alias?.nested)) {
              indexed.elemStruct = info.structName;
            } else if (!info.isArray && alias?.nested) {
              const field = alias.fields[0];
              if (field?.structName) indexed.elemStruct = field.structName;
            }
          }
        }
        expr = indexed;
        continue;
      }
      if (t.value === '++' || t.value === '--') {
        this.next();
        expr = { kind: 'incdec', op: t.value, prefix: false, expr, line: t.line };
        continue;
      }
      if (t.value === '.' || t.value === '->') {
        // C3.43：成员访问由 `structMemberAccess` 自己消费 `.`/`->` 与字段名（多字段布局
        // 还要顺带消费 `[i]` 才能算偏移）；认不出来才回到老口径。
        const mapped = this.structMemberAccess(expr, structFlattened);
        if (mapped === 'unsupported') {
          structFlattened = true;
          expr = { kind: 'unsupported-expr', construct: 'member-access', line: t.line };
          continue;
        }
        if (mapped) {
          structFlattened = true;
          expr = mapped;
          continue;
        }
        this.next();
        if (this.peek().type === 'ident') this.next();
        this.diag.unsupported(t.line, 'member-access', '不支持结构体成员访问');
        expr = { kind: 'unsupported-expr', construct: 'member-access', line: t.line };
        continue;
      }
      break;
    }
    return expr;
  }

  /**
   * 单字段数组结构体的成员访问（C3.38）：`v.c` / `p->c` 摊平成承载它的那个列表本身。
   *
   * 返回 `null` = 不认识（调用方按原口径记「不支持结构体成员访问」）；返回 `'unsupported'`
   * = 认出了结构体但这一形态不在子集（字段名不符、成员链、对成员做指针算术）。两种返回
   * 都不吃 token，由调用方统一吃掉 `.`/`->` 与字段名——这样老口径的跳过逻辑只有一处。
   */
  /**
   * 成员访问（C3.38 单字段 → C3.43 多字段 / 嵌套 / 链式）。
   *
   * 自己消费 `.`/`->` 与字段名；多字段布局里的数组字段还要把 `[i]` 一并吃掉才能算偏移。
   * 返回：
   *   - 表达式：摊平结果（单字段返回基表达式本身，多字段返回偏移下标）；
   *   - `'unsupported'`：认出了结构体但这一形态不在子集（已记诊断、token 已消费）；
   *   - `null`：不是结构体成员访问（token 未消费，调用方按老口径处理）。
   */
  private structMemberAccess(base: CExpr, alreadyFlattened: boolean): CExpr | 'unsupported' | null {
    if (!this.flattenStructs) return null;
    let aliasName: string;
    let info: VarInfo | null = null;
    if (base.kind === 'ident') {
      info = this.lookupVar(base.name);
      if (!info || !info.structName) return null;
      aliasName = info.structName;
      // `a.c.c` 不可能是同一个字段再读一次，只可能是成员链：不认。
      if (alreadyFlattened) {
        this.diag.unsupported(this.peek().line, 'member-access', '不支持成员链（同一结构体上连续取成员）');
        this.next();
        if (this.peek().type === 'ident') this.next();
        return 'unsupported';
      }
    } else if (base.kind === 'index' && base.elemStruct) {
      aliasName = base.elemStruct;
    } else {
      return null;
    }
    const alias = this.structAliases.get(aliasName);
    if (!alias) return null;
    const opTok = this.peek();
    // 类型规则照 C：`.` 要非指针、`->` 要指针；写反了不替它圆场。
    const arrow = opTok.value === '->';
    if (base.kind === 'ident') {
      if (arrow ? info!.isPointer !== true : info!.isPointer === true) return null;
    } else if (arrow) {
      return null;
    }
    const fieldTok = this.peek(1);
    if (fieldTok.type !== 'ident') return null;
    const field = alias.fields.find((entry) => entry.name === fieldTok.value);
    if (!field) {
      this.next();
      this.next();
      this.diag.unsupported(fieldTok.line, 'member-access', `结构体 ${aliasName} 没有字段 ${fieldTok.value}`);
      return 'unsupported';
    }
    this.next();
    this.next();
    const nextTok = this.peek();
    if (field.dims.length > 0 || field.structName) {
      // 整个字段当值只认「完整的使用」：`ntt(p->c)` 传同一个列表、`p->c[i]` 由调用方
      // 继续下标。后面紧跟运算符就是指针算术（`p->c + 8*i`），块模型没有指针。
      const okNext = nextTok.type === 'punct'
        && (nextTok.value === '[' || [',', ')', ';', ']'].includes(nextTok.value));
      if (!okNext) {
        this.diag.unsupported(fieldTok.line, 'member-pointer-arith', '不支持对结构体数组成员做指针算术或取址');
        return 'unsupported';
      }
      if (field.structName) {
        // 嵌套结构体的字段：后面跟 `[i]` 时在这里吃掉，落成带元素类型的下标；
        // 整个字段当值时就是这层列表本身。
        if (this.atPunct('[')) {
          this.next();
          const sub = this.parseExpression();
          this.expectPunct(']');
          return { kind: 'index', base, index: sub, line: sub.line, elemStruct: field.structName };
        }
        return base;
      }
      if (alias.fields.length === 1) {
        // 单字段 flat：整层列表就是字段，后续 `[i]` 由调用方继续。
        return base;
      }
      // 多字段里的数组字段（`st.s[i]`）：在这里把下标吃掉，落成 `st[offset + i]`。
      if (!this.atPunct('[')) {
        this.diag.unsupported(fieldTok.line, 'member-pointer-arith', '不支持把多字段结构体的数组字段整体传出');
        return 'unsupported';
      }
      this.next();
      const sub = this.parseExpression();
      this.expectPunct(']');
      let at: CExpr = sub;
      if (field.offset !== 0) {
        at = sub.kind === 'num'
          ? { kind: 'num', value: Number(sub.value) + field.offset, text: String(Number(sub.value) + field.offset), line: sub.line }
          : { kind: 'bin', op: '+', left: { kind: 'num', value: field.offset, text: String(field.offset), line: sub.line }, right: sub, line: sub.line };
      }
      return { kind: 'index', base, index: at, line: sub.line };
    }
    // 标量字段：按字段偏移取一个元素（多字段结构体）。
    return {
      kind: 'index',
      base,
      index: { kind: 'num', value: field.offset, text: String(field.offset), line: fieldTok.line },
      line: fieldTok.line,
    };
  }

  /** C3.43：取址只对列表型操作数承接（结构体 / 结构体数组 / 结构体数组元素）。 */
  protected isListLike(expr: CExpr): boolean {
    if (expr.kind === 'ident') {
      const info = this.lookupVar(expr.name);
      return !!info && (info.isArray || info.isPointer === true || !!info.structName);
    }
    if (expr.kind === 'index') return !!expr.elemStruct;
    return false;
  }

  private parsePrimary(): CExpr {
    const t = this.peek();
    if (t.type === 'floatnum') {
      // C3.58：整段浮点写法（`2.5` / `1e3` / `.5` / `1.5e-3f` / `0x1p3`）一条诊断。不能按
      // `parseInt` 读：`1e3` 会变成 1000、`2.5` 会变成 2，静默改值比报错更糟。
      this.next();
      this.diag.unsupported(t.line, 'float-literal', floatLiteralMessage(t.value));
      return { kind: 'unsupported-expr', construct: 'float-literal', line: t.line };
    }
    if (t.type === 'num') {
      this.next();
      const value = t.value.toLowerCase().startsWith('0x')
        ? parseInt(t.value.slice(2), 16)
        : parseInt(t.value, 10);
      return { kind: 'num', value, text: t.value, line: t.line };
    }
    if (t.type === 'char') {
      this.next();
      const inner = t.value.slice(1, -1);
      const value = inner.length === 1 ? inner.charCodeAt(0) : 0;
      return { kind: 'num', value, text: t.value, line: t.line };
    }
    if (t.type === 'str') {
      this.diag.unsupported(t.line, 'string-literal', '字符串字面量不参与密码运算，按不支持记录');
      this.next();
      return { kind: 'unsupported-expr', construct: 'string-literal', line: t.line };
    }
    if (t.type === 'ident') {
      this.next();
      return { kind: 'ident', name: t.value, line: t.line };
    }
    if (t.type === 'punct' && t.value === '(') {
      this.next();
      const expr = this.parseExpression();
      this.expectPunct(')');
      return expr;
    }
    throw new Error(`语法错误：第 ${t.line} 行无法开始表达式（实际 ${t.type} ${JSON.stringify(t.value)}）`);
  }

  /** 变量表里的名字是否是多维缓冲区的指针形参（`state_t* p`，`state_t = T[H][W]…`）。 */
  protected isFlatPointer(name: string): boolean {
    const v = this.lookupVar(name);
    return Boolean(v) && v?.isPointer === true && Array.isArray(v?.dims) && (v?.dims?.length ?? 0) >= 2;
  }

  /**
   * `expr` 指向的多维缓冲区（C3.10/C3.16）：`a`（多维数组）或 `(*p)`（缓冲区的指针形参）。
   *
   * 两种取用方式不能混：非指针数组写 `a[i][j]`，指针形参写 `(*p)[i][j]`——反过来在 C 里
   * 都是类型错误，这里也不替它猜（返回 null，走原来的口径）。
   */
  private flatBufferOf(expr: CExpr): { name: string; line: number; dims: number[] } | null {
    let name: string;
    let line: number;
    let throughDeref = false;
    if (expr.kind === 'ident') {
      name = expr.name;
      line = expr.line;
    } else if (expr.kind === 'un' && expr.op === '*' && expr.expr.kind === 'ident') {
      name = expr.expr.name;
      line = expr.expr.line;
      throughDeref = true;
    } else {
      return null;
    }
    const v = this.lookupVar(name);
    if (!v || !Array.isArray(v.dims) || v.dims.length < 2) return null;
    if (throughDeref !== Boolean(v.isPointer)) return null;
    return { name, line, dims: v.dims };
  }
}

/**
 * 多维下标 → 摊平后的一维下标（C3.10 两维 → C3.16 任意维）。
 *
 * `[i0][i1]…[ik]` → `i0*s1 + i1*s2 + … + ik`，其中 `sk` 是第 k 维之后所有维的乘积
 * （C 的行主序 stride）；所有下标都是字面量时整条折成一个数，stride 为 1 时省掉那次乘法。
 * 剩下的 `*` 与 `+` 是真实二元运算，会照常落块并计入 AST 构造计数——V1 判据两侧同源。
 */
function flatIndex(indices: CExpr[], dims: number[], line: number): CExpr {
  if (indices.every((item) => item.kind === 'num')) {
    let value = 0;
    for (let k = 0; k < indices.length; k += 1) {
      value = value * dims[k] + (indices[k] as Extract<CExpr, { kind: 'num' }>).value;
    }
    return { kind: 'num', value, text: String(value), line };
  }
  let acc: CExpr | null = null;
  for (let k = 0; k < indices.length; k += 1) {
    const stride = flatArrayLength(dims.slice(k + 1));
    let term = indices[k];
    if (stride !== 1) term = scaleIndex(term, stride, line);
    acc = acc === null ? term : addIndex(acc, term, line);
  }
  return acc as CExpr;
}

/** `term * stride`：两边都是字面量时折成一个数。 */
function scaleIndex(term: CExpr, stride: number, line: number): CExpr {
  if (term.kind === 'num') {
    const value = term.value * stride;
    return { kind: 'num', value, text: String(value), line };
  }
  return {
    kind: 'bin',
    op: '*',
    left: term,
    right: { kind: 'num', value: stride, text: String(stride), line },
    line,
  };
}

/** `left + right`：两边都是字面量时折成一个数，任一侧是 0 时直接返回另一侧（省掉一个块）。 */
function addIndex(left: CExpr, right: CExpr, line: number): CExpr {
  if (left.kind === 'num' && right.kind === 'num') {
    const value = left.value + right.value;
    return { kind: 'num', value, text: String(value), line };
  }
  if (left.kind === 'num' && left.value === 0) return right;
  if (right.kind === 'num' && right.value === 0) return left;
  return { kind: 'bin', op: '+', left, right, line };
}

/**
 * C3.52 / C3.54：`sizeof(...)` 的操作数。
 *
 * `struct` 为真时 `type` 是结构体别名（变量操作数也换成它的结构体名）、`count` 是外层
 * 数组长度（非数组为 1），`display` 保留源码里的写法只用于诊断文案。
 */
interface SizeofOperand {
  type: string;
  display: string;
  length: number;
  struct: boolean;
  count: number;
}
