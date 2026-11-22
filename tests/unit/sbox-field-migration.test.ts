/**
 * 旧 S 盒字段名迁移的回归测试。
 *
 * 背景：早先的实现对整份工作区 JSON 文本做 `"S([0-9A-F])([0-9A-F])"` 正则替换，任何形如
 * `"s16"` 的字符串都会被改成 `"SBox_1_6"`——实测把一个叫 `s16` 的函数整条改名。这里锁住
 * 「只改 `fields` 的键、函数名与变量名一律不动」。
 */

import { describe, expect, it } from 'vitest';

import { migrateJsonState } from '@/utils/migration/json-migrate';
import { migrateSboxFieldKeys } from '@/utils/migration/json-sbox';

describe('旧 S 盒字段名迁移', () => {
  it('只在 fields 的键上把 Sxx 改成 SBox_行_列，值与其他字符串不动', () => {
    const state: Record<string, unknown> = {
      blocks: {
        languageVersion: 0,
        blocks: [
          {
            type: 'procedures_defreturn',
            id: 'p1',
            fields: { NAME: 's16' },
            inputs: {
              RETURN: { block: { type: 'variables_get', id: 'g1', fields: { VAR: 's16' } } },
            },
          },
          {
            type: 'sbox',
            id: 'b1',
            fields: { S1a: 7, PRESET: 'custom', LABEL: 's12' },
          },
        ],
      },
      variables: [{ id: 'v1', name: 's16' }],
    };
    migrateSboxFieldKeys(state);
    const json = JSON.stringify(state);
    // 形如 `s16` / `s12` 的**值**保持原样。
    expect(json).toContain('"NAME":"s16"');
    expect(json).toContain('"VAR":"s16"');
    expect(json).toContain('"name":"s16"');
    expect(json).toContain('"LABEL":"s12"');
    // 只有 `fields` 里旧的 `Sxx` 键被换成 `SBox_行_列`（S1a → 行 1、列 10）。
    expect(json).toContain('"SBox_1_10":7');
    expect(json).not.toContain('"S1a"');
  });

  it('整条迁移管线不把函数名 / 变量名改掉，旧 S 盒字段仍被收进 sbox 块', () => {
    const state = {
      blocks: {
        languageVersion: 0,
        blocks: [
          { type: 'procedures_defreturn', id: 'p1', fields: { NAME: 's16' } },
          { type: 'sbox', id: 'b1', fields: { S1a: 7, PRESET: 'custom' } },
        ],
      },
      variables: [{ id: 'v1', name: 's16' }],
    };
    const migrated = migrateJsonState(JSON.parse(JSON.stringify(state)) as Record<string, unknown>);
    const json = JSON.stringify(migrated);
    expect(json).toContain('"NAME":"s16"');
    expect(json).toContain('"name":"s16"');
    // 旧字段名被收进 sbox 块的 extraState（管线原有行为），而不是留在 fields 里。
    expect(json).toContain('"type":"sbox"');
    expect(json).not.toContain('"S1a"');
    // 最关键的一条：整份文本替换会制造出来的假字段名不该出现。
    expect(json).not.toContain('SBox_1_6');
  });
});
