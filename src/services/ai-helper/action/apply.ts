/**
 * 提案 → 编辑器端口的落地层：预检、按提案顺序执行、失败整体回滚。
 *
 * 为什么这里只出现端口，不 import Blockly / IndexedDB / fs：落地语义（拒绝什么、第几条
 * 失败后回滚一次、`$id` 怎么解析）必须先能在没有浏览器的单测里被钉住；真实句柄的行为
 * 由端口实现负责，语义只在这一层定义一次。提案是数据，副作用只在通过预检之后发生。
 *
 * 三条不变式：
 *
 * 1. **拒绝不留痕**：预检不过时一次 `exportJson`、一次 `take` 都不发生；
 * 2. **顺序是提案顺序**：勾选只决定「哪些执行」，不决定执行次序——作者在提案里写下的
 *    先后是可见语义，按勾选顺序执行会让 `$id` 的「只向后看」规则失效；
 * 3. **没有部分应用**：任一条失败就恢复应用前快照一次，恢复结果如实写进 `rolledBack`，
 *    否则用户看到的勾选与画布状态会不一致，而那个缺口正是注入想利用的地方。
 */

import type {
  ApplyRequest,
  ApplyResult,
  AppliedAction,
  CanvasPort,
  EditorPorts,
  SnapshotPort,
  WorkspaceSnapshot,
} from './ports';
import type { Action, ActionProposal, ProposalScope } from './schema';
import { LOCAL_REF_PREFIX, canonicalProposalJson, dangerOfKind } from './schema';

/** 单条动作的落地结果：成功时插块会带回真实块 id，失败时给一句人类可读的原因。 */
type StepOutcome =
  | { readonly ok: true; readonly blockId?: string }
  | { readonly ok: false; readonly detail: string };

/**
 * 应用一份已通过校验的提案。
 *
 * 预检（selection 为空 / 下标非法 / 重复 / 高危未二次确认）只看请求与提案，不碰端口，
 * 所以 refused 严格等于「画布零变化」。执行阶段任何失败都只回滚一次，且不再尝试后续动作。
 */
export async function applyProposal(
  request: ApplyRequest,
  ports: EditorPorts,
  snapshotPort: SnapshotPort,
): Promise<ApplyResult> {
  const { proposal } = request;
  const canonical = canonicalProposalJson(proposal);

  if (!precheck(request)) {
    return { status: 'refused', actions: [], snapshot: null, rolledBack: false, canonical };
  }

  const selected = new Set<number>(request.selection);
  const outcomes: Array<AppliedAction | null> = proposal.actions.map(() => null);
  proposal.actions.forEach((action, index) => {
    if (!selected.has(index)) {
      outcomes[index] = { index, kind: action.kind, status: 'skipped' };
    }
  });
  // 升序执行：selection 只当集合用，它的排列不代表作者意图。
  const order = [...selected].sort((left, right) => left - right);

  const taken = takeSnapshot(snapshotPort, ports.canvas, proposal.scope, request.now);
  if (!taken) {
    // 快照取不到就不该动画布：没有回落基线时执行任何一条都会留下不可撤销的半成品。
    const first = order[0];
    outcomes[first] = {
      index: first,
      kind: proposal.actions[first].kind,
      status: 'failed',
      detail: '应用前快照失败，未执行任何动作',
    };
    return aborted(proposal, outcomes, null, false, canonical);
  }

  const inserted = new Map<string, string>();
  for (const index of order) {
    const action = proposal.actions[index];
    const outcome = await runAction(action, inserted, ports);
    if (outcome.ok) {
      if (action.kind === 'workspace.insertBlock' && action.id && outcome.blockId) {
        inserted.set(action.id, outcome.blockId);
      }
      outcomes[index] = {
        index,
        kind: action.kind,
        status: 'applied',
        ...(outcome.blockId ? { blockId: outcome.blockId } : {}),
      };
      continue;
    }
    outcomes[index] = { index, kind: action.kind, status: 'failed', detail: outcome.detail };
    const rolledBack = restoreOnce(snapshotPort, taken);
    // 回滚失败也要把快照交出去：那是用户唯一能重试恢复的基线，丢掉等于把人困在坏状态里。
    return aborted(proposal, outcomes, taken, rolledBack, canonical);
  }

  return {
    status: 'applied',
    actions: collectOutcomes(proposal, outcomes),
    snapshot: taken,
    rolledBack: false,
    canonical,
  };
}

/**
 * 预检：只读请求与提案，任何一条不成立都整份拒绝。
 *
 * 高危判定用 `dangerOfKind` 而不是实例字段：危险级写在数据里，单测、真浏览器与审计
 * 必须得到同一个结论。`doubleConfirmed` 只核「被选中的高危动作」是否在内，多余的下标
 * 不构成错误——界面可能把勾选过又取消的项留了下来，那不该反过来阻断整份提案。
 */
function precheck(request: ApplyRequest): boolean {
  const { proposal, selection } = request;
  if (!selection.length) return false;

  const total = proposal.actions.length;
  const seen = new Set<number>();
  for (const index of selection) {
    if (!Number.isInteger(index) || index < 0 || index >= total) return false;
    if (seen.has(index)) return false;
    seen.add(index);
  }

  const confirmed = new Set<number>(request.doubleConfirmed ?? []);
  for (const index of seen) {
    if (dangerOfKind(proposal.actions[index].kind) === 'high' && !confirmed.has(index)) return false;
  }
  return true;
}

