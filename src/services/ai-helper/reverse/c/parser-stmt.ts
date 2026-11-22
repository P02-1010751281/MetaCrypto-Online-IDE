/**
 * 语句层解析：复合块、for/while/if/return/break/continue、局部声明、表达式语句，
 * 以及 do-while / switch / goto 这类「记录诊断并跳过」的不支持构造。
 *
 * 语句层同时是错误恢复的第一级（C3.1）：一条语句解析失败只丢这一条，跳到它的边界后
 * 继续解析同一函数里的后续语句。
 *
 * 继承自 `DeclParser`（需要声明说明符与声明符），自身被 `CParser` 继承以补上表达式。
 */

import { DeclParser } from './parser-decl';
import { messageOf, skipStatementFrom } from './recover';
import { QUALIFIERS, TYPE_KEYWORDS, UNSUPPORTED_DECL_KEYWORDS } from './syntax';
import type { CExpr, CStmt, DeclStmt, ExprStmt, Token } from './types';

/** 声明起始判据：类型关键字、限定符，以及**已登记的 `typedef` 别名**（C3.34）。 */
function startsDeclaration(t: Token, isAlias: boolean): boolean {
  return isAlias || TYPE_KEYWORDS.has(t.value) || QUALIFIERS.has(t.value);
}

export abstract class StmtParser extends DeclParser {
  protected parseBlockBody(): CStmt[] {
    return this.parseStatementsUntil('}');
  }

  protected parseStatementsUntil(endPunct: string): CStmt[] {
    const stmts: CStmt[] = [];
    while (!this.at('eof') && !this.atPunct(endPunct)) {
      const startPos = this.pos;
      const startLine = this.peek().line;
      try {
        const s = this.parseStatement();
        if (s) stmts.push(s);
      } catch (cause) {
        // 单条语句超出子集不能拖垮整个函数：跳到本条语句的边界，记一条带行号的诊断再继续。
        this.recoverStatement(startPos, startLine, cause);
      }
    }
    return stmts;
  }

  /**
   * 语句级错误恢复：从失败语句的起点重扫，跳过本条的终结符 `;`（或整块 `{…}`），
   * 停在所在块的 `}` 之前，把控制权交回 `parseStatementsUntil`。
   *
   * 边界规则在 `recover.ts`：必须同时数圆括号与花括号，`for (i = 0; …)` 里的分号不是
   * 语句结束。若失败发生在 `for` 头部，扫描会跨过它的循环体整块再停——这正是要吞掉的
   * 范围，否则后半截头会被当成几条新语句继续解析，产生一串假诊断。
   */
  protected recoverStatement(startPos: number, line: number, cause: unknown): void {
    this.diag.unsupported(line, 'parse-error', `语句解析中断：${messageOf(cause)}；该语句已跳过，后续继续解析`);
    this.pos = skipStatementFrom(this.tokens, startPos);
  }

