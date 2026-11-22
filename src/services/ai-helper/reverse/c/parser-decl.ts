/**
 * 顶层与声明层的解析：翻译单元、typedef、函数签名，以及两处错误恢复的边界（C3.1）：
 * 顶层声明整段跳过、函数体中断后保留签名。
 *
 * 继承自 `DeclaratorParser`（声明符与窄化判据层，见 `parser-declarator.ts`），只在这里处理
 * 「一个声明 / 一个函数」的形态；声明说明符在 `parser-spec.ts`，语句与表达式分别在
 * `parser-stmt.ts` / `parser.ts`。表达式通过基类的抽象方法调用，避免环依赖。
 */

import { DeclaratorParser } from './parser-declarator';
import { guessFunctionName, messageOf, skipDeclarationFrom, skipFunctionFrom } from './recover';
import { isDefineDirective } from './preprocess';
import { floatFieldMessage, floatValueMessage } from './syntax';
import { isFloatType } from './wide';
import type { CDecl, CFunction, CParam, CProgram, CStmt, DeclSpec, Token } from './types';

type TopLevelResult =
  | { kind: 'function'; fn: CFunction }
  | { kind: 'decls'; decls: CDecl[] };

export abstract class DeclParser extends DeclaratorParser {
  parseTranslationUnit(): CProgram {
    const functions: CFunction[] = [];
    const globals: CDecl[] = [];
    const preprocs: CProgram['preprocs'] = [];
    while (!this.at('eof')) {
      const t = this.peek();
      if (t.type === 'preproc') {
        preprocs.push({ line: t.line, text: t.value });
        // `#define` 已被 preprocessConditionals() 取值登记（宏表随 V1 读数给出），
        // 只有 `#include` 这类「未展开」的指令才按不支持记录，避免把已理解的宏读成缺陷。
        if (!isDefineDirective(t.value)) {
          this.diag.unsupported(t.line, 'preprocessor', `预处理行未展开：${t.value.trim().slice(0, 80)}`);
        }
        this.next();
        continue;
      }
      if (t.type === 'punct' && t.value === ';') { this.next(); continue; }
      if (t.type === 'ident' && t.value === 'typedef') {
        const startPos = this.pos;
        try {
          this.parseTypedef();
        } catch (cause) {
          // 坏 typedef 与坏声明同级处理：跳过这一段，别让一个缩写吃掉后续函数。
          this.recoverTopLevel(startPos, cause);
        }
        continue;
      }
      const startPos = this.pos;
      try {
        const parsed = this.parseTopLevel();
        if (!parsed) continue;
        if (parsed.kind === 'function') functions.push(parsed.fn);
        else globals.push(...parsed.decls);
      } catch (cause) {
        // 声明/签名层超出子集：跳过这一整段，不要让一个陌生类型名吃掉整个翻译单元。
        this.recoverTopLevel(startPos, cause);
      }
    }
    return { functions, globals, preprocs };
  }

  protected parseTopLevel(): TopLevelResult | null {
    const spec = this.parseDeclSpec();
    if (spec.unsupportedDecl) {
      this.skipToStatementEnd();
      return null;
    }
    // C3.18：`T *name` 有两种：指针返回类型（`uint8_t *f(void)`，仍不支持）与指针变量/别名
    // （交给声明符层按「别名」判）。星号先在这里数完，声明符层据此决定承接与否。
    let stars = 0;
    while (this.atPunct('*')) { stars += 1; this.next(); }
    const nameTok = this.expect('ident');
    if (this.atPunct('(')) {
      if (stars > 0) this.diag.unsupported(nameTok.line, 'pointer', '不支持指针声明/返回类型');
      return this.parseFunctionRest(spec, nameTok);
    }
    // 全局变量声明
    const decl = this.parseDeclarators(spec, nameTok, stars, '不支持指针声明/返回类型');
    return { kind: 'decls', decls: decl };
  }

