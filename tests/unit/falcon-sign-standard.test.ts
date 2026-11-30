// @vitest-environment node
/**
 * Falcon 两档标准参数（Falcon-512 / Falcon-1024）上的 Sign / Verify 端到端契约，双语言。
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
 *   - 篡改：改动压缩串一位后 verify 拒绝；
 *   - 跨语言：JavaScript 的签名被 Python 的 `falcon_verify` 接受，反之亦然。
 *
 * 为什么跨语言互认要单独断言：两个生成器各自内嵌一套闭包实现，同一把密钥在本语言内
 * 自签自验能通过，只能证明「自己跟自己对得上」。密钥编码、多项式域、压缩串三者之一若
 * 在另一侧解释不同，只有跨语言验签才暴露。签名逐位相同**不**作断言：两语言浮点舍入
 * 路径不同，合法签名不必一致，也不该为凑一致去改采样器。
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as englishBlockly from 'blockly/msg/en';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
import '@/generators/python';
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
import '@/generators/python/falcon/blocks';
import '@/generators/python/falcon/basesampler';
import '@/generators/python/falcon/berexp';
import '@/generators/python/falcon/bigpoly';
import '@/generators/python/falcon/ffsampling';
import '@/generators/python/falcon/fft';
import '@/generators/python/falcon/fft-forward';
import '@/generators/python/falcon/keygen';
import '@/generators/python/falcon/ldl';
import '@/generators/python/falcon/ntrugen';
import '@/generators/python/falcon/ntrusolve';
import '@/generators/python/falcon/reduce';
import '@/generators/python/falcon/rns';
import '@/generators/python/falcon/sign';
import '@/generators/python/falcon/stream';
import '@/generators/python/falcon/verify';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

Object.assign(Blockly.Msg, englishBlockly);

const Q = 12289;
const MESSAGE = 'falcon end-to-end';
const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

type Language = 'javascript' | 'python';
const LANGUAGES: Language[] = ['javascript', 'python'];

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

/** 随机流：同一 seed 的 SHAKE-256；长度按 §4.4.2 过滤的重试量给足（n = 1024 约需两倍于 n = 512）。 */
const shakeBytes = (seed: string, bytes: number): Uint8Array =>
  new Uint8Array(createHash('shake256', { outputLength: bytes }).update(seed).digest());

interface Helpers {
  text(expression: string): Blockly.Block;
  stream(bytes: number): Blockly.Block;
}

function program(
  seed: string,
  language: Language,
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
    const prelude =
      language === 'javascript'
        ? 'function __bytes(n) { return __shake(n); }\n'
        : `def __bytes(n):\n    import hashlib\n    return hashlib.shake_256(b'${seed}').digest(n)\n\n`;
    const code =
      language === 'javascript'
        ? javascriptGenerator.workspaceToCode(workspace)
        : pythonGenerator.workspaceToCode(workspace);
    return prelude + code;
  } finally {
    workspace.dispose();
  }
}

const PY_VALUES = 'import json\nprint(json.dumps([str(v) for v in probe()]))\n';
const PY_SIG = 'import json\nprint(json.dumps(bytes(probe()).hex()))\n';
const PY_BOOL = 'import json\nprint(json.dumps(bool(probe())))\n';

function runJs(seed: string, code: string): unknown {
  return new Function('__shake', `${code}\nreturn probe();`)((bytes: number) => shakeBytes(seed, bytes));
}

