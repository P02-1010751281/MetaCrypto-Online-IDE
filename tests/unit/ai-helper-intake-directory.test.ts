// @vitest-environment jsdom
/**
 * C3.49 切片：目录导入接到「从文件开始」入口（A/B 单入口）。
 *
 * 上一片（C3.48）把目录导入做进了 B 面板，但入口里的用户仍只能用「选择文件」一个个挑。
 * 这一片把入口补上，判据钉三件事：
 *
 *   1. **读什么**：目录里只认 `.c` / `.h`（判据在 `cFileKind`，与项目面板同一份），
 *      `README`、构建产物连正文都不读；文件身份是相对路径，同名文件不互相覆盖。
 *   2. **谁是主文件**：展示口径——`main.*` 优先、其次最浅、最后字典序（同一个目录每次
 *      选中同一份，浏览器 `FileList` 顺序不承诺稳定）。入口判据仍是 `main` 符号，不在这里。
 *   3. **头文件怎么找到**：附带文件按相对路径命名后，主文件里那句 `#include "arith.h"`
 *      必须仍按**同目录**先命中（`src/arith.h` 压过 `test/arith.h`），否则用户明明选了
 *      整个目录，单文件口径下还是「未展开」。正负对照片旧用 `u8` 的宽度：8 位截成 44
 *      （`& 0xFF`），换成 `unsigned short` 就是普通 300。
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  cFileKind,
  collectPickedFiles,
  pickDirectoryMain,
  splitDirectoryFiles,
  type PickedFile,
} from '@/services/ai-helper/picked-files';
import { cSourceToWorkspace, includeMapFor } from '@/services/ai-helper/reverse/c/workspace';

const DIR = 'tests/fixtures/ai-helper-reverse-c/c348/project';
const read = (name: string): string => readFileSync(resolve(process.cwd(), DIR, name), 'utf8');

const MAIN = read('src/main.c');
const ARITH_H = read('src/arith.h');
const DECOY_H = read('test/arith.h');
const ARITH_C = read('src/arith.c');

/** 真浏览器交进来的是 `File`：目录选择的相对路径在 `webkitRelativePath` 上。 */
function pickedFile(name: string, text: string, webkitRelativePath: string): PickedFile {
  return { name, webkitRelativePath, size: text.length, text: async () => text };
}

/**
 * 工作区里「按位与」的常量掩码（C3.48 的判据，原样复用）。
 *
 * 不用生成代码做判据：生成链在单测里还要先初始化 locale 与全部生成器，失败原因与
 * 「相对包含解析到哪一份」无关。
 */
function andMasks(state: unknown): string[] {
  const masks: string[] = [];
  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    const record = node as {
      type?: string;
      fields?: { OP?: string };
      inputs?: { B?: { block?: { fields?: { NUM?: unknown } } } };
    };
    if (record.type === 'bit_operation' && record.fields?.OP === 'AND') {
      const mask = record.inputs?.B?.block?.fields?.NUM;
      if (mask !== undefined) masks.push(String(mask));
    }
    Object.values(node).forEach(walk);
  };
  walk(state);
  return masks;
}

describe('C3.49：目录里读什么（cFileKind）', () => {
  it('只有 .c 系列是源文件，.h 系列是上下文，其余一律不读', () => {
    expect(cFileKind('src/main.c')).toBe('source');
    expect(cFileKind('ref/kyber.CC')).toBe('source');
    expect(cFileKind('a.cpp')).toBe('source');
    expect(cFileKind('a.cxx')).toBe('source');
    expect(cFileKind('src/arith.h')).toBe('header');
    expect(cFileKind('a.hpp')).toBe('header');
    expect(cFileKind('README.txt')).toBe('other');
    // 扩展名只认最后一段里的点：备份文件与无扩展名都不是 C。
    expect(cFileKind('a.c.bak')).toBe('other');
    expect(cFileKind('main')).toBe('other');
    // 目录名里有点不影响判据。
    expect(cFileKind('v1.2/src/main.c')).toBe('source');
  });
});

describe('C3.49：目录导入的主文件口径', () => {
  it('`main.*` 优先：project/src/main.c 压过同目录的 arith.c 与 test/ 下的同名文件', () => {
    expect(pickDirectoryMain([
      'project/test/arith.c',
      'project/src/arith.c',
      'project/src/main.c',
      'project/src/arith.h',
    ])).toBe('project/src/main.c');
  });

  it('没有 main.* 时取最浅的一份，再按路径排序——同一个目录每次选同一份', () => {
    expect(pickDirectoryMain(['ref/kem.c', 'ref/ntt.c', 'aes.c'])).toBe('aes.c');
    expect(pickDirectoryMain(['ref/b.c', 'ref/a.c'])).toBe('ref/a.c');
    // 输入顺序不该影响结果（浏览器的 FileList 顺序不承诺稳定）。
    expect(pickDirectoryMain(['ref/a.c', 'ref/b.c'])).toBe('ref/a.c');
  });

  it('阴性对照：只有头文件时没有主文件（走不了 B 线的单文件口径）', () => {
    expect(pickDirectoryMain(['a.h', 'src/b.hpp'])).toBeNull();
    expect(pickDirectoryMain([])).toBeNull();
  });
});

