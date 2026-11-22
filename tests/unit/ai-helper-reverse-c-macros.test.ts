// @vitest-environment node
/**
 * C3.2 切片验收：函数式宏展开。
 *
 * 判据分三层：
 *   1. **预处理语义忠实**：形参按原文替换（不擅自加括号）、实参里的嵌套调用与逗号不切错、
 *      字面量与注释里的同名串不动、宏名后面没有 `(` 时当普通标识符；
 *   2. **不猜**：变参、`#`/`##`、跨行宏体、实参个数不符、递归自引用一律只记一条诊断并
 *      保留原调用文本，行号指向原始源码；
 *   3. **行号不漂**：展开前后换行数相同（多行调用被替换掉几个换行，就在后面补回几个）。
 *
 * 集成判据落在真实样本上：KeyExpansion 的 4 条 `getSBoxValue(…)` 语句由「整条丢弃」
 * 变成 `lists_setIndex` + `lists_getIndex` 块，块总数 234 → 266、诊断 13 → 9。
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { parseC } from '@/services/ai-helper/reverse/c';
import { expandFunctionMacros } from '@/services/ai-helper/reverse/c/macros';
import { preprocessConditionals } from '@/services/ai-helper/reverse/c/preprocess';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import type { SerializedBlock } from '@/services/ai-helper/reverse/serialize';

const KEYEXPANSION = resolve(
  process.cwd(),
  'experiments/ai-helper-2026-11-14/p3/samples/kokke-keyexpansion.c',
);

function expand(source: string) {
  const pre = preprocessConditionals(source);
  return expandFunctionMacros(pre.text, pre.macros);
}

function newlineCount(text: string): number {
  return text.split('\n').length;
}

function countBlocks(roots: SerializedBlock[]): number {
  let total = 0;
  const walk = (block: SerializedBlock): void => {
    total += 1;
    for (const input of Object.values(block.inputs ?? {})) walk(input.block);
    if (block.next) walk(block.next.block);
  };
  for (const root of roots) walk(root);
  return total;
}

describe('C3.2：宏展开按 C 预处理语义，不擅自改写', () => {
  it('单形参展开：形参换成实参原文，不额外加括号', () => {
    const out = expand('#define F(x) (x * 2)\nint y = F(a + b);\n');
    expect(out.text).toContain('(a + b * 2)');
    expect(out.expanded).toEqual(['F']);
    expect(out.diagnostics).toEqual([]);
  });

  it('多形参：实参里的嵌套调用与逗号不会被切错', () => {
    const out = expand('#define ADD(a, b) (a + b)\nint y = ADD(g(1, 2), 3);\n');
    expect(out.text).toContain('(g(1, 2) + 3)');
    expect(out.diagnostics).toEqual([]);
  });

  it('字面量与注释里的同名串不动', () => {
    const out = expand('#define F(x) (x)\n// F(1)\nchar *s = "F(1)";\nint y = F(2);\n');
    expect(out.text).toContain('// F(1)');
    expect(out.text).toContain('"F(1)"');
    expect(out.text).toContain('int y = (2);');
  });

  it('宏名后面不是 `(`：按普通标识符处理', () => {
    const out = expand('#define F(x) (x)\nint (*p)(void) = F;\n');
    expect(out.text).toContain('= F;');
    expect(out.expanded).toEqual([]);
  });

  it('对象式宏：整数字面量原样换，整数常量表达式求值后换数字', () => {
    const literal = expand('#define N 4\nint a = N;\n');
    expect(literal.text).toContain('int a = 4;');
    expect(literal.expanded).toEqual(['N']);
    // C3.40：表达式宏体换的是**求值后的数字**，不是宏体原文——原文替换要由这一层背优先级
    // 与括号（`M * 4` 里的 `(1 + 2)` 少一层括号就变 9），数字没有这个问题。
    const expr = expand('#define M (1 + 2)\nint a = M * 4;\n');
    expect(expr.text).toContain('int a = 3 * 4;');
    expect(expr.expanded).toEqual(['M']);
    // 负号与嵌套宏体同样折成数字（Kyber 的 `#define MONT (-1044)`）。
    const negative = expand('#define ETA 3\n#define N 8\n#define BUFLEN (ETA * N / 4)\n#define MONT (-1044)\nint a = BUFLEN + MONT;\n');
    expect(negative.text).toContain('int a = 6 + -1044;');
    // 定义行与字面量里的同名串不动。
    const nested = expand('#define N 4\n#define K N\nchar *s = "N";\n');
    expect(nested.text).toContain('#define N 4');
    expect(nested.text).toContain('#define K N');
    expect(nested.text).toContain('"N"');
  });

  it('阴性：求不出常量时不折成 0，保留原名交回解析器', () => {
    // 宏体引用变量（`n` 是形参）：`#if` 把未定义标识符当 0，值位置不能照搬，
    // 否则 `for (i = 0; i < LEN_VAR; i++)` 会静默变成死循环。
    const varBody = expand('#define LEN_VAR (n * 2)\nint f(int n) { return LEN_VAR; }\n');
    expect(varBody.text).toContain('return LEN_VAR;');
    expect(varBody.text).not.toContain('return 0;');
    expect(varBody.expanded).toEqual([]);
    // 成环：按「蓝漆」拒绝，保留原名。
    const cycle = expand('#define A (B + 1)\n#define B (A + 1)\nint x = A;\n');
    expect(cycle.text).toContain('int x = A;');
    expect(cycle.expanded).toEqual([]);
    // 除零：是常量表达式但值不存在，保留原名。
    const div0 = expand('#define ZERO (1 / 0)\nint y = ZERO;\n');
    expect(div0.text).toContain('int y = ZERO;');
    // 函数式宏名当值用（后面没有 `(`）不是对象式宏：不动。
    const fnName = expand('#define F(x) (x)\nint z = F;\n');
    expect(fnName.text).toContain('int z = F;');
  });

  it('多行调用：展开后换行数不变，后续行号不漂', () => {
    const source = '#define ADD(a, b) (a + b)\nint f(void) { return ADD(\n  1,\n  2); }\nint g(void) { return 0; }\n';
    const out = expand(source);
    expect(out.text).toContain('(1 + 2)');
    expect(newlineCount(out.text)).toBe(newlineCount(source));
    // `int g` 所在行号必须与原文一致：靠展开后剩下的换行数保证。
    expect(out.text.split('\n').indexOf('int g(void) { return 0; }')).toBe(4);
  });

  it('非活动分支里的调用不展开（预处理已裁掉的文本不参与）', () => {
    const out = expand('#if 0\nF(1)\n#endif\n');
    expect(out.expanded).toEqual([]);
    expect(out.diagnostics).toEqual([]);
  });
});

describe('C3.2：展开不了的宏只给诊断，不猜', () => {
  it('实参个数不符：保留原文并报行号', () => {
    const out = expand('#define ADD(a, b) (a + b)\nint x = ADD(1);\n');
    expect(out.text).toContain('ADD(1)');
    expect(out.expanded).toEqual([]);
    expect(out.diagnostics.map((d) => d.code)).toEqual(['macro-expand']);
    expect(out.diagnostics[0].line).toBe(2);
  });

  it('递归自引用：保留原文并报诊断（C 的蓝漆规则）', () => {
    const out = expand('#define R(x) R(x)\nint x = R(1);\n');
    expect(out.text).toContain('R(1)');
    expect(out.diagnostics.some((d) => d.message.includes('递归自引用'))).toBe(true);
  });

  it('变参宏与 `#`/`##` 不猜预处理语义', () => {
    const variadic = expand('#define LOG(...) f(__VA_ARGS__)\nLOG(1);\n');
    expect(variadic.text).toContain('LOG(1)');
    expect(variadic.diagnostics[0].message).toContain('变参宏');
    const stringify = expand('#define S(x) #x\nchar *s = S(a);\n');
    expect(stringify.text).toContain('S(a)');
    expect(stringify.diagnostics[0].message).toContain('#/##');
  });

  it('跨行宏体：不把半截宏体当展开结果', () => {
    const out = expand('#define M(x) (x + \\\n  1)\nint y = M(2);\n');
    expect(out.text).toContain('M(2)');
    expect(out.diagnostics.some((d) => d.message.includes('跨行'))).toBe(true);
  });
});

describe('C3.2：KeyExpansion 的 getSBoxValue 由丢弃变成可承接的结构', () => {
  it('parseC 默认不展开（C1 parity 口径不变），显式开启才展开', () => {
    const source = readFileSync(KEYEXPANSION, 'utf8');
    expect(parseC(source).constructCounts.calls).toBe(4);
    expect(parseC(source, { expandMacros: true }).constructCounts.calls).toBe(0);
  });

  it('面板入口：4 条 SubWord 赋值落成下标读写块，诊断少 4 条', () => {
    const source = readFileSync(KEYEXPANSION, 'utf8');
    const result = cSourceToWorkspace(source);
    const roots = result.state.blocks.blocks as SerializedBlock[];
    // C3.4 起 sbox 表落成 sbox 预设块（+2 块：赋值 + 表块），对应少一条「全局表超上限」诊断；
    // C3.5 起 `Rcon[i / Nk]` 的整数除法多一层 math_round（+1 块），诊断数不变（指针参数那条
    // unsupported 去掉，换成一条 int-division 的 semantic-drift）；
    // C3.8 起 5 处隐式窄化（`tempa[0] ^ Rcon[...]` 与 4 条 RoundKey 赋值）各落一个掩码
    // （+2 块 = 位与 + 常量），对应 5 条 implicit-narrowing 漂移不再显示。
    expect(countBlocks(roots)).toBe(279);
    expect(result.state.diagnostics.length).toBe(3);
    expect(result.state.diagnostics.some((d) => d.text.includes('getSBoxValue'))).toBe(false);
    // 对象式宏取值进结构：Nk/Nb/Nr 不再是无初值变量，循环边界是具体数。
    const names = result.state.variables.map((variable) => variable.name);
    for (const gone of ['Nk', 'Nb', 'Nr']) expect(names).not.toContain(gone);
    // 4 条 SubWord：每条 = 1 次下标写 + 2 次下标读（sbox[...] 与其下标 tempa[...]）。
    const walk = (block: SerializedBlock, acc: string[]): void => {
      acc.push(block.type);
      for (const input of Object.values(block.inputs ?? {})) walk(input.block, acc);
      if (block.next) walk(block.next.block, acc);
    };
    const types: string[] = [];
    for (const root of roots) walk(root, types);
    expect(types.filter((type) => type === 'lists_setIndex').length).toBe(21);
    expect(types.filter((type) => type === 'lists_getIndex').length).toBe(30);
  });
});