  protected parseStatement(): CStmt | null {
    const t = this.peek();
    if (t.type === 'preproc') {
      this.diag.unsupported(t.line, 'preprocessor', '函数体内不支持预处理行');
      this.next();
      return null;
    }
    if (this.atPunct(';')) { this.next(); return null; }
    if (this.atPunct('{')) {
      this.next();
      this.scopes.push(new Map());
      const body = this.parseStatementsUntil('}');
      this.expectPunct('}');
      this.scopes.pop();
      return { kind: 'compound', body, line: t.line };
    }
    if (t.type === 'ident') {
      switch (t.value) {
        case 'for': return this.parseFor();
        case 'if': return this.parseIf();
        case 'while': return this.parseWhile();
        case 'return': return this.parseReturn();
        case 'break': this.next(); this.expectPunct(';'); return { kind: 'break', line: t.line };
        case 'continue': this.next(); this.expectPunct(';'); return { kind: 'continue', line: t.line };
        case 'do': {
          this.diag.unsupported(t.line, 'do-while', 'do-while 无对应块（只能用 while 手工前置一次循环体）');
          this.next();
          this.parseStatement();
          if (this.atIdent('while')) {
            this.next();
            this.expectPunct('('); this.parseExpression(); this.expectPunct(')');
          }
          this.expectPunct(';');
          return { kind: 'unsupported', construct: 'do-while', line: t.line };
        }
        case 'switch': {
          this.diag.unsupported(t.line, 'switch', 'switch/case 无对应块（fallthrough 与 default 落位无法表达）');
          this.next();
          this.expectPunct('('); this.parseExpression(); this.expectPunct(')');
          if (this.atPunct('{')) this.next();
          let depth = 1;
          while (!this.at('eof') && depth > 0) {
            if (this.atPunct('{')) depth += 1;
            if (this.atPunct('}')) depth -= 1;
            this.next();
          }
          return { kind: 'unsupported', construct: 'switch', line: t.line };
        }
        case 'goto': {
          this.diag.unsupported(t.line, 'goto', 'goto 无对应块');
          this.skipToStatementEnd();
          return { kind: 'unsupported', construct: 'goto', line: t.line };
        }
        case 'case':
        case 'default':
          this.diag.unsupported(t.line, 'switch-label', `函数体出现 ${t.value} 标签但没有 switch 承接`);
          this.skipToStatementEnd();
          return { kind: 'unsupported', construct: t.value, line: t.line };
        default:
          break;
      }
      if (startsDeclaration(t, this.isTypeName(t.value)) || UNSUPPORTED_DECL_KEYWORDS.has(t.value)) {
        const spec = this.parseDeclSpec();
        if (spec.unsupportedDecl) {
          this.skipToStatementEnd();
          return { kind: 'unsupported', construct: 'aggregate-decl', line: t.line };
        }
        // C3.18：`T *p = 数组名;` 由声明符层判成「别名」；其余指针形态仍在声明符层诊断。
        let stars = 0;
        while (this.atPunct('*')) { stars += 1; this.next(); }
        const nameTok = this.expect('ident');
        const decls = this.parseDeclarators(spec, nameTok, stars, '不支持指针局部变量');
        return { kind: 'decl', decls, line: t.line };
      }
    }
    // 表达式语句
    const expr = this.parseExpression();
    this.expectPunct(';');
    return { kind: 'expr', expr, line: t.line };
  }

  protected parseFor(): CStmt {
    const t = this.next(); // for
    this.expectPunct('(');
    this.scopes.push(new Map());
    let init: DeclStmt | ExprStmt | null = null;
    if (!this.atPunct(';')) {
      const start = this.peek();
      if (start.type === 'ident' && startsDeclaration(start, this.isTypeName(start.value))) {
        const spec = this.parseDeclSpec();
        let stars = 0;
        while (this.atPunct('*')) { stars += 1; this.next(); }
        const nameTok = this.expect('ident');
        const decls = this.parseDeclarators(spec, nameTok, stars, '不支持指针局部变量'); // 吃掉 ';'
        init = { kind: 'decl', decls, line: start.line };
      } else {
        init = { kind: 'expr', expr: this.parseExpression(), line: start.line };
        this.expectPunct(';');
      }
    } else {
      this.next();
    }
    let cond: CExpr | null = null;
    if (!this.atPunct(';')) cond = this.parseExpression();
    this.expectPunct(';');
    let incr: CExpr | null = null;
    if (!this.atPunct(')')) incr = this.parseExpression();
    this.expectPunct(')');
    const body = this.parseStatement();
    this.scopes.pop();
    return { kind: 'for', init, cond, incr, body, line: t.line };
  }

  protected parseIf(): CStmt {
    const t = this.next();
    this.expectPunct('(');
    const cond = this.parseExpression();
    this.expectPunct(')');
    const then = this.parseStatement();
    let alternate: CStmt | null = null;
    if (this.atIdent('else')) {
      this.next();
      alternate = this.parseStatement();
    }
    return { kind: 'if', cond, then, alternate, line: t.line };
  }

  protected parseWhile(): CStmt {
    const t = this.next();
    this.expectPunct('(');
    const cond = this.parseExpression();
    this.expectPunct(')');
    const body = this.parseStatement();
    return { kind: 'while', cond, body, line: t.line };
  }

  protected parseReturn(): CStmt {
    const t = this.next();
    let expr: CExpr | null = null;
    if (!this.atPunct(';')) {
      // C3.9：窄返回类型的 `return <算术表达式>` 在 C 里按声明宽度截断（`uint8_t f()` 返回
      // 低 8 位）。返回类型为 null（不在任何函数内）或不是窄类型时原样返回。
      expr = this.checkNarrowing(t.line, this.returnType, this.parseExpression(), 'return');
    }
    this.expectPunct(';');
    return { kind: 'return', expr, line: t.line };
  }
}
