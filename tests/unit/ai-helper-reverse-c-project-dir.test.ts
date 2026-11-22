// @vitest-environment jsdom
/**
 * C3.48 切片：目录导入——项目内相对路径作为文件身份。
 *
 * 判据钉的是「两份同名文件不能互相覆盖」这条缝，以及它带出来的三件事：
 *   1. **读取层**：`collectPickedFiles` 的身份是 `relativePath || name`，`src/a.c` 与
 *      `test/a.c` 一起读进来是两条记录；超出数量上限的文件不是静默丢弃，逐个报出来。
 *   2. **判据层**：`cProjectToWorkspaces` 的源文件身份是相对路径；本地 `#include "arith.h"`
 *      先按**同目录**解析——`src/main.c` 拿到的是 `src/arith.h` 而不是 `test/arith.h`。
 *      正负对照用 `u8` 的宽度：`unsigned char` 下 300 被截成 44（`& 0xFF`），
 *      换成 `unsigned short` 就是 `& 0xFFFF`。
 *   3. **落库层**：block 文件名保留目录层级（`src/main.c.block.json`），`path` 记相对路径，
 *      `normalizeProjectFiles` 原样读回（重开项目不会把层级拍平）。
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { useReversedProjectIntake } from '@/components/ai-helper/useReversedProjectIntake';
import {
  collectPickedFiles,
  MAX_PROJECT_FILES,
  type PickedFile,
} from '@/services/ai-helper/picked-files';
import { reversedProjectToRecord } from '@/services/ai-helper/reverse/c/project-record';
import {
  cProjectToWorkspaces,
  type CProjectSource,
} from '@/services/ai-helper/reverse/c/workspace';
import { normalizeFileName, normalizeProjectFiles } from '@/utils/projectFiles';
import { ref } from 'vue';

const DIR = 'tests/fixtures/ai-helper-reverse-c/c348/project';
const read = (name: string): string => readFileSync(resolve(process.cwd(), DIR, name), 'utf8');

const MAIN: CProjectSource = { name: 'src/main.c', text: read('src/main.c') };
const ARITH: CProjectSource = { name: 'src/arith.c', text: read('src/arith.c') };
const PROBE: CProjectSource = { name: 'test/arith.c', text: read('test/arith.c') };
const ARITH_H = read('src/arith.h');
const DECOY_H = read('test/arith.h');

/** 假文件：只认 `collectPickedFiles` 用到的那几样。 */
function picked(name: string, text: string, relativePath?: string): PickedFile {
  return { name, relativePath, size: text.length, text: async () => text };
}

/** 真浏览器交进来的是 `File`：目录选择的相对路径在 `webkitRelativePath` 上，不在 `relativePath`。 */
function pickedFile(name: string, text: string, webkitRelativePath: string): PickedFile {
  return { name, webkitRelativePath, size: text.length, text: async () => text };
}

/** 只造面板用到的那两个字段：`files` 与 `value`。 */
function changeEvent(files: PickedFile[]): Event {
  return { target: { files, value: 'picked' } } as unknown as Event;
}

