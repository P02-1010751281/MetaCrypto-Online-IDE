/**
 * 形参层：`parseParam` —— 一个形参的类型、指针层数与数组形状（C3.5 / C3.10 / C3.38）。
 *
 * 从 `parser-decl.ts` 拆出来只为守住单文件 500 行上限（C3.38 加完结构体形参后那个文件
 * 到了 532 行）；继承关系因此是
 * ParserBase → SpecParser → InitParser → ParamParser → DeclParser → StmtParser → CParser。
 * 这一层不碰语句、声明符与表达式，只解析一个形参，改动的风险低。
 */

import { InitParser } from './parser-init';
import { flatArrayLength } from './syntax';
import type { CParam } from './types';

export abstract class ParamParser extends InitParser {
  protected parseParam(): CParam | null {
    const spec = this.parseDeclSpec();
    if (spec.unsupportedDecl) { this.skipToStatementEnd(); return null; }
    // 指针形参按「一维可写列表」的形状约定承接（C3.5）：`uint8_t* p` 在块模型里就是
    // `int_list` 形参，体内 `p[i]` 已经是列表读写块。解析层仍照原样记一条 `pointer`
    // 诊断——C1 的 parity 与 P3 落盘基线按「解析器不理解指针」钉死；这一条在入口层
    // （`workspace.ts`）按「单级指针形参已承接」过滤掉，两级以上指针仍不支持并保留诊断。
    let stars = 0;
    let starLine = 0;
    while (this.atPunct('*')) {
      starLine = this.peek().line;
      stars += 1;
      this.next();
    }
    let isPointer = stars > 0;
    if (stars === 1) {
      this.diag.unsupported(starLine, 'pointer', '不支持指针参数');
    } else if (stars > 1) {
      this.diag.unsupported(starLine, 'pointer', '不支持多级指针参数');
    }
    if (this.atPunct(')')) return null;
    const nameTok = this.expect('ident');
    let arraySize: number | null = null;
    let arrayDims: number[] | undefined;
    let hasBracketDims = false;
    const bracketDims: Array<number | null> = [];
    if (this.atPunct('[')) {
      hasBracketDims = true;
      this.next();
      const dims = bracketDims;
      if (this.atPunct(']')) {
        this.diag.unsupported(this.peek().line, 'unsized-array', '不定长数组形参没有长度，块模型需要定长');
        dims.push(null);
      } else {
        const expr = this.parseExpression();
        const size = this.arrayLengthOf(expr);
        if (size == null) this.diag.unsupported(nameTok.line, 'nonliteral-array-size', '数组长度不是字面量');
        dims.push(size);
      }
      this.expectPunct(']');
      // 多维数组：块模型只有定长一维。必须消费掉多余维度，否则 expectPunct(')') 抛错、
      // 整份样本连签名都拿不到（tiny-AES-c 的 uint8_t[4][4] 实测就卡在这里）。
      while (this.atPunct('[')) {
        this.next();
        const extra = this.atPunct(']') ? null : this.parseExpression();
        dims.push(extra ? this.arrayLengthOf(extra) : null);
        this.expectPunct(']');
      }
      if (!spec.structName) {
        if (this.canFlattenDims(dims)) {
          // C3.10/C3.16：定长多维数组按 C 的行主序摊平（`[H][W][D]` → 长度 H*W*D 的一维）。
          arrayDims = dims as number[];
          arraySize = flatArrayLength(arrayDims);
        } else {
          arraySize = dims[0];
          for (let extra = 1; extra < dims.length; extra += 1) {
            this.diag.unsupported(nameTok.line, 'multi-dim-array', '不支持多维数组');
          }
        }
      }
    } else if (isPointer && this.canFlattenDims(spec.aliasDims ?? [])) {
      // C3.10：`state_t* p`（`state_t = T[H][W]`）是指向二维缓冲区的指针，`(*p)[r][c]` 摊平
      // 成 `p[r*W + c]` 后逐值等价；形参形状仍按 C3.5 的「缓冲区 = 一维可写列表」承接。
      const alias = spec.aliasDims as number[];
      arrayDims = alias;
    } else if (!isPointer && spec.aliasDims && spec.aliasDims.length > 0) {
      // 形参直接写成别名且不是指针（如 `state_t s`）：维度来自 typedef 本身。
      // 指针形参（`state_t* s`）不吃这条分支：它指向整个数组，不是「长度 4 的数组形参」。
      if (this.canFlattenDims(spec.aliasDims)) {
        arrayDims = spec.aliasDims as number[];
        arraySize = flatArrayLength(arrayDims);
      } else {
        arraySize = spec.aliasDims[0];
        if (spec.aliasDims.length > 1) this.diag.unsupported(nameTok.line, 'multi-dim-array', '不支持多维数组');
      }
    }
    // C3.43：结构体数组形参（`poly a[K]`）与嵌套结构体（`polyvec *r`）按「列表的列表」
    // 承接；两层以上仍诊断。按值传递结构体照旧记语义漂移（C 传副本，块模型传同一个列表）。
    let nested = false;
    let innerSize: number | undefined;
    let structArray = false;
    if (spec.structName && hasBracketDims) {
      const alias = this.structAliases.get(spec.structName);
      const ok = alias != null && bracketDims.length === 1
        && typeof bracketDims[0] === 'number' && bracketDims[0] > 0;
      if (!ok) {
        this.diag.unsupported(
          nameTok.line,
          'struct-array',
          `结构体数组形参 ${spec.structName} ${nameTok.value}[…] 只承接一维定长`,
        );
        arraySize = null;
        arrayDims = undefined;
        isPointer = true;
      } else {
        arraySize = bracketDims[0] as number;
        innerSize = alias.totalSize;
        nested = true;
        structArray = true;
      }
    } else if (spec.structName && !isPointer) {
      // C3.38：按值传递结构体（`poly p`）。C 传整份副本，块模型的列表是按引用传的——
      // 体内写成员会改到调用方。只读时不差分，所以记语义漂移而不是「不支持」。
      this.diag.drift(
        nameTok.line,
        'struct-value-param',
        `按值传递结构体 ${spec.structName}：C 传副本，块模型传同一个列表；体内写成员会改到调用方`,
      );
      if (spec.structNested) {
        nested = true;
        innerSize = spec.structInnerSize;
        arraySize = spec.structOuterSize ?? null;
      }
    } else if (spec.structNested && isPointer) {
      // `polyvec *r`：指向嵌套结构体，按列表的列表承接。
      nested = true;
      innerSize = spec.structInnerSize;
    }
    const param: CParam = {
      name: nameTok.value,
      isPointer,
      type: spec.typeText,
      isConst: spec.isConst,
      arraySize,
      line: nameTok.line,
    };
    if (arrayDims) param.arrayDims = arrayDims;
    if (spec.structName) param.structName = spec.structName;
    if (nested) param.nested = true;
    if (innerSize != null) param.innerSize = innerSize;
    if (structArray) param.structArray = true;
    return param;
  }
}
