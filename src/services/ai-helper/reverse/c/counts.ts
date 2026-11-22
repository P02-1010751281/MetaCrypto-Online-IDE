/**
 * 结构计数与调用点收集：V1 判据的读数来源。
 *
 * 口径与 `p3/lib/c-parse.mjs` 的 `countConstructs` / `collectCallSites` 一字不差：
 * 下标读只算读取、赋值目标里的下标另算一次写；`incdec` 计入 assignments；
 * 语句位置与表达式位置的调用都进 `calls`。改这里等于改判据，必须同步样本基线。
 */

import type { CExpr, CFunction, CProgram, CStmt, CallSite, ConstructCounts } from './types';

export function emptyConstructCounts(): ConstructCounts {
  return {
    functions: 0,
    params: 0,
    returns: 0,
    for: 0,
    while: 0,
    if: 0,
    else: 0,
    compound: 0,
    assignments: 0,
    declarations: 0,
    arrayInitializers: 0,
    subscriptReads: 0,
    subscriptWrites: 0,
    calls: 0,
    casts: 0,
    break: 0,
    continue: 0,
    binaryOps: 0,
    binaryByOp: {},
  };
}

/** 计数器：同一套访问逻辑，既能数整份程序，也能数被丢弃的单条语句。 */
interface Counter {
  counts: ConstructCounts;
  visitExpr: (expr: CExpr | null | undefined) => void;
  visitStmt: (stmt: CStmt | null | undefined) => void;
}

function makeCounter(): Counter {
  const counts = emptyConstructCounts();
  const bump = (op: string): void => {
    counts.binaryOps += 1;
    counts.binaryByOp[op] = (counts.binaryByOp[op] || 0) + 1;
  };
  const visitExpr = (e: CExpr | null | undefined): void => {
    if (!e) return;
    if (e.kind === 'bin') bump(e.op);
    if (e.kind === 'cast') counts.casts += 1;
    if (e.kind === 'call') counts.calls += 1;
    if (e.kind === 'index') counts.subscriptReads += 1;
    if (e.kind === 'assign') {
      counts.assignments += 1;
      if (e.target.kind === 'index') counts.subscriptWrites += 1;
    }
    if (e.kind === 'incdec') counts.assignments += 1;
    switch (e.kind) {
      case 'bin': visitExpr(e.left); visitExpr(e.right); break;
      case 'un': visitExpr(e.expr); break;
      case 'cast': visitExpr(e.expr); break;
      case 'assign': visitExpr(e.target); visitExpr(e.value); break;
      case 'call': e.args.forEach(visitExpr); break;
      case 'index': visitExpr(e.base); visitExpr(e.index); break;
      case 'incdec': visitExpr(e.expr); break;
      // C3.14：三元本身不是构造计数里的一项，但三支里的下标 / 调用 / 二元运算都要数到，
      // 否则 V1 判据会漏掉被条件表达式包住的那部分。
      case 'ternary': visitExpr(e.cond); visitExpr(e.then); visitExpr(e.else); break;
      default: break;
    }
  };
  const visitStmt = (s: CStmt | null | undefined): void => {
    if (!s) return;
    switch (s.kind) {
      case 'compound':
        counts.compound += 1;
        s.body.forEach(visitStmt);
        break;
      case 'for':
        counts.for += 1;
        if (s.init && s.init.kind === 'decl') {
          s.init.decls.forEach((d) => {
            counts.declarations += 1;
            if (d.init && d.init.kind !== 'initlist') visitExpr(d.init);
          });
        } else if (s.init && s.init.kind === 'expr') {
          visitExpr(s.init.expr);
        }
        visitExpr(s.cond);
        visitExpr(s.incr);
        visitStmt(s.body);
        break;
      case 'while':
        counts.while += 1;
        visitExpr(s.cond);
        visitStmt(s.body);
        break;
      case 'if':
        counts.if += 1;
        if (s.alternate) counts.else += 1;
        visitExpr(s.cond);
        visitStmt(s.then);
        visitStmt(s.alternate);
        break;
      case 'return':
        counts.returns += 1;
        visitExpr(s.expr);
        break;
      case 'break': counts.break += 1; break;
      case 'continue': counts.continue += 1; break;
      case 'decl':
        s.decls.forEach((d) => {
          counts.declarations += 1;
          if (d.initKind === 'list') counts.arrayInitializers += 1;
          if (d.initKind === 'expr') visitExpr(d.init as CExpr);
        });
        break;
      case 'expr':
        visitExpr(s.expr);
        break;
      default:
        break;
    }
  };
  return { counts, visitExpr, visitStmt };
}

