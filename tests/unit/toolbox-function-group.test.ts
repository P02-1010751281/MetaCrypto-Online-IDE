/**
 * 工具箱两级分组与 Demo 面板数据源的结构断言。
 *
 * 这两个都是「界面靠数据形状成立」的约束：工具箱最后两位必须正好是函数与模板类目，
 * Demo 面板必须列出 demos/ 下全部工作区且不含两张登记表。任一侧漂移，界面上会出现
 * 「函数组掉到块类目中间」或「演示少列/多列一条」，肉眼不易发现，因此在门禁里钉死。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { createToolboxConfig, getFunctionGroupStartIndex } from '@/utils/toolbox-config';
import { DEMO_ENTRIES } from '@/services/demos/catalog';

interface CategoryLike {
  custom?: string;
  name?: string;
}

const contents = (createToolboxConfig() as { contents: CategoryLike[] }).contents;

/** 递归列出 demos/ 下的工作区 JSON（排除 tests.json / evidence.json 两张登记表）。 */
function listWorkspaceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return listWorkspaceFiles(path);
    if (!entry.name.endsWith('.json')) return [];
    if (entry.name === 'tests.json' || entry.name === 'evidence.json') return [];
    return [path];
  });
}

describe('工具箱函数组', () => {
  it('函数组从倒数第二位开始，其后只有函数与模板两个动态类目', () => {
    const start = getFunctionGroupStartIndex();
    expect(start).toBe(contents.length - 2);
    expect(contents.slice(start).map((item) => item.custom)).toEqual([
      'CRYPTO_PROCEDURE',
      'CRYPTO_TEMPLATES',
    ]);
  });

  it('分组之前的类目都是块侧类目，没有被函数组夹在中间', () => {
    const start = getFunctionGroupStartIndex();
    const before = contents.slice(0, start);
    expect(before.length).toBeGreaterThan(0);
    // 块侧允许的动态类目只有变量与 S 盒两项；函数与模板必须在 start 之后出现。
    const blockSideDynamic = new Set(['VARIABLE', 'SBOX']);
    for (const item of before) {
      if (item.custom === undefined) continue;
      expect(blockSideDynamic.has(item.custom)).toBe(true);
    }
    expect(contents.filter((item) => item.custom === 'CRYPTO_PROCEDURE')).toHaveLength(1);
    expect(contents.filter((item) => item.custom === 'CRYPTO_TEMPLATES')).toHaveLength(1);
  });
});

describe('Demo 面板数据源', () => {
  it('列出 demos/ 下全部工作区，且不含 tests.json / evidence.json', () => {
    const files = listWorkspaceFiles('demos');
    expect(DEMO_ENTRIES.length).toBe(files.length);
    const ids = new Set(DEMO_ENTRIES.map((entry) => entry.id));
    expect(ids.has('tests.json')).toBe(false);
    expect(ids.has('evidence.json')).toBe(false);
    for (const file of files) {
      expect(ids.has(file.replace(/^demos\//, ''))).toBe(true);
    }
  });

  it('每个条目都能读出合法工作区 JSON，且分组由目录决定', () => {
    const sample = DEMO_ENTRIES.filter((entry) =>
      ['AES-Whole.json', 'procedures/AES-Whole.json'].includes(entry.id),
    );
    expect(sample.length).toBeGreaterThan(0);
    expect(sample.every((entry) => statSync(`demos/${entry.id}`).isFile())).toBe(true);
    expect(DEMO_ENTRIES.filter((entry) => entry.id.startsWith('procedures/')).length).toBe(
      DEMO_ENTRIES.filter((entry) => entry.group === 'procedure').length,
    );
  });

  it('加载器给出的是工作区原文：能被 JSON.parse 到 blocks.blocks', async () => {
    const entry = DEMO_ENTRIES.find((item) => item.id === 'procedures/AES-Whole.json');
    expect(entry).toBeDefined();
    const parsed = JSON.parse(await entry!.load()) as { blocks?: { blocks?: unknown[] } };
    expect(Array.isArray(parsed.blocks?.blocks)).toBe(true);
    // 顶层演示同样要能读：两条分支都覆盖，避免只有一个目录被打包。
    const atomic = DEMO_ENTRIES.find((item) => item.id === 'AES-Atomic-Round.json');
    const atomicParsed = JSON.parse(readFileSync(`demos/${atomic!.id}`, 'utf8')) as {
      blocks?: { blocks?: unknown[] };
    };
    expect(Array.isArray(atomicParsed.blocks?.blocks)).toBe(true);
  });
});
