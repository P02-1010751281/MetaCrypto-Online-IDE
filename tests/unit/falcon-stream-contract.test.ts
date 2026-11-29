// @vitest-environment jsdom
/**
 * Falcon 随机流块契约（Falcon v1.2 §3.9.3；Algorithm 15 的流版本，服务于 Algorithm 11
 * `ffSampling` 的 2n 次共享随机流调用）。判据分六层：
 *   1. 块签名：三个块的端口 check、输出类型、两个生成器入口与 `FALCON_STREAM_BLOCK_TYPES`；
 *   2. 算法没改：Table 3.2 的 16 组向量由流版本逐条复现，并与既有 `falcon_samplerz` 严格相等；
 *   3. 游标推进：同一流连续采样，位置严格递增，每步增量等于把剩余字节重放同一采样的消耗量；
 *   4. 阴性对照：`Bytes` 连续两次同值（错误），`RandomStream` 连续两次不同值（正确）；
 *   5. 跨语言逐位相等：同一工作区的 JS/Python 给出同一串整数与游标位置（整数严格相等，无容差）；
 *   6. 耗尽与非法输入：流耗尽、μ 非有限、σ 越界、STREAM 类型不对，两语言都抛错。
 *
 * 注意：拒绝采样的消耗量依赖字节内容，「各步独立测出的消耗量之和」并不恒等于链上位置——
 * 独立测量必须从同一起始偏移取材，第 3 层用「尾部切片重放」实现这件事。
 * 工作区一律用 procedure 探针驱动：`NewStream()` 造流、`Samp(S)` 采样、`Pos(S)` 读游标，
 * 所以「同一条流被多次消费」走的是真实生成代码路径。
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as englishBlockly from 'blockly/msg/en';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

import '@/blocks/data/number';
import '@/blocks/falcon';
import '@/blocks/falcon/stream';
import '@/generators/javascript';
import '@/generators/javascript/falcon';
import '@/generators/javascript/falcon/stream';
import '@/generators/python';
import '@/generators/python/falcon';
import '@/generators/python/falcon/stream';
import { FALCON_STREAM_BLOCK_TYPES } from '@/blocks/falcon/stream';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON ||
  (process.platform === 'win32' ? 'python' : 'python3');
const LANGUAGES = ['javascript', 'python'] as const;
type Language = (typeof LANGUAGES)[number];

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

/** 游标用例的 (μ, σ′) 序列：σ′ 全在 [1.277833697, 1.8205] 内，μ 各不相同。 */
const CHAIN_SPECS = [
  { mu: '0', sigma: '1.8205' },
  { mu: '1.5', sigma: '1.7037990414754918' },
  { mu: '-3.25', sigma: '1.6984647769450156' },
  { mu: '12.75', sigma: '1.6958406126012802' },
  { mu: '-7.125', sigma: '1.7010983419195522' },
] as const;

/** 把 28 字节的模式重复 10 次：足够 5 次采样按序消费，不靠运气凑长度。 */
const CHAIN_HEX = '0fc5442ff043d66e91d1eacac64ea5450a22941edc6c'.repeat(10);

/** 阴性对照用的高熵字节流（SHAKE-256 固定输出；重复模式会让两次采样偶然同值）。 */
const NEG_HEX = '307e81e8352f3758abe2034ebba02fc85fe2a373a735b20a19fb52241f6c763a971946e2b6829a4ed4f9e0f46e571206ee5d69ca3b30469bc50fc2f6085e0d3e632c66bcf2b1aa3a0030e14e5bf0e55262e184643e93f370d5155320811d42fa4c898c4fb3dadba8f8cb2524dec377e5ebf85064bf51c17ad8eeefab5b0f68e16af869c296d40404f2d02a8de2852588f5c619ffba035879de9608c4d674742e3d130399a0e535142e2d879c19b85d24a37053cde800909b5d6c40b7340aedebdba91e4a70c766d42c5e736da10f5cbc8af619f1a90c394cc97bad88538f21eecfbcf9b2fd9eaafa6f479238225693f52dc231e7eac736ff0d415d6a872830ad99a95e29c2729639363b9b3a92d1de9179eed3bc52fafefc4c6908248ac49cca9edc6364658553264ed2a60a73854b860fc2b8bc86c9d3567e9478812d74234eda74b4c4a23ce12be2e5e5da5741c02ce8ccf6805f0fc69a63bdd1ace5fecf78ad122cc2150524c3dfa26635717260971cdfaf961cf150419a3cadb5c559d6ea3c7bc0e3ddda48ad878caa18892c569a';

