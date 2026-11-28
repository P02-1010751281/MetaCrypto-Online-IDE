// @vitest-environment jsdom
/**
 * Falcon SamplerZ 块契约（Falcon Specification v1.2 §3.9.3，Algorithm 15）。
 *
 * 判据分三层，分别给不同的证据：
 *   1. **块签名**：端口名与连接类型、输出类型，与 `BLOCK-IO-CONTRACT.json` 的登记一致；
 *      生成器入口存在，缺一条就说明注册链断了。
 *   2. **跨语言同值**：同一组 `(μ, σ′, randombytes)` 在 JavaScript 与 Python 两侧给出同一个整数。
 *      两个生成器各写一遍实现，共用一处笔误不会同时出现在两边，所以这是差分证据。
 *   3. **规格 Table 3.2 的 16 组已知答案**：期望值来自原文，不是由实现反推。
 *
 * 第 3 层与 `demos/procedures/*.json` 的 demo 断言重叠，但两者不是同一路径：demo 走
 * Blockly 反序列化 + 生成器，这里直接构造块再生成，块签名一改就会先在这里断。
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as englishBlockly from 'blockly/msg/en';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

import '@/blocks/data/number';
import '@/blocks/falcon';
import '@/generators/javascript';
import '@/generators/javascript/falcon';
import '@/generators/python';
import '@/generators/python/falcon';
import { ALL_BLOCK_TYPES } from '@/blocks';
import { FALCON_BLOCK_TYPES } from '@/blocks/falcon';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

const pythonCommand = process.env.CIPHER_CAT_PYTHON ||
  (process.platform === 'win32' ? 'python' : 'python3');

Object.assign(Blockly.Msg, englishBlockly);

/** Falcon v1.2 Table 3.2：16 组 `(μ, σ′, randombytes)` → `z`。 */
const TABLE_3_2 = [
  { mu: '-91.90471153063714', sigma: '1.7037990414754918', rb: '0fc5442ff043d66e91d1eacac64ea5450a22941edc6c', z: -92 },
  { mu: '-8.322564895434937', sigma: '1.7037990414754918', rb: 'f4da0f8d8444d1a77265c2ef6f98bbbb4bee7db8d9b3', z: -8 },
  { mu: '-19.096516109216804', sigma: '1.7035823083824078', rb: 'db47f6d7fb9b19f25c36d6b9334d477a8bc0be68145d', z: -20 },
  { mu: '-11.335543982423326', sigma: '1.7035823083824078', rb: 'ae41b4f5209665c74d00dcc1a8168a7bb516b3190cb42c1ded26cd52aed770eca7dd334e0547bcc3c163ce0b', z: -12 },
  { mu: '7.9386734193997555', sigma: '1.6984647769450156', rb: '31054166c1012780c603ae9b833cec73f2f41ca5807cc89c92158834632f9b1555', z: 8 },
  { mu: '-28.990850086867255', sigma: '1.6984647769450156', rb: '737e9d68a50a06dbbc6477', z: -30 },
  { mu: '-9.071257914091655', sigma: '1.6980782114808988', rb: 'a98ddd14bf0bf22061d632', z: -10 },
  { mu: '-43.88754568839566', sigma: '1.6980782114808988', rb: '3cbf6818a68f7ab9991514', z: -41 },
  { mu: '-58.17435547946095', sigma: '1.7010983419195522', rb: '6f8633f5bfa5d26848668e3d5ddd46958e97630410587c', z: -61 },
  { mu: '-43.58664906684732', sigma: '1.7010983419195522', rb: '272bc6c25f5c5ee53f83c43a361fbc7cc91dc783e20a', z: -46 },
  { mu: '-34.70565203313315', sigma: '1.7009387219711465', rb: '45443c59574c2c3b07e2e1d9071e6d133dbe32754b0a', z: -34 },
  { mu: '-44.36009577368896', sigma: '1.7009387219711465', rb: '6ac116ed60c258e2cbaeab728c4823e6da36e18d08da5d0cc104e21cc7fd1f5ca8d9dbb675266c928448059e', z: -44 },
  { mu: '-21.783037079346236', sigma: '1.6958406126012802', rb: '68163bc1e2cbf3e18e7426', z: -23 },
  { mu: '-39.68827784633828', sigma: '1.6958406126012802', rb: 'd6a1b51d76222a705a0259', z: -40 },
  { mu: '-18.488607061056847', sigma: '1.6955259305261838', rb: 'f0523bfaa8a394bf4ea5c10f842366fde286d6a30803', z: -22 },
  { mu: '-48.39610939101591', sigma: '1.6955259305261838', rb: '87bd87e63374cee62127fc6931104aab64f136a0485b', z: -50 },
] as const;

/**
 * 用 16 组向量各建一个 procedure，返回整段生成代码。
 * 直接写在顶层会被生成器当成语句丢弃，所以包一层函数让表达式成为返回值。
 */
