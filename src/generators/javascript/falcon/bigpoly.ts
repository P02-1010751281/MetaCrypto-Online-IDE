/**
 * Falcon BigPoly 载体积木块生成器（JavaScript）
 *
 * 对应块定义 `src/blocks/falcon/bigpoly.ts`：
 *
 *   - `falcon_bigpoly_from_intlist`：`IntList → BigPoly`，唯一显式提升入口；
 *   - `falcon_bigpoly_to_intlist`：`BigPoly → IntList`，越界抛 `RangeError`。
 *
 * JavaScript 侧 `BigPoly` 是 `bigint[]`。两块都**不给任何隐式转换兜底**：
 * 输入不是预期容器、元素类型不对、元素越界都直接抛错。降回块的契约是
 * 「宁可报错也不截断」，因为静默丢精度比抛错更难发现。
 *
 * `falconBigPolyBigIntArray` 单独导出，供 `reduce.ts` 复用同一套入参校验，
 * 避免「转换块接受的东西 reduce 块不接受」这类分叉。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

/** 校验 BigPoly 输入并向调用方返回一份浅拷贝：元素必须是 BigInt。 */
export function registerFalconBigPolyBigIntArray(): string {
  return javascriptGenerator.provideFunction_('falconBigPolyBigIntArray', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values, name) {',
    '  if (!Array.isArray(values) && !(ArrayBuffer.isView(values) && typeof values.length === "number")) {',
    '    throw new TypeError(name + ": expected a BigPoly coefficient array");',
    '  }',
    '  var out = new Array(values.length);',
    '  for (var i = 0; i < values.length; i += 1) {',
    '    if (typeof values[i] !== "bigint") {',
    '      throw new TypeError(name + ": coefficient " + i + " is not a BigInt");',
    '    }',
    '    out[i] = values[i];',
    '  }',
    '  return out;',
    '}',
  ]);
}

/** IntList → BigPoly：逐项要求 ±(2^53−1) 内的整数，否则抛错。 */
export function registerFalconBigPolyFromIntList(): string {
  return javascriptGenerator.provideFunction_('falconBigPolyFromIntList', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values) {',
    '  if (!Array.isArray(values) && !(ArrayBuffer.isView(values) && typeof values.length === "number")) {',
    '    throw new TypeError("falcon_bigpoly_from_intlist: expected a safe-integer array");',
    '  }',
    '  var limit = 9007199254740991n;',
    '  var out = new Array(values.length);',
    '  for (var i = 0; i < values.length; i += 1) {',
    '    var value = values[i];',
    '    var big;',
    '    if (typeof value === "bigint") {',
    '      big = value;',
    '    } else if (typeof value === "number") {',
    '      if (!Number.isSafeInteger(value)) {',
    '        throw new RangeError("falcon_bigpoly_from_intlist: coefficient " + i + " is not a safe integer");',
    '      }',
    '      big = BigInt(value);',
    '    } else {',
    '      throw new TypeError("falcon_bigpoly_from_intlist: coefficient " + i + " is not a number");',
    '    }',
    '    if (big > limit || big < -limit) {',
    '      throw new RangeError("falcon_bigpoly_from_intlist: coefficient " + i + " is outside +/-(2^53-1)");',
    '    }',
    '    out[i] = big;',
    '  }',
    '  return out;',
    '}',
  ]);
}

/** BigPoly → IntList：任一系数越界抛 `RangeError`，不截断、不取模。 */
export function registerFalconBigPolyToIntList(): string {
  const bigArray = registerFalconBigPolyBigIntArray();
  return javascriptGenerator.provideFunction_('falconBigPolyToIntList', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(values) {',
    '  var poly = ' + bigArray + '(values, "falcon_bigpoly_to_intlist");',
    '  var limit = 9007199254740991n;',
    '  var out = new Array(poly.length);',
    '  for (var i = 0; i < poly.length; i += 1) {',
    '    var value = poly[i];',
    '    if (value > limit || value < -limit) {',
    '      throw new RangeError("falcon_bigpoly_to_intlist: coefficient " + i',
    '        + " is outside +/-(2^53-1) and cannot be represented as a safe integer");',
    '    }',
    '    out[i] = Number(value);',
    '  }',
    '  return out;',
    '}',
  ]);
}

javascriptGenerator.forBlock['falcon_bigpoly_from_intlist'] = function (
  block: Block,
): [string, Order] {
  const value =
    javascriptGenerator.valueToCode(block, 'VALUES', Order.ATOMIC) || '[]';
  const fn = registerFalconBigPolyFromIntList();
  return [fn + '(' + value + ')', Order.FUNCTION_CALL];
};

javascriptGenerator.forBlock['falcon_bigpoly_to_intlist'] = function (
  block: Block,
): [string, Order] {
  const value =
    javascriptGenerator.valueToCode(block, 'POLY', Order.ATOMIC) || '[]';
  const fn = registerFalconBigPolyToIntList();
  return [fn + '(' + value + ')', Order.FUNCTION_CALL];
};