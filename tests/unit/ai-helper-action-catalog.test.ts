/**
 * 块目录里的「语句连接存在性」：`hasNextStatement` / `hasPreviousStatement`。
 *
 * 这两个布尔是切片 6 新增的事实来源，判据只有两条：
 *
 *   1. 真契约里确实分得开「有连接」与「没连接」——`sbox_sub` 能接语句链、`bytes_to_hex` 不能；
 *   2. 旧契约副本缺这两个字段时按**不可证**处理（fail-closed），而不是当成能接。
 *
 * 第 2 条是防回退的关键：契约生成脚本若被改回只写 check（两字段缺失），校验层不能因此
 * 静默放行语句链。
 */
import { describe, expect, it } from 'vitest';

import { CONTRACT_CATALOG, contractCatalog } from '@/services/ai-helper/action';
import type { Contract } from '@/services/ai-helper/contract';

describe('契约 → 目录：语句连接存在性', () => {
  it('真契约：语句块记了连接，值块没有', () => {
    const statement = CONTRACT_CATALOG.entry('sbox_sub');
    const value = CONTRACT_CATALOG.entry('bytes_to_hex');
    expect(statement?.hasNextStatement).toBe(true);
    expect(statement?.hasPreviousStatement).toBe(true);
    expect(value?.hasNextStatement).toBe(false);
    expect(value?.hasPreviousStatement).toBe(false);
  });

  it('原生块没有契约条目：两项都不可证', () => {
    const native = CONTRACT_CATALOG.entry('variables_set');
    expect(native?.native).toBe(true);
    expect(native?.hasNextStatement).toBe(false);
    expect(native?.hasPreviousStatement).toBe(false);
  });

  it('旧契约副本缺字段：按不可证处理，而不是默认能接', () => {
    const legacy: Contract = {
      legacy_stmt: {
        inputs: [],
        fields: [],
        outputCheck: null,
        previousStatement: null,
        nextStatement: null,
      },
    };
    const entry = contractCatalog(legacy).entry('legacy_stmt');
    expect(entry?.hasNextStatement).toBe(false);
    expect(entry?.hasPreviousStatement).toBe(false);
  });

  it('只认显式 true：写成字符串 "true" 不算', () => {
    const sloppy = {
      sloppy_stmt: {
        inputs: [],
        fields: [],
        outputCheck: null,
        previousStatement: null,
        nextStatement: null,
        hasNextStatement: 'true',
        hasPreviousStatement: 1,
      },
    } as unknown as Contract;
    const entry = contractCatalog(sloppy).entry('sloppy_stmt');
    expect(entry?.hasNextStatement).toBe(false);
    expect(entry?.hasPreviousStatement).toBe(false);
  });
});