/**
 * 工作区里「按位与」的常量掩码：窄化在画布上落成 `bit_operation(AND, 值, 掩码)`。
 *
 * 不用生成代码做判据：生成链在单测里还要先初始化 locale 与全部生成器，
 * 失败原因与「相对包含解析到哪一份」无关；掩码本身就是判据层的产物。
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

describe('C3.48：读取层的文件身份', () => {
  it('相对路径优先：src/a.c 与 test/a.c 同时读进来是两份文件', async () => {
    const result = await collectPickedFiles([
      picked('a.c', 'int src(void) { return 1; }', 'src/a.c'),
      picked('a.c', 'int test(void) { return 2; }', 'test/a.c'),
      picked('b.c', 'int b(void) { return 3; }'),
    ]);
    expect(result.names).toEqual(['src/a.c', 'test/a.c', 'b.c']);
    expect(result.texts.get('src/a.c')).toContain('return 1');
    expect(result.texts.get('test/a.c')).toContain('return 2');
    expect(result.texts.get('b.c')).toContain('return 3');
    expect(result.ignored).toEqual([]);
  });

  it('目录导入的上限单独放宽；超出的文件逐个报出来，不静默丢弃', async () => {
    const files = Array.from({ length: 12 }, (_, index) => picked(`f${index}.c`, 'int f(void) { return 0; }'));
    // 附带文件的上限仍是 8：项目目录传自己的上限。
    const companion = await collectPickedFiles(files);
    expect(companion.names).toHaveLength(8);
    expect(companion.ignored).toEqual(['f8.c', 'f9.c', 'f10.c', 'f11.c']);

    const project = await collectPickedFiles(files, { maxFiles: MAX_PROJECT_FILES });
    expect(project.names).toHaveLength(12);
    expect(project.ignored).toEqual([]);
  });

  it('浏览器给的是 File：身份先看 webkitRelativePath（只看 relativePath 会按文件名塌成一份）', async () => {
    const result = await collectPickedFiles([
      pickedFile('arith.c', 'int src_arith(void) { return 1; }', 'src/arith.c'),
      pickedFile('arith.c', 'int test_arith(void) { return 2; }', 'test/arith.c'),
      pickedFile('main.c', 'int main(void) { return 0; }', ''),
    ]);
    expect(result.names).toEqual(['src/arith.c', 'test/arith.c', 'main.c']);
    expect(result.texts.get('src/arith.c')).toContain('src_arith');
    expect(result.texts.get('test/arith.c')).toContain('test_arith');
  });

  it('同一个文件被选两次只读一次（目录 + 单文件混选）', async () => {
    const result = await collectPickedFiles([
      picked('a.c', 'int a(void) { return 1; }', 'src/a.c'),
      picked('a.c', 'int a(void) { return 1; }', 'src/a.c'),
    ]);
    expect(result.names).toEqual(['src/a.c']);
  });
});

describe('C3.48：判据层的相对包含', () => {
  it('源文件身份是相对路径，同名不同目录各出各的块文件', () => {
    const project = cProjectToWorkspaces([MAIN, ARITH, PROBE], {
      includes: new Map([
        ['src/arith.h', ARITH_H],
        ['test/arith.h', DECOY_H],
      ]),
    });
    expect(project.files.map((file) => file.name)).toEqual(['src/main.c', 'src/arith.c', 'test/arith.c']);
    expect(project.problems).toEqual([]);
    // 项目符号带文件身份：跨文件调用要知道「这个函数定义在哪一份里」。
    expect(project.symbols.map((symbol) => `${symbol.file}:${symbol.name}`)).toEqual(
      expect.arrayContaining(['src/arith.c:add_into', 'src/arith.c:dot', 'src/arith.c:take8', 'test/arith.c:probe']),
    );
  });

  it('`#include "arith.h"` 先按同目录解析：src/arith.h 压过 test/arith.h', () => {
    const project = cProjectToWorkspaces([MAIN, ARITH, PROBE], {
      includes: new Map([
        ['src/arith.h', ARITH_H],
        ['test/arith.h', DECOY_H],
      ]),
    });
    const main = project.files[0];
    // 没有「调用的函数在本翻译单元里没有定义」：三个函数都经同目录头文件可见。
    expect((main.state.diagnostics ?? []).filter((item) => (item.detail ?? '').includes('没有定义'))).toEqual([]);
    // u8 = unsigned char：300 按 8 位截断（gcc 实编实跑 44）。
    expect(andMasks(main.state)).toContain('255');
  });

  it('阴性对照：只给 test/arith.h 时按文件名兜底，u8 变宽（& 0xFFFF）', () => {
    const project = cProjectToWorkspaces([MAIN, ARITH, PROBE], {
      includes: new Map([['test/arith.h', DECOY_H]]),
    });
    // u8 = unsigned short：300 装得下，画布上就是普通的 300（没有窄化掩码）。
    expect(andMasks(project.files[0].state)).toEqual([]);
    expect(JSON.stringify(project.files[0].state)).toContain('"NUM":"300"');
  });
});

describe('C3.48：落库层的目录层级', () => {
  it('block 文件名保留层级，path 记相对路径', () => {
    const project = cProjectToWorkspaces([MAIN, ARITH], {
      includes: new Map([['src/arith.h', ARITH_H]]),
    });
    const record = reversedProjectToRecord(project, { now: new Date('2026-11-22T00:00:00Z') });
    expect(record.files?.map((file) => file.name)).toEqual([
      'src/main.c.block.json',
      'src/arith.c.block.json',
    ]);
    expect(record.files?.map((file) => file.path)).toEqual(['src/main.c', 'src/arith.c']);
    // 入口：定义了 main 的那份（不按文件名猜）。
    expect(record.entryFileId).toBe('file-c0');
    expect(record.metadata).toMatchObject({
      aiHelper: { sources: ['src/main.c', 'src/arith.c'] },
    });
  });

  it('重开项目不会把层级拍平：normalizeProjectFiles 原样读回', () => {
    const project = cProjectToWorkspaces([MAIN, ARITH], {
      includes: new Map([['src/arith.h', ARITH_H]]),
    });
    const record = reversedProjectToRecord(project, { now: new Date('2026-11-22T00:00:00Z') });
    const files = normalizeProjectFiles(record);
    expect(files.map((file) => file.name)).toEqual([
      'src/main.c.block.json',
      'src/arith.c.block.json',
    ]);
    expect(files.map((file) => file.path)).toEqual(['src/main.c', 'src/arith.c']);
  });

  it('normalizeFileName 保留层级、去掉 .. 与绝对前缀', () => {
    expect(normalizeFileName('src/a.c')).toBe('src/a.c.block.json');
    expect(normalizeFileName('../a.c')).toBe('a.c.block.json');
    expect(normalizeFileName('/abs/a.c')).toBe('abs/a.c.block.json');
    expect(normalizeFileName('src\\win\\a.c')).toBe('src/win/a.c.block.json');
    expect(normalizeFileName('')).toBe('main.block.json');
  });

  /**
   * C3.53：`..` 按项目根**回退一级**，不是把这一段删掉。
   *
   * 修前 `src/../a.c` 显示成 `src/a.c`——把一份文件显示成另一份文件的路径，唯一名检查还会
   * 把它与真正的 `src/a.c` 判成重名（后者被改成 `-2`）。阴性对照就是这两条不再同值。
   */
  it('C3.53 `..` 回退一级、越过根夹在根上（不再把它删掉了事）', () => {
    expect(normalizeFileName('src/a/../b.c')).toBe('src/b.c.block.json');
    expect(normalizeFileName('src/../a.c')).toBe('a.c.block.json');
    expect(normalizeFileName('a/../../b.c')).toBe('b.c.block.json');
    expect(normalizeFileName('../../x.c')).toBe('x.c.block.json');
    expect(normalizeFileName('src/./a.c')).toBe('src/a.c.block.json');
    // 阴性：真正的 `src/a.c` 与 `src/../a.c` 不再同值（修前两者都是 `src/a.c`）。
    expect(normalizeFileName('src/../a.c')).not.toBe(normalizeFileName('src/a.c'));
    // 项目记录读回走同一个归一（记录可能来自导入的 JSON 或旧导出）。
    const files = normalizeProjectFiles({
      workspace: '',
      files: [{ fileId: 'f1', name: 'src/../a.c', workspace: '', format: 'json', isEntry: true }],
      format: 'json',
    });
    expect(files.map((file) => file.name)).toEqual(['a.c.block.json']);
  });
});

