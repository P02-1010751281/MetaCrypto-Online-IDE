/**
 * C 线数组分配上限（阴性对照）：多维数组摊平 / 结构体数组都在浏览器里按维度乘积预分配
 * 槽位，只判 `<= 0x7fffffff` 时 `int a[46340][46340]` 或 `poly a[1000000000]` 会直接
 * 分配二十多亿个槽位（OOM / RangeError）。
 *
 * 判据：
 *   1. 超过 `MAX_ARRAY_ELEMENTS` 的声明只留一条诊断、不落块、不分配乘积槽位；
 *   2. 正常小数组（`int a[4][4]`）照旧摊平成 16 项；
 *   3. 既有「不支持多维数组」的回落口径不被这次上限改动影响。
 */

import { describe, expect, it } from 'vitest';

import { parseC } from '@/services/ai-helper/reverse/c';
import { cSourceToWorkspace } from '@/services/ai-helper/reverse/c/workspace';
import { MAX_ARRAY_ELEMENTS } from '@/services/ai-helper/reverse/c/syntax';

const FLATTEN = { flattenMultiDim: true, flattenStructs: true } as const;

describe('C 线：数组槽位绝对上限', () => {
  it('阴性对照：46300×46300 多维数组只出一条诊断，不按乘积分配', () => {
    const source = [
      'int probe(void) {',
      '  int a[46300][46300];',
      '  return 0;',
      '}',
    ].join('\n');
    const parsed = parseC(source, FLATTEN);
    // 46300 * 46300 = 2,143,690,000：旧判据（<= 0x7fffffff）会放行。
    expect(46300 * 46300).toBeLessThan(0x7fffffff);
    expect(46300 * 46300).toBeGreaterThan(MAX_ARRAY_ELEMENTS);
    const capDiags = parsed.diagnostics.filter((diag) => diag.code === 'multi-dim-array');
    expect(capDiags).toHaveLength(1);
    expect(capDiags[0]?.message ?? '').toContain(String(MAX_ARRAY_ELEMENTS));

    const result = cSourceToWorkspace(source);
    // 声明不落块，因此也没有「局部数组未初始化」那条映射期漂移。
    expect(result.state.diagnostics).toHaveLength(1);
    const serialized = JSON.stringify(result.state);
    // 乘积没有被写进任何列表块：旧行为会写出一条长度为 2143690000 的 `lists_repeat`。
    expect(serialized).not.toContain('"type":"lists_repeat"');
    expect(serialized).not.toContain('"NUM":"2143690000"');
    expect(serialized.length).toBeLessThan(100_000);
  });

  it('阴性对照：poly a[1000000000] 只出一条诊断，不分配外层槽位', () => {
    const source = [
      'typedef struct { int16_t c[4]; } poly;',
      'int16_t probe(void) {',
      '  poly a[1000000000];',
      '  return 0;',
      '}',
    ].join('\n');
    const parsed = parseC(source, FLATTEN);
    const capDiags = parsed.diagnostics.filter((diag) => diag.code === 'struct-array');
    expect(capDiags).toHaveLength(1);
    expect(capDiags[0]?.message ?? '').toContain(String(MAX_ARRAY_ELEMENTS));

    const result = cSourceToWorkspace(source);
    expect(result.state.diagnostics).toHaveLength(1);
    // 不分配外层槽位：没有 `lists_repeat` / `lists_create_with` 按十亿项生成。
    const serialized = JSON.stringify(result.state);
    expect(serialized).not.toContain('"type":"lists_repeat"');
    expect(serialized).not.toContain('"type":"lists_create_with"');
    expect(serialized).not.toContain('"NUM":"1000000000"');
  });

  it('一维大数组不受上限影响：仍是 [0] * N，不报多维诊断', () => {
    const source = [
      'int probe(void) {',
      '  int a[100000];',
      '  return 0;',
      '}',
    ].join('\n');
    const parsed = parseC(source, FLATTEN);
    expect(parsed.diagnostics.some((diag) => diag.code === 'multi-dim-array')).toBe(false);
    const result = cSourceToWorkspace(source);
    const serialized = JSON.stringify(result.state);
    // 一维数组走原生 `lists_repeat`，长度原样保留。
    expect(serialized).toContain('"type":"lists_repeat"');
    expect(serialized).toContain('"NUM":"100000"');
  });

  it('正常小数组不受影响：int a[4][4] 仍摊平成 16 项', () => {
    const source = [
      'int probe(void) {',
      '  int a[4][4];',
      '  a[1][2] = 7;',
      '  return a[1][2];',
      '}',
    ].join('\n');
    const parsed = parseC(source, FLATTEN);
    expect(parsed.diagnostics.some((diag) => diag.code === 'multi-dim-array')).toBe(false);
    const declaration = parsed.functions[0]?.body.find((statement) => statement.kind === 'decl');
    expect(declaration).toBeDefined();
    const result = cSourceToWorkspace(source);
    const code = JSON.stringify(result.state);
    // 下标按行主序折成 1*4 + 2 = 6。
    expect(code).toContain('"NUM":"6"');
    expect(code).not.toContain('"NUM":"16"');

    // 上限只挡超界，不挡恰好等于上限的摊平长度（256×256 = 65536）。
    const atLimit = parseC([
      'int probe(void) {',
      '  int b[256][256];',
      '  return 0;',
      '}',
    ].join('\n'), FLATTEN);
    expect(atLimit.diagnostics.some((diag) => diag.code === 'multi-dim-array')).toBe(false);
  });
});