export function countConstructs(program: CProgram): ConstructCounts {
  const counter = makeCounter();
  counter.counts.functions = program.functions.length;
  for (const fn of program.functions) {
    counter.counts.params += fn.params.length;
    fn.body.forEach(counter.visitStmt);
  }
  for (const g of program.globals) {
    counter.counts.declarations += 1;
    if (g.initKind === 'list') counter.counts.arrayInitializers += 1;
  }
  return counter.counts;
}

/**
 * 单条语句的构造足迹：语句被整体丢弃时用它把读数加回来。
 * 足迹从 C AST 算（不依赖工作区），所以漏记一条就会让 V1 那行红。
 */
export function countStatement(stmt: CStmt): ConstructCounts {
  const counter = makeCounter();
  counter.visitStmt(stmt);
  return counter.counts;
}

/** 把 `add` 的读数并入 `target`（逐算子表也合并）。 */
export function mergeConstructCounts(target: ConstructCounts, add: ConstructCounts): void {
  target.functions += add.functions;
  target.params += add.params;
  target.returns += add.returns;
  target.for += add.for;
  target.while += add.while;
  target.if += add.if;
  target.else += add.else;
  target.compound += add.compound;
  target.assignments += add.assignments;
  target.declarations += add.declarations;
  target.arrayInitializers += add.arrayInitializers;
  target.subscriptReads += add.subscriptReads;
  target.subscriptWrites += add.subscriptWrites;
  target.calls += add.calls;
  target.casts += add.casts;
  target.break += add.break;
  target.continue += add.continue;
  target.binaryOps += add.binaryOps;
  for (const [op, count] of Object.entries(add.binaryByOp)) {
    target.binaryByOp[op] = (target.binaryByOp[op] ?? 0) + count;
  }
}

/** 调用点按「前序」收集：先记调用本身，再进参数；`fn` 是所在函数名。 */
export function collectCallSites(program: CProgram): CallSite[] {
  const sites: CallSite[] = [];
  const visitExpr = (e: CExpr | null | undefined, fn: CFunction): void => {
    if (!e) return;
    if (e.kind === 'call') sites.push({ callee: e.callee, line: e.line, argc: e.args.length, fn: fn.name });
    switch (e.kind) {
      case 'bin': visitExpr(e.left, fn); visitExpr(e.right, fn); break;
      case 'un': visitExpr(e.expr, fn); break;
      case 'cast': visitExpr(e.expr, fn); break;
      case 'assign': visitExpr(e.target, fn); visitExpr(e.value, fn); break;
      case 'call': e.args.forEach((a) => visitExpr(a, fn)); break;
      case 'index': visitExpr(e.base, fn); visitExpr(e.index, fn); break;
      case 'incdec': visitExpr(e.expr, fn); break;
      case 'ternary': visitExpr(e.cond, fn); visitExpr(e.then, fn); visitExpr(e.else, fn); break;
      default: break;
    }
  };
  const visitStmt = (s: CStmt | null | undefined, fn: CFunction): void => {
    if (!s) return;
    switch (s.kind) {
      case 'compound': s.body.forEach((x) => visitStmt(x, fn)); break;
      case 'expr': visitExpr(s.expr, fn); break;
      case 'decl':
        s.decls.forEach((d) => {
          if (d.init && d.init.kind !== 'initlist') visitExpr(d.init, fn);
        });
        break;
      case 'for':
        if (s.init) visitStmt(s.init, fn);
        visitExpr(s.cond, fn);
        visitExpr(s.incr, fn);
        if (s.body) visitStmt(s.body, fn);
        break;
      case 'if':
        visitExpr(s.cond, fn);
        if (s.then) visitStmt(s.then, fn);
        if (s.alternate) visitStmt(s.alternate, fn);
        break;
      case 'while':
        visitExpr(s.cond, fn);
        if (s.body) visitStmt(s.body, fn);
        break;
      case 'return': visitExpr(s.expr, fn); break;
      default: break;
    }
  };
  program.functions.forEach((fn) => fn.body.forEach((s) => visitStmt(s, fn)));
  return sites;
}
