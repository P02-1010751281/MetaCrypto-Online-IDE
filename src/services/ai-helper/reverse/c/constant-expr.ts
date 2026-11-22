/**
 * 预处理指令与宏体里的整数常量表达式求值（`#if` 条件、数组长度、值位置的宏体）。
 *
 * 为什么单独一份：`preprocess.ts` 的职责是「按行裁分支、登记宏表」，求值器只被它借一次；
 * 而宏展开（`macros.ts`）与数组长度（`parser-base.ts`）要的是同一套优先级与同一份宏表。
 * 优先级表只能有一份，所以把它从 `preprocess.ts` 里拆出来，三处共用。
 *
 * 口径分两档，调用方按位置选：
 *   - `evalIntegerExpression`：`#if` 的 C 预处理语义，**未定义标识符按 0**；
 *   - `evalIntegerConstantExpression`：值位置 / 长度位置的严格口径，标识符必须（递归）是
 *     已定义的对象式宏，否则求不出来——不替调用方猜一个常数。
 *
 * 两份都不抛异常：除零、位移越界、成环、层数过深一律返回 `undefined`，由调用方记诊断。
 */

import type { MacroRecord } from './preprocess';

type DirectiveToken =
  | { t: 'defined' }
  | { t: 'op'; v: string }
  | { t: 'punct'; v: string }
  | { t: 'num'; v: bigint }
  | { t: 'ident'; v: string };

const TWO_CHAR_OPS = ['<<', '>>', '<=', '>=', '==', '!=', '&&', '||'];
const ONE_CHAR_OPS = ['+', '-', '*', '/', '%', '<', '>', '&', '^', '|', '~', '!'];
const PUNCT_CHARS = ['(', ')', '?', ':'];

/** 宏体递归求值上限：超过按「求不出来」处理，不无限递归。 */
const MAX_MACRO_DEPTH = 8;

/** 字符常量转码：`'A'`、`'\n'`、`'\0'`、`'\x41'`、`'\\'`。 */
function charCodeOf(body: string): bigint | null {
  if (body.startsWith('\\')) {
    const rest = body.slice(1);
    const simple: Record<string, number> = {
      n: 10, r: 13, t: 9, '0': 0, '\\': 92, "'": 39, '"': 34, a: 7, b: 8, f: 12, v: 11,
    };
    if (rest.length === 1 && rest in simple) return BigInt(simple[rest]);
    const hex = /^x([0-9a-fA-F]+)$/.exec(rest);
    if (hex) return BigInt(parseInt(hex[1], 16));
    const oct = /^([0-7]{1,3})$/.exec(rest);
    if (oct) return BigInt(parseInt(oct[1], 8));
    return null;
  }
  return body.length === 1 ? BigInt(body.charCodeAt(0)) : null;
}

/** 词法分析；认不出任何字符就返回 null（调用方据此降级成诊断）。 */
function tokenizeDirective(expr: string): DirectiveToken[] | null {
  const toks: DirectiveToken[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) { i += 1; continue; }
    if (expr.startsWith('defined', i) && !/[A-Za-z0-9_]/.test(expr[i + 7] || '')) {
      toks.push({ t: 'defined' });
      i += 7;
      continue;
    }
    const two = expr.slice(i, i + 2);
    if (TWO_CHAR_OPS.includes(two)) {
      toks.push({ t: 'op', v: two });
      i += 2;
      continue;
    }
    if (ONE_CHAR_OPS.includes(ch)) {
      toks.push({ t: 'op', v: ch });
      i += 1;
      continue;
    }
    if (PUNCT_CHARS.includes(ch)) {
      toks.push({ t: 'punct', v: ch });
      i += 1;
      continue;
    }
    if (ch === "'") {
      const m = /^'((?:\\.|[^\\'])+)'/.exec(expr.slice(i));
      if (!m) return null;
      const code = charCodeOf(m[1]);
      if (code === null) return null;
      toks.push({ t: 'num', v: code });
      i += m[0].length;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      // 十进制 / 八进制 / 十六进制 + 整数后缀（U/L/UL/LL…，后缀不参与取值）。
      const m = /^(0[xX][0-9a-fA-F]+|0[0-7]*|[1-9][0-9]*)([uUlL]*)/.exec(expr.slice(i));
      if (!m) return null;
      const lit = m[1];
      const value = /^0[xX]/.test(lit)
        ? BigInt(parseInt(lit.slice(2), 16))
        : (lit.length > 1 && lit[0] === '0' ? BigInt(parseInt(lit, 8)) : BigInt(lit));
      toks.push({ t: 'num', v: value });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(expr.slice(i));
      if (!m) return null;
      toks.push({ t: 'ident', v: m[0] });
      i += m[0].length;
      continue;
    }
    return null;
  }
  return toks;
}

type CondValue = bigint | undefined;

/**
 * 在 token 序列上做优先级爬升求值；任何一步求不出来就返回 `undefined`（未知），
 * 由调用方降级成诊断。逻辑运算按 C 的短路语义：`0 && X` 是 0、非零 `|| X` 是 1，
 * 右侧即使未知也不影响结果。
 */