/**
 * 执行一条动作。异常在这里收口，绝不冒泡到 `applyProposal`：
 * 一条端口实现抛错不该让整个应用层崩掉，更不该跳过回滚。
 */
async function runAction(
  action: Action,
  inserted: ReadonlyMap<string, string>,
  ports: EditorPorts,
): Promise<StepOutcome> {
  try {
    switch (action.kind) {
      case 'workspace.insertBlock': {
        // 只给了一个坐标时另一轴补 0：端口要求成对的 position，丢掉作者写下的轴更糟。
        const position =
          action.x === undefined && action.y === undefined
            ? undefined
            : { x: action.x ?? 0, y: action.y ?? 0 };
        const blockId = ports.canvas.insertBlock(action.blockType, position);
        return blockId ? { ok: true, blockId } : { ok: false, detail: '画布没有返回新块 id' };
      }
      case 'workspace.connect': {
        const from = resolveBlockId(action.from.ref, inserted);
        if (!from) return unresolved(action.from.ref);
        const to = resolveBlockId(action.to.ref, inserted);
        if (!to) return unresolved(action.to.ref);
        if (action.link === 'statement') {
          return ports.canvas.connectStatement(from, to)
            ? { ok: true }
            : { ok: false, detail: '画布拒绝该语句链连线（端点已被占用或不接受）' };
        }
        return ports.canvas.connect(from, to, action.to.port)
          ? { ok: true }
          : { ok: false, detail: '画布拒绝该值输入连线' };
      }
      case 'workspace.setField': {
        const target = resolveBlockId(action.target, inserted);
        if (!target) return unresolved(action.target);
        return ports.canvas.setField(target, action.field, action.value)
          ? { ok: true }
          : { ok: false, detail: '画布拒绝写入该字段' };
      }
      case 'workspace.deleteBlock': {
        const target = resolveBlockId(action.target, inserted);
        if (!target) return unresolved(action.target);
        return ports.canvas.deleteBlock(target)
          ? { ok: true }
          : { ok: false, detail: '画布拒绝删除目标块' };
      }
      case 'workspace.replace': {
        return ports.canvas.loadJson(action.state)
          ? { ok: true }
          : { ok: false, detail: '画布拒绝整份载入' };
      }
      case 'editor.run': {
        return (await ports.run.run()) ? { ok: true } : { ok: false, detail: '生成或运行失败' };
      }
      case 'file.write': {
        return (await ports.files.write(action.path, action.content))
          ? { ok: true }
          : { ok: false, detail: '写入项目文件失败' };
      }
    }
  } catch (error) {
    return { ok: false, detail: `动作执行抛异常：${messageOf(error)}` };
  }
}

/**
 * 引用解析：`$name` 取本提案前面插块动作实际返回的块 id，裸 id 原样交给画布。
 *
 * 裸 id 不在这里查存在性：那是端口与画布的事，落地层替它猜只会让两种失败混在一起。
 */
function resolveBlockId(ref: string, inserted: ReadonlyMap<string, string>): string | null {
  if (!ref.startsWith(LOCAL_REF_PREFIX)) return ref;
  return inserted.get(ref.slice(LOCAL_REF_PREFIX.length)) ?? null;
}

function unresolved(ref: string): StepOutcome {
  return { ok: false, detail: `引用 ${ref} 没有解析到已插入的块` };
}

/** 取快照：导出与落快照必须紧挨着，中间夹任何动作都会让快照不是「应用前」的那份。 */
function takeSnapshot(
  snapshotPort: SnapshotPort,
  canvas: CanvasPort,
  scope: ProposalScope,
  now: string | undefined,
): WorkspaceSnapshot | null {
  try {
    return snapshotPort.take(canvas.exportJson(), scope, now);
  } catch {
    return null;
  }
}

/** 恢复一次；端口抛错如实折算成 false，不让回滚失败再引出一层异常。 */
function restoreOnce(snapshotPort: SnapshotPort, snapshot: WorkspaceSnapshot): boolean {
  try {
    return snapshotPort.restore(snapshot);
  } catch {
    return false;
  }
}

function aborted(
  proposal: ActionProposal,
  outcomes: ReadonlyArray<AppliedAction | null>,
  snapshot: WorkspaceSnapshot | null,
  rolledBack: boolean,
  canonical: string,
): ApplyResult {
  return { status: 'aborted', actions: collectOutcomes(proposal, outcomes), snapshot, rolledBack, canonical };
}

/**
 * 补齐结果数组：未选中与「因前序失败而未执行」的都记 skipped，结果始终覆盖提案里每一条，
 * 这样审计能看出「提案有几条、执行了几条」，而不是只看到成功的那部分。
 */
function collectOutcomes(
  proposal: ActionProposal,
  outcomes: ReadonlyArray<AppliedAction | null>,
): readonly AppliedAction[] {
  return proposal.actions.map((action, index) => {
    const outcome = outcomes[index];
    return outcome ?? { index, kind: action.kind, status: 'skipped' };
  });
}

/** 异常信息限长：detail 会进审计记录，端口抛出的长堆栈没有回查价值，还会淹没结论。 */
function messageOf(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.length > 200 ? `${message.slice(0, 200)}…` : message;
}