  protected parseFunctionRest(spec: DeclSpec, nameTok: Token): TopLevelResult {
    this.expectPunct('(');
    const params: CParam[] = [];
    if (!this.atPunct(')')) {
      if (this.atIdent('void') && this.peek(1).type === 'punct' && this.peek(1).value === ')') {
        this.next();
      } else {
        while (true) {
          const p = this.parseParam();
          if (p) params.push(p);
          if (this.atPunct(',')) { this.next(); continue; }
          break;
        }
      }
    }
    this.expectPunct(')');
    // C3.42：登记形参声明，供调用点判断实参要不要按形参宽度转换。原型与定义都登记，
    // 后到的定义覆盖原型（同一份签名）；被块吸收的函数（opaqueFunctions）也登记——
    // 调用点的实参转换与函数体是否映射无关。
    this.functionParams.set(nameTok.value, params);
    if (this.atPunct(';')) { // 函数原型声明
      this.next();
      // C3.41：原型也登记返回类型——`uint8_t g(void);` 之后 `uint8_t x = g();` 不该补掩码。
      this.functionReturnTypes.set(nameTok.value, spec.baseType);
      return { kind: 'decls', decls: [] };
    }
    // C3.57：浮点承载对象（形参 / 返回类型）只在**有函数体**的定义上报：原型是外部 API 的
    // 声明，那里的调用点没有定义会按「未定义过程」诊断，浮点值根本没有机会跨过块边界；
    // 原型 + 定义同文件也不重复报。
    for (const p of params) {
      if (p.structName && this.structHasFloatFields(p.structName)) {
        this.diag.drift(p.line, 'float-param', floatFieldMessage(`形参 ${p.name}`, p.structName));
      } else if (isFloatType(p.type)) {
        this.diag.drift(p.line, 'float-param', floatValueMessage(`浮点形参 ${p.name}`, p.type));
      }
    }
    if (!spec.structName && isFloatType(spec.baseType)) {
      this.diag.drift(
        nameTok.line,
        'float-return',
        floatValueMessage(`函数 ${nameTok.value} 的浮点返回类型`, spec.typeText),
      );
    }
    this.expectPunct('{');
    const bodyOpenPos = this.pos - 1;
    if (this.opaqueFunctions.has(nameTok.value)) {
      // 整函数被块吸收的样本（manifest.opaqueFunctions）：函数体不参与结构映射。
      // 这不是「分析通过」——V2 会把 bodySkipped 明确写进 absorbed 条目，避免把跳过读成已核。
      const startLine = this.peek().line;
      let depth = 1;
      while (depth > 0 && !this.at('eof')) {
        const tk = this.next();
        if (tk.type === 'punct' && tk.value === '{') depth += 1;
        else if (tk.type === 'punct' && tk.value === '}') depth -= 1;
      }
      return {
        kind: 'function',
        fn: {
          name: nameTok.value,
          line: nameTok.line,
          returnType: spec.typeText,
          isStatic: spec.isStatic,
          params,
          body: [],
          bodySkipped: true,
          bodyLines: Math.max(0, this.peek().line - startLine),
        },
      };
    }
    const scopeMark = this.scopes.length;
    const outerReturnType = this.returnType;
    // C3.9：返回口的截断按声明返回类型判断（`uint8_t f()` 的 `return` 会截断到 8 位）。
    this.returnType = spec.baseType;
    // C3.41：登记返回类型，供 `uint8_t x = f();` 判断调用结果是否可能超范围；先登记再解析
    // 函数体，递归调用也读得到。
    this.functionReturnTypes.set(nameTok.value, spec.baseType);
    this.scopes.push(new Map());
    for (const p of params) {
      this.declare(p.name, {
        type: p.type,
        isArray: p.arraySize != null,
        arraySize: p.arraySize,
        isPointer: p.isPointer,
        dims: p.arrayDims ?? null,
        structName: p.structName,
        nested: p.nested,
        innerSize: p.innerSize,
        structArray: p.structArray,
      });
    }
    let body: CStmt[] = [];
    let bodyError = '';
    try {
      body = this.parseBlockBody();
      this.expectPunct('}');
    } catch (cause) {
      // 语句级恢复之后仍逃出来的（大括号不配对、读到 EOF）：退到函数边界，保留签名，
      // 让同一份翻译单元里的其它函数与调用点仍能成立。
      bodyError = cause instanceof Error ? cause.message : String(cause);
      this.pos = skipFunctionFrom(this.tokens, bodyOpenPos);
    } finally {
      // 失败时嵌套作用域可能没弹干净：长度回退到进入函数前的深度，不能只 pop 一次。
      this.scopes.length = scopeMark;
      this.returnType = outerReturnType;
    }
    if (bodyError) {
      this.diag.unsupported(
        nameTok.line,
        'parse-error',
        `函数 ${nameTok.value} 的函数体解析中断：${bodyError}；工作区只保留签名`,
      );
      return {
        kind: 'function',
        fn: {
          name: nameTok.value,
          line: nameTok.line,
          returnType: spec.typeText,
          isStatic: spec.isStatic,
          params,
          body: [],
          bodySkipped: true,
          bodyError,
          bodyLines: Math.max(0, this.peek().line - nameTok.line),
        },
      };
    }
    return {
      kind: 'function',
      fn: {
        name: nameTok.value,
        line: nameTok.line,
        returnType: spec.typeText,
        isStatic: spec.isStatic,
        params,
        body,
      },
    };
  }

  /**
   * 顶层（声明/函数签名）解析中断：记一条带行号的诊断，跳过这一段。
   *
   * 这一层拿不到函数名与形参（中断可能就在签名里），所以不造占位函数：留下一个没有形参的
   * 同名过程会让别处的调用块参数对不上。调用点按「未定义过程」记诊断，不落块。
   * 扫描边界见 `recover.ts`。
   */
  private recoverTopLevel(startPos: number, cause: unknown): void {
    const name = guessFunctionName(this.tokens, startPos, this.pos);
    const label = name ? `函数 ${name} 的签名/声明` : '顶层声明';
    this.diag.unsupported(this.peek().line, 'parse-error', `${label}解析中断：${messageOf(cause)}；按整段跳过`);
    this.pos = skipDeclarationFrom(this.tokens, startPos);
  }

  /**
   * C3.57：声明出来的承载对象是浮点（或含浮点字段的结构体）时记一条漂移。
   *
   * 只看**声明**：`typedef float real;` 不产生承载对象，因此不报；`sizeof(float)` 走类型名扫描，
   * 也不经过这里。结构体先判（`structHasFloatFields`），否则「首字段是 float」的结构体变量会被
   * 当成普通浮点变量报，文案里就看不到结构体名。
   *
   * 声明符层（`DeclaratorParser`）在产出每个 `CDecl` 前回调这里——是 `protected` 的抽象实现。
   */
  protected reportFloatStorage(nameTok: Token, spec: DeclSpec, arraySize: number | null): void {
    if (spec.structName && this.structHasFloatFields(spec.structName)) {
      this.diag.drift(nameTok.line, 'float-value', floatFieldMessage(`变量 ${nameTok.value}`, spec.structName));
      return;
    }
    if (!isFloatType(spec.baseType)) return;
    const label = arraySize != null ? `浮点数组 ${nameTok.value}` : `浮点变量 ${nameTok.value}`;
    this.diag.drift(nameTok.line, 'float-value', floatValueMessage(label, spec.typeText));
  }
}
