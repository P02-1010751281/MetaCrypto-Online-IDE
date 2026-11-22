// @vitest-environment jsdom
/**
 * C3.50 收尾：入口面板的「附带文件 + 目录导入」状态拆成组合函数后的等价性。
 *
 * 这段逻辑原先长在 `IntakePanel.vue` 里（越过 500 行约定），拆出去时行为必须逐字不变。
 * 真浏览器验收在 `.gate-logs/c350/browser.mjs`；这里钉的是拆开后仍成立的判据：
 *
 *   1. **目录导入**：主文件进输入框、其余（含头文件与别的 `.c`）按相对路径进附带文件，
 *      开关自动落到「代码」；
 *   2. **换主文件**（C3.50）：输入框换成点的那一份，原主文件回到附带文件；点当前这份是
 *      空操作，不洗掉手改的正文；
 *   3. **只有头文件**：报一句、停住，不把空正文塞进输入框；
 *   4. **附带文件只在代码线露出**：判据与合并层同一条（`hasLocalInclude`）。
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { ref } from 'vue';

import { useIntakePickedFiles } from '@/components/ai-helper/useIntakePickedFiles';
import { loadUIMessages } from '@/composables/locale';
import type { IntakeKind } from '@/services/ai-helper/intake';

const DIR = 'tests/fixtures/ai-helper-reverse-c/c348/project';
const read = (name: string): string => readFileSync(resolve(process.cwd(), DIR, name), 'utf8');

const MAIN = read('src/main.c');
const ARITH_C = read('src/arith.c');
const ARITH_H = read('src/arith.h');
const DECOY_C = read('test/arith.c');

/** 真浏览器交进来的是 `File`：目录选择的相对路径在 `webkitRelativePath` 上。 */
function pickedFile(webkitRelativePath: string, text: string) {
  return {
    name: webkitRelativePath.slice(webkitRelativePath.lastIndexOf('/') + 1),
    webkitRelativePath,
    size: text.length,
    text: async () => text,
  };
}

/** `onDirectory` / `onIncludeFiles` 只读 `event.target.files` 并清空 `value`。 */
function fileEvent(files: ReturnType<typeof pickedFile>[]): Event {
  return { target: { files, value: '' } } as unknown as Event;
}

function setup() {
  const source = ref('');
  const fileName = ref('');
  const chosen = ref<IntakeKind | null>(null);
  const kind = ref<IntakeKind>('unknown');
  const error = ref('');
  const picked = useIntakePickedFiles({ source, fileName, chosen, kind, error });
  return { source, fileName, chosen, kind, error, ...picked };
}

beforeAll(async () => {
  // `ui()` 在语言包未加载时退回键名；断文案前先加载中文包。
  await loadUIMessages('zh-hans');
});

describe('C3.50：目录导入落到输入框与附带文件', () => {
  it('主文件进输入框，其余按相对路径进附带文件，开关落到代码', async () => {
    const panel = setup();
    await panel.onDirectory(fileEvent([
      pickedFile('project/test/arith.c', DECOY_C),
      pickedFile('project/src/main.c', MAIN),
      pickedFile('project/src/arith.c', ARITH_C),
      pickedFile('project/src/arith.h', ARITH_H),
    ]));

    // 展示口径：`main.*` 优先，与 FileList 顺序无关。
    expect(panel.fileName.value).toBe('project/src/main.c');
    expect(panel.source.value).toBe(MAIN);
    expect(panel.chosen.value).toBe('code');
    expect(panel.error.value).toBe('');

    expect(panel.includeNames.value).toEqual([
      'project/test/arith.c',
      'project/src/arith.c',
      'project/src/arith.h',
    ]);
    // 路由载荷：名字 + 正文成对给，顺序就是读到的顺序。
    expect(panel.companions.value.map((item) => item.name)).toEqual(panel.includeNames.value);
    expect(panel.companions.value[2]).toEqual({ name: 'project/src/arith.h', text: ARITH_H });

    // 清单读数：圆片只列源文件（头文件不产出 block 文件）。
    expect(panel.directory.value?.count).toBe(4);
    expect(panel.directory.value?.sources).toEqual([
      'project/test/arith.c',
      'project/src/main.c',
      'project/src/arith.c',
    ]);
  });

  it('只有头文件：报一句、停住，输入框保持空', async () => {
    const panel = setup();
    panel.source.value = '旧正文';
    panel.fileName.value = 'old.c';

    await panel.onDirectory(fileEvent([pickedFile('inc/arith.h', ARITH_H)]));

    expect(panel.error.value).toBe('目录里没有 .c 源文件：按项目解析至少需要一个 .c，.h 只作上下文。');
    expect(panel.source.value).toBe('');
    expect(panel.fileName.value).toBe('');
    expect(panel.directory.value).toBeNull();
  });
});

