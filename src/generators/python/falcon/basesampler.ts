/**
 * Falcon BaseSampler 生成器（Python）— Falcon Specification v1.2 §3.9.3，
 * Algorithm 12。
 *
 * 与 JavaScript 生成器逐条对齐的实现约定（同一组 9 字节输入必须给出同一个整数）：
 *   1. `UniformBits(72)` 把 9 个随机字节按大端装配成 72 位无符号整数 `u`（原生 int，无位宽损失）；
 *   2. `z0 = #{i ∈ [0, 18) : u < RCDT[i]}`，比较是**严格小于**：`u = RCDT[i]` 时第 i 项不计数；
 *   3. RCDT 取原文 Table 3.1 第 5 列，与 `falcon_samplerz` 闭包内那张表逐项相同；
 *   4. 字节长度不是 9 时抛 `ValueError`，不静默截断或补零。
 */
import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';

function registerFalconBaseSampler(): string {
  return pythonGenerator.provideFunction_('falcon_base_sampler', [
    'def ' + pythonGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(randombytes):',
    '    RCDT = [3024686241123004913666, 1564742784480091954050,',
    '        636254429462080897535, 199560484645026482916, 47667343854657281903,',
    '        8595902006365044063, 1163297957344668388, 117656387352093658,',
    '        8867391802663976, 496969357462633, 20680885154299, 638331848991,',
    '        14602316184, 247426747, 3104126, 28824, 198, 1]',
    '    if not isinstance(randombytes, (bytes, bytearray, list, tuple)):',
    '        raise TypeError("BaseSampler: randombytes must be bytes or a list of bytes")',
    '    data = bytes(randombytes)',
    '    if len(data) != 9:',
    '        raise ValueError("BaseSampler: randombytes must be exactly 9 bytes (72 bits), got %d" % len(data))',
    '    u = 0',
    '    for b in data:',
    '        u = (u << 8) | b',
    '    z0 = 0',
    '    for e in RCDT:',
    '        if u < e:',
    '            z0 += 1',
    '    return z0',
    '',
  ]);
}

pythonGenerator.forBlock['falcon_base_sampler'] = function (
  block: Block,
): [string, Order] {
  const rb =
    pythonGenerator.valueToCode(block, 'RANDOMBYTES', Order.ATOMIC) || 'bytes()';
  const fn = registerFalconBaseSampler();
  return [`${fn}(${rb})`, Order.FUNCTION_CALL];
};
