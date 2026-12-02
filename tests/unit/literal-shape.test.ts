// @vitest-environment node
/**
 * 字面量形状 → 类型标签的判据层。
 *
 * 这个模块此前没有直接单测，缺口是靠 demo 汇总数字（`TYPECHECK` 的 unknown）间接暴露的：
 * Falcon SamplerZ 的 16 组已知答案向量把 µ 与 σ′ 写成 `-91.90471153063714` 这类小数字面量，
 * 定型器只认整数与十六进制，于是 32 条配对全部掉进 `literal_no_check`。
 *
 * 三层判据分开钉：
 * 1. 单值：整数 / 十六进制 / 小数 / 科学计数法 → `Number`；引号串 → `String`+`Bytes`。
 * 2. 不猜：`1.2.3`、`0x1.8p3`、裸标识符、多维嵌套数组一律 null——宁可 unknown 也不谎报。
 * 3. 数组：整数与十六进制元素 → `IntList`+`Bytes`；含小数时返回 null（词汇表没有 FloatList）。
 */
import { describe, expect, it } from 'vitest';
import { literalShapeType } from '@/services/ai-helper/literal-shape';

describe('literalShapeType：单值', () => {
  it('整数与十六进制 → Number', () => {
    for (const text of ['0', '42', '-7', '0xF12186F9', '0X1f']) {
      expect(literalShapeType(text), text).toEqual(['Number']);
    }
  });

  it('小数与科学计数法 → Number', () => {
    // Falcon Table 3.2 实际出现的两种形态。
    expect(literalShapeType('-91.90471153063714')).toEqual(['Number']);
    expect(literalShapeType('1.7037990414754918')).toEqual(['Number']);
    expect(literalShapeType('1.8205')).toEqual(['Number']);
    for (const text of ['1e-3', '-2.5E+10', '0.5', '5.', '.25']) {
      expect(literalShapeType(text), text).toEqual(['Number']);
    }
  });

  it('引号串 → String 与 Bytes（Bytes 在此是语义标签而非严格容器）', () => {
    expect(literalShapeType("'sample'")).toEqual(['String', 'Bytes']);
    expect(literalShapeType('"abc"')).toEqual(['String', 'Bytes']);
  });

  it('空串与纯空白不猜', () => {
    expect(literalShapeType('')).toBeNull();
    expect(literalShapeType('   ')).toBeNull();
  });
});

describe('literalShapeType：不猜的形态', () => {
  it('畸形数字一律 null，不按前缀硬认', () => {
    for (const text of ['1.2.3', '0x1.8p3', '1e', '--1', '1.2.3e4.5']) {
      expect(literalShapeType(text), text).toBeNull();
    }
  });

  it('裸标识符与表达式不猜', () => {
    for (const text of ['abc', 'x + 1', 'SIGMA']) {
      expect(literalShapeType(text), text).toBeNull();
    }
  });
});

describe('literalShapeType：数组', () => {
  it('整数与十六进制元素 → IntList 与 Bytes', () => {
    expect(literalShapeType('[1,0,0,0]')).toEqual(['IntList', 'Bytes']);
    expect(literalShapeType('[0x01,0x02]')).toEqual(['IntList', 'Bytes']);
  });

  it('空数组两者都成立', () => {
    expect(literalShapeType('[]')).toEqual(['IntList', 'Bytes']);
  });

  it('含小数或多维嵌套不猜', () => {
    // list[int] 装不下小数；当前词汇表没有 FloatList，谎报 Bytes 会让配对判成 ok。
    expect(literalShapeType('[1.5,2.5]')).toBeNull();
    expect(literalShapeType('[[1,2],[3,4]]')).toBeNull();
  });
});
