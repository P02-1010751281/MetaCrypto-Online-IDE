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
import blockIndex from '@/services/ai-helper/block-index.json';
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

  it('族内块的语料不含会假冒「签名能力」的 sign 子串', () => {
    // 缺席判据（`src/services/ai-helper/block-search.ts` 的 `absenceCorpus`）按子串匹配
    // 功能词，`签名` 的同义词表里就有 `sign`。它已抹掉 `sign bit` / `符号位` 这类固定短语，
    // 但抹不掉 `unsigned` / `significant` / `signature` 这些**含 sign 却不是签名**的词。
    // 一旦族内某块 tooltip 出现这类词，`Falcon 签名用哪个块` 就会被误判成「已有签名能力」，
    // 而 Sign(Algorithm 10) 实际仍未实现——本项目已被这类撞词骗过两次（§201 / §202）。
    // 这条把「新块措辞」变成可自动核对的护栏，而不是每次靠人记得。
    //
    // 2026-11-29 起 `falcon_sign`（Algorithm 10）已实现：它的 tooltip 必然出现
    // `Signature`/`Sign`，此时「含 sign 就是假冒」的前提对**它自己**不成立。
    // 护栏改为「除 `falcon_sign` 以外的 Falcon 块不得出现 sign 子串」——
    // 其余块仍然不能暗示签名能力，而 `falcon_sign` 的存在本身就是真实能力。
    const SIGN_BLOCKS = new Set(['falcon_sign']);
    const offenders: string[] = [];
    for (const type of FALCON_BLOCK_TYPES) {
      if (SIGN_BLOCKS.has(type)) continue;
      const index = blockIndex as {
        blocks: Array<{
          blockType: string;
          labels: { zh: string[]; en: string[] };
          tooltips: { zh: string; en: string };
          pythonDefinitions: string[];
          options: string[];
        }>;
      };
      const entry = index.blocks.find((block) => block.blockType === type);
      if (!entry) continue;
      const corpus = [
        entry.blockType,
        ...entry.labels.zh,
        ...entry.labels.en,
        entry.tooltips.zh,
        entry.tooltips.en,
        ...entry.pythonDefinitions,
        ...entry.options,
      ]
        .join(' ')
        .toLowerCase()
        .replace(/_/g, '-')
        .replace(/\bsign(?:ed)?\s+(?:bit|of|extension|magnitude)\b/g, ' ')
        .replace(/符号位/g, ' ');
      const hits = corpus.match(/[a-z]*sign[a-z]*/g) ?? [];
      if (hits.length) offenders.push(`${type}: ${[...new Set(hits)].join(',')}`);
    }
    expect(offenders).toEqual([]);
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