function generateAll(language: 'javascript' | 'python'): string {
  const workspace = new Blockly.Workspace();
  try {
    TABLE_3_2.forEach((vector, index) => {
      const definition = workspace.newBlock('procedures_defreturn');
      definition.setFieldValue(`SamplerZT${index + 1}`, 'NAME');
      const call = workspace.newBlock('falcon_samplerz');
      const bytes = bytesLiteral(language, vector.rb);
      connectValue(workspace, call, 'MU', vector.mu);
      connectValue(workspace, call, 'SIGMA', vector.sigma);
      connectValue(workspace, call, 'RANDOMBYTES', bytes);
      const returnInput = definition.getInput('RETURN')!;
      returnInput.connection!.connect(call.outputConnection!);
    });
    return language === 'javascript'
      ? javascriptGenerator.workspaceToCode(workspace)
      : pythonGenerator.workspaceToCode(workspace);
  } finally {
    workspace.dispose();
  }
}

/** `data_value` 的 NUM 字段按文本写死：字节流写成该语言的字面量。 */
function bytesLiteral(language: 'javascript' | 'python', hex: string): string {
  const bytes = hex.match(/../g)!.map((pair) => `0x${pair}`).join(',');
  return language === 'javascript' ? `Uint8Array.from([${bytes}])` : `bytes([${bytes}])`;
}

function connectValue(
  workspace: Blockly.Workspace,
  block: Blockly.Block,
  inputName: string,
  expression: string,
): void {
  const value = workspace.newBlock('data_value');
  value.setFieldValue(expression, 'NUM');
  block.getInput(inputName)!.connection!.connect(value.outputConnection!);
}

describe('falcon_samplerz 块契约', () => {
  it('登记在 ALL_BLOCK_TYPES 与 FALCON_BLOCK_TYPES 里', () => {
    // 该族现在有三个块：本文件只钉 SamplerZ 的契约，另两个由
    // `falcon-compress-contract.test.ts` 覆盖，这里只断言本块在其中。
    expect(FALCON_BLOCK_TYPES).toContain('falcon_samplerz');
    expect(ALL_BLOCK_TYPES).toContain('falcon_samplerz');
  });

  it('端口与输出类型符合规格约束', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('falcon_samplerz');
      expect(block.outputConnection?.getCheck()).toEqual(['Number']);
      const inputs = block.inputList
        .filter((input) => input.name)
        .map((input) => [input.name, input.connection?.getCheck() ?? null]);
      expect(inputs).toEqual([
        ['MU', ['Number']],
        ['SIGMA', ['Number']],
        ['RANDOMBYTES', ['Bytes']],
      ]);
    } finally {
      workspace.dispose();
    }
  });

  it('两个生成器都注册了该块类型', () => {
    expect(typeof javascriptGenerator.forBlock['falcon_samplerz']).toBe('function');
    expect(typeof pythonGenerator.forBlock['falcon_samplerz']).toBe('function');
  });

  it('JavaScript 侧复现 Table 3.2 的 16 组已知答案', () => {
    const program = generateAll('javascript');
    const driver = TABLE_3_2.map((_, index) => `SamplerZT${index + 1}()`).join(', ');
    const got = new Function(`${program}\nreturn [${driver}];`)() as number[];
    expect(got).toEqual(TABLE_3_2.map((vector) => vector.z));
  });

  it('Python 侧复现 Table 3.2 的 16 组已知答案', () => {
    const program = generateAll('python');
    const driver = TABLE_3_2
      .map((_, index) => `SamplerZT${index + 1}()`)
      .join(', ');
    const printed = execFileSync(pythonCommand, ['-c', `${program}\nprint([${driver}])\n`], {
      encoding: 'utf8',
    }).trim();
    expect(JSON.parse(printed.replaceAll("'", '"'))).toEqual(TABLE_3_2.map((vector) => vector.z));
  });

  it('两侧对同一输入给出同一整数（跨语言差分）', () => {
    const jsProgram = generateAll('javascript');
    const pyProgram = generateAll('python');
    const jsValues = new Function(
      `${jsProgram}\nreturn [${TABLE_3_2.map((_, i) => `SamplerZT${i + 1}()`).join(', ')}];`,
    )() as number[];
    const pyValues = JSON.parse(
      execFileSync(pythonCommand, ['-c', `${pyProgram}\nprint([${TABLE_3_2.map((_, i) => `SamplerZT${i + 1}()`).join(', ')}])\n`], {
        encoding: 'utf8',
      }).trim().replaceAll("'", '"'),
    ) as number[];
    expect(jsValues).toEqual(pyValues);
  });

  it('σ′ 越界时生成代码抛错，而不是返回可疑值', () => {
    const program = generateAll('javascript').replaceAll(
      '1.7037990414754918',
      '2.5',
    );
    expect(() => new Function(`${program}\nreturn SamplerZT1();`)()).toThrow(/sigma/i);
  });
});
