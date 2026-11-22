/**
 * `workspace.replace` 的整份状态校验。
 *
 * 规则与 `scripts/check-block-contract.mjs` 同源：输入名必须在契约里、子块输出与父块 `check`
 * 不能可证不符、嵌套不超过 256 层。那份脚本是 demo 工作区的权威门禁，这里是它在提案落地前的
 * 同款预检——**两处必须同步改**，否则会出现「提案过、门禁不过」或相反。
 *
 * 三值口径照旧：`compatibility` 只有 `mismatch` 算错；任一侧没声明类型就是 unknown，放行。
 * 原生块（变量 / 过程 / 数字字面量）在契约里没有条目，端口不可证，只走结构检查。
 */

import { compatibility } from '../contract';
import {
  INPUT_TYPE_VALUE,
  MAX_STATE_BLOCKS,
  MAX_STATE_BYTES,
  MAX_STATE_NESTING,
  type BlockCatalog,
} from './schema';
import { isPlainObject, utf8Length } from './guards';
import { problem, type ProposalProblem } from './problems';

/** 校验整份序列化状态；返回问题清单（空数组表示通过）。 */
export function validateState(raw: unknown, index: number, catalog: BlockCatalog): ProposalProblem[] {
  const problems: ProposalProblem[] = [];
  if (!isPlainObject(raw) || !isPlainObject(raw.blocks) || !Array.isArray(raw.blocks.blocks)) {
    problems.push(problem('state-invalid', 'state', '整份状态必须是 { blocks: { blocks: [...] } }', index));
    return problems;
  }
  if (utf8Length(JSON.stringify(raw)) > MAX_STATE_BYTES) {
    problems.push(problem('state-too-large', 'state', `整份状态超过 ${MAX_STATE_BYTES} 字节`, index));
    return problems;
  }

  let count = 0;

  const walk = (node: unknown, depth: number, path: string): void => {
    if (!isPlainObject(node)) {
      problems.push(problem('state-node-invalid', path, '工作区节点必须是对象', index));
      return;
    }
    count += 1;
    if (count > MAX_STATE_BLOCKS) {
      problems.push(problem('state-too-large', 'state', `块数超过上限 ${MAX_STATE_BLOCKS}`, index));
      return;
    }
    if (depth > MAX_STATE_NESTING) {
      problems.push(problem('state-too-deep', 'state', `嵌套深度超过 ${MAX_STATE_NESTING}`, index));
      return;
    }
    const type = node.type;
    if (typeof type !== 'string' || !catalog.has(type)) {
      problems.push(problem('block-type-unknown', `${path}.type`, `未知块类型 ${String(type)}`, index));
      return;
    }
    const entry = catalog.entry(type);
    const inputs = node.inputs;
    if (inputs !== undefined) {
      if (!isPlainObject(inputs)) {
        problems.push(problem('state-inputs-invalid', `${path}.inputs`, 'inputs 必须是对象', index));
      } else {
        for (const [port, slot] of Object.entries(inputs)) {
          walkSlot(slot, port, String(type), entry, depth, path);
        }
      }
    }
    const next = node.next;
    if (next !== undefined) {
      if (!isPlainObject(next) || !isPlainObject(next.block)) {
        problems.push(problem('state-slot-invalid', `${path}.next`, 'next 必须是 { block: {...} }', index));
      } else {
        walk(next.block, depth + 1, `${path}.next`);
      }
    }
  };

  const walkSlot = (
    slot: unknown,
    port: string,
    parentType: string,
    entry: ReturnType<BlockCatalog['entry']>,
    depth: number,
    path: string,
  ): void => {
    const slotPath = `${path}.inputs.${port}`;
    if (!isPlainObject(slot)) {
      problems.push(problem('state-slot-invalid', slotPath, '输入槽必须是对象', index));
      return;
    }
    const child = slot.block ?? slot.shadow;
    if (child === undefined) {
      problems.push(problem('state-slot-invalid', slotPath, '输入槽必须有 block 或 shadow', index));
      return;
    }
    const input = entry && !entry.native
      ? entry.inputs.find((item) => item.name === port && item.type === INPUT_TYPE_VALUE)
      : undefined;
    if (entry && !entry.native && !input) {
      problems.push(problem('state-input-unknown', slotPath, `${parentType} 没有名为 ${port} 的值输入`, index));
      return;
    }
    if (input) {
      const childType = isPlainObject(child) ? child.type : undefined;
      const childEntry = typeof childType === 'string' ? catalog.entry(childType) : null;
      if (childEntry && !childEntry.native && compatibility(input.check, childEntry.outputCheck) === 'mismatch') {
        problems.push(
          problem('state-type-mismatch', slotPath, `${String(childType)} 输出接不进 ${parentType}.${port}`, index),
        );
        return;
      }
    }
    walk(child, depth + 1, slotPath);
  };

  raw.blocks.blocks.forEach((block, position) => walk(block, 0, `blocks[${position}]`));
  return problems;
}
