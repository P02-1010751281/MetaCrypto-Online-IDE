// @vitest-environment node
/**
 * 与参考实现（`algorand/falcon`，官方实现派生）的互操作契约。
 *
 * 夹具由参考实现生成（见 `tests/fixtures/falcon-reference/README.md`）：
 * 参考实现的密钥材料、公开钥编码与压缩签名。这里断言两件事：
 *
 *   1. 参考实现签出的名字**能被本项目的 `falcon_verify` 接受**——跨实现互验，
 *      不依赖任何本项目自产的密钥或签名；
 *   2. 用参考实现的密钥材料，本项目签出的签名能被本项目 `falcon_verify` 接受
 *      （证明 `falcon_sign` 读得懂外来私钥、写得出标准格式）。
 *
 * 「本项目签名被官方 `falcon_verify` 接受」这一步要编译参考实现，无法在 CI 里跑；
 * 实测结论记录在 `docs/standards/falcon-v1.2/10-sign.md`。
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as englishBlockly from 'blockly/msg/en';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import '@/blocks/data/number';
import '@/blocks/falcon/blocks';
import '@/blocks/falcon/ffsampling';
import '@/blocks/falcon/fft-forward';
import '@/blocks/falcon/keygen';
import '@/blocks/falcon/ldl';
import '@/blocks/falcon/sign';
import '@/blocks/falcon/stream';
import '@/blocks/falcon/verify';
import '@/generators/javascript';
import '@/generators/javascript/falcon/basesampler';
import '@/generators/javascript/falcon/berexp';
import '@/generators/javascript/falcon/bigpoly';
import '@/generators/javascript/falcon/blocks';
import '@/generators/javascript/falcon/ffsampling';
import '@/generators/javascript/falcon/fft';
import '@/generators/javascript/falcon/fft-forward';
import '@/generators/javascript/falcon/ldl';
import '@/generators/javascript/falcon/ntrugen';
import '@/generators/javascript/falcon/ntrusolve';
import '@/generators/javascript/falcon/reduce';
import '@/generators/javascript/falcon/reduce-fast';
import '@/generators/javascript/falcon/rns';
import '@/generators/javascript/falcon/sign';
import '@/generators/javascript/falcon/stream';
import '@/generators/javascript/falcon/verify';
import { javascriptGenerator } from 'blockly/javascript';

Object.assign(Blockly.Msg, englishBlockly);

const Q = 12289;
const FIXTURES = resolve(process.cwd(), 'tests/fixtures/falcon-reference');

interface ReferenceFixture {
  logn: number;
  n: number;
  msg: string;
  f: number[];
  g: number[];
  F: number[];
  G: number[];
  h: number[];
  pk: string;
  sig: string;
}

/** Table 3.3 的两档标准参数：σ 与 ⌊β²⌋。 */
const STANDARD: Record<number, { sigma: number; bound: number; slen: number }> = {
  512: { sigma: 165.736617183, bound: 34034726, slen: 5000 },
  1024: { sigma: 168.388571447, bound: 70265242, slen: 9912 },
};

interface Helpers {
  text(expression: string): Blockly.Block;
  stream(bytes: number): Blockly.Block;
}

function program(build: (workspace: Blockly.Workspace, helpers: Helpers) => Blockly.Block): string {
  const workspace = new Blockly.Workspace();
  try {
    const definition = workspace.newBlock('procedures_defreturn');
    definition.setFieldValue('probe', 'NAME');
    const helpers: Helpers = {
      text: (expression) => {
        const block = workspace.newBlock('data_value');
        block.setFieldValue(expression, 'NUM');
        return block;
      },
      stream: (bytes) => {
        const block = workspace.newBlock('falcon_stream_new');
        block.getInput('DATA')!.connection!.connect(helpers.text(`__bytes(${bytes})`).outputConnection!);
        return block;
      },
    };
    const result = build(workspace, helpers);
    definition.getInput('RETURN')!.connection!.connect(result.outputConnection!);
    return (
      'function __bytes(n) { return __shake(n); }\n' +
      'function __hex(s) { return new Uint8Array(s.match(/../g).map(function (b) { return parseInt(b, 16); })); }\n' +
      javascriptGenerator.workspaceToCode(workspace)
    );
  } finally {
    workspace.dispose();
  }
}

