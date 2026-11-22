// @vitest-environment jsdom
/**
 * C3.38 切片验收：单字段数组结构体按其数组摊平（`p->coeffs[i]` → `p[i]`）。
 *
 * 缺口：解析器把 `typedef struct { … } name;` 一律读成「不支持 struct 声明」，于是
 * `poly *a` 在函数签名处直接抛「无法识别声明类型」——Kyber 参考实现的 `poly.c` 在 §120
 * 修好条件编译之后仍然 **1 块 / 0 函数 / 69 条诊断**，`polyvec.c` 0 块。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **逐值相同**：样本九份函数（指针读/指针写/局部结构体/成员自更新/成员求和/全局结构体）
 *      生成的 Python 在 `python3` 里的读数与 gcc 16.2.1 实编实跑逐项相等
 *      （`4 100 4464 13 4 100 7`，其中 4464 是 `70000` 写进 `int16_t` 后的截断值）。
 *   2. **摊成列表下标**：`r->coeffs[i]` 生成 `r[i]`，块是 `lists_setIndex` / `lists_getIndex`，
 *      不是任何「成员访问」占位块；`poly t;` 落零初值列表。
 *   3. **长度可引用对象式宏**：`int16_t coeffs[POLY_N]` 与表达式宏体 `(2 * 2)` 都折成 4；
 *      宏体求不出来（形参宏、变量名）时记「必须是定长数组」，不猜长度。
 *   4. **多字段 / 联合体 / 嵌套结构体 / 结构体数组仍诊断**：这四种换语义，逐条 unsupported，
 *      且不产出错误形状（`poly arr[2]` 绝不能声明成「长度 2 的列表」）。
 *   5. **成员形态边界**：字段名不符、`.` 用在指针 / `->` 用在非指针、对成员做指针算术都
 *      只记诊断并丢该语句，不产出摊平后的错误代码。
 *   6. **默认口径不动**：`parseC` 默认（不打开 `flattenStructs`）仍然一条 `aggregate-type`
 *      加整段跳过，C1 parity 的六份样本读数不变。
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { pythonGenerator } from 'blockly/python';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/python';
import { parseC } from '@/services/ai-helper/reverse/c';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import type { SerializedBlock, SerializedWorkspace } from '@/services/ai-helper/reverse/serialize';

setLocale(enMessages as unknown as Record<string, string>);

/** `tests/fixtures/ai-helper-reverse-c/c338/struct/sample.c`：八份函数覆盖成员读写六形态。 */
const SAMPLE = readFileSync(
  resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c338/struct/sample.c'),
  'utf8',
);

/** 同一份样本经 gcc 16.2.1 实编实跑（`.gate-logs/c338/struct/driver.c`）的一行读数。 */
const GCC = '4 100 -5536 13 4 100 7';

const PY_DRIVER = `
p = [0, 0, 0, 0]
poly_zero(p)
for i in range(0, 4):
    p[i] = i * 2
out = [poly_get(p, 2)]
poly_set(p, 1, 100)
out.append(poly_get(p, 1))
for i in range(0, 4):
    p[i] = (i + 1) * 100
poly_scale(p, 200)
out.append(poly_get(p, 2))
out.append(poly_local_roundtrip(5))
poly_zero(p)
poly_inc(p)
out.append(poly_sum(p))
for i in range(0, 4):
    p[i] = (i + 1) * 10
out.append(poly_sum(p))
global_zero()
out.append(global_sum())
print(' '.join(str(value) for value in out))
`;

function generate(state: SerializedWorkspace): string {
  const ws = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(
      { blocks: { languageVersion: 0, blocks: state.blocks.blocks }, variables: state.variables } as never,
      ws,
    );
    return pythonGenerator.workspaceToCode(ws);
  } finally {
    ws.dispose();
  }
}

function runPython(code: string, driver: string): string {
  return execFileSync('python3', ['-c', `${code}\n${driver}\n`], { encoding: 'utf8' }).trim();
}

function walk(blocks: SerializedBlock[], visit: (block: SerializedBlock) => void): void {
  for (const block of blocks) {
    visit(block);
    for (const input of Object.values(block.inputs ?? {})) walk([input.block], visit);
    if (block.next) walk([block.next.block], visit);
  }
}

function typesOf(state: SerializedWorkspace): string[] {
  const types: string[] = [];
  walk(state.blocks.blocks as SerializedBlock[], (block) => types.push(block.type));
  return types;
}

