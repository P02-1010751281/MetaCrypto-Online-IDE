/**
 * 声明初值层（C3.17）：花括号组的解析与按维度摊平。
 *
 * 从 `parser-decl.ts` 拆出来只为守住单文件 500 行上限（C3.18 加指针别名后那个文件到 509 行）；
 * 继承关系是 `ParserBase → SpecParser → InitParser → DeclParser → StmtParser → CParser`，
 * 这一层不认识声明符与语句，只把「一个初值」照形状接下来、按声明的维度摊平。
 */

import { flattenInitializer, hasNestedGroups } from './init-list';
import { SpecParser } from './parser-spec';
import type { CExpr, InitGroup, InitList } from './types';

export abstract class InitParser extends SpecParser {
  /**
   * 解析一层花括号组（C3.17）：元素可以是标量表达式，也可以再套一层花括号。
   *
   * 摊平在 `flattenDeclInit` 里做——解析层只把源文件的形状照下来，不在这里猜它属于哪一维。
   */
  protected parseInitializerList(): InitGroup {
    const line = this.peek().line;
    this.expectPunct('{');
    const elements: Array<CExpr | InitGroup> = [];
    while (!this.atPunct('}')) {
      elements.push(this.atPunct('{') ? this.parseInitializerList() : this.parseExpression());
      if (this.atPunct(',')) { this.next(); continue; }
      break;
    }
    this.expectPunct('}');
    return { kind: 'initgroup', elements, line };
  }

  /**
   * 声明初值 → 一维 `InitList`（C3.17）。
   *
   * 有声明维度（工作区入口摊平后才有）就按行主序摊平：缺的元素补 0、多的元素按 C 的规则
   * 丢弃，两者都与 gcc 逐值相同。没有维度说明数组没被摊平（默认口径，或维度不是字面量）：
   * 嵌套组没有确定的对应关系，记一条诊断、这条初值不落块，不退化成「按全 0 初值」。
   */
  protected flattenDeclInit(group: InitGroup, arrayDims: number[] | undefined): InitList | null {
    if (arrayDims) {
      const flat = flattenInitializer(group, arrayDims);
      for (const issue of flat.issues) this.diag.unsupported(issue.line, issue.code, issue.message);
      return flat.elements ? { kind: 'initlist', elements: flat.elements } : null;
    }
    if (hasNestedGroups(group)) {
      this.diag.unsupported(
        group.line,
        'nested-initializer',
        '嵌套花括号初始值只承接定长多维数组（工作区入口摊平后）；该声明的初值不落块',
      );
      return null;
    }
    return { kind: 'initlist', elements: group.elements as CExpr[] };
  }

}
