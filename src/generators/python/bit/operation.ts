import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';
import { uint32Expression } from './uint32';

/**
 * `op` → 返回码里**最外层算符**的优先级。
 *
 * 这里不能一律回 `Order.ATOMIC`：`a & b` / `a >> s` 都不是原子表达式，父块若是 `*` 或
 * `>>`，拿去拼字符串就会改优先级（实测 `(x >> 7) * 0x1b` 曾生成 `x >> (7 & 31) * 27`，
 * 在 Python 里等于 `x >> 189`）。请父块按真实优先级加括号。
 */
const RESULT_ORDER: Record<string, number> = {
  // LEFT_SHIFT 的代码是 `(a << s) & 0xFFFFFFFF`，最外层是位与。
  AND: Order.BITWISE_AND,
  OR: Order.BITWISE_OR,
  XOR: Order.BITWISE_XOR,
  LEFT_SHIFT: Order.BITWISE_AND,
  RIGHT_SHIFT: Order.BITWISE_SHIFT,
  LEFT_ROTATE: Order.BITWISE_AND,
  RIGHT_ROTATE: Order.BITWISE_AND,
};

pythonGenerator.forBlock['bit_operation'] = function(block: Block): [string, number] {
  const a = pythonGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0';
  const b = pythonGenerator.valueToCode(block, 'B', Order.ATOMIC) || '0';
  const op = block.getFieldValue('OP') || 'AND';
  const a32 = uint32Expression(a);
  const b32 = uint32Expression(b);
  const shift = `(${b32} & 31)`;

  const operations: Record<string, string> = {
    'AND':          `${a32} & ${b32}`,
    'OR':           `${a32} | ${b32}`,
    'XOR':          `${a32} ^ ${b32}`,
    'LEFT_SHIFT':   `(${a32} << ${shift}) & 0xFFFFFFFF`,
    'RIGHT_SHIFT':  `${a32} >> ${shift}`,
    'LEFT_ROTATE':  `((${a32} << ${shift}) | (${a32} >> (32 - ${shift}))) & 0xFFFFFFFF`,
    'RIGHT_ROTATE': `((${a32} >> ${shift}) | (${a32} << (32 - ${shift}))) & 0xFFFFFFFF`,
  };
  const code = operations[op] || '';
  return [code, RESULT_ORDER[op] ?? Order.ATOMIC];
};
