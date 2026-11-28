/**
 * Falcon ApproxExp / BerExp 生成器（Python）
 *
 * 与 JavaScript 生成器逐条对齐的实现约定（同一组输入必须给出同一个结果）：
 *   1. 系数表 13 项与 JavaScript 侧写成同一组十六进制字面量；
 *   2. `z = int(x * 2^63)`、`zc = int(ccs * 2^63)`：2^63 是 double 可精确表示的值，
 *      两语言的乘法与取整落在同一个整数上；Python 的 int 是任意精度，126 位乘积不溢出；
 *   3. ApproxExp 返回值按 64 位掩码 `& 0xFFFFFFFFFFFFFFFF` 归一（U64 输出），
 *      与 JavaScript 侧的 `BigInt.asUintN(64, …)` 对应；
 *   4. BerExp 的 `(2 · ApproxExp − 1) >> s` 保持原文写法；Python 对负数做算术右移，
 *      `−1 >> i` 取字节与 C 的 `uint64_t` 回绕一致（全 0xFF）；
 *   5. 随机字节按 z 的最高字节到最低字节逐个消费，相等才继续；流耗尽抛 ValueError，
 *      不复用、不补零。
 */
import type { Block } from 'blockly/core';
import { Order, pythonGenerator } from 'blockly/python';

function registerApproxExpCore(): string {
  return pythonGenerator.provideFunction_('falcon_approx_exp_core', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(x, ccs):',
    '    coef = [0x00000004741183A3, 0x00000036548CFC06, 0x0000024FDCBF140A,',
    '        0x0000171D939DE045, 0x0000D00CF58F6F84, 0x000680681CF796E3,',
    '        0x002D82D8305B0FEA, 0x011111110E066FD0, 0x0555555555070F00,',
    '        0x155555555581FF00, 0x400000000002B400, 0x7FFFFFFFFFFF4800,',
    '        0x8000000000000000]',
    '    y = coef[0]',
    '    z = int(x * 9223372036854775808)',
    '    for c in coef[1:]:',
    '        y = c - ((z * y) >> 63)',
    '    zc = int(ccs * 9223372036854775808)',
    '    return ((zc * y) >> 63) & 0xFFFFFFFFFFFFFFFF',
    '',
  ]);
}

function registerApproxExp(): string {
  const core = registerApproxExpCore();
  return pythonGenerator.provideFunction_('falcon_approx_exp', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(x, ccs):',
    '    LN2 = 0.6931471805599453',
    '    if isinstance(x, bool) or not isinstance(x, (int, float)):',
    '        raise TypeError("ApproxExp: x must be a number")',
    '    if x != x or x in (float("inf"), float("-inf")):',
    '        raise ValueError("ApproxExp: x must be a finite number")',
    '    if x < 0 or x > LN2:',
    '        raise ValueError("ApproxExp: x must lie in [0, ln2]")',
    '    if isinstance(ccs, bool) or not isinstance(ccs, (int, float)):',
    '        raise TypeError("ApproxExp: ccs must be a number")',
    '    if ccs != ccs or ccs in (float("inf"), float("-inf")):',
    '        raise ValueError("ApproxExp: ccs must be a finite number")',
    '    if ccs < 0 or ccs > 1:',
    '        raise ValueError("ApproxExp: ccs must lie in [0, 1]")',
    '    return ' + core + '(x, ccs)',
    '',
  ]);
}

function registerBerExp(): string {
  const core = registerApproxExpCore();
  return pythonGenerator.provideFunction_('falcon_ber_exp', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(x, ccs, rb):',
    '    LN2 = 0.6931471805599453',
    '    if isinstance(x, bool) or not isinstance(x, (int, float)):',
    '        raise TypeError("BerExp: x must be a number")',
    '    if x != x or x in (float("inf"), float("-inf")):',
    '        raise ValueError("BerExp: x must be a finite number")',
    '    if x < 0:',
    '        raise ValueError("BerExp: x must be non-negative")',
    '    if isinstance(ccs, bool) or not isinstance(ccs, (int, float)):',
    '        raise TypeError("BerExp: ccs must be a number")',
    '    if ccs != ccs or ccs in (float("inf"), float("-inf")):',
    '        raise ValueError("BerExp: ccs must be a finite number")',
    '    if ccs < 0 or ccs > 1:',
    '        raise ValueError("BerExp: ccs must lie in [0, 1]")',
    '    if isinstance(rb, (bytes, bytearray, memoryview)):',
    '        data = bytes(rb)',
    '    elif isinstance(rb, (list, tuple)):',
    '        for k, v in enumerate(rb):',
    '            if isinstance(v, bool) or not isinstance(v, int) or v < 0 or v > 255:',
    '                raise ValueError("BerExp: randombytes[%d] must be an integer in [0, 255]" % k)',
    '        data = bytes(rb)',
    '    else:',
    '        raise TypeError("BerExp: randombytes must be a byte sequence")',
    '    pos = 0',
    '',
    '    def nxt():',
    '        nonlocal pos',
    '        if pos >= len(data):',
    '            raise ValueError("BerExp: randombytes exhausted")',
    '        v = data[pos]',
    '        pos += 1',
    '        return v',
    '',
    '    s = int(x / LN2)',
    '    r = x - s * LN2',
    '    if r < 0:',
    '        r = 0.0',
    '    if s > 63:',
    '        s = 63',
    '    z = (2 * ' + core + '(r, ccs) - 1) >> s',
    '    for i in range(56, -8, -8):',
    '        w = nxt() - ((z >> i) & 0xFF)',
    '        if w != 0:',
    '            return 1 if w < 0 else 0',
    '    return 0',
    '',
  ]);
}

pythonGenerator.forBlock['falcon_approx_exp'] = function (
  block: Block,
): [string, number] {
  const x = pythonGenerator.valueToCode(block, 'X', Order.ATOMIC) || '0';
  const ccs = pythonGenerator.valueToCode(block, 'CCS', Order.ATOMIC) || '1';
  const fn = registerApproxExp();
  return [fn + '(' + x + ', ' + ccs + ')', Order.ATOMIC];
};

pythonGenerator.forBlock['falcon_ber_exp'] = function (
  block: Block,
): [string, number] {
  const x = pythonGenerator.valueToCode(block, 'X', Order.ATOMIC) || '0';
  const ccs = pythonGenerator.valueToCode(block, 'CCS', Order.ATOMIC) || '1';
  const rb =
    pythonGenerator.valueToCode(block, 'RANDOMBYTES', Order.ATOMIC) || 'bytes()';
  const fn = registerBerExp();
  return [fn + '(' + x + ', ' + ccs + ', ' + rb + ')', Order.ATOMIC];
};
