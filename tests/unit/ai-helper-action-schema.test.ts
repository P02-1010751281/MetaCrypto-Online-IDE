/**
 * D-3 动作提案的形状层：白名单、危险级、批量阈值、规范化串、摘要与块目录。
 *
 * 这一层不校验内容（那是 `validate.ts` 的事），它钉的是「提案能被怎样描述」：
 * 哪些 kind 存在、每个 kind 有多危险、同一份提案是否总得到同一个规范串。
 * 这些判定同时被单测、卡片 UI 和审计记录引用，任何一处漂移都会让「用户看到的风险」
 * 与「实际执行的风险」不一致，所以每条都单独断言。
 */

import { describe, expect, it } from 'vitest';

import { CONTRACT } from '@/services/ai-helper/contract';
import {
  ACTION_KINDS,
  ACTION_SCHEMA_VERSION,
  BATCH_DELETE_THRESHOLD,
  CONTRACT_CATALOG,
  NATIVE_BLOCK_TYPES,
  canonicalProposalJson,
  contractCatalog,
  dangerOf,
  dangerOfKind,
  deleteBlockCount,
  isActionKind,
  isBulkDelete,
  isNeverAuto,
  requiresDoubleConfirm,
  summarizeProposal,
  type Action,
  type ActionProposal,
} from '@/services/ai-helper/action';

const SCOPE = { projectId: 'proj-1', file: 'main.mcproj' };

function proposalOf(actions: Action[]): ActionProposal {
  return { version: ACTION_SCHEMA_VERSION, scope: SCOPE, actions };
}

const insert = (blockType = 'aes_sub_bytes'): Action => ({ kind: 'workspace.insertBlock', blockType });
const remove = (target: string): Action => ({ kind: 'workspace.deleteBlock', target });

describe('D-3 动作白名单', () => {
  it('只有 7 个动作，且没有重复', () => {
    expect(ACTION_KINDS).toHaveLength(7);
    expect(new Set(ACTION_KINDS).size).toBe(7);
  });

  it('白名单外的 kind 一律不认（不做「尽力理解」）', () => {
    expect(isActionKind('workspace.insertBlock')).toBe(true);
    expect(isActionKind('workspace.exec')).toBe(false);
    expect(isActionKind('workspace.deleteBlocks')).toBe(false);
    expect(isActionKind('')).toBe(false);
    expect(isActionKind(undefined)).toBe(false);
  });
});

describe('危险级', () => {
  it('低危 = 插块 / 连线 / 设字段；中危 = 删块；高危 = 替换 / 运行 / 写文件', () => {
    expect(dangerOfKind('workspace.insertBlock')).toBe('low');
    expect(dangerOfKind('workspace.connect')).toBe('low');
    expect(dangerOfKind('workspace.setField')).toBe('low');
    expect(dangerOfKind('workspace.deleteBlock')).toBe('medium');
    expect(dangerOfKind('workspace.replace')).toBe('high');
    expect(dangerOfKind('editor.run')).toBe('high');
    expect(dangerOfKind('file.write')).toBe('high');
  });

  it('只有运行与写文件永远不许无人值守执行', () => {
    expect(isNeverAuto({ kind: 'editor.run' })).toBe(true);
    expect(isNeverAuto({ kind: 'file.write', path: 'a.c', content: '' })).toBe(true);
    expect(isNeverAuto(insert())).toBe(false);
    expect(isNeverAuto(remove('b1'))).toBe(false);
  });

  it('删除达到 8 条才算批量；批量删除要二次确认，7 条不用', () => {
    expect(BATCH_DELETE_THRESHOLD).toBe(8);
    const seven = proposalOf(Array.from({ length: 7 }, (_, i) => remove(`b${i}`)));
    const eight = proposalOf(Array.from({ length: 8 }, (_, i) => remove(`b${i}`)));
    expect(deleteBlockCount(seven)).toBe(7);
    expect(isBulkDelete(seven)).toBe(false);
    expect(isBulkDelete(eight)).toBe(true);
    expect(requiresDoubleConfirm(remove('b1'), seven)).toBe(false);
    expect(requiresDoubleConfirm(remove('b1'), eight)).toBe(true);
  });

  it('高危动作即使只有一条也要二次确认；低危动作不要', () => {
    const single = proposalOf([]);
    expect(requiresDoubleConfirm({ kind: 'editor.run' }, single)).toBe(true);
    expect(requiresDoubleConfirm({ kind: 'workspace.replace', state: {} }, single)).toBe(true);
    expect(requiresDoubleConfirm({ kind: 'file.write', path: 'a.c', content: '' }, single)).toBe(true);
    expect(dangerOf(insert())).toBe('low');
    expect(requiresDoubleConfirm(insert(), single)).toBe(false);
    expect(requiresDoubleConfirm({ kind: 'workspace.setField', target: 'b1', field: 'F', value: 'v' }, single)).toBe(false);
  });
});