/** `data_value` 的 NUM 字段按文本写死：字节流写成该语言的字面量。 */
function bytesLiteral(language: Language, hex: string): string {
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

function codeOf(workspace: Blockly.Workspace, language: Language): string {
  return language === 'javascript'
    ? javascriptGenerator.workspaceToCode(workspace)
    : pythonGenerator.workspaceToCode(workspace);
}

/**
 * 建一个 `procedures_defreturn`；`param` 给出时加同名参数并返回指向它的 `variables_get`
 * （变量输出无类型，任意表达式都能喂给 STREAM 端口）。
 */
function makeReturnDef(
  workspace: Blockly.Workspace,
  name: string,
  param?: string,
): { def: Blockly.Block; getter: Blockly.Block | null } {
  const def = workspace.newBlock('procedures_defreturn');
  def.setFieldValue(name, 'NAME');
  if (!param) return { def, getter: null };
  def.loadExtraState!({ params: [{ name: param, id: '' }] });
  const variable = workspace.getVariableMap().getVariable(param, '')!;
  const getter = workspace.newBlock('variables_get');
  getter.setFieldValue(variable.getId(), 'VAR');
  return { def, getter };
}

function makeStreamNew(
  workspace: Blockly.Workspace,
  hex: string,
  language: Language,
): Blockly.Block {
  const block = workspace.newBlock('falcon_stream_new');
  connectValue(workspace, block, 'DATA', bytesLiteral(language, hex));
  return block;
}

/** 无参 procedure：返回一条新建的流。 */
function addNewStreamDef(
  workspace: Blockly.Workspace,
  hex: string,
  language: Language,
): void {
  const { def } = makeReturnDef(workspace, 'NewStream');
  def
    .getInput('RETURN')!
    .connection!.connect(makeStreamNew(workspace, hex, language).outputConnection!);
}

/** `Samp{i}(S)` 与 `Pos(S)`：采样序列固定为 CHAIN_SPECS。 */
function addChainProbes(workspace: Blockly.Workspace): void {
  CHAIN_SPECS.forEach((spec, index) => {
    const { def, getter } = makeReturnDef(workspace, `Samp${index + 1}`, `A${index + 1}`);
    const call = workspace.newBlock('falcon_samplerz_stream');
    connectValue(workspace, call, 'MU', spec.mu);
    connectValue(workspace, call, 'SIGMA', spec.sigma);
    call.getInput('STREAM')!.connection!.connect(getter!.outputConnection!);
    def.getInput('RETURN')!.connection!.connect(call.outputConnection!);
  });
  const { def, getter } = makeReturnDef(workspace, 'Pos', 'P');
  const pos = workspace.newBlock('falcon_stream_position');
  pos.getInput('STREAM')!.connection!.connect(getter!.outputConnection!);
  def.getInput('RETURN')!.connection!.connect(pos.outputConnection!);
}

function buildChainProgram(language: Language): string {
  const workspace = new Blockly.Workspace();
  try {
    addNewStreamDef(workspace, CHAIN_HEX, language);
    addChainProbes(workspace);
    return codeOf(workspace, language);
  } finally {
    workspace.dispose();
  }
}

/** 同一份工作区：`NewStream()` 的字节由工作区变量 DATA 提供，两个生成器各生成一次。 */
function buildSharedChainWorkspace(): Blockly.Workspace {
  const workspace = new Blockly.Workspace();
  const variable = workspace.getVariableMap().createVariable('DATA');
  const getter = workspace.newBlock('variables_get');
  getter.setFieldValue(variable.getId(), 'VAR');
  const { def } = makeReturnDef(workspace, 'NewStream');
  const streamNew = workspace.newBlock('falcon_stream_new');
  streamNew.getInput('DATA')!.connection!.connect(getter.outputConnection!);
  def.getInput('RETURN')!.connection!.connect(streamNew.outputConnection!);
  addChainProbes(workspace);
  return workspace;
}

/** 每步之后把「剩余字节」包成新流，用来独立测量该步的消耗量与取值。 */
function buildTailProgram(language: Language, slices: readonly string[]): string {
  const workspace = new Blockly.Workspace();
  try {
    addChainProbes(workspace);
    slices.forEach((slice, index) => {
      const { def } = makeReturnDef(workspace, `TailStream${index + 1}`);
      def
        .getInput('RETURN')!
        .connection!.connect(makeStreamNew(workspace, slice, language).outputConnection!);
    });
    return codeOf(workspace, language);
  } finally {
    workspace.dispose();
  }
}

/**
 * 16 组向量各建两个探针：`StreamT{i}()` 用流版本（每次新建流），
 * `BytesT{i}()` 用既有 `falcon_samplerz`。
 */
function buildVectorProgram(language: Language): string {
  const workspace = new Blockly.Workspace();
  try {
    TABLE_3_2.forEach((vector, index) => {
      const streamCase = makeReturnDef(workspace, `StreamT${index + 1}`);
      const streamCall = workspace.newBlock('falcon_samplerz_stream');
      connectValue(workspace, streamCall, 'MU', vector.mu);
      connectValue(workspace, streamCall, 'SIGMA', vector.sigma);
      streamCall
        .getInput('STREAM')!
        .connection!.connect(makeStreamNew(workspace, vector.rb, language).outputConnection!);
      streamCase.def.getInput('RETURN')!.connection!.connect(streamCall.outputConnection!);

      const bytesCase = makeReturnDef(workspace, `BytesT${index + 1}`);
      const bytesCall = workspace.newBlock('falcon_samplerz');
      connectValue(workspace, bytesCall, 'MU', vector.mu);
      connectValue(workspace, bytesCall, 'SIGMA', vector.sigma);
      connectValue(workspace, bytesCall, 'RANDOMBYTES', bytesLiteral(language, vector.rb));
      bytesCase.def.getInput('RETURN')!.connection!.connect(bytesCall.outputConnection!);
    });
    return codeOf(workspace, language);
  } finally {
    workspace.dispose();
  }
}

/** 单次采样探针：`NewStream()` + `Samp(S)`，用于耗尽与非法输入。 */
function buildSampleProgram(
  language: Language,
  mu: string,
  sigma: string,
  hex: string,
): string {
  const workspace = new Blockly.Workspace();
  try {
    addNewStreamDef(workspace, hex, language);
    const { def, getter } = makeReturnDef(workspace, 'Samp', 'S');
    const call = workspace.newBlock('falcon_samplerz_stream');
    connectValue(workspace, call, 'MU', mu);
    connectValue(workspace, call, 'SIGMA', sigma);
    call.getInput('STREAM')!.connection!.connect(getter!.outputConnection!);
    def.getInput('RETURN')!.connection!.connect(call.outputConnection!);
    return codeOf(workspace, language);
  } finally {
    workspace.dispose();
  }
}

/** 阴性对照：同一字节流分别用 `Bytes` 与 `RandomStream` 连续采样两次。 */
function buildNegativeControlProgram(language: Language): string {
  const workspace = new Blockly.Workspace();
  try {
    addNewStreamDef(workspace, NEG_HEX, language);
    const { def, getter } = makeReturnDef(workspace, 'Pos', 'P');
    const pos = workspace.newBlock('falcon_stream_position');
    pos.getInput('STREAM')!.connection!.connect(getter!.outputConnection!);
    def.getInput('RETURN')!.connection!.connect(pos.outputConnection!);

    const bytesDef = makeReturnDef(workspace, 'BytesSample');
    const bytesCall = workspace.newBlock('falcon_samplerz');
    connectValue(workspace, bytesCall, 'MU', '0');
    connectValue(workspace, bytesCall, 'SIGMA', '1.8205');
    connectValue(workspace, bytesCall, 'RANDOMBYTES', bytesLiteral(language, NEG_HEX));
    bytesDef.def.getInput('RETURN')!.connection!.connect(bytesCall.outputConnection!);

    const streamDef = makeReturnDef(workspace, 'StreamSample', 'S');
    const streamCall = workspace.newBlock('falcon_samplerz_stream');
    connectValue(workspace, streamCall, 'MU', '0');
    connectValue(workspace, streamCall, 'SIGMA', '1.8205');
    streamCall.getInput('STREAM')!.connection!.connect(streamDef.getter!.outputConnection!);
    streamDef.def.getInput('RETURN')!.connection!.connect(streamCall.outputConnection!);
    return codeOf(workspace, language);
  } finally {
    workspace.dispose();
  }
}

function callList(prefix: string, count: number): string {
  return Array.from({ length: count }, (_, index) => `${prefix}${index + 1}()`).join(', ');
}

/** 执行整段生成代码：JS 走 `return`，Python 走 `print(json.dumps(...))`，结果按 JSON 取回。 */
function execute<T>(
  language: Language,
  program: string,
  statements: readonly string[],
  result: string,
): T {
  const body = statements.join('\n');
  if (language === 'javascript') {
    return new Function(`${program}\n${body}\nreturn ${result};`)() as T;
  }
  const printed = execFileSync(
    pythonCommand,
    ['-c', `import json\n${program}\n${body}\nprint(json.dumps(${result}))\n`],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  ).trim();
  return JSON.parse(printed) as T;
}

/** 期望生成程序抛错；返回错误文本（JS 异常消息 / Python stderr）供断言。 */
function expectFailure(
  language: Language,
  program: string,
  statements: readonly string[],
  result: string,
): string {
  const body = statements.join('\n');
  if (language === 'javascript') {
    try {
      new Function(`${program}\n${body}\nreturn ${result};`)();
    } catch (error) {
      return String((error as Error).message);
    }
    throw new Error('expected the generated JavaScript program to fail');
  }
  try {
    execFileSync(
      pythonCommand,
      ['-c', `import json\n${program}\n${body}\nprint(json.dumps(${result}))\n`],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
  } catch (error) {
    return String((error as { stderr?: unknown }).stderr ?? '');
  }
  throw new Error('expected the generated Python program to fail');
}

Object.assign(Blockly.Msg, englishBlockly);

describe('falcon 随机流块契约', () => {
  it('块 ID 与两个生成器入口都齐全', () => {
    expect(FALCON_STREAM_BLOCK_TYPES).toEqual([
      'falcon_stream_new',
      'falcon_samplerz_stream',
      'falcon_stream_position',
    ]);
    for (const type of FALCON_STREAM_BLOCK_TYPES) {
      expect(typeof javascriptGenerator.forBlock[type]).toBe('function');
      expect(typeof pythonGenerator.forBlock[type]).toBe('function');
    }
  });

  it('三个块的端口与输出类型符合规格', () => {
    const workspace = new Blockly.Workspace();
    try {
      const inputs = (type: string) =>
        workspace
          .newBlock(type)
          .inputList.filter((input) => input.name)
          .map((input) => [input.name, input.connection?.getCheck() ?? null]);
      expect(inputs('falcon_stream_new')).toEqual([['DATA', ['Bytes']]]);
      expect(inputs('falcon_samplerz_stream')).toEqual([
        ['MU', ['Number']],
        ['SIGMA', ['Number']],
        ['STREAM', ['RandomStream']],
      ]);
      expect(inputs('falcon_stream_position')).toEqual([['STREAM', ['RandomStream']]]);

      const output = (type: string) =>
        workspace.newBlock(type).outputConnection?.getCheck() ?? null;
      expect(output('falcon_stream_new')).toEqual(['RandomStream']);
      expect(output('falcon_samplerz_stream')).toEqual(['Number']);
      expect(output('falcon_stream_position')).toEqual(['Number']);
    } finally {
      workspace.dispose();
    }
  });

  it.each(LANGUAGES)('%s：流版本复现 Table 3.2，且与既有 falcon_samplerz 严格相等', (language) => {
    const [streamValues, bytesValues] = execute<[number[], number[]]>(
      language,
      buildVectorProgram(language),
      [],
      `[[${callList('StreamT', 16)}], [${callList('BytesT', 16)}]]`,
    );
    const expected = TABLE_3_2.map((vector) => vector.z);
    expect(streamValues).toEqual(expected);
    expect(bytesValues).toEqual(streamValues);
  });

  it.each(LANGUAGES)('%s：同一流连续采样，位置严格递增且每步增量等于尾部重放', (language) => {
    const decl = language === 'javascript' ? 'var ' : '';
    const push = language === 'javascript' ? 'push' : 'append';
    const lines = [`${decl}isolated = [];`, `${decl}chained = [];`];
    CHAIN_SPECS.forEach((_, index) => {
      const n = index + 1;
      lines.push(
        `${decl}once${n} = NewStream();`,
        `Samp${n}(once${n});`,
        `isolated.${push}(Pos(once${n}));`,
      );
    });
    lines.push(`${decl}shared = NewStream();`);
    CHAIN_SPECS.forEach((_, index) => {
      const n = index + 1;
      lines.push(`chained.${push}(Samp${n}(shared));`, `chained.${push}(Pos(shared));`);
    });
    const [isolated, chained] = execute<[number[], number[]]>(
      language,
      buildChainProgram(language),
      lines,
      '[isolated, chained]',
    );
    const values = chained.filter((_, index) => index % 2 === 0);
    const positions = chained.filter((_, index) => index % 2 === 1);

    positions.forEach((position, index) => {
      expect(position).toBeGreaterThan(index === 0 ? 0 : positions[index - 1]);
    });
    isolated.forEach((consumed) => expect(consumed).toBeGreaterThan(10));

    const slices = positions.map((position, index) =>
      CHAIN_HEX.slice(2 * (index === 0 ? 0 : positions[index - 1])),
    );
    const tailLines = CHAIN_SPECS.map(
      (_, index) => `${decl}tail${index + 1} = TailStream${index + 1}();`,
    );
    const [tailValues, tailPositions] = execute<[number[], number[]]>(
      language,
      buildTailProgram(language, slices),
      tailLines,
      `[[${CHAIN_SPECS.map((_, i) => `Samp${i + 1}(tail${i + 1})`).join(', ')}], ` +
        `[${CHAIN_SPECS.map((_, i) => `Pos(tail${i + 1})`).join(', ')}]]`,
    );
    expect(tailValues).toEqual(values);
    let previous = 0;
    positions.forEach((position, index) => {
      expect(position - previous).toBe(tailPositions[index]);
      previous = position;
    });
  });

  it.each(LANGUAGES)('%s：Bytes 连续两次同值（错误），RandomStream 连续两次不同值（正确）', (language) => {
    const decl = language === 'javascript' ? 'var ' : '';
    const [b1, b2, s1, s2, p1, p2] = execute<number[]>(
      language,
      buildNegativeControlProgram(language),
      [
        `${decl}bytesFirst = BytesSample();`,
        `${decl}bytesSecond = BytesSample();`,
        `${decl}stream = NewStream();`,
        `${decl}first = StreamSample(stream);`,
        `${decl}firstPos = Pos(stream);`,
        `${decl}second = StreamSample(stream);`,
        `${decl}secondPos = Pos(stream);`,
      ],
      '[bytesFirst, bytesSecond, first, second, firstPos, secondPos]',
    );
    expect(b1).toBe(b2);
    expect(p1).toBeGreaterThan(10);
    expect(p2).toBeGreaterThan(p1);
    expect(s1).not.toBe(s2);
  });

  it('跨语言逐位相等：同一工作区生成的 JS 与 Python 给出同一串整数与游标位置', () => {
    const workspace = buildSharedChainWorkspace();
    try {
      const run = (language: Language): [number[], number[]] => {
        const push = language === 'javascript' ? 'push' : 'append';
        const lines = [
          `DATA = ${bytesLiteral(language, CHAIN_HEX)};`,
          'shared = NewStream();',
          'values = [];',
          'positions = [];',
        ];
        CHAIN_SPECS.forEach((_, index) => {
          const n = index + 1;
          lines.push(`values.${push}(Samp${n}(shared));`, `positions.${push}(Pos(shared));`);
        });
        const program =
          language === 'javascript'
            ? javascriptGenerator.workspaceToCode(workspace)
            : pythonGenerator.workspaceToCode(workspace);
        return execute<[number[], number[]]>(language, program, lines, '[values, positions]');
      };
      const js = run('javascript');
      const py = run('python');
      expect(js).toEqual(py);
      expect([js[0].length, js[1].length]).toEqual([CHAIN_SPECS.length, CHAIN_SPECS.length]);
    } finally {
      workspace.dispose();
    }
  });

  it.each(LANGUAGES)('%s：随机流耗尽与非法输入分别抛错', (language) => {
    const nonFinite = language === 'javascript' ? 'Infinity' : 'float("inf")';
    const exhausted = buildSampleProgram(language, '0', '1.8205', '0fc5442ff0');
    expect(expectFailure(language, exhausted, [], '[Samp(NewStream())]')).toMatch(/random stream exhausted/);
    const badMu = buildSampleProgram(language, nonFinite, '1.8205', CHAIN_HEX);
    expect(expectFailure(language, badMu, [], '[Samp(NewStream())]')).toMatch(/mu must be (a )?finite/);
    const badSigma = buildSampleProgram(language, '0', '9.9', CHAIN_HEX);
    expect(expectFailure(language, badSigma, [], '[Samp(NewStream())]')).toMatch(/sigma must lie in/);
    const valid = buildSampleProgram(language, '0', '1.8205', CHAIN_HEX);
    expect(expectFailure(language, valid, [], '[Samp(42)]')).toMatch(/stream must be a Falcon/);
  });
});
