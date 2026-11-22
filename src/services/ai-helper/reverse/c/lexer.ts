/**
 * C 子集词法器：空白/注释跳过，预处理行整行成一个 token，其余按数字、标识符、
 * 字符/字符串、标点切分。行号逐 token 保留（V4 诊断靠它定位）。
 *
 * 预处理行必须整行保留：`#define` 的取值与 `#if` 的表达式由 `preprocess.ts` 处理，
 * 词法器不认识预处理语法，切碎反而会破坏续行反斜杠。
 */

import { PUNCT1, PUNCT2, PUNCT3 } from './syntax';
import type { Token, TokenType } from './types';

export function lex(sourceText: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  const push = (type: TokenType, value: string, startLine: number): void => {
    tokens.push({ type, value, line: startLine });
  };

  while (i < sourceText.length) {
    const ch = sourceText[i];
    if (ch === '\n') { line += 1; i += 1; continue; }
    if (ch === ' ' || ch === '\t' || ch === '\r') { i += 1; continue; }
    // 行注释
    if (ch === '/' && sourceText[i + 1] === '/') {
      while (i < sourceText.length && sourceText[i] !== '\n') i += 1;
      continue;
    }
    // 块注释（跨行要数行号）
    if (ch === '/' && sourceText[i + 1] === '*') {
      i += 2;
      while (i < sourceText.length && !(sourceText[i] === '*' && sourceText[i + 1] === '/')) {
        if (sourceText[i] === '\n') line += 1;
        i += 1;
      }
      i += 2;
      continue;
    }
    // 预处理行：整行一个 token（含续行反斜杠）
    if (ch === '#') {
      const start = line;
      let text = '';
      while (i < sourceText.length) {
        const c = sourceText[i];
        if (c === '\n') break;
        text += c;
        i += 1;
        if (c === '\\' && sourceText[i] === '\n') { text += '\n'; i += 1; line += 1; }
      }
      push('preproc', text, start);
      continue;
    }
    // 数字：整数与浮点分开（C3.58）。浮点写法必须整段切出来，否则 `1e3` 会变成 `1` + `e3`、
    // `2.5` 会变成 `2` + `.` + `5`，最后落到「语法错误」或「不支持结构体成员访问」上，指错原因。
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(sourceText[i + 1] ?? ''))) {
      const start = i;
      let isFloat = ch === '.';
      if (ch === '0' && (sourceText[i + 1] === 'x' || sourceText[i + 1] === 'X')) {
        i += 2;
        while (i < sourceText.length && /[0-9a-fA-F]/.test(sourceText[i])) i += 1;
        // 十六进制浮点：小数点与二进制指数 `p` / `P`（`0x1p3`、`0x1.8p-2`）。
        if (sourceText[i] === '.') {
          isFloat = true;
          i += 1;
          while (i < sourceText.length && /[0-9a-fA-F]/.test(sourceText[i])) i += 1;
        }
        if (sourceText[i] === 'p' || sourceText[i] === 'P') {
          isFloat = true;
          i += 1;
          if (sourceText[i] === '+' || sourceText[i] === '-') i += 1;
          while (i < sourceText.length && /[0-9]/.test(sourceText[i])) i += 1;
        }
      } else {
        while (i < sourceText.length && /[0-9]/.test(sourceText[i])) i += 1;
        if (sourceText[i] === '.') {
          isFloat = true;
          i += 1;
          while (i < sourceText.length && /[0-9]/.test(sourceText[i])) i += 1;
        }
        // 十进制指数只在不歧义时吃：`1e3`、`1E-3`；`1e` 不是浮点，留给 `e` 开头的标识符。
        if (sourceText[i] === 'e' || sourceText[i] === 'E') {
          const sign = sourceText[i + 1] === '+' || sourceText[i + 1] === '-';
          const digit = sourceText[i + (sign ? 2 : 1)] ?? '';
          if (/[0-9]/.test(digit)) {
            isFloat = true;
            i += sign ? 2 : 1;
            while (i < sourceText.length && /[0-9]/.test(sourceText[i])) i += 1;
          }
        }
      }
      if (isFloat) {
        // 浮点后缀只有 `f` / `F` / `l` / `L`（`1.5f`、`2.L`）。
        if (/[fFlL]/.test(sourceText[i] ?? '')) i += 1;
        push('floatnum', sourceText.slice(start, i), line);
        continue;
      }
      while (i < sourceText.length && /[uUlL]/.test(sourceText[i])) i += 1;
      push('num', sourceText.slice(start, i), line);
      continue;
    }
    // 标识符
    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      while (i < sourceText.length && /[A-Za-z0-9_]/.test(sourceText[i])) i += 1;
      push('ident', sourceText.slice(start, i), line);
      continue;
    }
    // 字符/字符串（样本里没有字面量字符串；只为 #include 之类不误切）
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const start = i;
      i += 1;
      while (i < sourceText.length) {
        if (sourceText[i] === '\\') { i += 2; continue; }
        if (sourceText[i] === quote) { i += 1; break; }
        if (sourceText[i] === '\n') line += 1;
        i += 1;
      }
      push(quote === '"' ? 'str' : 'char', sourceText.slice(start, i), line);
      continue;
    }
    // 标点
    const three = sourceText.slice(i, i + 3);
    if (PUNCT3.includes(three)) { push('punct', three, line); i += 3; continue; }
    const two = sourceText.slice(i, i + 2);
    if (PUNCT2.includes(two)) { push('punct', two, line); i += 2; continue; }
    if (PUNCT1.includes(ch)) { push('punct', ch, line); i += 1; continue; }
    throw new Error(`词法错误：第 ${line} 行出现未识别字符 ${JSON.stringify(ch)}`);
  }
  tokens.push({ type: 'eof', value: '', line });
  return tokens;
}
