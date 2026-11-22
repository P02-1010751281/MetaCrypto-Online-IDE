/**
 * 声明说明符与 typedef 层：类型名解析、别名维度、`skipToStatementEnd` 的扫描边界。
 *
 * 从 `parser-decl.ts` 拆出来只为守住单文件 500 行上限（C3.10 之后那个文件逼近上限）；
 * 继承关系是 `ParserBase → SpecParser → InitParser → DeclParser → StmtParser → CParser`，这一层不含
 * 任何语句或表达式逻辑，改动的风险低。
 */

import { ParserBase } from './parser-base';
import { flatArrayLength, MAX_ARRAY_ELEMENTS, QUALIFIERS, TYPE_KEYWORDS, UNSUPPORTED_DECL_KEYWORDS } from './syntax';
import type { DeclSpec, StructField, Token, TypeAlias } from './types';

/** 结构体字段的解析结果（C3.38）；`dims` 为 null 表示长度读不出来。 */
interface StructMember {
  field: string;
  elemType: string;
  dims: number[] | null;
  /** 字段名后是否写了 `[…]`：区分「标量字段」与「长度读不出来的数组字段」。 */
  arraySyntax: boolean;
  pointer: boolean;
  structName: string | null;
  line: number;
}

export abstract class SpecParser extends ParserBase {
  /**
   * 多维数组的承接判据（C3.10 两维 → C3.16 任意维）：摊平开启 + 至少两维 + 每一维都是
   * 正整数字面量 + 摊平后的总长度不超过 `MAX_ARRAY_ELEMENTS`。
   *
   * 任一维不定长、非字面量或总长度超界都回落原口径（各留一条 `multi-dim-array` /
   * `nonliteral-array-size` 诊断）——摊平只对「C 里就是一段连续内存」的定长数组成立。
   * 元素上限不只是 32 位整数：`Array.from({ length: total })` 预分配的是浏览器里的槽位。
   */
  protected canFlattenDims(dims: ReadonlyArray<number | null>): boolean {
    if (!this.flattenMultiDim || dims.length < 2) return false;
    if (!dims.every((dim) => typeof dim === 'number' && Number.isInteger(dim) && dim > 0)) return false;
    return flatArrayLength(dims as number[]) <= MAX_ARRAY_ELEMENTS;
  }