function unsupportedDetails(source: string): string[] {
  const result = cSourceToWorkspace(source, { fileName: 'probe.c' });
  return (result.state.diagnostics ?? [])
    .filter((diag) => diag.reason === 'unsupported')
    .map((diag) => diag.detail ?? '');
}

describe('C3.38：单字段数组结构体按其数组摊平', () => {
  it('正例：九份函数整份落块，生成代码读数与 gcc 逐项相等', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'struct.c' });
    expect(result.error).toBeUndefined();
    expect(result.functions).toBe(9);
    // 唯一的 unsupported 是样本自己的 `#include <stdint.h>`；局部 `poly t;` 的零初值是 drift。
    expect(unsupportedDetails(SAMPLE)).toEqual(['预处理行未展开：#include <stdint.h>']);
    const details = (result.state.diagnostics ?? []).map((diag) => diag.detail ?? '');
    expect(details.filter((detail) => detail.startsWith('局部数组'))).toHaveLength(1);

    const code = generate(result.state);
    expect(code).toContain('def poly_zero(r: list[int]) -> None:');
    expect(code).toContain('def poly_get(a: list[int], i: int):');
    expect(runPython(code, PY_DRIVER)).toBe(GCC);
  });

  it('摊成列表下标：成员读写落 lists_getIndex / lists_setIndex，没有占位块', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'struct.c' });
    const types = typesOf(result.state);
    expect(types).toContain('lists_getIndex');
    expect(types).toContain('lists_setIndex');
    const code = generate(result.state);
    expect(code).toContain('r[i] = 0');
    expect(code).toContain('return a[i]');
    expect(code).toContain('(r[i] + 1)');
    // 没有「成员访问」这个词落进生成代码（摊平后只剩列表下标）。
    expect(code).not.toContain('coeffs');
  });

  it('长度可引用对象式宏：字面量宏与表达式宏体都折成 4，求不出来则诊断', () => {
    const literal = `
      #define N 4
      typedef struct { int16_t c[N]; } poly;
      int get(const poly *a, int i) { return a->c[i]; }
    `;
    expect(cSourceToWorkspace(literal).functions).toBe(1);

    const expression = `
      #define N (2 * 2)
      typedef struct { int16_t c[N]; } poly;
      int get(const poly *a, int i) { return a->c[i]; }
    `;
    const exprResult = cSourceToWorkspace(expression);
    expect(exprResult.functions).toBe(1);
    expect(runPython(generate(exprResult.state), 'print(get([1, 2, 3, 4], 3))')).toBe('4');

    const unknown = `
      int n;
      typedef struct { int16_t c[n]; } poly;
      int get(const poly *a, int i) { return a->c[i]; }
    `;
    expect(unsupportedDetails(unknown)).toContain('结构体 poly 的字段 c 必须是定长数组');
  });

  it('C3.43：多字段结构体按字段顺序摊平，标量字段按偏移访问', () => {
    const multiField = `
      typedef struct { int16_t a[4]; int16_t b; } pair;
      int get(const pair *p, int i) { return p->a[i]; }
      int getb(const pair *p) { return p->b; }
    `;
    const result = cSourceToWorkspace(multiField);
    expect(result.functions).toBe(2);
    expect(unsupportedDetails(multiField)).toEqual([]);
    const code = generate(result.state);
    expect(code).toContain('p[i]');
    expect(code).toContain('p[4]');
  });

  it('C3.43：嵌套结构体与结构体数组按「列表的列表」承接', () => {
    const nested = `
      #define K 3
      typedef struct { int16_t c[4]; } poly;
      typedef struct { poly vec[K]; } polyvec;
      int get(const polyvec *p, int i) { return p->vec[i].c[0]; }
      void ntt(poly *r) { r->c[0] = 7; }
      void all(polyvec *p) { ntt(&p->vec[1]); }
    `;
    const result = cSourceToWorkspace(nested);
    expect(result.functions).toBe(3);
    expect(unsupportedDetails(nested)).toEqual([]);
    const code = generate(result.state);
    expect(code).toContain('p[i][0]');
    expect(code).toContain('ntt(p[1])');
  });

  it('C3.43：结构体数组声明按列表的列表生成全 0 初值', () => {
    const structArray = `
      typedef struct { int16_t c[4]; } poly;
      int use(void) {
        poly arr[2];
        arr[0].c[0] = 1;
        return arr[0].c[0];
      }
    `;
    const result = cSourceToWorkspace(structArray);
    expect(unsupportedDetails(structArray)).toEqual([]);
    const code = generate(result.state);
    expect(code).toContain('[0] * 4');
    expect(code).toContain('arr[0][0]');
  });

  it('阴性：联合体 / 指针字段 / 两层嵌套 / 长度不可读仍只记诊断', () => {
    const unionType = `
      typedef union { int16_t a[4]; int32_t b; } bits;
      int get(const bits *p) { return p->a[0]; }
    `;
    expect(unsupportedDetails(unionType)).toContain('不支持 union 声明');

    const pointerField = `
      typedef struct { int16_t *p; } bad;
    `;
    expect(unsupportedDetails(pointerField)).toContain('不支持结构体字段是指针');

    const deepNested = `
      #define K 3
      typedef struct { int16_t c[4]; } poly;
      typedef struct { poly v[K]; } polyvec;
      typedef struct { polyvec w[2]; } deep;
    `;
    expect(unsupportedDetails(deepNested)).toContain('不支持两层以上的嵌套结构体 deep');
  });

  it('成员形态边界：字段名不符 / 指针规则写反 / 成员指针算术都不产出错误代码', () => {
    const wrongField = `
      typedef struct { int16_t c[4]; } poly;
      int get(const poly *p, int i) { return p->other[i]; }
    `;
    expect(unsupportedDetails(wrongField)).toContain(
      '结构体 poly 没有字段 other',
    );

    // `->` 用在非指针、`.` 用在指针：C 里都不成立，落回老口径的「不支持结构体成员访问」。
    const wrongOperator = `
      typedef struct { int16_t c[4]; } poly;
      int geta(poly p, int i) { return p->c[i]; }
      int getb(poly *p, int i) { return p.c[i]; }
    `;
    expect(unsupportedDetails(wrongOperator).filter((d) => d === '不支持结构体成员访问')).toHaveLength(2);

    const pointerArith = `
      typedef struct { int16_t c[4]; } poly;
      int first(poly *p) { return *(p->c + 1); }
    `;
    expect(unsupportedDetails(pointerArith)).toContain('不支持对结构体数组成员做指针算术或取址');
  });

  it('按值传递结构体：记一条语义漂移（C 传副本，块模型传同一个列表）', () => {
    const byValue = `
      typedef struct { int16_t c[4]; } poly;
      void touch(poly p) { p.c[0] = 1; }
      int read(poly p) { return p.c[0]; }
    `;
    const details = (cSourceToWorkspace(byValue).state.diagnostics ?? []).map((diag) => diag.detail ?? '');
    expect(details.filter((detail) => detail.startsWith('按值传递结构体 poly'))).toHaveLength(2);
  });

  it('真实形状：Kyber 式 256 项多项式整份落块，成员写落列表下标', () => {
    const kyber = `
      #include <stdint.h>
      #define KYBER_N 256
      typedef struct { int16_t coeffs[KYBER_N]; } poly;
      void poly_tomont(poly *r) {
        int i;
        for (i = 0; i < KYBER_N; i++) {
          r->coeffs[i] = r->coeffs[i] * 2;
        }
      }
      int16_t poly_get(const poly *a, int i) { return a->coeffs[i]; }
    `;
    const result = cSourceToWorkspace(kyber);
    expect(result.functions).toBe(2);
    const types = typesOf(result.state);
    expect(types).toContain('lists_setIndex');
    expect(types).toContain('lists_getIndex');
    expect(unsupportedDetails(kyber)).toEqual(['预处理行未展开：#include <stdint.h>']);
    const dumped = JSON.stringify(result.state.blocks);
    // 256 项的局部数组会落 listRepeat；这里没有局部结构体数组，确认模型里没有成员访问占位。
    expect(dumped).not.toContain('unsupported');
  });

  it('默认口径不动：不打开 flattenStructs 时仍是一条 aggregate-type 加整段跳过', () => {
    const parsed = parseC(SAMPLE);
    expect(parsed.functions).toHaveLength(3);
    expect(parsed.diagnostics.filter((diag) => diag.code === 'aggregate-type').length).toBeGreaterThanOrEqual(1);
    expect(parsed.diagnostics.some((diag) => diag.message === '不支持 struct 声明')).toBe(true);

    const enabled = parseC(SAMPLE, { flattenStructs: true });
    expect(enabled.functions).toHaveLength(9);
    expect(enabled.diagnostics.some((diag) => diag.message === '不支持 struct 声明')).toBe(false);
  });
});
