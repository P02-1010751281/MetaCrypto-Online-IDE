import { pythonGenerator, Order } from 'blockly/python';
import type { Block } from 'blockly/core';
import { TYPE_U64 } from '@cc/constants/block-types';
import { uint32Expression } from './uint32';

const U64_MASK = '0xFFFFFFFFFFFFFFFF';

/**
 * 生成期只能从子块输出标签判定这个槽位是不是 U64：连接检查已把范围限死在 Number/U64，
 * 因此 `getCheck()` 里有没有 U64 就是唯一判据（procedure 生成器读返回口类型同理）。
 */
function isU64Input(block: Block, input: string): boolean {
  const target = block.getInputTargetBlock(input);
  return target?.outputConnection?.getCheck()?.includes(TYPE_U64) ?? false;
}

pythonGenerator.forBlock['bit_expr_infix'] = function(block: Block): [string, number] {
  const value_a = pythonGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0';
  const value_b = pythonGenerator.valueToCode(block, 'B', Order.ATOMIC) || '0';
  const op = block.getFieldValue('OP');
  // 返回码里最外层算符不是「原子」，不能一律报 ATOMIC：父块拿它拼 `*` / `>>` 会改优先级。
  const orders: Record<string, number> = {
    XOR: Order.BITWISE_XOR,
    AND: Order.BITWISE_AND,
    OR: Order.BITWISE_OR,
    EQ: Order.RELATIONAL,
  };
  let code = '';
  if(op === 'XOR') {
    code = `${uint32Expression(value_a)} ^ ${uint32Expression(value_b)}`;
  } else if(op === 'AND') {
    code = `${uint32Expression(value_a)} & ${uint32Expression(value_b)}`;
  } else if(op === 'OR') {
    code = `${uint32Expression(value_a)} | ${uint32Expression(value_b)}`;
  } else if(op === 'EQ') {
    const aIsU64 = isU64Input(block, 'A');
    const bIsU64 = isU64Input(block, 'B');
    if(aIsU64 || bIsU64) {
      // U64 侧按原文精确取值后落回 64 位域，不经过 float（2^64−1 走 float 会变 2^64）；
      // Number 侧沿用 32 位无符号口径 `crypto_to_uint32` 再零扩展。
      const a = aIsU64 ? `(${value_a} & ${U64_MASK})` : uint32Expression(value_a);
      const b = bIsU64 ? `(${value_b} & ${U64_MASK})` : uint32Expression(value_b);
      code = `(${a} == ${b})`;
    } else {
      code = `(${value_a} == ${value_b})`;
    }
  }
  return [code, orders[op] ?? Order.ATOMIC];
};