  protected parseDeclSpec(): DeclSpec {
    let typeText = '';
    let isStatic = false;
    let isConst = false;
    let unsupportedDecl = false;
    let consumed = false;
    let aliasDims: Array<number | null> | null = null;
    let structName: string | null = null;
    let structNested = false;
    let structOuterSize: number | undefined;
    let structInnerSize: number | undefined;
    while (true) {
      const t = this.peek();
      if (t.type !== 'ident') break;
      if (UNSUPPORTED_DECL_KEYWORDS.has(t.value)) {
        this.diag.unsupported(t.line, 'aggregate-type', `不支持 ${t.value} 声明`);
        unsupportedDecl = true;
        this.next();
        // 跳过类型名
        if (this.peek().type === 'ident') this.next();
        consumed = true;
        break;
      }
      if (QUALIFIERS.has(t.value)) {
        if (t.value === 'static') isStatic = true;
        if (t.value === 'const') isConst = true;
        typeText += `${t.value} `;
        this.next();
        consumed = true;
        continue;
      }
      const structAlias = this.structAliases.get(t.value);
      if (structAlias) {
        // C3.38：单字段数组结构体按它的数组成员承接——内存里就是那一段连续元素，
        // `poly v;` 因此声明成 `int16_t v[256]`；`structName` 留给成员访问识别。
        // C3.43：字段是结构体数组（`polyvec`）时按「列表的列表」承接，`aliasDims` 不再给
        // 一维长度，由嵌套路径单独处理；多字段（`keccak_state`）按字段顺序摊成一条列表。
        const first = structAlias.fields[0];
        if (structAlias.nested) {
          const inner = first?.structName ? this.structAliases.get(first.structName) : undefined;
          typeText += `${inner?.fields[0]?.baseType ?? 'int'} `;
          aliasDims = null;
          structNested = true;
          structOuterSize = structAlias.totalSize;
          structInnerSize = structAlias.innerSize;
        } else {
          typeText += `${first?.baseType ?? 'int'} `;
          aliasDims = [structAlias.totalSize];
        }
        structName = t.value;
        this.next();
        consumed = true;
        continue;
      }
      if (TYPE_KEYWORDS.has(t.value)) {
        typeText += `${t.value} `;
        this.next();
        consumed = true;
        continue;
      }
      const alias = this.typeAliases.get(t.value);
      if (alias) {
        typeText += `${alias.baseType} `;
        aliasDims = alias.dims;
        if (alias.structName) {
          structName = alias.structName;
          if (alias.nested) {
            aliasDims = null;
            structNested = true;
            structOuterSize = alias.outerSize;
            structInnerSize = alias.innerSize;
          }
        }
        this.next();
        consumed = true;
        continue;
      }
      break;
    }
    if (!consumed) {
      const t = this.peek();
      throw new Error(`语法错误：第 ${t.line} 行无法识别声明类型（实际 ${t.value || t.type}）`);
    }
    return {
      typeText: typeText.trim(),
      baseType: typeText.replace(/const|static|volatile|register|inline|extern/g, '').trim(),
      isStatic,
      isConst,
      unsupportedDecl,
      aliasDims,
      structName,
      structNested,
      structOuterSize,
      structInnerSize,
    };
  }

  /**
   * `typedef <base> <name>[d1][d2];` —— 只支持「给已有标量/数组类型起别名」。
   *
   * 为什么必须支持它：真实第三方代码里 `state_t`（= uint8_t[4][4]）这类别名是常态，
   * 不支持就会在函数签名处直接抛「无法识别声明类型」，整个样本连签名都拿不到。
   * 结构体/联合体/枚举/函数指针别名仍然判 unsupported —— 块模型里没有对应形态。
   */
  protected parseTypedef(): void {
    this.next(); // typedef
    if (this.flattenStructs && this.atIdent('struct')) {
      this.parseStructTypedef();
      return;
    }
    const spec = this.parseDeclSpec();
    if (spec.unsupportedDecl) { this.skipToStatementEnd(); return; }
    const nameTok = this.expect('ident');
    const dims: Array<number | null> = [];
    while (this.atPunct('[')) {
      this.next();
      if (this.atPunct(']')) {
        this.diag.unsupported(nameTok.line, 'unsized-array', '别名数组没有长度');
        dims.push(null);
        this.next();
        continue;
      }
      const expr = this.parseExpression();
      const length = this.arrayLengthOf(expr);
      dims.push(length);
      if (length == null) this.diag.unsupported(nameTok.line, 'nonliteral-array-size', '别名数组长度不是字面量');
      this.expectPunct(']');
    }
    this.expectPunct(';');
    const alias: TypeAlias = {
      baseType: spec.baseType,
      dims,
      line: nameTok.line,
      source: `typedef ${spec.typeText} ${nameTok.value}`,
    };
    // C3.43：`typedef keccak_state xof_state;` 这类别名要带着结构体身份，
    // 否则 `xof_state s;` 只剩一个扁平列表，成员访问与取址都认不出来。
    if (spec.structName) {
      alias.structName = spec.structName;
      if (spec.structNested) {
        alias.nested = true;
        alias.outerSize = spec.structOuterSize;
        alias.innerSize = spec.structInnerSize;
      }
    }
    this.typeAliases.set(nameTok.value, alias);
  }

