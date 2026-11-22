import { javascriptGenerator, Order } from 'blockly/javascript';
import type { Block } from 'blockly/core';
import { TYPE_U64 } from '@cc/constants/block-types';

/**
 * 生成期只能从子块输出标签判定这个槽位是不是 U64：连接检查已把范围限死在 Number/U64，
 * 因此 `getCheck()` 里有没有 U64 就是唯一判据（procedure 生成器读返回口类型同理）。
 */
function isU64Input(block: Block, input: string): boolean {
  const target = block.getInputTargetBlock(input);
  return target?.outputConnection?.getCheck()?.includes(TYPE_U64) ?? false;
}

javascriptGenerator.forBlock['bit_expr_infix'] = function(block: Block): [string, number] {
  const a = javascriptGenerator.valueToCode(block, 'A', Order.ATOMIC) || '0';
  const b = javascriptGenerator.valueToCode(block, 'B', Order.ATOMIC) || '0';
  const op = block.getFieldValue('OP') || 'XOR';

  const operations: Record<string, string> = { 'XOR': '^', 'AND': '&', 'OR': '|', 'EQ': '===' };
  const operation = operations[op] || '^';

  if (op === 'EQ') {
    const aIsU64 = isU64Input(block, 'A');
    const bIsU64 = isU64Input(block, 'B');
    if (aIsU64 || bIsU64) {
      // U64 侧用 BigInt 归一（不经过 Number，2^64−1 不会丢位）；Number 侧先按 32 位无符号
      // 口径 `>>> 0` 零扩展，再转 BigInt。`Number(...)` 让经无类型变量槽混进来的 BigInt
      // 走同一条 32 位路径（与 Python 的 crypto_to_uint32 一致），不会抛 BigInt/Number 混算。
      const left = aIsU64 ? `BigInt.asUintN(64, (${a}))` : `BigInt(Number(${a}) >>> 0)`;
      const right = bIsU64 ? `BigInt.asUintN(64, (${b}))` : `BigInt(Number(${b}) >>> 0)`;
      return [`(${left} === ${right})`, Order.ATOMIC];
    }
    return [`(${a} ${operation} ${b})`, Order.ATOMIC];
  }
  return [`((${a} ${operation} ${b}) >>> 0)`, Order.ATOMIC];
};
