/**
 * 提案卡片的文案映射：审计结果词与时间格式。
 *
 * 为什么单独测这两件：`ui()` 缺键不报错，而是把**键名本身**画到界面上；而
 * `auditOutcomeLabel` 走的是动态键（`ui(AUDIT_OUTCOME_KEYS[outcome])`），
 * `tests/unit/locale-ui-messages.test.ts` 的字面量扫描看不见它。所以这里直接对两张语言包
 * 断言键存在——补一个 `outcome` 却忘了加文案，就会红在这条上。
 *
 * 时间格式用正则钉住而不是断言具体值：`shortDateTime` 按本地时区换算，断言具体时刻会随测试机
 * 的 TZ 变红；要守的是「格式稳定、坏值不渲染成 Invalid Date」。
 */
import { describe, expect, it } from 'vitest';

import { AUDIT_OUTCOME_KEYS, shortDateTime } from '@/components/ai-helper/proposal-text';
import { UI_MESSAGES_EN } from '@/composables/locale/ui-messages-en';
import { UI_MESSAGES_ZH_HANS } from '@/composables/locale/ui-messages-zh';

describe('shortDateTime', () => {
  it('ISO 串 → 本地 `YYYY-MM-DD HH:MM`', () => {
    expect(shortDateTime('2026-11-22T13:04:05.123Z')).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  });

  it('坏值原样返回，不渲染成 Invalid Date', () => {
    expect(shortDateTime('')).toBe('');
    expect(shortDateTime('not-a-time')).toBe('not-a-time');
  });
});

describe('审计结果词的文案键', () => {
  it('三种结果在中英两张表里都有文案', () => {
    for (const key of Object.values(AUDIT_OUTCOME_KEYS)) {
      expect(UI_MESSAGES_ZH_HANS[key], `中文缺 ${key}`).toBeTruthy();
      expect(UI_MESSAGES_EN[key], `英文缺 ${key}`).toBeTruthy();
    }
  });

  it('三种结果各用各的键（不把回滚显示成已应用）', () => {
    expect(new Set(Object.values(AUDIT_OUTCOME_KEYS)).size).toBe(3);
  });
});
