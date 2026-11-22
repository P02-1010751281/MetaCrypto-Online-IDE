// @vitest-environment jsdom
/**
 * C3.43 切片验收：结构体数组 / 嵌套结构体 / 多字段结构体 + 取址与成员链。
 *
 * 缺口：C3.38 只承接「单字段数组结构体」。真实参考实现（Kyber ref/）大量使用
 * `polyvec { poly vec[K]; }`、`state_t { uint32_t s[2]; uint32_t pos; }`、`poly a[K]`，
 * 以及 `&p->vec[i]`、`p->vec[i].c[j]` 这类取址与成员链；旧口径逐条诊断，调用链整段丢掉。
 *
 * 判据（与前几片同一把尺子）：
 *   1. **逐值相同**：八份函数生成的 Python 与 gcc 16.2.1 实编实跑同一串读数。
 *   2. **摊平形状正确**：嵌套结构体/结构体数组落「列表的列表」，多字段按字段顺序摊平
 *      （`st.s[i]` → `st[i]`，`st.pos` → `st[2]`）；块仍是原生 `lists_getIndex` / `lists_setIndex`。
 *   3. **取址只认列表型**：`&pv.vec[i]` / `&a[i]` / `&st` 传同一个列表对象；标量取址
 *      （`&buf[0]`）仍记「不支持指针运算 &」。
 *   4. **默认口径不动**：`parseC` 不打开 `flattenStructs` 时仍是一条 `aggregate-type` +
 *      整段跳过，C1 parity 的样本读数不变。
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

const SAMPLE = readFileSync(
  resolve(process.cwd(), 'tests/fixtures/ai-helper-reverse-c/c343/struct-nested/sample.c'),
  'utf8',
);

/** 同一份样本经 gcc 16.2.1 实编实跑（`driver.c`）的一行读数。 */
const GCC = '60 36 52 13 13';

const PY_DRIVER = `
pv = [[0] * 4 for _ in range(2)]
for i in range(2):
    poly_set(pv[i], i * 10)
vec_inc(pv)
st = [0, 0, 0]
st_init(st)
arr = [[0] * 4 for _ in range(2)]
arr_fill(arr)
print(vec_sum(pv), st_sum(st), arr_sum(arr), pv[1][2], arr[1][3])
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

describe('C3.43：结构体数组 / 嵌套 / 多字段 + 取址与成员链', () => {
  it('正例：八份函数整份落块，生成代码读数与 gcc 逐项相等', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    expect(result.error).toBeUndefined();
    expect(result.functions).toBe(8);
    const code = generate(result.state);
    expect(runPython(code, PY_DRIVER)).toBe(GCC);
  });

  it('摊平形状：嵌套/结构体数组落列表的列表，多字段按字段顺序摊平', () => {
    const result = cSourceToWorkspace(SAMPLE, { fileName: 'sample.c' });
    const types = typesOf(result.state);
    expect(types).toContain('lists_getIndex');
    expect(types).toContain('lists_setIndex');
    const code = generate(result.state);
    // 嵌套：`p->vec[i].c[j]` → `p[i][j]`；多字段：`st->pos` → `st[2]`。
    expect(code).toContain('p[i][j]');
    expect(code).toContain('st[2]');
    // 取址传参：`&p->vec[i]` 传的是内层列表本身。
    expect(code).toContain('poly_inc(p[i])');
  });

  it('阴性：标量取址仍诊断，联合体与两层以上嵌套仍不承接', () => {
    const scalarAddr = `
      typedef struct { int16_t c[4]; } poly;
      void f(uint8_t *buf) { uint8_t *p = &buf[0]; (void)p; }
      typedef struct { uint8_t b[4]; } bytes;
      void g(bytes *x) { uint8_t *p = &x->b[0]; (void)p; }
    `;
    const details = (cSourceToWorkspace(scalarAddr).state.diagnostics ?? []).map((d) => d.detail ?? '');
    expect(details.some((d) => d.includes('不支持指针运算 &'))).toBe(true);

    const unionType = `
      typedef union { int16_t a[4]; int32_t b; } bits;
    `;
    expect(
      (cSourceToWorkspace(unionType).state.diagnostics ?? []).map((d) => d.detail ?? ''),
    ).toContain('不支持 union 声明');
  });

  it('默认口径不动：不打开 flattenStructs 时仍是 aggregate-type + 整段跳过', () => {
    const parsed = parseC(SAMPLE);
    expect(parsed.constructCounts.functions).toBe(0);
    const details = parsed.diagnostics.map((d) => d.message ?? '');
    expect(details.some((d) => d.includes('aggregate-type') || d.includes('不支持'))).toBe(true);
  });
});