  /**
   * `typedef struct { T field[N]; } name;`（C3.38）——只承接「单字段、字段是定长数组、
   * 元素是标量」这一档，其余形态逐条诊断后整段跳过。
   *
   * 为什么只这一档：单字段数组结构体在内存里就是那一段连续元素（没有 padding 可藏），
   * 摊平成列表逐值等价。多字段（`keccak_state`）要把字段拆成互不相干的变量、`union` 要
   * 重解释同一段内存、嵌套结构体字段（`poly vec[K]`）是结构体数组——三种都换语义，不猜。
   */
  private parseStructTypedef(): void {
    const structTok = this.next(); // struct
    if (!this.atPunct('{')) {
      this.diag.unsupported(structTok.line, 'aggregate-type', '不支持带标签的结构体声明（只承接 typedef struct { … } 形式）');
      this.skipToStatementEnd();
      return;
    }
    this.next(); // {
    const members: StructMember[] = [];
    while (!this.atPunct('}') && !this.at('eof')) {
      if (this.atPunct(';') || this.atPunct(',')) { this.next(); continue; }
      const member = this.parseStructMember();
      if (member) members.push(member);
    }
    this.expectPunct('}');
    const nameTok = this.expect('ident');
    if (this.atPunct('[')) {
      // `typedef struct { … } name[K];` 是结构体数组的别名：容器维度与字段维度要摊成两维，
      // 成员链（`a[i].field[j]`）不在本片范围。
      this.diag.unsupported(nameTok.line, 'struct-array', '不支持结构体数组别名（容器维度与字段维度要摊成两维）');
      this.skipToStatementEnd();
      return;
    }
    this.expectPunct(';');
    this.registerStructAlias(nameTok, members);
  }

  /** 结构体字段：`<限定词/类型> <名字>[N];`。字段仍是声明，超集外的类型走同一条诊断。 */
  private parseStructMember(): StructMember | null {
    const spec = this.parseDeclSpec();
    if (spec.unsupportedDecl) {
      // 嵌套 `struct` / `union` 成员：parseDeclSpec 已记过一条 aggregate-type。
      this.skipToStatementEnd();
      return null;
    }
    let stars = 0;
    while (this.atPunct('*')) { stars += 1; this.next(); }
    const nameTok = this.expect('ident');
    const bracketDims: number[] = [];
    let literal = true;
    let seenBracket = false;
    while (this.atPunct('[')) {
      seenBracket = true;
      this.next();
      const length = this.arrayLengthOf(this.parseExpression());
      if (length == null || length <= 0) literal = false;
      else bracketDims.push(length);
      this.expectPunct(']');
    }
    this.expectPunct(';');
    // C3.43：字段维度分三种来源——结构体字段吃自己的容器维度（`poly v[K]`），
    // typedef 别名数组吃别名自带的维度（`state_t s;`），其余吃方括号（`uint16_t c[N]`）。
    let dims: number[] | null;
    if (spec.structName) {
      dims = literal && bracketDims.length > 0 ? bracketDims : null;
    } else if (spec.aliasDims && spec.aliasDims.length > 0) {
      if (bracketDims.length > 0) literal = false;
      dims = literal && spec.aliasDims.every((dim) => dim != null && dim > 0)
        ? (spec.aliasDims as number[])
        : null;
    } else {
      dims = literal && bracketDims.length > 0 ? bracketDims : null;
    }
    return {
      field: nameTok.value,
      elemType: spec.baseType,
      dims,
      arraySyntax: seenBracket || (spec.aliasDims != null && spec.aliasDims.length > 0),
      pointer: stars > 0,
      structName: spec.structName,
      line: nameTok.line,
    };
  }