function evalTokens(
  toks: readonly DirectiveToken[],
  macros: ReadonlyMap<string, MacroRecord>,
  depth: number,
  guard: ReadonlySet<string>,
): CondValue {
  let p = 0;
  const peek = (): DirectiveToken | undefined => toks[p];
  const eat = (): DirectiveToken | undefined => toks[p++];
  const isOp = (v: string): boolean => {
    const t = peek();
    return Boolean(t && t.t === 'op' && t.v === v);
  };
  const isPunct = (v: string): boolean => {
    const t = peek();
    return Boolean(t && t.t === 'punct' && t.v === v);
  };

  /** 对象式宏按宏体递归求值；函数式宏、成环、层数过深都算「求不出来」。 */
  function macroValue(name: string): CondValue {
    const record = macros.get(name);
    if (!record) return 0n; // C：未定义标识符在 #if 里是 0
    if (record.functionLike) return undefined;
    if (guard.has(name) || depth >= MAX_MACRO_DEPTH) return undefined;
    const body = tokenizeDirective(stripComments(record.value));
    if (!body) return undefined;
    return evalTokens(body, macros, depth + 1, new Set([...guard, name]));
  }

  function primary(): CondValue {
    const t = eat();
    if (!t) return undefined;
    if (t.t === 'num') return t.v;
    if (t.t === 'defined') {
      let name: string | undefined;
      if (isPunct('(')) {
        eat();
        const inner = peek();
        if (!inner || inner.t !== 'ident') return undefined;
        eat();
        name = inner.v;
        if (!isPunct(')')) return undefined;
        eat();
      } else {
        const inner = eat();
        if (!inner || inner.t !== 'ident') return undefined;
        name = inner.v;
      }
      return macros.has(name) ? 1n : 0n;
    }
    if (t.t === 'ident') return macroValue(t.v);
    if (t.t === 'punct' && t.v === '(') {
      const value = conditional();
      if (!isPunct(')')) return undefined;
      eat();
      return value;
    }
    return undefined;
  }

  function unary(): CondValue {
    if (isOp('+')) { eat(); return unary(); }
    if (isOp('-')) { eat(); const v = unary(); return v === undefined ? undefined : -v; }
    if (isOp('!')) { eat(); const v = unary(); return v === undefined ? undefined : (v === 0n ? 1n : 0n); }
    if (isOp('~')) { eat(); const v = unary(); return v === undefined ? undefined : ~v; }
    return primary();
  }

  function chain(
    next: () => CondValue,
    ops: readonly string[],
    apply: (op: string, left: CondValue, right: CondValue) => CondValue,
  ): CondValue {
    let left = next();
    for (;;) {
      const t = peek();
      if (!t || t.t !== 'op' || !ops.includes(t.v)) return left;
      eat();
      left = apply(t.v, left, next());
    }
  }

  const mul = (): CondValue => chain(unary, ['*', '/', '%'], (op, left, right) => {
    if (left === undefined || right === undefined) return undefined;
    if (op === '*') return left * right;
    if (right === 0n) return undefined; // C：除零属未定义；求不出来，交给诊断
    return op === '/' ? left / right : left % right;
  });
  const add = (): CondValue => chain(mul, ['+', '-'], (op, left, right) => {
    if (left === undefined || right === undefined) return undefined;
    return op === '+' ? left + right : left - right;
  });
  const shift = (): CondValue => chain(add, ['<<', '>>'], (op, left, right) => {
    if (left === undefined || right === undefined) return undefined;
    // C：位移量为负或 ≥ 宽度属未定义；这里按「求不出来」处理，不去猜。
    if (right < 0n || right >= 64n) return undefined;
    return op === '<<' ? left << right : left >> right;
  });
  const compare = (op: string, left: CondValue, right: CondValue): CondValue => {
    if (left === undefined || right === undefined) return undefined;
    switch (op) {
      case '<': return left < right ? 1n : 0n;
      case '<=': return left <= right ? 1n : 0n;
      case '>': return left > right ? 1n : 0n;
      default: return left >= right ? 1n : 0n;
    }
  };
  const rel = (): CondValue => chain(shift, ['<', '<=', '>', '>='], compare);
  const eq = (): CondValue => chain(rel, ['==', '!='], (op, left, right) => {
    if (left === undefined || right === undefined) return undefined;
    const same = left === right;
    return op === '==' ? (same ? 1n : 0n) : (same ? 0n : 1n);
  });
  const bitAnd = (): CondValue => chain(eq, ['&'], (op, left, right) =>
    left === undefined || right === undefined ? undefined : left & right);
  const bitXor = (): CondValue => chain(bitAnd, ['^'], (op, left, right) =>
    left === undefined || right === undefined ? undefined : left ^ right);
  const bitOr = (): CondValue => chain(bitXor, ['|'], (op, left, right) =>
    left === undefined || right === undefined ? undefined : left | right);

  function logicalAnd(): CondValue {
    let left = bitOr();
    for (;;) {
      if (!isOp('&&')) return left;
      eat();
      const right = bitOr();
      if (left === 0n) { left = 0n; continue; }          // 短路：右侧不参与结果
      if (left === undefined) { left = right === 0n ? 0n : undefined; continue; }
      left = right === undefined ? undefined : (right === 0n ? 0n : 1n);
    }
  }

  function logicalOr(): CondValue {
    let left = logicalAnd();
    for (;;) {
      if (!isOp('||')) return left;
      eat();
      const right = logicalAnd();
      if (left !== undefined && left !== 0n) { left = 1n; continue; } // 短路
      if (left === 0n) { left = right === undefined ? undefined : (right === 0n ? 0n : 1n); continue; }
      left = right !== undefined && right !== 0n ? 1n : undefined;
    }
  }

  function conditional(): CondValue {
    const test = logicalOr();
    if (!isPunct('?')) return test;
    eat();
    const whenTrue = conditional();
    if (!isPunct(':')) return undefined;
    eat();
    const whenFalse = conditional();
    if (test === undefined) return undefined;
    return test !== 0n ? whenTrue : whenFalse;
  }

  const value = conditional();
  return p === toks.length ? value : undefined;
}

