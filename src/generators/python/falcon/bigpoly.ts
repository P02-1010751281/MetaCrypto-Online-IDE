/**
 * Falcon BigPoly 载体积木块生成器（Python）
 *
 * 与 `src/generators/javascript/falcon/bigpoly.ts` 逐条对应：
 *
 *   - `falcon_bigpoly_from_intlist`：`IntList → BigPoly`，唯一显式提升入口；
 *   - `falcon_bigpoly_to_intlist`：`BigPoly → IntList`，越界抛 `OverflowError`。
 *
 * Python 侧 `BigPoly` 就是 `list[int]`（Python 整数本身任意精度）。降回块
 * 仍逐个检查 ±(2^53−1)，因为它的存在意义是让结果可被既有 IntList 块消费，
 * 而不是「Python 装得下就放行」——放行会让同一工作区在两个目标语言里
 * 得到不同语义（JavaScript 侧会抛错）。
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';

/** 校验 BigPoly 输入并返回浅拷贝：元素必须是 Python 整数（bool 不算）。 */
export function registerFalconBigPolyBigIntArray(): string {
  return pythonGenerator.provideFunction_('falcon_bigpoly_bigint_array', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values, name):',
    '    if isinstance(values, (bytes, bytearray, str)) or not isinstance(values, (list, tuple)):',
    '        raise TypeError(name + ": expected a BigPoly coefficient list")',
    '    out = []',
    '    for index, value in enumerate(values):',
    '        if isinstance(value, bool) or not isinstance(value, int):',
    '            raise TypeError(name + ": coefficient %d is not an int" % index)',
    '        out.append(value)',
    '    return out',
    '',
  ]);
}

/** IntList → BigPoly：逐项要求 ±(2^53−1) 内的整数，否则抛错。 */
export function registerFalconBigPolyFromIntList(): string {
  return pythonGenerator.provideFunction_('falcon_bigpoly_from_intlist', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values):',
    '    limit = 9007199254740991',
    '    if isinstance(values, (bytes, bytearray, str)) or not isinstance(values, (list, tuple)):',
    '        raise TypeError("falcon_bigpoly_from_intlist: expected a safe-integer list")',
    '    out = []',
    '    for index, value in enumerate(values):',
    '        if isinstance(value, bool) or not isinstance(value, (int, float)):',
    '            raise TypeError("falcon_bigpoly_from_intlist: coefficient %d is not a number" % index)',
    '        if isinstance(value, float):',
    '            if not value.is_integer():',
    '                raise OverflowError("falcon_bigpoly_from_intlist: coefficient %d is not a safe integer" % index)',
    '            value = int(value)',
    '        if value > limit or value < -limit:',
    '            raise OverflowError("falcon_bigpoly_from_intlist: coefficient %d is outside +/-(2^53-1)" % index)',
    '        out.append(int(value))',
    '    return out',
    '',
  ]);
}

/** BigPoly → IntList：任一系数越界抛 `OverflowError`，不截断、不取模。 */
export function registerFalconBigPolyToIntList(): string {
  const bigArray = registerFalconBigPolyBigIntArray();
  return pythonGenerator.provideFunction_('falcon_bigpoly_to_intlist', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values):',
    '    poly = ' + bigArray + '(values, "falcon_bigpoly_to_intlist")',
    '    limit = 9007199254740991',
    '    out = []',
    '    for index, value in enumerate(poly):',
    '        if value > limit or value < -limit:',
    '            raise OverflowError("falcon_bigpoly_to_intlist: coefficient %d is outside +/-(2^53-1)"',
    '                                % index)',
    '        out.append(int(value))',
    '    return out',
    '',
  ]);
}

pythonGenerator.forBlock['falcon_bigpoly_from_intlist'] = function (
  block: Block,
): [string, Order] {
  const value = pythonGenerator.valueToCode(block, 'VALUES', Order.ATOMIC) || '[]';
  const fn = registerFalconBigPolyFromIntList();
  return [`${fn}(${value})`, Order.FUNCTION_CALL];
};

pythonGenerator.forBlock['falcon_bigpoly_to_intlist'] = function (
  block: Block,
): [string, Order] {
  const value = pythonGenerator.valueToCode(block, 'POLY', Order.ATOMIC) || '[]';
  const fn = registerFalconBigPolyToIntList();
  return [`${fn}(${value})`, Order.FUNCTION_CALL];
};