  /**
   * 结构体布局登记（C3.38 单字段 → C3.43 嵌套与多字段）。
   *
   * 两种布局：
   *   - flat：字段全是标量/定长数组，按字段顺序摊成一条列表（`poly`、`keccak_state`）；
   *   - nested：唯一字段是结构体数组，按「列表的列表」承接（`polyvec`）。
   * 指针字段、两层以上嵌套、混合布局都逐条诊断，不猜。
   */
  private registerStructAlias(nameTok: Token, members: StructMember[]): void {
    const reject = (why: string): void => {
      this.diag.unsupported(nameTok.line, 'aggregate-type', why);
    };
    if (members.length === 0) {
      reject(`结构体 ${nameTok.value} 没有字段`);
      return;
    }
    if (members.some((member) => member.pointer)) {
      reject('不支持结构体字段是指针');
      return;
    }
    const structFields = members.filter((member) => member.structName);
    if (structFields.length > 0 && members.length > 1) {
      reject(`不支持「结构体字段 + 其它字段」的混合布局（${nameTok.value}）`);
      return;
    }
    if (structFields.length === 1) {
      const member = structFields[0];
      if (!member.dims || member.dims.length === 0) {
        reject(`结构体 ${nameTok.value} 的字段 ${member.field} 必须是结构体数组`);
        return;
      }
      if (member.dims.length > 1) {
        reject(`不支持多维结构体字段 ${nameTok.value}.${member.field}`);
        return;
      }
      const ref = this.structAliases.get(member.structName as string);
      if (!ref) {
        reject(`结构体 ${nameTok.value} 的字段类型 ${member.structName} 尚未登记`);
        return;
      }
      if (ref.nested) {
        reject(`不支持两层以上的嵌套结构体 ${nameTok.value}`);
        return;
      }
      const outer = member.dims.reduce((acc, dim) => acc * dim, 1);
      if (!Number.isSafeInteger(outer) || outer <= 0 || outer > MAX_ARRAY_ELEMENTS) {
        reject(`结构体 ${nameTok.value} 的容器维度超界`);
        return;
      }
      this.structAliases.set(nameTok.value, {
        name: nameTok.value,
        fields: [{
          name: member.field,
          baseType: ref.fields[0].baseType,
          dims: member.dims,
          structName: member.structName as string,
          offset: 0,
        }],
        totalSize: outer,
        nested: true,
        innerSize: ref.totalSize,
        line: nameTok.line,
      });
      return;
    }
    const fields: StructField[] = [];
    let offset = 0;
    for (const member of members) {
      if (!member.dims) {
        if (member.arraySyntax) {
          // 写了 `[…]` 但长度读不出来：不能当标量（那会把内存说少）。
          reject(`结构体 ${nameTok.value} 的字段 ${member.field} 必须是定长数组`);
          return;
        }
        // 标量字段（`unsigned int pos;`）：占一个列表位置。
        fields.push({ name: member.field, baseType: member.elemType, dims: [], offset });
        offset += 1;
        continue;
      }
      if (member.dims.length > 1) {
        reject(`不支持多维结构体字段 ${nameTok.value}.${member.field}`);
        return;
      }
      const size = member.dims.reduce((acc, dim) => acc * dim, 1);
      if (!Number.isSafeInteger(size) || size <= 0) {
        reject(`结构体 ${nameTok.value} 的字段 ${member.field} 长度超界`);
        return;
      }
      fields.push({ name: member.field, baseType: member.elemType, dims: member.dims, offset });
      offset += size;
    }
    if (offset <= 0 || offset > 0x7fffffff) {
      reject(`结构体 ${nameTok.value} 摊平后长度超界`);
      return;
    }
    this.structAliases.set(nameTok.value, {
      name: nameTok.value,
      fields,
      totalSize: offset,
      nested: false,
      innerSize: 0,
      line: nameTok.line,
    });
  }

  protected skipToStatementEnd(): void {
    let depth = 0;
    while (!this.at('eof')) {
      if (this.atPunct('{')) depth += 1;
      if (this.atPunct('}')) {
        if (depth === 0) { this.next(); return; }
        depth -= 1;
      }
      if (this.atPunct(';') && depth === 0) { this.next(); return; }
      this.next();
    }
  }
}