const shakeBytes = (bytes: number): Uint8Array =>
  new Uint8Array(createHash('shake256', { outputLength: bytes }).update('falcon-interop-test').digest());

const run = (code: string): unknown =>
  new Function('__shake', `${code}\nreturn probe();`)((bytes: number) => shakeBytes(bytes));

function loadFixture(n: number): ReferenceFixture {
  return JSON.parse(readFileSync(resolve(FIXTURES, `reference-${n}.json`), 'utf8')) as ReferenceFixture;
}

function verify(fixture: ReferenceFixture, signatureHex: string): boolean {
  const params = STANDARD[fixture.n];
  return run(program((w, h) => {
    const block = w.newBlock('falcon_verify');
    const connect = (port: string, expression: string): void => {
      block.getInput(port)!.connection!.connect(h.text(expression).outputConnection!);
    };
    connect('MSG', JSON.stringify(fixture.msg));
    connect('SIG', `__hex("${signatureHex}")`);
    connect('PK', JSON.stringify(fixture.h));
    connect('BOUND', String(params.bound));
    connect('Q', String(Q));
    connect('N', String(fixture.n));
    return block;
  })) as boolean;
}

describe.each([512, 1024])('参考实现互操作（n = %i）', (n) => {
  const fixture = loadFixture(n);
  const params = STANDARD[n];

  it('官方实现签出的签名被本项目的 falcon_verify 接受', () => {
    expect(fixture.n).toBe(n);
    expect(verify(fixture, fixture.sig)).toBe(true);
  }, 900_000);

  it('用官方密钥材料签名，本项目 verify 接受（sign 读得懂外来私钥、写得出标准格式）', () => {
    const sk = JSON.stringify([...fixture.f, ...fixture.g, ...fixture.F, ...fixture.G, ...fixture.h]);
    const gram = run(program((w, h) => {
      const block = w.newBlock('falcon_gram');
      block.getInput('SK')!.connection!.connect(h.text(sk).outputConnection!);
      block.getInput('N')!.connection!.connect(h.text(String(n)).outputConnection!);
      return block;
    })) as number[];
    const tree = run(program((w, h) => {
      const block = w.newBlock('falcon_ffldl');
      block.getInput('G00')!.connection!.connect(h.text(JSON.stringify(gram.slice(0, 2 * n))).outputConnection!);
      block.getInput('G10')!.connection!.connect(h.text(JSON.stringify(gram.slice(2 * n, 4 * n))).outputConnection!);
      block.getInput('G11')!.connection!.connect(h.text(JSON.stringify(gram.slice(4 * n, 6 * n))).outputConnection!);
      return block;
    })) as number[];
    const signature = run(program((w, h) => {
      const block = w.newBlock('falcon_sign');
      const connect = (port: string, expression: string): void => {
        block.getInput(port)!.connection!.connect(h.text(expression).outputConnection!);
      };
      connect('MSG', JSON.stringify(fixture.msg));
      connect('SK', sk);
      connect('TREE', JSON.stringify(tree));
      connect('SIGMA', String(params.sigma));
      connect('BOUND', String(params.bound));
      connect('SLEN', String(params.slen));
      connect('Q', String(Q));
      connect('N', String(n));
      block.getInput('STREAM')!.connection!.connect(h.stream(20_000_000).outputConnection!);
      return block;
    })) as Uint8Array;
    expect(signature).toHaveLength(n === 512 ? 666 : 1280);
    expect(verify(fixture, Buffer.from(signature).toString('hex'))).toBe(true);
  }, 900_000);
});
