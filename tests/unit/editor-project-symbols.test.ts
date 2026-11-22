// @vitest-environment jsdom
/**
 * 打开多文件项目时，项目符号必须在载入画布**之前**登记。
 *
 * 缺口（RESULTS §129.5 最后一条）：`setProjectSymbols` 此前只在生成路径
 * （`generateProjectBundle` → `extractProjectSymbols`）里调用。打开已有项目——深链、
 * 项目列表、刚生成的 C 项目——走的 `applyProject` 不登记，于是 procedure 调用块的
 * NAME 下拉在反序列化时校验取值，别的文件定义的函数回落到画布上第一个已定义过程：
 * 实测 `add_into(a, b)` 变成 `run(a, b)`，生成代码报 `run() takes 0 positional
 * arguments but 2 were given`。这是静默调用另一个函数，比丢语句更糟。
 *
 * 判据用正负对照：同一份记录，清空符号表时 `add_into` 不在画布上（负控制）；
 * 走 `applyProject` 之后它在（修好后的行为）。
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ref } from 'vue';
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/python';
import type { WorkspaceHandle } from '@/components/editor/editor-handles';
import { useEditorFileActions } from '@/components/editor/useEditorFileActions';
import { cProjectToWorkspaces } from '@/services/ai-helper/reverse/c/workspace';
import { getProjectSymbols, setProjectSymbols } from '@/utils/project-context';
import { setActiveProjectFileId } from '@/utils/project-context';
import type { ProjectRecord } from '@/services/projects/ProjectStore';
import { reversedProjectToRecord } from '@/services/ai-helper/reverse/c/project-record';

setLocale(enMessages as unknown as Record<string, string>);

const DIR = 'tests/fixtures/ai-helper-reverse-c/c346/project';
const HEADER = readFileSync(resolve(process.cwd(), DIR, 'arith.h'), 'utf8');
const ARITH = readFileSync(resolve(process.cwd(), DIR, 'arith.c'), 'utf8');
const MAIN = readFileSync(resolve(process.cwd(), DIR, 'main.c'), 'utf8');

/** 一份两文件项目记录：`main.c` 为入口，`arith.c` 提供它调用的三个函数。 */
function record(): ProjectRecord<number> {
  const project = cProjectToWorkspaces(
    [{ name: 'arith.c', text: ARITH }, { name: 'main.c', text: MAIN }],
    { includes: new Map([['arith.h', HEADER]]) },
  );
  return reversedProjectToRecord(project, { name: '测试项目', now: new Date('2026-11-21T00:00:00Z') });
}

/** 只留壳用到的那几个方法：载入走 Blockly 的 JSON 反序列化，与产品同一条路径。 */
function makeEditor(target: Blockly.Workspace): WorkspaceHandle {
  return {
    exportWorkspace: () => '',
    loadWorkspace: (payload, format) => {
      if (format !== 'json') throw new Error(`测试只走 json，收到 ${format}`);
      Blockly.serialization.workspaces.load(JSON.parse(payload), target);
      return true;
    },
    clearWorkspace: () => target.clear(),
    resizeWorkspace: () => {},
    handleFileUpload: async () => false,
    downloadWorkspace: async () => null,
    updateToolbox: () => {},
    refreshBlocks: () => {},
    workspaceRef: null,
  };
}

function callNames(target: Blockly.Workspace): string[] {
  return target
    .getAllBlocks(false)
    .filter((block) => block.type === 'procedures_callnoreturn' || block.type === 'procedures_callreturn')
    .map((block) => String(block.getFieldValue('NAME')));
}

describe('打开多文件项目：载入前登记项目符号', () => {
  it('负控制：符号表为空时 add_into 被回落成画布上第一个过程', () => {
    setProjectSymbols([]);
    setActiveProjectFileId('');
    const target = new Blockly.Workspace();
    // 不经过 applyProject：直接载入入口文件，符号表还是空的。
    Blockly.serialization.workspaces.load(JSON.parse(record().files![1].workspace), target);
    expect(callNames(target)).not.toContain('add_into');
    expect(callNames(target).length).toBeGreaterThan(0);
    target.dispose();
  });

  it('载入入口文件后补一次画布刷新：状态栏积木数不会停在 0', () => {
    setProjectSymbols([]);
    const target = new Blockly.Workspace();
    const switched: string[] = [];
    const actions = useEditorFileActions({
      editor: ref(makeEditor(target)),
      markFilesChanged: () => {},
      notify: () => {},
      afterWorkspaceSwitch: () => switched.push('switch'),
    });
    const rec = record();
    const entry = actions.applyProject(rec);
    // applyProject 只登记文件清单与符号，不载入画布 → 此时不该刷新（画布还是旧的）。
    expect(switched).toEqual([]);
    expect(actions.loadProjectWorkspace(String(entry.workspace), entry.format ?? 'json')).toBe(true);
    expect(switched).toEqual(['switch']);
    target.dispose();
  });

  it('applyProject 之后符号就位，同一份入口文件载入后 add_into 保持原名', () => {
    setProjectSymbols([]);
    const target = new Blockly.Workspace();
    const actions = useEditorFileActions({
      editor: ref(makeEditor(target)),
      markFilesChanged: () => {},
      notify: () => {},
    });
    const rec = record();
    const entry = actions.applyProject(rec);
    expect(entry.format).toBe('json');
    const names = getProjectSymbols().map((symbol) => symbol.name);
    expect(names).toEqual(expect.arrayContaining(['add_into', 'dot', 'take8', 'run']));

    // 壳里真正的载入动作：与 useEditorProject 一样拿 applyProject 的返回值装画布。
    expect(actions.files.value.map((file) => file.name)).toEqual(['arith.c.block.json', 'main.c.block.json']);
    // 夹具是库样式（没有 `main`），入口按规则退回第一个源文件。
    expect(rec.entryFileId).toBe('file-c0');
    const shell = makeEditor(target);
    expect(shell.loadWorkspace(String(entry.workspace), entry.format ?? 'json')).toBe(true);
    // 入口是 arith.c（库样式），跨文件调用在 main.c：切到那份文件时符号表已经就位。
    target.clear();
    const callsFile = rec.files?.find((file) => file.name === 'main.c.block.json');
    expect(shell.loadWorkspace(String(callsFile?.workspace), 'json')).toBe(true);
    expect(callNames(target)).toContain('add_into');
    target.dispose();
  });
});
