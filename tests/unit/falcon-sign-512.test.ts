// @vitest-environment node
/**
 * Falcon Sign / Verify 在 Falcon-512 真实度数（n = 512）上的端到端契约。
 *
 * 为什么单列一个文件：`falcon-sign-contract.test.ts` 用 n = 4，那里的树很浅、签名系数也小，
 * 曾让一个真实缺陷藏了很久——`falcon_ffsampling` 把 `(t1 − z1) ⊙ ℓ` 写成了**实分量逐项相乘**，
 * 而 ℓ 是复值；误差随递归深度累积，n = 512 时 `‖s‖²` 被抬到 `⌊β²⌋` 的 30 倍以上，
 * 而 n = 4 只有 0.9 倍左右，宽松的界盖住了它。本文件用标准给出的真实 `⌊β²⌋` 钉住这条。
 *
 * 判据：
 *   - 结构：1 + 40 + slen/8 字节，头字节 = 0x30 | log2(n)；
 *   - 端到端：签名被 `falcon_verify` 接受（verify 独立重算 `s1 = c − s2·h mod q` 与 `‖(s1,s2)‖²`）；
 *   - 篡改：改动压缩串一位后 verify 拒绝。
 *
 * `⌊β²⌋ = 34034726` 是 Falcon-512 的标准接受界（`β = τsig·σ·√(2n)`，τsig = 1.1、σ = 165.736617183），
 * 与参考实现的参数表一致；这里不为了过测试而放宽松。
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as englishBlockly from 'blockly/msg/en';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import '@/blocks/data/number';
import '@/blocks/falcon/blocks';
import '@/blocks/falcon/ffsampling';
import '@/blocks/falcon/fft-forward';
import '@/blocks/falcon/keygen';
import '@/blocks/falcon/ldl';
import '@/blocks/falcon/sign';
import '@/blocks/falcon/verify';
import '@/blocks/falcon/stream';
import '@/generators/javascript';
import '@/generators/javascript/falcon/blocks';
import '@/generators/javascript/falcon/keygen';
import '@/generators/javascript/falcon/ldl';
import '@/generators/javascript/falcon/ntrugen';
import '@/generators/javascript/falcon/ntrusolve';
import '@/generators/javascript/falcon/stream';
import '@/generators/javascript/falcon/fft';
import '@/generators/javascript/falcon/fft-forward';
import '@/generators/javascript/falcon/bigpoly';
import '@/generators/javascript/falcon/rns';
import '@/generators/javascript/falcon/reduce';
import '@/generators/javascript/falcon/reduce-fast';
import '@/generators/javascript/falcon/basesampler';
import '@/generators/javascript/falcon/berexp';
import '@/generators/javascript/falcon/ffsampling';
import '@/generators/javascript/falcon/sign';
import '@/generators/javascript/falcon/verify';
import { javascriptGenerator } from 'blockly/javascript';

Object.assign(Blockly.Msg, englishBlockly);

const Q = 12289;
const N = 512;
const BOUND = 34034726;
const SIGMA = 165.736617183;
const SLEN = 6400;
const SEED = 'falcon-sign-512-e2e';
const MESSAGE = 'falcon n512 end-to-end';

/** 随机流：同一 seed 的 SHAKE-256，长度按 n = 512 的过滤重试量给足。 */
const shakeBytes = (bytes: number): Uint8Array =>
  new Uint8Array(createHash('shake256', { outputLength: bytes }).update(SEED).digest());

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

const run = (code: string): unknown =>
  new Function('__shake', `${code}\nreturn probe();`)((n: number) => shakeBytes(n));

/** 只算一次：keygen → gram → ffldl 的产物在三个用例间共享。 */
interface Fixture {
  sk: string;
  tree: string;
  pk: string;
  signature: Uint8Array;
}

let fixture: Fixture | undefined;

function buildFixture(): Fixture {
  const key = run(program((w, h) => {
    const block = w.newBlock('falcon_keygen');
    block.getInput('N')!.connection!.connect(h.text(String(N)).outputConnection!);
    block.getInput('Q')!.connection!.connect(h.text(String(Q)).outputConnection!);
    block.getInput('STREAM')!.connection!.connect(h.stream(80_000_000).outputConnection!);
    return block;
  })) as bigint[];
  const values = key.map(Number);
  const sk = JSON.stringify(values);

  const gram = run(program((w, h) => {
    const block = w.newBlock('falcon_gram');
    block.getInput('SK')!.connection!.connect(h.text(sk).outputConnection!);
    block.getInput('N')!.connection!.connect(h.text(String(N)).outputConnection!);
    return block;
  })) as number[];
  const tree = run(program((w, h) => {
    const block = w.newBlock('falcon_ffldl');
    block.getInput('G00')!.connection!.connect(h.text(JSON.stringify(gram.slice(0, 2 * N))).outputConnection!);
    block.getInput('G10')!.connection!.connect(h.text(JSON.stringify(gram.slice(2 * N, 4 * N))).outputConnection!);
    block.getInput('G11')!.connection!.connect(h.text(JSON.stringify(gram.slice(4 * N, 6 * N))).outputConnection!);
    return block;
  })) as number[];

  const signature = run(program((w, h) => {
    const block = w.newBlock('falcon_sign');
    const connect = (port: string, expression: string): void => {
      block.getInput(port)!.connection!.connect(h.text(expression).outputConnection!);
    };
    connect('MSG', JSON.stringify(MESSAGE));
    connect('SK', sk);
    connect('TREE', JSON.stringify(tree));
    connect('SIGMA', String(SIGMA));
    connect('BOUND', String(BOUND));
    connect('SLEN', String(SLEN));
    connect('Q', String(Q));
    connect('N', String(N));
    block.getInput('STREAM')!.connection!.connect(h.stream(20_000_000).outputConnection!);
    return block;
  })) as Uint8Array;

  return { sk, tree: JSON.stringify(tree), pk: JSON.stringify(values.slice(4 * N, 5 * N)), signature };
}

function getFixture(): Fixture {
  fixture ??= buildFixture();
  return fixture;
}

function verify(signature: Uint8Array): boolean {
  const sigHex = Buffer.from(signature).toString('hex');
  return run(program((w, h) => {
    const block = w.newBlock('falcon_verify');
    const connect = (port: string, expression: string): void => {
      block.getInput(port)!.connection!.connect(h.text(expression).outputConnection!);
    };
    connect('MSG', JSON.stringify(MESSAGE));
    connect('SIG', `__hex("${sigHex}")`);
    connect('PK', getFixture().pk);
    connect('BOUND', String(BOUND));
    connect('Q', String(Q));
    connect('N', String(N));
    return block;
  })) as boolean;
}

describe('Falcon-512 Sign / Verify（n = 512）', () => {
  it('签名结构：1 字节头 + 40 字节 nonce + slen/8 压缩串，头字节 = 0x30 | log2(n)', () => {
    const { signature } = getFixture();
    expect(signature).toHaveLength(1 + 40 + SLEN / 8);
    expect(signature[0]).toBe(0x30 | 9);
  }, 900_000);

  it('签名被 falcon_verify 接受（‖(s1,s2)‖² ≤ ⌊β²⌋ 由 verify 独立重算）', () => {
    expect(verify(getFixture().signature)).toBe(true);
  }, 900_000);

  it('篡改压缩串任一位后 verify 拒绝', () => {
    const tampered = Uint8Array.from(getFixture().signature);
    tampered[tampered.length - 1] ^= 0x01;
    expect(verify(tampered)).toBe(false);
  }, 900_000);
});
