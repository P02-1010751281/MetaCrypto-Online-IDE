// @vitest-environment jsdom
/**
 * C3.47 切片：面板的「项目口径」状态与动作（`useReversedProjectIntake`）。
 *
 * 判据钉的是面板与判据内核之间的那段缝：
 *   1. **主文件也算一个源文件**：从单入口路由过来时正文已在面板里，用户不必再选一遍；
 *   2. **`.h` 只进上下文**：与单文件口径的附带包含合并后喂给解析器，不产出 block 文件；
 *   3. **跨文件调用不缺**：项目口径下 `main.c` 调 `arith.c` 的函数不再记「没有定义」；
 *   4. **零块不给载荷**：与单文件「零块不能载入」同一条纪律；载荷带 `kind`，壳层据此写库。
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ref } from 'vue';
import { describe, expect, it } from 'vitest';

import { useReversedProjectIntake } from '@/components/ai-helper/useReversedProjectIntake';
import type { PickedFile } from '@/services/ai-helper/picked-files';

const DIR = 'tests/fixtures/ai-helper-reverse-c/c346/project';
const read = (name: string): string => readFileSync(resolve(process.cwd(), DIR, name), 'utf8');

function picked(name: string, text: string): PickedFile {
  return { name, size: text.length, text: async () => text };
}

/** 只造面板用到的那两个字段：`files` 与 `value`。 */
function changeEvent(files: PickedFile[]): Event {
  return { target: { files, value: 'picked' } } as unknown as Event;
}

function setup(mainText = '') {
  const source = ref(mainText);
  const fileName = ref(mainText ? 'main.c' : '');
  const includeTexts = ref<ReadonlyMap<string, string>>(new Map());
  const intake = useReversedProjectIntake({ source, fileName, includeTexts });
  return { intake, source, fileName, includeTexts };
}

describe('C3.47：面板的项目口径', () => {
  it('主文件 + 选中的 .c 一起进项目，.h 只作上下文', async () => {
    const { intake } = setup(read('main.c'));
    await intake.onProjectFiles(changeEvent([picked('arith.c', read('arith.c')), picked('arith.h', read('arith.h'))]));
    expect(intake.projectNames.value).toEqual(['arith.c', 'arith.h']);
    await intake.runAsProject();

    const project = intake.project.value;
    expect(project?.files.map((file) => file.name)).toEqual(['main.c', 'arith.c']);
    expect(project?.problems).toEqual([]);
    expect(intake.projectBlocks.value).toBeGreaterThan(0);
    // 跨文件调用按项目符号承接：main.c 不再记「调用的函数没有定义」。
    const unknown = (project?.files[0].state.diagnostics ?? [])
      .filter((diag) => (diag.detail ?? '').includes('在本翻译单元里没有定义'));
    expect(unknown).toEqual([]);
    expect(project?.symbols.map((symbol) => symbol.name)).toEqual(
      expect.arrayContaining(['add_into', 'dot', 'take8', 'run']),
    );
  });

  it('载荷带 kind，壳层据此写库 + 导航；没有结果时不给载荷', async () => {
    const { intake } = setup();
    expect(intake.projectPayload()).toBeNull();
    await intake.runAsProject();
    expect(intake.projectError.value).not.toBe('');
    expect(intake.projectPayload()).toBeNull();

    await intake.onProjectFiles(changeEvent([picked('arith.c', read('arith.c'))]));
    await intake.runAsProject();
    const payload = intake.projectPayload();
    expect(payload?.kind).toBe('reversed-project');
    expect(payload?.project.files.map((file) => file.name)).toEqual(['arith.c']);
  });

  it('单入口带来的 .c 也算项目源文件，不必再选一遍', async () => {
    const { intake } = setup(read('main.c'));
    intake.seedProjectCompanions([
      { name: 'arith.c', text: read('arith.c') },
      { name: 'arith.h', text: read('arith.h') },
    ]);
    await intake.runAsProject();
    expect(intake.project.value?.files.map((file) => file.name)).toEqual(['main.c', 'arith.c']);
    expect(intake.project.value?.problems).toEqual([]);
  });

  it('重置会同时清掉结果与错误：面板回到没有解析过的状态', async () => {
    const { intake } = setup(read('main.c'));
    await intake.onProjectFiles(changeEvent([picked('arith.c', read('arith.c')), picked('arith.h', read('arith.h'))]));
    await intake.runAsProject();
    expect(intake.project.value).not.toBeNull();
    intake.resetProject();
    expect(intake.project.value).toBeNull();
    expect(intake.projectError.value).toBe('');
    expect(intake.projectPayload()).toBeNull();
  });
});
