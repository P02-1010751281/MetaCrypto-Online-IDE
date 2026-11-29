// @vitest-environment jsdom
/**
 * Falcon 采样数值表的跨文件同步守卫。
 *
 * `falcon_samplerz`（在 `src/generators/<lang>/falcon/blocks.ts`）与 `falcon_samplerz_stream`
 * （在 `src/generators/<lang>/falcon/stream.ts`）各自内嵌一份 `RCDT` / `COEF` 表——因为两个闭包
 * 是独立的 `provideFunction_`，`blocks.ts` 的那份没有导出、无法直接复用。
 *
 * 现有守卫是「16 组 Table 3.2 向量两块结果相同」，但那只覆盖向量实际走到的表项：
 * 表里未被这些向量命中的项若发生漂移，行为测试看不出来。本文件直接把两张表从**生成代码**
 * 里抽出来逐项比较，覆盖整张表而不只是被采样到的分支。
 *
 * 为什么比对生成代码而不是源码字符串：源码里的表可能被格式化、拆分或调整换行，
 * 而生成代码是两侧运行时真正看到的数值，比对它才等价于「运行时数值一致」。
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as englishBlockly from 'blockly/msg/en';
import { describe, expect, it } from 'vitest';

import '@/blocks/data/number';
import '@/blocks/falcon';
import '@/generators/javascript';
import '@/generators/javascript/falcon';
import '@/generators/javascript/falcon/stream';
import '@/generators/python';
import '@/generators/python/falcon';
import '@/generators/python/falcon/stream';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

Object.assign(Blockly.Msg, englishBlockly);

type Language = 'javascript' | 'python';

/** 把一张表从生成代码里抽成规范化的十进制字符串数组（去掉 JS 的 `n` 后缀）。 */
function extractTable(code: string, name: string): string[] {
  const pattern = new RegExp(name + '\\s*=\\s*\\[([^\\]]*)\\]');
  const match = code.match(pattern);
  if (!match) throw new Error(`生成代码里找不到 ${name} 表`);
  return match[1]
    .split(',')
    .map((item) => item.trim().replace(/n$/, ''))
    .filter((item) => item.length > 0);
}

/**
 * 用工作区真实生成一整个工作区的代码，从而让 `provideFunction_` 把闭包与表写进输出。
 * `placeholder` 用变量获取块顶替，避免依赖字节/流的具体构造。
 */
function generateFullCode(blockType: string, language: Language): string {
  const workspace = new Blockly.Workspace();
  const def = workspace.newBlock('procedures_defreturn');
  def.setFieldValue('probe', 'NAME');
  const block = workspace.newBlock(blockType);
  const number = (value: string): Blockly.Block => {
    const lit = workspace.newBlock('math_number');
    (lit as unknown as { setFieldValue: (v: string, n: string) => void }).setFieldValue(value, 'NUM');
    return lit;
  };
  block.getInput('MU')!.connection!.connect(number('0').outputConnection!);
  block.getInput('SIGMA')!.connection!.connect(number('1.5').outputConnection!);
  const source = blockType === 'falcon_samplerz' ? 'RANDOMBYTES' : 'STREAM';
  // 一个未连接的变量获取块：输出无类型检查，任意端口都能接。
  const variable = workspace.getVariableMap().createVariable('payload');
  const getter = workspace.newBlock('variables_get');
  getter.setFieldValue(variable.getId(), 'VAR');
  block.getInput(source)!.connection!.connect(getter.outputConnection!);
  def.getInput('RETURN')!.connection!.connect(block.outputConnection!);

  const code =
    language === 'javascript'
      ? javascriptGenerator.workspaceToCode(workspace)
      : pythonGenerator.workspaceToCode(workspace);
  workspace.dispose();
  return code;
}

describe('Falcon 采样数值表跨文件同步', () => {
  for (const language of ['javascript', 'python'] as const) {
    it(`${language}：两块的 RCDT / COEF 表逐项相同`, () => {
      const plain = generateFullCode('falcon_samplerz', language);
      const stream = generateFullCode('falcon_samplerz_stream', language);
      // 两侧都必须真的把表写进了生成代码，否则下面的比较会退化成空对空。
      expect(extractTable(plain, 'RCDT').length).toBeGreaterThan(0);
      expect(extractTable(plain, 'COEF').length).toBeGreaterThan(0);
      expect(extractTable(stream, 'RCDT')).toEqual(extractTable(plain, 'RCDT'));
      expect(extractTable(stream, 'COEF')).toEqual(extractTable(plain, 'COEF'));
    });
  }

  it('表长度与原文 Table 3.1 的 18 项 RCDT、13 项 COEF 一致', () => {
    for (const language of ['javascript', 'python'] as const) {
      const code = generateFullCode('falcon_samplerz_stream', language);
      expect(extractTable(code, 'RCDT')).toHaveLength(18);
      expect(extractTable(code, 'COEF')).toHaveLength(13);
    }
  });

  it('阴性对照：把其中一项改坏时，逐项比较会报出差异', () => {
    // 不需要真的改源码：直接在合成串上演示判据有效，证明 toEqual 不是恒真。
    const table = (text: string): string[] => extractTable(`RCDT = [${text}]`, 'RCDT');
    expect(table('1,2,3')).toEqual(table('1,2,3'));
    expect(table('1,2,3')).not.toEqual(table('1,2,4'));
  });
});