describe('C3.50：在清单里改指主文件', () => {
  it('输入框换成点的那一份，原主文件回到附带文件', async () => {
    const panel = setup();
    await panel.onDirectory(fileEvent([
      pickedFile('project/src/main.c', MAIN),
      pickedFile('project/test/arith.c', DECOY_C),
      pickedFile('project/src/arith.h', ARITH_H),
    ]));

    panel.pickMain('project/test/arith.c');

    expect(panel.fileName.value).toBe('project/test/arith.c');
    expect(panel.source.value).toBe(DECOY_C);
    expect(panel.includeNames.value).toEqual(['project/src/main.c', 'project/src/arith.h']);
    expect(panel.companions.value[0]).toEqual({ name: 'project/src/main.c', text: MAIN });
    // 入口判据不该被换指带动：清单不变，仍报 3 份。
    expect(panel.directory.value?.count).toBe(3);
  });

  it('点当前这一份是空操作：不洗掉手改的正文', async () => {
    const panel = setup();
    await panel.onDirectory(fileEvent([
      pickedFile('project/src/main.c', MAIN),
      pickedFile('project/src/arith.c', ARITH_C),
    ]));
    panel.source.value = 'int 手改过;';

    panel.pickMain('project/src/main.c');

    expect(panel.source.value).toBe('int 手改过;');
    expect(panel.includeNames.value).toEqual(['project/src/arith.c']);
  });

  it('头文件与清单外的路径退回默认口径，与没点过逐字相同', async () => {
    const panel = setup();
    await panel.onDirectory(fileEvent([
      pickedFile('project/src/main.c', MAIN),
      pickedFile('project/src/arith.c', ARITH_C),
    ]));

    panel.pickMain('project/src/arith.h');
    expect(panel.fileName.value).toBe('project/src/main.c');
    panel.pickMain('project/nope.c');
    expect(panel.fileName.value).toBe('project/src/main.c');
    expect(panel.source.value).toBe(MAIN);
  });
});

describe('C3.11：附带文件一行只在代码线露出', () => {
  it('判据与合并层同一条：代码线 + 双引号包含', () => {
    const panel = setup();
    panel.source.value = '#include "arith.h"\nint main(void) { return 0; }';
    expect(panel.needsIncludes.value).toBe(false); // 还没判成代码（unknown）

    panel.kind.value = 'code';
    expect(panel.needsIncludes.value).toBe(true);

    panel.kind.value = 'doc';
    expect(panel.needsIncludes.value).toBe(false);

    // 尖括号包含由系统头文件承担，不带正文过去。
    panel.kind.value = 'code';
    panel.source.value = '#include <stdint.h>\nint main(void) { return 0; }';
    expect(panel.needsIncludes.value).toBe(false);
  });

  it('手动选附带文件：按文件名建表，路由载荷与选择顺序一致', async () => {
    const panel = setup();
    await panel.onIncludeFiles(fileEvent([
      pickedFile('arith.h', ARITH_H),
      pickedFile('arith.c', ARITH_C),
    ]));

    expect(panel.includeNames.value).toEqual(['arith.h', 'arith.c']);
    expect(panel.companions.value.map((item) => item.name)).toEqual(['arith.h', 'arith.c']);
    expect(panel.error.value).toBe('');
  });

  it('附带文件超过 8 个：报「附带文件」口径，数字是 8 而不是项目目录的 64', async () => {
    const panel = setup();
    const files = Array.from({ length: 9 }, (_unused, index) => (
      pickedFile(`inc/f${index}.c`, `int v${index};`)
    ));
    await panel.onIncludeFiles(fileEvent(files));

    expect(panel.includeNames.value).toHaveLength(8);
    expect(panel.error.value).toBe('最多读 8 个附带文件，另有 1 个未读取：inc/f8.c。');
    expect(panel.error.value).toContain('附带文件');
  });

  it('目录导入超过 64 个：报项目文件口径，数字是 64', async () => {
    const panel = setup();
    const files = Array.from({ length: 65 }, (_unused, index) => (
      pickedFile(`project/src/f${index}.c`, `int v${index};`)
    ));
    await panel.onDirectory(fileEvent(files));

    expect(panel.includeNames.value).toHaveLength(63);
    expect(panel.error.value).toBe('最多读 64 个文件，另有 1 个未读取：project/src/f64.c。');
    expect(panel.error.value).not.toContain('附带文件');
  });

  it('清空：换主文件/重新选文件时旧清单不残留', async () => {
    const panel = setup();
    await panel.onIncludeFiles(fileEvent([pickedFile('arith.h', ARITH_H)]));
    expect(panel.includeNames.value).toEqual(['arith.h']);

    panel.clearIncludes();
    expect(panel.includeNames.value).toEqual([]);
    expect(panel.directory.value).toBeNull();
  });
});