describe('C3.48：面板的目录口径', () => {
  it('目录里的 .c/.h 一起选进来，非 .c/.h 不读；按目录解析出三份源文件', async () => {
    const source = ref('');
    const fileName = ref('');
    const includeTexts = ref<ReadonlyMap<string, string>>(new Map());
    const intake = useReversedProjectIntake({ source, fileName, includeTexts });
    await intake.onProjectFiles(changeEvent([
      picked('main.c', read('src/main.c'), 'src/main.c'),
      picked('arith.c', read('src/arith.c'), 'src/arith.c'),
      picked('arith.h', read('src/arith.h'), 'src/arith.h'),
      picked('arith.c', read('test/arith.c'), 'test/arith.c'),
      picked('arith.h', read('test/arith.h'), 'test/arith.h'),
      picked('README.txt', 'not C', 'README.txt'),
    ]));
    // 非 .c/.h 连名字都不该进面板。
    expect(intake.projectNames.value).toEqual([
      'src/main.c', 'src/arith.c', 'src/arith.h', 'test/arith.c', 'test/arith.h',
    ]);
    await intake.runAsProject();
    const project = intake.project.value;
    expect(project?.files.map((file) => file.name)).toEqual(['src/main.c', 'src/arith.c', 'test/arith.c']);
    expect(project?.problems).toEqual([]);
    expect(intake.projectPayload()?.kind).toBe('reversed-project');
  });

  it('目录里一个 .c/.h 都没有：给一句提示，不留空面板', async () => {
    const source = ref('');
    const fileName = ref('');
    const includeTexts = ref<ReadonlyMap<string, string>>(new Map());
    const intake = useReversedProjectIntake({ source, fileName, includeTexts });
    await intake.onProjectFiles(changeEvent([picked('README.txt', 'not C', 'README.txt')]));
    expect(intake.projectError.value).toBe('所选目录里没有 .c / .h 文件。');
    expect(intake.projectNames.value).toEqual([]);
  });
});
