/**
 * 应用前快照与撤销：字节 + 作用范围 + 时间，三次 `take` 之间没有别的状态。
 *
 * 为什么快照存导出串而不是块对象：撤销的验收判据是「恢复后 `exportJson` 与快照相等」，
 * 存同一份字节能让比较退回字符串相等，不会因为对象引用或遍历顺序产生假差异。解析失败
 * 返回 false 而不是抛异常——撤销失败是一条可上报的结果，不是让编辑器崩掉的理由。
 */

import type { CanvasPort, SnapshotPort, WorkspaceSnapshot } from './ports';
import type { ProposalScope } from './schema';

/**
 * 造一个快照端口。时钟由调用方注入：审计要求同一份记录里的时间可固定，端口自己
 * 读系统时间会让单测无法断言，也会让「快照时间」与「审计时间」来自两个时钟。
 */
export function createSnapshotPort(canvas: CanvasPort, now: () => string): SnapshotPort {
  return {
    take(json: string, scope: ProposalScope, explicitNow?: string): WorkspaceSnapshot {
      // 调用方给了时间就用它：同一份应用请求里，快照与审计必须是同一个时刻。
      return { takenAt: explicitNow ?? now(), scope, json };
    },

    restore(snapshot: WorkspaceSnapshot): boolean {
      let state: unknown;
      try {
        state = JSON.parse(snapshot.json);
      } catch {
        // 快照串坏了就没有可恢复的状态；交给调用方按「回滚失败」处理，不在这里抛。
        return false;
      }
      // 结构合法性由画布端口负责（它自己的迁移与校验）；这里只保证交出去的是解析后的值。
      return canvas.loadJson(state);
    },
  };
}
