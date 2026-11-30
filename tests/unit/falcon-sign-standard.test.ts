// @vitest-environment node
/**
 * Falcon 两档标准参数（Falcon-512 / Falcon-1024）上的 Sign / Verify 端到端契约。
 *
 * 为什么单列一个文件：`falcon-sign-contract.test.ts` 用 n = 4，那里的树很浅、签名系数也小，
 * 曾让一个真实缺陷藏了很久——`falcon_ffsampling` 把 `(t1 − z1) ⊙ ℓ` 写成了**实分量逐项相乘**，
 * 而 ℓ 是复值；误差随递归深度累积，n = 512 时 `‖s‖²` 被抬到 `⌊β²⌋` 的 30 倍以上，
 * 而 n = 4 只有 0.9 倍左右，宽松的界盖住了它。本文件用标准的真实参数钉住这条。
 *
 * 参数取原文 Table 3.3：
 *
 *   | n    | σ              | σmin        | ⌊β²⌋     | 签名字节 |
 *   | 512  | 165.736617183  | 1.277833697 | 34034726 | 666      |
 *   | 1024 | 168.388571447  | 1.298280334 | 70265242 | 1280     |
 *
 * 判据：
 *   - 结构：1 + 40 + slen/8 字节（等于标准签名字节数），头字节 = 0x30 | log2(n)；
 *   - 端到端：签名被 `falcon_verify` 接受（verify 独立重算 `s1 = c − s2·h mod q` 与 `‖(s1,s2)‖²`）；
 *   - 篡改：改动压缩串一位后 verify 拒绝。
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

interface Parameters {
  n: number;
  sigma: number;
  bound: number;
  /** 标准签名字节数（Table 3.3 的 sbytelen）。 */
  sigBytes: number;
  /** 压缩串位数 = (sigBytes − 1 − 40) × 8。 */
  slen: number;
  seed: string;
}

const VARIANTS: Parameters[] = [
  { n: 512, sigma: 165.736617183, bound: 34034726, sigBytes: 666, slen: 5000, seed: 'falcon-sign-512-e2e' },
  { n: 1024, sigma: 168.388571447, bound: 70265242, sigBytes: 1280, slen: 9912, seed: 'falcon-sign-1024-e2e' },
];
const MESSAGE = 'falcon end-to-end';

/** 随机流：同一 seed 的 SHAKE-256；长度按 §4.4.2 过滤的重试量给足（n = 1024 约需两倍于 n = 512）。 */
const shakeBytes = (seed: string, bytes: number): Uint8Array =>
  new Uint8Array(createHash('shake256', { outputLength: bytes }).update(seed).digest());

interface Helpers {
  text(expression: string): Blockly.Block;
  stream(bytes: number): Blockly.Block;
}

function program(
  seed: string,
  build: (workspace: Blockly.Workspace, helpers: Helpers) => Blockly.Block,
): string {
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

const run = (seed: string, code: string): unknown =>
  new Function('__shake', `${code}\nreturn probe();`)((bytes: number) => shakeBytes(seed, bytes));

interface Fixture {
  pk: string;
  signature: Uint8Array;
}

const fixtures = new Map<number, Fixture>();

/** keygen → gram → ffldl → sign，每个度数只算一次并在三个用例间共享。 */
function buildFixture(p: Parameters): Fixture {
  const key = run(p.seed, program(p.seed, (w, h) => {
    const block = w.newBlock('falcon_keygen');
    block.getInput('N')!.connection!.connect(h.text(String(p.n)).outputConnection!);
    block.getInput('Q')!.connection!.connect(h.text(String(Q)).outputConnection!);
    block.getInput('STREAM')!.connection!.connect(h.stream(160_000_000).outputConnection!);
    return block;
  })) as bigint[];
  const values = key.map(Number);
  const sk = JSON.stringify(values);

  const gram = run(p.seed, program(p.seed, (w, h) => {
    const block = w.newBlock('falcon_gram');
    block.getInput('SK')!.connection!.connect(h.text(sk).outputConnection!);
    block.getInput('N')!.connection!.connect(h.text(String(p.n)).outputConnection!);
    return block;
  })) as number[];
  const tree = run(p.seed, program(p.seed, (w, h) => {
    const block = w.newBlock('falcon_ffldl');
    block.getInput('G00')!.connection!.connect(h.text(JSON.stringify(gram.slice(0, 2 * p.n))).outputConnection!);
    block.getInput('G10')!.connection!.connect(h.text(JSON.stringify(gram.slice(2 * p.n, 4 * p.n))).outputConnection!);
    block.getInput('G11')!.connection!.connect(h.text(JSON.stringify(gram.slice(4 * p.n, 6 * p.n))).outputConnection!);
    return block;
  })) as number[];

  const signature = run(p.seed, program(p.seed, (w, h) => {
    const block = w.newBlock('falcon_sign');
    const connect = (port: string, expression: string): void => {
      block.getInput(port)!.connection!.connect(h.text(expression).outputConnection!);
    };
    connect('MSG', JSON.stringify(MESSAGE));
    connect('SK', sk);
    connect('TREE', JSON.stringify(tree));
    connect('SIGMA', String(p.sigma));
    connect('BOUND', String(p.bound));
    connect('SLEN', String(p.slen));
    connect('Q', String(Q));
    connect('N', String(p.n));
    block.getInput('STREAM')!.connection!.connect(h.stream(20_000_000).outputConnection!);
    return block;
  })) as Uint8Array;

  return { pk: JSON.stringify(values.slice(4 * p.n, 5 * p.n)), signature };
}

function getFixture(p: Parameters): Fixture {
  const cached = fixtures.get(p.n);
  if (cached) return cached;
  const built = buildFixture(p);
  fixtures.set(p.n, built);
  return built;
}

function verify(p: Parameters, signature: Uint8Array): boolean {
  const sigHex = Buffer.from(signature).toString('hex');
  return run(p.seed, program(p.seed, (w, h) => {
    const block = w.newBlock('falcon_verify');
    const connect = (port: string, expression: string): void => {
      block.getInput(port)!.connection!.connect(h.text(expression).outputConnection!);
    };
    connect('MSG', JSON.stringify(MESSAGE));
    connect('SIG', `__hex("${sigHex}")`);
    connect('PK', getFixture(p).pk);
    connect('BOUND', String(p.bound));
    connect('Q', String(Q));
    connect('N', String(p.n));
    return block;
  })) as boolean;
}

describe.each(VARIANTS.map((variant) => [variant.n, variant] as const))(
  'Falcon Sign / Verify（n = %i，标准参数）',
  (n, p) => {
    it('签名结构：1 字节头 + 40 字节 nonce + slen/8 压缩串，长度与头字节符合标准', () => {
      const { signature } = getFixture(p);
      expect(signature).toHaveLength(p.sigBytes);
      expect(signature[0]).toBe(0x30 | Math.log2(n));
    }, 900_000);

    it('签名被 falcon_verify 接受（‖(s1,s2)‖² ≤ ⌊β²⌋ 由 verify 独立重算）', () => {
      expect(verify(p, getFixture(p).signature)).toBe(true);
    }, 900_000);

    it('篡改压缩串任一位后 verify 拒绝', () => {
      const tampered = Uint8Array.from(getFixture(p).signature);
      tampered[tampered.length - 1] ^= 0x01;
      expect(verify(p, tampered)).toBe(false);
    }, 900_000);
  },
);