describe('提案摘要', () => {
  it('按危险级计数，文件去重，运行与写文件单列', () => {
    const summary = summarizeProposal(
      proposalOf([
        insert(),
        insert(),
        remove('b1'),
        { kind: 'editor.run' },
        { kind: 'file.write', path: 'a.c', content: 'x' },
        { kind: 'file.write', path: 'a.c', content: 'y' },
      ]),
    );
    expect(summary).toEqual({
      actions: 6,
      low: 2,
      medium: 1,
      high: 3,
      deleteBlocks: 1,
      bulkDelete: false,
      runs: 1,
      writes: 2,
      files: ['a.c'],
    });
  });

  it('空提案的摘要全是 0', () => {
    expect(summarizeProposal(proposalOf([]))).toMatchObject({ actions: 0, low: 0, medium: 0, high: 0, files: [] });
  });
});

describe('规范化串', () => {
  it('键序不影响结果：同一份提案的任何排版都得到同一个串', () => {
    const a = { version: 1, scope: { projectId: 'p', file: 'f' }, actions: [{ kind: 'editor.run' }] };
    const b = { actions: [{ kind: 'editor.run' }], scope: { file: 'f', projectId: 'p' }, version: 1 };
    expect(canonicalProposalJson(a)).toBe(canonicalProposalJson(b));
  });

  it('数组顺序保序（动作顺序是语义的一部分）', () => {
    expect(canonicalProposalJson([1, 2])).not.toBe(canonicalProposalJson([2, 1]));
  });

  it('undefined 字段被丢掉，不写进串里', () => {
    expect(canonicalProposalJson({ a: 1, b: undefined })).toBe('{"a":1}');
    expect(canonicalProposalJson({ a: 1 })).toBe('{"a":1}');
  });

  it('非有限数字与不可序列化的值不会产生非法 JSON', () => {
    expect(canonicalProposalJson({ a: Number.NaN, b: Number.POSITIVE_INFINITY })).toBe('{"a":null,"b":null}');
    expect(() => JSON.parse(canonicalProposalJson({ a: Number.NaN }))).not.toThrow();
  });
});

describe('块类型目录（直接来自块契约）', () => {
  it('契约里每个块都能查到，且目录里没有重复类型', () => {
    const types = CONTRACT_CATALOG.types();
    expect(new Set(types).size).toBe(types.length);
    for (const blockType of Object.keys(CONTRACT)) {
      expect(CONTRACT_CATALOG.has(blockType)).toBe(true);
    }
  });

  it('原生块（变量 / 过程 / 数字字面量）在目录里，但标为不可证', () => {
    for (const blockType of NATIVE_BLOCK_TYPES) {
      expect(CONTRACT_CATALOG.has(blockType)).toBe(true);
      const entry = CONTRACT_CATALOG.entry(blockType);
      expect(entry?.native).toBe(true);
      expect(entry?.outputCheck).toBeNull();
    }
  });

  it('契约块的端口与输出类型照抄契约，不做推断', () => {
    const entry = CONTRACT_CATALOG.entry('aes_add_round_key');
    expect(entry?.native).toBe(false);
    expect(entry?.outputCheck).toEqual(['IntList']);
    expect(entry?.inputs.some((input) => input.name === 'STATE' && input.check?.[0] === 'IntList')).toBe(true);
  });

  it('不存在的块类型查不到', () => {
    expect(CONTRACT_CATALOG.has('workspace_exec')).toBe(false);
    expect(CONTRACT_CATALOG.entry('workspace_exec')).toBeNull();
  });

  it('目录读的是注入的契约：删掉一个键，目录里立刻查不到（证明没有第二份副本）', () => {
    const trimmed = { ...CONTRACT };
    delete trimmed.aes_add_round_key;
    const catalog = contractCatalog(trimmed);
    expect(catalog.has('aes_add_round_key')).toBe(false);
    expect(catalog.has('aes_shift_rows')).toBe(true);
  });
});
