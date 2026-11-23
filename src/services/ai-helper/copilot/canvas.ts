/**
 * 提案落地层的**真实画布**：Blockly 工作区 → `CanvasPort`。
 *
 * `action/` 只认端口，不 import Blockly；这里反过来，是唯一知道 Blockly 存在的一层。
 * 分开的理由是可测性：落地语义（拒绝不留痕、失败整体回滚）在没有浏览器时已被单测钉住，
 * 这个文件只回答「Blockly 的哪几个 API 恰好等于端口说的那五件事」。
 *
 * ## 三个容易做错的地方
 *
 * 1. **导出失败不能返回空串**。项目自己的 `exportJson` 在工作区不可用或嵌套越限时返回 `''`，
 *    那是保存时的信号。快照若采信空串，`applied` 会给出一个撤销必然失败的句柄；抛出去，
 *    落地层就按「没有回落基线」处理（aborted，画布零动作），这正是 fail-closed 的方向。
 * 2. **连线端点已被真实块占用就拒绝**。端口没有「顶掉原连线」的语义，静默替换会删掉用户
 *    自己接的一块，而提案里并没有这条删除；值输入与语句链（next → previous）都是这条规则。
 * 3. **未注册的块类型返回 null 而不是抛**。契约目录与运行期注册表可能不同步（构建裁剪、
 *    动态 toolbox），这类不一致该表现为一条失败的动作，不该让整个应用层崩掉。
 */

import * as Blockly from 'blockly/core';

import { exportJson, loadJson } from '@/utils/workspace/serialization';
import type { CanvasPort } from '../action/ports';
import type { ExistingBlock } from '../action/validate';
import type { CanvasBlockSummary, ProposalCanvasDigest } from './generate';

/** 无坐标提案的落点：与块搜索、模板面板同一个 40px 起点，连插不会叠在原点。 */
const INSERT_OFFSET = 40;

/**
 * 把当前工作区包成画布端口。
 *
 * 传进来的是编辑器此刻真实的那个工作区（渲染的 `WorkspaceSvg`）；单测传无头
 * `Blockly.Workspace` 也能跑，只有 `initSvg` / `render` / 落点这几处按 `rendered` 分支。
 */
