/**
 * 错误恢复的游标工具（C3.1）：解析器抛错后，从失败构造的起点重扫 token，找到能安全
 * 继续解析的位置。
 *
 * 三级恢复共用同一套「数圆括号 + 数花括号」的规则，只是停止条件不同：
 *   - 语句：停在 `;` 之后；以块结束的语句（if/for/while 的 `{…}`）停在配对 `}` 之后；
 *     碰到所在块自己的 `}` 时不消费，交回上层循环；
 *   - 函数体：从中断前的签名结尾 `{` 起数到配对 `}`——不能从当前位置起数，路径上已经
 *     消费掉的 `{` 不在剩余 token 里，会把内层 `}` 误当函数结尾；
 *   - 顶层声明：停在 `;` 或函数体的配对 `}` 之后。
 *
 * 放单独文件是为了让 `parser-decl.ts` / `parser-stmt.ts` 各自守住 500 行上限。
 */

import {
  QUALIFIERS,
  TYPE_KEYWORDS,
  UNSUPPORTED_DECL_KEYWORDS,
} from './syntax';
import type { Token } from './types';

export function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

/** 语句边界：从失败语句起点重扫，返回可以继续解析的 token 下标。 */
export function skipStatementFrom(tokens: Token[], startPos: number): number {
  let paren = 0;
  let brace = 0;
  for (let i = startPos; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok.type === 'eof') return i;
    if (tok.type !== 'punct') continue;
    if (tok.value === '(') paren += 1;
    else if (tok.value === ')') paren = Math.max(0, paren - 1);
    else if (tok.value === '{') brace += 1;
    else if (tok.value === '}') {
      // 所在块的结尾：不消费，交回上层循环（它看到 endPunct 就停）。
      if (brace === 0) return i;
      brace -= 1;
      // 语句以块结束；`else` / `while` 是同一语句的续接，不能在这里收手，
      // 否则剩下的分支会被当成新语句再报一串错。
      if (brace === 0 && paren === 0) {
        const next = tokens[i + 1];
        const continues = next && next.type === 'ident' && (next.value === 'else' || next.value === 'while');
        if (!continues) return i + 1;
      }
    } else if (tok.value === ';' && paren === 0 && brace === 0) return i + 1;
  }
  return tokens.length - 1;
}

/** 函数体边界：从进入函数时的 `{` 起重扫，返回函数之后的 token 下标。 */
export function skipFunctionFrom(tokens: Token[], openPos: number): number {
  let depth = 0;
  for (let i = openPos; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok.type === 'eof') return i;
    if (tok.type !== 'punct') continue;
    if (tok.value === '{') depth += 1;
    else if (tok.value === '}') {
      depth -= 1;
      if (depth <= 0) return i + 1;
    }
  }
  return tokens.length - 1;
}

/** 顶层声明边界：从失败声明起点重扫，返回可以继续解析的 token 下标。 */
export function skipDeclarationFrom(tokens: Token[], startPos: number): number {
  let paren = 0;
  let brace = 0;
  for (let i = startPos; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok.type === 'eof') return i;
    if (tok.type !== 'punct') continue;
    if (tok.value === '(') paren += 1;
    else if (tok.value === ')') paren = Math.max(0, paren - 1);
    else if (tok.value === '{') brace += 1;
    else if (tok.value === '}') {
      if (brace === 0) return i + 1; // 孤立的右括号也吃掉，保证游标前进
      brace -= 1;
      if (brace === 0 && paren === 0) return i + 1;
    } else if (tok.value === ';' && paren === 0 && brace === 0) return i + 1;
  }
  return tokens.length - 1;
}

/**
 * 从失败的 token 区间里猜函数名（形如 `<类型> name(`），只用于诊断文案。
 *
 * 名字前面必须是「类型样子」：类型名（含 typedef 别名）或一串 `*`。否则全局初始化里的
 * `= f(...)` 会被误报成「函数 f 的签名解析中断」——那是调用，不是声明。
 */
export function guessFunctionName(tokens: Token[], startPos: number, endPos: number): string | null {
  for (let i = startPos; i + 1 < endPos; i += 1) {
    const a = tokens[i];
    const b = tokens[i + 1];
    if (a.type !== 'ident' || b.type !== 'punct' || b.value !== '(') continue;
    if (TYPE_KEYWORDS.has(a.value) || QUALIFIERS.has(a.value)) continue;
    if (UNSUPPORTED_DECL_KEYWORDS.has(a.value)) continue;
    let before = i - 1;
    while (before >= startPos && tokens[before].type === 'punct' && tokens[before].value === '*') before -= 1;
    if (before < startPos) continue;
    const prev = tokens[before];
    if (prev.type !== 'ident' || prev.value === 'return') continue;
    return a.value;
  }
  return null;
}