describe('C3.49：一次目录选择拆成路由载荷', () => {
  it('主文件进输入框、其余（含 .h 与别的 .c）随载荷带走，身份是相对路径', async () => {
    const picked = await collectPickedFiles([
      pickedFile('main.c', MAIN, 'project/src/main.c'),
      pickedFile('arith.c', ARITH_C, 'project/src/arith.c'),
      pickedFile('arith.h', ARITH_H, 'project/src/arith.h'),
      pickedFile('arith.c', 'int probe(void) { return 7; }', 'project/test/arith.c'),
    ]);
    const split = splitDirectoryFiles(picked);
    expect(split.main).toEqual({ name: 'project/src/main.c', text: MAIN });
    expect(split.companions.map((item) => item.name)).toEqual([
      'project/src/arith.c', 'project/src/arith.h', 'project/test/arith.c',
    ]);
    expect(split.companions[1].text).toBe(ARITH_H);
  });

  it('目录里没有源文件时不给主文件，也不编一份假的附带清单', () => {
    const split = splitDirectoryFiles({
      names: ['README', 'a.h'],
      texts: new Map([['a.h', 'typedef unsigned char u8;']]),
    });
    expect(split).toEqual({ main: null, companions: [] });
  });

  it('读文件仍走同一段代码：非 C 文件在面板那层就被筛掉，不读正文', async () => {
    const readNames: string[] = [];
    const files = [
      { name: 'README.txt', webkitRelativePath: 'p/README.txt', size: 1, text: async () => { readNames.push('README.txt'); return 'x'; } },
      pickedFile('main.c', MAIN, 'p/src/main.c'),
    ];
    const cFiles = files.filter((file) => cFileKind(String(file.webkitRelativePath)) !== 'other');
    const picked = await collectPickedFiles(cFiles);
    expect(picked.names).toEqual(['p/src/main.c']);
    expect(readNames).toEqual([]);
  });
});

describe('C3.49：相对路径的附带文件仍能并进单文件口径', () => {
  it('`#include "arith.h"` 先按同目录命中：src/arith.h 压过先放进表的 test/arith.h', () => {
    // 顺序故意把诱饵放前面：胜出靠同目录，不靠 Map 的插入顺序。
    const includes = includeMapFor('project/src/main.c', new Map([
      ['project/test/arith.h', DECOY_H],
      ['project/src/arith.h', ARITH_H],
    ]));
    expect(includes.get('arith.h')).toBe(ARITH_H);
    expect(includes.get('project/src/arith.h')).toBe(ARITH_H);

    const result = cSourceToWorkspace(MAIN, {
      fileName: 'project/src/main.c',
      includes,
    });
    // 单文件口径只并 `#include` 到的头文件；`arith.c` 是另一个翻译单元，仍等「按项目解析」。
    expect(result.includes).toEqual(['arith.h']);
    // u8 = unsigned char：300 按 8 位截断（gcc 实编实跑 44）。
    expect(andMasks(result.state)).toContain('255');
  });

  it('阴性对照：同目录没有头文件时按同名兜底，u8 变宽（300 原样）', () => {
    const includes = includeMapFor('project/src/main.c', new Map([
      ['project/test/arith.h', DECOY_H],
    ]));
    const result = cSourceToWorkspace(MAIN, {
      fileName: 'project/src/main.c',
      includes,
    });
    expect(andMasks(result.state)).toEqual([]);
    expect(JSON.stringify(result.state)).toContain('"NUM":"300"');
  });

  it('裸文件名的老口径不变：键与主文件都在同一层时逐字等价', () => {
    const bare = includeMapFor('main.c', new Map([['arith.h', ARITH_H]]));
    expect([...bare.keys()]).toEqual(['arith.h']);
    expect(bare.get('arith.h')).toBe(ARITH_H);
  });
});

describe('C3.50：目录清单里改指主文件', () => {
  /** 一次目录读到的五份文件：三个源文件（其中两个同名分居两目录）+ 两个同名头文件。 */
  const FILES = {
    names: ['src/main.c', 'src/arith.c', 'src/arith.h', 'test/arith.c', 'test/arith.h'],
    texts: new Map([
      ['src/main.c', MAIN],
      ['src/arith.c', ARITH_C],
      ['src/arith.h', ARITH_H],
      ['test/arith.c', 'int probe(void) {\n  return 7;\n}\n'],
      ['test/arith.h', DECOY_H],
    ]),
  };

  it('点 test/arith.c：主文件换成它，原来的 src/main.c 回到附带文件', () => {
    const split = splitDirectoryFiles(FILES, 'test/arith.c');
    expect(split.main?.name).toBe('test/arith.c');
    expect(split.main?.text).toContain('probe');
    expect(split.companions.map((item) => item.name)).toEqual([
      'src/main.c',
      'src/arith.c',
      'src/arith.h',
      'test/arith.h',
    ]);
    // 换过去的主文件照样能用：这份没有 `#include`，单文件口径零诊断。
    const result = cSourceToWorkspace(split.main?.text ?? '', { fileName: split.main?.name ?? '' });
    expect(result.state.diagnostics ?? []).toEqual([]);
    expect(result.includes).toEqual([]);
  });

  it('阴性对照：点头文件、点清单里没有的路径都退回默认口径', () => {
    const fallback = splitDirectoryFiles(FILES);
    expect(fallback.main?.name).toBe('src/main.c');
    expect(splitDirectoryFiles(FILES, 'src/arith.h')).toEqual(fallback);
    expect(splitDirectoryFiles(FILES, 'src/nope.c')).toEqual(fallback);
  });

  it('点当前这一份与不点逐字相同（面板把点自己做成空操作的前提）', () => {
    expect(splitDirectoryFiles(FILES, 'src/main.c')).toEqual(splitDirectoryFiles(FILES));
  });
});