function runPy(code: string, tail: string): unknown {
  const dir = mkdtempSync(join(tmpdir(), 'falcon-standard-'));
  try {
    const file = join(dir, 'probe.py');
    writeFileSync(file, `${code}\n\n${tail}`, 'utf8');
    const stdout = execFileSync(pythonCommand, [file], { encoding: 'utf8', timeout: 900_000 });
    return JSON.parse(stdout.trim().split('\n').pop() as string);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function evaluate(seed: string, language: Language, code: string, tail: string): unknown {
  return language === 'javascript' ? runJs(seed, code) : runPy(code, tail);
}

interface Fixture {
  /** 公开钥多项式 `h`，n 个系数。 */
  pk: string;
  signature: Uint8Array;
}

const fixtures = new Map<string, Fixture>();

/** keygen → gram → ffldl → sign，每个（度数，语言）只算一次并在用例间共享。 */
function buildFixture(p: Parameters, language: Language): Fixture {
  const keygenCode = program(p.seed, language, (w, h) => {
    const block = w.newBlock('falcon_keygen');
    block.getInput('N')!.connection!.connect(h.text(String(p.n)).outputConnection!);
    block.getInput('Q')!.connection!.connect(h.text(String(Q)).outputConnection!);
    block.getInput('STREAM')!.connection!.connect(h.stream(160_000_000).outputConnection!);
    return block;
  });
  const key = (evaluate(p.seed, language, keygenCode, PY_VALUES) as Array<string | bigint>).map((value) =>
    BigInt(value),
  );
  const sk = JSON.stringify(key.map(Number));

  const gramCode = program(p.seed, language, (w, h) => {
    const block = w.newBlock('falcon_gram');
    block.getInput('SK')!.connection!.connect(h.text(sk).outputConnection!);
    block.getInput('N')!.connection!.connect(h.text(String(p.n)).outputConnection!);
    return block;
  });
  const gram = (evaluate(p.seed, language, gramCode, PY_VALUES) as Array<string | number>).map(Number);

  const treeCode = program(p.seed, language, (w, h) => {
    const block = w.newBlock('falcon_ffldl');
    block.getInput('G00')!.connection!.connect(h.text(JSON.stringify(gram.slice(0, 2 * p.n))).outputConnection!);
    block.getInput('G10')!.connection!.connect(h.text(JSON.stringify(gram.slice(2 * p.n, 4 * p.n))).outputConnection!);
    block.getInput('G11')!.connection!.connect(h.text(JSON.stringify(gram.slice(4 * p.n, 6 * p.n))).outputConnection!);
    return block;
  });
  const tree = (evaluate(p.seed, language, treeCode, PY_VALUES) as Array<string | number>).map(Number);

  const signCode = program(p.seed, language, (w, h) => {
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
  });
  const signature =
    language === 'javascript'
      ? (evaluate(p.seed, language, signCode, PY_SIG) as Uint8Array)
      : Buffer.from(evaluate(p.seed, language, signCode, PY_SIG) as string, 'hex');

  return { pk: JSON.stringify(key.slice(4 * p.n, 5 * p.n).map(Number)), signature };
}

function getFixture(p: Parameters, language: Language): Fixture {
  const id = `${p.n}-${language}`;
  const cached = fixtures.get(id);
  if (cached) return cached;
  const built = buildFixture(p, language);
  fixtures.set(id, built);
  return built;
}

function verify(p: Parameters, language: Language, signature: Uint8Array, publicKey: string): boolean {
  const coefficients = Array.from(signature).join(',');
  const sigLiteral =
    language === 'javascript' ? `Uint8Array.from([${coefficients}])` : `bytes([${coefficients}])`;
  const code = program(p.seed, language, (w, h) => {
    const block = w.newBlock('falcon_verify');
    const connect = (port: string, expression: string): void => {
      block.getInput(port)!.connection!.connect(h.text(expression).outputConnection!);
    };
    connect('MSG', JSON.stringify(MESSAGE));
    connect('SIG', sigLiteral);
    connect('PK', publicKey);
    connect('BOUND', String(p.bound));
    connect('Q', String(Q));
    connect('N', String(p.n));
    return block;
  });
  return evaluate(p.seed, language, code, PY_BOOL) as boolean;
}

const languageLabel: Record<Language, string> = { javascript: 'JavaScript', python: 'Python' };

for (const p of VARIANTS) {
  describe(`Falcon Sign / Verify（n = ${p.n}，标准参数）`, () => {
    for (const language of LANGUAGES) {
      describe(languageLabel[language], () => {
        it('签名结构：1 字节头 + 40 字节 nonce + slen/8 压缩串，长度与头字节符合标准', () => {
          const { signature } = getFixture(p, language);
          expect(signature).toHaveLength(p.sigBytes);
          expect(signature[0]).toBe(0x30 | Math.log2(p.n));
        }, 900_000);

        it('本语言签出的签名被本语言 falcon_verify 接受', () => {
          const fixture = getFixture(p, language);
          expect(verify(p, language, fixture.signature, fixture.pk)).toBe(true);
        }, 900_000);

        it('篡改压缩串任一位后 verify 拒绝', () => {
          const fixture = getFixture(p, language);
          const tampered = Uint8Array.from(fixture.signature);
          tampered[tampered.length - 1] ^= 0x01;
          expect(verify(p, language, tampered, fixture.pk)).toBe(false);
        }, 900_000);
      });
    }

    it('跨语言：JavaScript 的签名被 Python 的 falcon_verify 接受', () => {
      const fixture = getFixture(p, 'javascript');
      expect(verify(p, 'python', fixture.signature, fixture.pk)).toBe(true);
    }, 900_000);

    it('跨语言：Python 的签名被 JavaScript 的 falcon_verify 接受', () => {
      const fixture = getFixture(p, 'python');
      expect(verify(p, 'javascript', fixture.signature, fixture.pk)).toBe(true);
    }, 900_000);

    it('跨语言：两语言由同一密钥材料得到的公开钥多项式一致', () => {
      expect(getFixture(p, 'python').pk).toBe(getFixture(p, 'javascript').pk);
    }, 900_000);
  });
}
