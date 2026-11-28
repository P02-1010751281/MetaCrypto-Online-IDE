/**
 * Falcon BaseSampler 生成器（JavaScript）— Falcon Specification v1.2 §3.9.3，
 * Algorithm 12。
 *
 * 与 Python 生成器逐条对齐的实现约定（同一组 9 字节输入必须给出同一个整数）：
 *   1. `UniformBits(72)` 把 9 个随机字节按大端装配成 72 位无符号整数 `u`；
 *   2. `z0 = #{i ∈ [0, 18) : u < RCDT[i]}`，比较是**严格小于**：`u = RCDT[i]` 时第 i 项不计数；
 *   3. 比较必须用 `BigInt`：`u` 可达 2^72 − 1，超出 double 的 53 位整数精度；
 *   4. RCDT 取原文 Table 3.1 第 5 列，与 `falcon_samplerz` 闭包内那张表逐项相同；
 *   5. 字节长度不是 9 时抛 `RangeError`，不静默截断或补零。
 */
import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';

function registerFalconBaseSampler(): string {
  return javascriptGenerator.provideFunction_('falconBaseSampler', [
    'function ' + javascriptGenerator.FUNCTION_NAME_PLACEHOLDER_ + '(randombytes) {',
    '  var RCDT = [3024686241123004913666n, 1564742784480091954050n,',
    '    636254429462080897535n, 199560484645026482916n, 47667343854657281903n,',
    '    8595902006365044063n, 1163297957344668388n, 117656387352093658n,',
    '    8867391802663976n, 496969357462633n, 20680885154299n, 638331848991n,',
    '    14602316184n, 247426747n, 3104126n, 28824n, 198n, 1n];',
    '  var bytes;',
    '  if (randombytes instanceof Uint8Array) {',
    '    bytes = randombytes;',
    '  } else if (randombytes && typeof randombytes.length === "number") {',
    '    bytes = new Uint8Array(randombytes.length);',
    '    for (var i = 0; i < randombytes.length; i += 1) {',
    '      var b = randombytes[i];',
    '      if (typeof b !== "number" || !Number.isInteger(b) || b < 0 || b > 255) {',
    '        throw new RangeError("BaseSampler: byte " + i + " is not an integer in [0, 255]");',
    '      }',
    '      bytes[i] = b;',
    '    }',
    '  } else {',
    '    throw new TypeError("BaseSampler: randombytes must be a Uint8Array or an array of bytes");',
    '  }',
    '  if (bytes.length !== 9) {',
    '    throw new RangeError("BaseSampler: randombytes must be exactly 9 bytes (72 bits), got " + bytes.length);',
    '  }',
    '  var u = 0n;',
    '  for (var k = 0; k < 9; k += 1) {',
    '    u = (u << 8n) | BigInt(bytes[k]);',
    '  }',
    '  var z0 = 0;',
    '  for (var j = 0; j < RCDT.length; j += 1) {',
    '    if (u < RCDT[j]) {',
    '      z0 += 1;',
    '    }',
    '  }',
    '  return z0;',
    '}',
  ]);
}

javascriptGenerator.forBlock['falcon_base_sampler'] = function (
  block: Block,
): [string, number] {
  const rb =
    javascriptGenerator.valueToCode(block, 'RANDOMBYTES', Order.ATOMIC) ||
    'new Uint8Array(0)';
  const fn = registerFalconBaseSampler();
  return [fn + '(' + rb + ')', Order.FUNCTION_CALL];
};