export function createBlocklyCanvas(workspace: Blockly.Workspace): CanvasPort {
  // 序列化助手的历史签名是 WorkspaceSvg；它内部只走 `Blockly.serialization` 与块遍历，
  // 无头工作区上是同一套行为，所以这里按同一对象转一次类型，而不是另写一份导出逻辑
  // （两份导出器迟早会在字节层面分叉，撤销的判据就是逐字节相等）。
  const rendered = (): Blockly.WorkspaceSvg => workspace as Blockly.WorkspaceSvg;

  return {
    exportJson(): string {
      const json = exportJson(rendered());
      if (!json) {
        throw new Error('工作区无法导出 JSON：没有可撤销的基线');
      }
      return json;
    },

    loadJson(state: unknown): boolean {
      // 端口收的是**已解析**的值（`snapshot.restore` 负责 `JSON.parse`，失败它先报），
      // 而编辑器的载入助手按文本工作（迁移、嵌套上限都在那一段里）。这里只做一次
      // 回序列化，让两边各自保留原语义，而不是在这里重写一份迁移逻辑。
      let text: string | undefined;
      try {
        text = JSON.stringify(state);
      } catch {
        return false;
      }
      if (!text) return false;
      return loadJson(rendered(), text);
    },

    insertBlock(blockType: string, position?: { x: number; y: number }): string | null {
      let block: Blockly.BlockSvg;
      try {
        block = workspace.newBlock(blockType) as Blockly.BlockSvg;
      } catch {
        return null;
      }
      if (workspace.rendered) {
        block.initSvg();
        block.render();
      }
      const spot = position ?? defaultSpot();
      if (spot) block.moveBy(spot.x, spot.y);
      return block.id;
    },

    connect(fromBlockId: string, toBlockId: string, port: string): boolean {
      const from = workspace.getBlockById(fromBlockId);
      const to = workspace.getBlockById(toBlockId);
      if (!from || !to) return false;
      const output = from.outputConnection;
      const input = to.getInput(port);
      if (!output || !input || !input.connection) return false;
      const occupied = input.connection.targetBlock();
      if (occupied && !occupied.isShadow()) return false;
      try {
        output.connect(input.connection);
      } catch {
        // 运行期 `setCheck` 可能比契约更严（实例上改过 check），此时 Blockly 会抛。
        // 端口只负责「连上没有」，不把异常带进落地层。
        return false;
      }
      return input.connection.targetBlock() === from;
    },

    connectStatement(fromBlockId: string, toBlockId: string): boolean {
      const from = workspace.getBlockById(fromBlockId);
      const to = workspace.getBlockById(toBlockId);
      if (!from || !to) return false;
      const next = from.nextConnection;
      const previous = to.previousConnection;
      if (!next || !previous) return false;
      // 两端任一被真实块占用就拒绝：Blockly 的 connect 会先把对方断开，那等于替这份提案
      // 做了一次它没写的删除。影子块是端口的默认占位，顶掉它不算删除用户内容。
      const tail = next.targetBlock();
      if (tail && !tail.isShadow()) return false;
      const head = previous.targetBlock();
      if (head && !head.isShadow()) return false;
      try {
        next.connect(previous);
      } catch {
        return false;
      }
      // 回读而不是相信返回值：连接成功与否由工作区状态判定。
      return from.getNextBlock() === to && to.getPreviousBlock() === from;
    },

    setField(blockId: string, field: string, value: string): boolean {
      const block = workspace.getBlockById(blockId);
      if (!block) return false;
      const target = block.getField(field);
      if (!target) return false;
      try {
        target.setValue(value);
      } catch {
        return false;
      }
      // 下拉字段收到不在选项里的值时 Blockly 会保留旧值且不报错；回读一次才能把
      // 「看起来设了」与「真的变了」区分开。
      return String(target.getValue()) === value;
    },

    deleteBlock(blockId: string): boolean {
      const block = workspace.getBlockById(blockId);
      if (!block) return false;
      // healStack：删掉链中间一块时把后一段接回前一段，不让剩下的语句悬空。
      block.dispose(true);
      return workspace.getBlockById(blockId) === null;
    },
  };

  /** 无坐标时的落点：渲染工作区取视口左上角内侧，无头工作区就留在原点。 */
  function defaultSpot(): { x: number; y: number } | null {
    if (!workspace.rendered) return null;
    const metrics = rendered().getMetrics();
    return { x: metrics.viewLeft + INSERT_OFFSET, y: metrics.viewTop + INSERT_OFFSET };
  }
}

/**
 * 校验上下文要的块清单：提案里用真实块 id 引用的目标必须在这里出现。
 *
 * 用 `getAllBlocks(false)` 而不是只取顶层：嵌套在值输入里的块同样可以被设字段或删除，
 * 漏掉它们会让「删掉 S 盒里那一块」这种提案被误判成越界引用。
 */
export function listExistingBlocks(workspace: Blockly.Workspace): ExistingBlock[] {
  return workspace
    .getAllBlocks(false)
    .map((block) => ({ id: block.id, blockType: block.type }));
}

/**
 * 当前画布 → 生成提案用的块摘要（类型 / 字段值 / 值输入 / 语句输入 / 语句链后继）。
 *
 * 只收**真实块**：`isShadow()` 的默认块只是端口的占位，模型引用它既没有意义，
 * 也会让「画布上有哪些类型」多出用户没放过的块。值输入与语句输入靠目标块的连接类型区分
 * ——有输出连接的是值，有前驱/后继连接的是语句——而不是按 `input.type` 的枚举值硬编码，
 * 那份枚举在 Blockly 大版本之间会漂。
 */
export function describeWorkspace(workspace: Blockly.Workspace): ProposalCanvasDigest {
  const blocks = workspace
    .getAllBlocks(false)
    .filter((block) => !block.isShadow())
    .map((block): CanvasBlockSummary => {
      const fields: Record<string, string> = {};
      for (const input of block.inputList) {
        for (const field of input.fieldRow) {
          if (!field.name) continue;
          fields[field.name] = String(field.getValue());
        }
      }

      const inputs: Record<string, string> = {};
      const statements: Record<string, string> = {};
      for (const input of block.inputList) {
        const target = input.connection?.targetBlock() ?? null;
        if (!target || target.isShadow()) continue;
        if (target.outputConnection) inputs[input.name] = target.id;
        else statements[input.name] = target.id;
      }

      return {
        id: block.id,
        type: block.type,
        fields,
        inputs,
        statements,
        next: block.nextConnection?.targetBlock()?.id ?? null,
      };
    });
  return { blocks };
}
