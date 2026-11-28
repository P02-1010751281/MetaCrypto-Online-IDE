// @vitest-environment jsdom
/**
 * Falcon 块族登记一致性：`FALCON_BLOCK_TYPES` 是**唯一权威来源**。
 *
 * 三条判据，各防一种漂移：
 *   1. **族清单 = 实际注册的块**：`FALCON_BLOCK_TYPES` 每一项都真有 `Blockly.Blocks[...]`，
 *      且反向不漏（所有 `falcon_*` 已注册块都在清单里）。新增块忘了登记，或删了块忘了摘，
 *      都会在这里断——漏登记会让它不进工具箱、不进契约、不进索引，是全静默的失败。
 *   2. **族清单 = ALL_BLOCK_TYPES 的 Falcon 段**：`src/blocks/index.ts` 逐项 spread 族清单，
 *      两边集合必须相同。
 *   3. **子模块常量不漂移**：各切片文件（`basesampler.ts` / `berexp.ts`）导出的
 *      `FALCON_*_BLOCK_TYPES` 只是声明，必须被族清单包含。这些常量不参与注册，
 *      因此不能反过来当权威源，否则同一条信息会有两个来源。
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as englishBlockly from 'blockly/msg/en';
import { describe, expect, it } from 'vitest';

import '@/blocks/falcon';
import '@/generators/javascript';
import '@/generators/javascript/falcon';
import '@/generators/python';
import '@/generators/python/falcon';
import { ALL_BLOCK_TYPES } from '@/blocks';
import {
  FALCON_BASESAMPLER_BLOCK_TYPES,
  FALCON_BEREXP_BLOCK_TYPES,
  FALCON_BLOCK_TYPES,
} from '@/blocks/falcon';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

Object.assign(Blockly.Msg, englishBlockly);

describe('Falcon 块族登记一致性', () => {
  it('FALCON_BLOCK_TYPES 与真实注册的 falcon_* 块互为全集', () => {
    const registered = Object.keys(Blockly.Blocks)
      .filter((type) => type.startsWith('falcon_'))
      .sort();
    expect([...FALCON_BLOCK_TYPES].sort()).toEqual(registered);
  });

  it('每一项都注册了 Blockly 定义与 JavaScript、Python 两个生成器入口', () => {
    for (const type of FALCON_BLOCK_TYPES) {
      expect(Blockly.Blocks[type], `${type} 缺块定义`).toBeDefined();
      expect(typeof javascriptGenerator.forBlock[type], `${type} 缺 JS 生成器`).toBe('function');
      expect(typeof pythonGenerator.forBlock[type], `${type} 缺 Python 生成器`).toBe('function');
    }
  });

  it('ALL_BLOCK_TYPES 里的 falcon 段与族清单逐项相同', () => {
    const fromAll = ALL_BLOCK_TYPES.filter((type) => type.startsWith('falcon_')).sort();
    expect(fromAll).toEqual([...FALCON_BLOCK_TYPES].sort());
  });

  it('各切片的子模块常量都被族清单包含（常量只是声明，不参与注册）', () => {
    for (const type of FALCON_BASESAMPLER_BLOCK_TYPES) {
      expect(FALCON_BLOCK_TYPES).toContain(type);
    }
    for (const type of FALCON_BEREXP_BLOCK_TYPES) {
      expect(FALCON_BLOCK_TYPES).toContain(type);
    }
  });
});
