/**
 * Falcon ApproxExp / BerExp 生成器（JavaScript）
 *
 * 依据 Falcon Specification v1.2 §3.9.3 实现 Algorithm 13 与 Algorithm 14，
 * 与 `falcon_samplerz` 闭包内的同名子过程语义一致（该闭包用原文 Table 3.2 的 16 组 KAT 校验）。
 *
 * 实现约定：
 *   1. 63 位定点乘加全程用 BigInt：`z · y` 宽达 126 位，double 会在低位丢精度，
 *      `BigInt(Math.floor(x * 2^63))` 只把输入 x 的 double 值搬进整数域；
 *   2. 系数表 13 项按原文顺序写死，最后一项 `0x8000000000000000` 让 x = 0 时 y 恰好等于 2^63；
 *   3. ApproxExp 的返回值按 `uint64_t` 语义用 `BigInt.asUintN(64, …)` 归一，输出类型是 U64；
 *   4. BerExp 的 `(2 · ApproxExp − 1) >> s` 保持原文写法；`2·0 − 1 = −1` 时 BigInt 的算术右移
 *      与 C 的 `uint64_t` 回绕在「逐字节取 (z >> i) & 0xFF」上给出同一串字节（全 0xFF）；
 *   5. 随机字节按 z 的最高字节到最低字节逐个消费，相等才继续；流耗尽抛 RangeError，
 *      不复用、不补零——否则 BerExp 的接受概率会被静默改写。
 *
 * 与 `falcon_samplerz` 的差异：那里的内部 helper 把 BerExp 需要的 × 2 折叠进 ccs 那一步
 * （返回 2^64 尺度的值，BerExp 里写 `(expm − 1) >> s`）。本块按原文把 × 2 留在 BerExp 的
 * `(2 · ApproxExp − 1)` 里，ApproxExp 自身输出 2^63 尺度，因此可以独立成块并被单独比对。
 */
import type { Block } from 'blockly/core';
import { Order, javascriptGenerator } from 'blockly/javascript';

function registerApproxExpCore(): string {
  return javascriptGenerator.provideFunction_('falconApproxExpCore', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(x, ccs) {',
    '  var COEF = [0x00000004741183A3n, 0x00000036548CFC06n, 0x0000024FDCBF140An,',
    '    0x0000171D939DE045n, 0x0000D00CF58F6F84n, 0x000680681CF796E3n,',
    '    0x002D82D8305B0FEAn, 0x011111110E066FD0n, 0x0555555555070F00n,',
    '    0x155555555581FF00n, 0x400000000002B400n, 0x7FFFFFFFFFFF4800n,',
    '    0x8000000000000000n];',
    '  var y = COEF[0];',
    '  var z = BigInt(Math.floor(x * 9223372036854775808));',
    '  for (var u = 1; u < COEF.length; u += 1) {',
    '    y = COEF[u] - ((z * y) >> 63n);',
    '  }',
    '  var zc = BigInt(Math.floor(ccs * 9223372036854775808));',
    '  return BigInt.asUintN(64, (zc * y) >> 63n);',
    '}',
    '',
  ]);
}

function registerApproxExp(): string {
  const core = registerApproxExpCore();
  return javascriptGenerator.provideFunction_('falconApproxExp', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(x, ccs) {',
    '  var LN2 = 0.6931471805599453;',
    '  if (typeof x !== "number" || !isFinite(x)) {',
    '    throw new RangeError("ApproxExp: x must be a finite number");',
    '  }',
    '  if (!(x >= 0 && x <= LN2)) {',
    '    throw new RangeError("ApproxExp: x must lie in [0, ln2]");',
    '  }',
    '  if (typeof ccs !== "number" || !isFinite(ccs)) {',
    '    throw new RangeError("ApproxExp: ccs must be a finite number");',
    '  }',
    '  if (!(ccs >= 0 && ccs <= 1)) {',
    '    throw new RangeError("ApproxExp: ccs must lie in [0, 1]");',
    '  }',
    '  return ' + core + '(x, ccs);',
    '}',
    '',
  ]);
}

function registerBerExp(): string {
  const core = registerApproxExpCore();
  return javascriptGenerator.provideFunction_('falconBerExp', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(x, ccs, rb) {',
    '  var LN2 = 0.6931471805599453;',
    '  if (typeof x !== "number" || !isFinite(x)) {',
    '    throw new RangeError("BerExp: x must be a finite number");',
    '  }',
    '  if (x < 0) throw new RangeError("BerExp: x must be non-negative");',
    '  if (typeof ccs !== "number" || !isFinite(ccs)) {',
    '    throw new RangeError("BerExp: ccs must be a finite number");',
    '  }',
    '  if (!(ccs >= 0 && ccs <= 1)) {',
    '    throw new RangeError("BerExp: ccs must lie in [0, 1]");',
    '  }',
    '  var bytes = rb instanceof Uint8Array ? rb : null;',
    '  if (bytes === null && rb instanceof ArrayBuffer) bytes = new Uint8Array(rb);',
    '  if (bytes === null) {',
    '    if (!rb || typeof rb.length !== "number") {',
    '      throw new TypeError("BerExp: randombytes must be a byte sequence");',
    '    }',
    '    bytes = new Uint8Array(rb.length);',
    '    for (var k = 0; k < rb.length; k += 1) {',
    '      var b = rb[k];',
    '      if (typeof b !== "number" || !Number.isInteger(b) || b < 0 || b > 255) {',
    '        throw new RangeError("BerExp: randombytes[" + k + "] must be an integer in [0, 255]");',
    '      }',
    '      bytes[k] = b;',
    '    }',
    '  }',
    '  var pos = 0;',
    '  function next() {',
    '    if (pos >= bytes.length) {',
    '      throw new RangeError("BerExp: randombytes exhausted");',
    '    }',
    '    var v = bytes[pos];',
    '    pos += 1;',
    '    return v;',
    '  }',
    '  var s = Math.floor(x / LN2);',
    '  var r = x - s * LN2;',
    '  if (r < 0) r = 0;',
    '  if (s > 63) s = 63;',
    '  var z = (2n * ' + core + '(r, ccs) - 1n) >> BigInt(s);',
    '  for (var i = 56; i >= 0; i -= 8) {',
    '    var w = next() - Number((z >> BigInt(i)) & 255n);',
    '    if (w !== 0) return w < 0 ? 1 : 0;',
    '  }',
    '  return 0;',
    '}',
    '',
  ]);
}

javascriptGenerator.forBlock['falcon_approx_exp'] = function (
  block: Block,
): [string, number] {
  const x = javascriptGenerator.valueToCode(block, 'X', Order.ATOMIC) || '0';
  const ccs = javascriptGenerator.valueToCode(block, 'CCS', Order.ATOMIC) || '1';
  const fn = registerApproxExp();
  return [fn + '(' + x + ', ' + ccs + ')', Order.ATOMIC];
};

javascriptGenerator.forBlock['falcon_ber_exp'] = function (
  block: Block,
): [string, number] {
  const x = javascriptGenerator.valueToCode(block, 'X', Order.ATOMIC) || '0';
  const ccs = javascriptGenerator.valueToCode(block, 'CCS', Order.ATOMIC) || '1';
  const rb =
    javascriptGenerator.valueToCode(block, 'RANDOMBYTES', Order.ATOMIC) ||
    'new Uint8Array(0)';
  const fn = registerBerExp();
  return [fn + '(' + x + ', ' + ccs + ', ' + rb + ')', Order.ATOMIC];
};