/**
 * 评估条件编译表达式：`true` / `false` / `undefined`（求不出来）。
 *
 * 不抛异常：表达式超出整数常量表达式（`sizeof`、字符串、函数式宏…）时返回 `undefined`，
 * 由 `preprocessConditionals` 记诊断并把该分支按假处理。
 */
export function evalConditional(
  expr: string,
  macros: ReadonlyMap<string, MacroRecord>,
): boolean | undefined {
  const toks = tokenizeDirective(stripComments(expr));
  if (!toks || toks.length === 0) return undefined;
  const value = evalTokens(toks, macros, 0, new Set());
  return value === undefined ? undefined : value !== 0n;
}

/**
 * 求一个整数常量表达式的值（C3.38）：数组长度写成 `KYBER_N` 这类对象式宏时复用同一套
 * 求值器（C 的整数常量表达式口径与 `#if` 相同）。
 *
 * 不抛异常：宏体含形参、除零、位移越界等「求不出来」的情况一律返回 `undefined`，由调用方
 * 记诊断并保持原口径，不替它猜一个长度。
 */
export function evalIntegerExpression(
  expr: string,
  macros: ReadonlyMap<string, MacroRecord>,
): bigint | undefined {
  const toks = tokenizeDirective(stripComments(expr));
  if (!toks || toks.length === 0) return undefined;
  return evalTokens(toks, macros, 0, new Set());
}

/**
 * 把宏体当「整数常量表达式」**严格**求值（C3.39 长度位置 / C3.40 值位置共用）。
 *
 * 与 `evalIntegerExpression` 只差标识符口径：`#if` 里未定义标识符按 0 算（C 的预处理
 * 语义），值位置不能照搬——`#define BUFLEN (n * 2)` 的 `n` 是变量，折成 0 会静默把
 * `for (i = 0; i < BUFLEN; i++)` 变成 `range(0, 0)` 的死循环、把 `uint8_t a[BUFLEN]`
 * 变成零长度数组。所以先递归把「名字不是宏」「名字是函数式宏」「宏体成环」「宏体求不出来」
 * 四类挡掉，剩下的求值仍交给同一个求值器（优先级表只有一份）。
 *
 * 求不出来返回 `undefined`：调用方按原口径记诊断，不替它猜一个数。
 */
export function evalIntegerConstantExpression(
  expr: string,
  macros: ReadonlyMap<string, MacroRecord>,
): bigint | undefined {
  const toks = tokenizeDirective(stripComments(expr));
  if (!toks || toks.length === 0) return undefined;
  if (!identsAreConstants(toks, macros, new Set())) return undefined;
  return evalTokens(toks, macros, 0, new Set());
}

/**
 * 表达式里每个标识符都必须是已定义的对象式宏，且宏体里同样成立（递归）。
 *
 * `guard` 是当前递归链上的宏名：`#define A (B) #define B (A)` 这类成环宏体求不出来，
 * 与求值器的「蓝漆」口径一致；层数超过 `MAX_MACRO_DEPTH` 同样按求不出来处理。
 */
function identsAreConstants(
  toks: readonly DirectiveToken[],
  macros: ReadonlyMap<string, MacroRecord>,
  guard: ReadonlySet<string>,
): boolean {
  if (guard.size > MAX_MACRO_DEPTH) return false;
  for (const tok of toks) {
    if (tok.t !== 'ident') continue;
    const record = macros.get(tok.v);
    if (!record || record.functionLike || guard.has(tok.v)) return false;
    const body = tokenizeDirective(stripComments(record.value));
    if (!body || body.length === 0) return false;
    if (!identsAreConstants(body, macros, new Set([...guard, tok.v]))) return false;
  }
  return true;
}

/** 去掉行尾 `//` 与块注释，供宏取值参与条件求值。 */
export function stripComments(s: string): string {
  return s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/.*$/, '').trim();
}
