// @vitest-environment node
/**
 * Falcon Sign（Algorithm 10）契约测试。
 *
 * 判据取自原文与参考实现本身，不依赖外部向量：
 *   - 端到端：`Sign` 产出的签名必须被 `falcon_verify` 接受（原文第 9 行 `s1 + s2·h = c mod q`
 *     与第 8 行的范数界都由 verify 独立重算）；
 *   - 结构：签名 = 1 字节头（`0x30 | log2(n)`）+ 40 字节 nonce + `slen/8` 字节压缩串，
 *     且 verify 反推的 `slen` 与输入一致；
 *   - 篡改：改动压缩串任一位后 verify 必须拒绝（解码唯一性检查）；
 *   - 边界：`slen` 不是 8 的倍数、范数界为 0 时抛错/重试耗尽。
 *
 * 为什么用 n = 4：跑得快，且链路与度数无关，判据（结构、互验、确定性、篡改）在最小度数上
 * 就能立住。`⌊β²⌋` 这里取的是一个宽松界——n = 4 的签名范数只有 ~2e5，宽松界会让「范数被放大
 * 若干倍」这类缺陷漏过去（`falcon_ffsampling` 的 ⊙ 就曾这样漏掉）。真实度数与标准界由
 * `tests/unit/falcon-sign-standard.test.ts` 用 ⌊β²⌋ = 34034726 守住，两处分工不重叠。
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
import '@/generators/python/falcon/keygen';
import '@/generators/python/falcon/ldl';
import '@/generators/python/falcon/ntrugen';
import '@/generators/python/falcon/ntrusolve';
import '@/generators/python/falcon/stream';
import '@/generators/python/falcon/fft';
import '@/generators/python/falcon/fft-forward';
import '@/generators/python/falcon/bigpoly';
import '@/generators/python/falcon/rns';
import '@/generators/python/falcon/reduce';
import '@/generators/python/falcon/reduce-fast';
import '@/generators/python/falcon/basesampler';
import '@/generators/python/falcon/berexp';
import '@/generators/python/falcon/ffsampling';
import '@/generators/python/falcon/sign';
import '@/generators/python/falcon/verify';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

Object.assign(Blockly.Msg, englishBlockly);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

type Language = 'javascript' | 'python';

const Q = 12289;
const N = 4;
const BOUND = 1_000_000;
const SLEN = 512;

function emit(language: Language, workspace: Blockly.Workspace): string {
  const code =
    language === 'javascript'
      ? javascriptGenerator.workspaceToCode(workspace)
      : pythonGenerator.workspaceToCode(workspace);
  const prelude =
    language === 'javascript'
      ? 'function __bytes(n) { return __shake(n); }\n'
      : `def __bytes(n):
    import hashlib
    return hashlib.shake_256(b'${SEED}').digest(n)


`;
  return prelude + code;
}

let SEED = 'falcon-sign-contract-v1';
const shake = (n: number): Uint8Array =>
  new Uint8Array(createHash('shake256', { outputLength: n }).update(SEED).digest());

/** 每个测试用独立工作区构建程序；`build` 里只接块，不写代码。 */
function program(
  language: Language,
  build: (workspace: Blockly.Workspace, helpers: Helpers) => Blockly.Block,
): string {
  const workspace = new Blockly.Workspace();
  try {
    const definition = workspace.newBlock('procedures_defreturn');
    definition.setFieldValue('probe', 'NAME');
    const helpers: Helpers = {
      text: (expression: string) => {
        const block = workspace.newBlock('data_value');
        block.setFieldValue(expression, 'NUM');
        return block;
      },
      stream: (bytes: number) => {
        const block = workspace.newBlock('falcon_stream_new');
        block.getInput('DATA')!.connection!.connect(helpers.text(`__bytes(${bytes})`).outputConnection!);
        return block;
      },
    };
    const result = build(workspace, helpers);
    definition.getInput('RETURN')!.connection!.connect(result.outputConnection!);
    return emit(language, workspace);
  } finally {
    workspace.dispose();
  }
}

interface Helpers {
  text(expression: string): Blockly.Block;
  stream(bytes: number): Blockly.Block;
}

function buildKeygen(workspace: Blockly.Workspace, helpers: Helpers, n: number): Blockly.Block {
  const block = workspace.newBlock('falcon_keygen');
  block.getInput('N')!.connection!.connect(helpers.text(String(n)).outputConnection!);
  block.getInput('Q')!.connection!.connect(helpers.text(String(Q)).outputConnection!);
  block.getInput('STREAM')!.connection!.connect(helpers.stream(6_000_000).outputConnection!);
  return block;
}

function buildGram(workspace: Blockly.Workspace, helpers: Helpers, sk: string, n: number): Blockly.Block {
  const block = workspace.newBlock('falcon_gram');
  block.getInput('SK')!.connection!.connect(helpers.text(sk).outputConnection!);
  block.getInput('N')!.connection!.connect(helpers.text(String(n)).outputConnection!);
  return block;
}

function buildTree(workspace: Blockly.Workspace, helpers: Helpers, gram: number[], n: number): Blockly.Block {
  const block = workspace.newBlock('falcon_ffldl');
  block.getInput('G00')!.connection!.connect(helpers.text(JSON.stringify(gram.slice(0, 2 * n))).outputConnection!);
  block.getInput('G10')!.connection!.connect(helpers.text(JSON.stringify(gram.slice(2 * n, 4 * n))).outputConnection!);
  block.getInput('G11')!.connection!.connect(helpers.text(JSON.stringify(gram.slice(4 * n, 6 * n))).outputConnection!);
  return block;
}

function buildSign(
  workspace: Blockly.Workspace,
  helpers: Helpers,
  message: string,
  sk: string,
  tree: readonly number[],
  sigma: number,
  options: { bound?: number; slen?: number; bytes?: number } = {},
): Blockly.Block {
  const block = workspace.newBlock('falcon_sign');
  const connect = (port: string, expression: string): void => {
    block.getInput(port)!.connection!.connect(helpers.text(expression).outputConnection!);
  };
  const msgCode = JSON.stringify(message);
  connect('MSG', msgCode);
  connect('SK', sk);
  connect('TREE', JSON.stringify(tree));
  connect('SIGMA', String(sigma));
  connect('BOUND', String(options.bound ?? BOUND));
  connect('SLEN', String(options.slen ?? SLEN));
  connect('Q', String(Q));
  connect('N', String(N));
  block.getInput('STREAM')!.connection!.connect(helpers.stream(options.bytes ?? 400_000).outputConnection!);
  return block;
}

function buildVerify(
  workspace: Blockly.Workspace,
  helpers: Helpers,
  message: string,
  sig: string,
  h: string,
  bound: number,
): Blockly.Block {
  const block = workspace.newBlock('falcon_verify');
  const connect = (port: string, expression: string): void => {
    block.getInput(port)!.connection!.connect(helpers.text(expression).outputConnection!);
  };
  connect('MSG', JSON.stringify(message));
  connect('SIG', sig);
  connect('PK', h);
  connect('BOUND', String(bound));
  connect('Q', String(Q));
  connect('N', String(N));
  return block;
}

const PY_VALUES = 'import json\nprint(json.dumps([str(v) for v in probe()]))\n';
const PY_SIG = 'import json\nprint(json.dumps(bytes(probe()).hex()))\n';
const PY_BOOL = 'import json\nprint(json.dumps(bool(probe())))\n';

function runJs(code: string): unknown {
  return new Function('__shake', `${code}\nreturn probe();`)(shake);
}

function runPy(code: string, tail: string): unknown {
  const dir = mkdtempSync(join(tmpdir(), 'falcon-sign-'));
  try {
    const file = join(dir, 'probe.py');
    writeFileSync(file, `${code}\n\n${tail}`, 'utf8');
    const stdout = execFileSync(pythonCommand, [file], { encoding: 'utf8', timeout: 600_000 });
    return JSON.parse(stdout.trim().split('\n').pop() as string);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** 取 n=4 的 sk（20 个任意精度整数）。 */
function keygenSk(language: Language): bigint[] {
  const code = program(language, (workspace, helpers) => buildKeygen(workspace, helpers, N));
  if (language === 'javascript') return runJs(code) as bigint[];
  return (runPy(code, PY_VALUES) as string[]).map((value) => BigInt(value));
}

function treeOf(sk: readonly bigint[], language: Language): number[] {
  const skLiteral = JSON.stringify(sk.map(Number));
  const gramCode = program(language, (workspace, helpers) => buildGram(workspace, helpers, skLiteral, N));
  const gram =
    language === 'javascript'
      ? (runJs(gramCode) as number[])
      : (runPy(gramCode, 'import json\nprint(json.dumps([float(v) for v in probe()]))\n') as number[]);
  const treeCode = program(language, (workspace, helpers) => buildTree(workspace, helpers, gram, N));
  return language === 'javascript'
    ? (runJs(treeCode) as number[])
    : (runPy(treeCode, 'import json\nprint(json.dumps([float(v) for v in probe()]))\n') as number[]);
}

/** 收集 LDL 树的叶子（先序：内部节点 2m 个数，基例 4 个数后跟 D00、D11）。 */
function collectLeaves(tree: readonly number[], m: number, cursor: number, out: number[]): number {
  if (m === 2) {
    out.push(tree[cursor + 4], tree[cursor + 5]);
    return cursor + 6;
  }
  const next = collectLeaves(tree, m / 2, cursor + 2 * m, out);
  return collectLeaves(tree, m / 2, next, out);
}

/**
 * 选一个与这棵树匹配的 σ：要求全部叶子满足 σ′ = σ/√leaf ∈ [σmin, σmax]，
 * 即 σ ∈ [σmin·√leaf_max, σmax·√leaf_min]。区间非空时取中点。
 * n=4 的叶子跨度约 1.1 倍，区间总是非空；n=512 常常为空（见 04-keygen.md 的边界说明）。
 */
function feasibleSigma(tree: readonly number[], n: number): number | null {
  const leaves: number[] = [];
  collectLeaves(tree, n, 0, leaves);
  const SIGMA_MIN = 1.277833697;
  const SIGMA_MAX = 1.8205;
  const low = SIGMA_MIN * Math.sqrt(Math.max(...leaves));
  const high = SIGMA_MAX * Math.sqrt(Math.min(...leaves));
  if (!(low < high)) return null;
  return (low + high) / 2;
}

/**
 * 找一组「树与 σ 匹配」的密钥：n 小时叶子跨度随机，跨度超过 `(σmax/σmin)² ≈ 2.03`
 * 的密钥没有可行 σ（这正是 04-keygen.md 记录的边界）。这里只换种子重抽，
 * 不改判据——选中的密钥本身满足全部真实约束。
 */
function findKey(language: Language): { sk: bigint[]; tree: number[]; sigma: number } {
  for (let i = 0; i < 40; i += 1) {
    SEED = `falcon-sign-contract-v${i}`;
    const sk = keygenSk(language);
    const tree = treeOf(sk, language);
    const sigma = feasibleSigma(tree, N);
    if (sigma !== null) return { sk, tree, sigma };
  }
  throw new Error('no n=4 key with a feasible sigma in 40 seeds');
}

function signBytes(
  language: Language,
  message: string,
  sk: readonly bigint[],
  tree: readonly number[],
  sigma: number,
  options: { bound?: number; slen?: number; bytes?: number } = {},
): Uint8Array {
  const skLiteral = JSON.stringify(sk.map(Number));
  const code = program(language, (workspace, helpers) =>
    buildSign(workspace, helpers, message, skLiteral, tree, sigma, options),
  );
  if (language === 'javascript') {
    return runJs(code) as Uint8Array;
  }
  const hex = runPy(code, PY_SIG) as string;
  return Uint8Array.from(Buffer.from(hex, 'hex'));
}

function verifyBool(
  language: Language,
  message: string,
  sig: Uint8Array,
  h: readonly bigint[],
  bound: number,
): boolean {
  const sigLiteral =
    language === 'javascript'
      ? `Uint8Array.from([${Array.from(sig).join(',')}])`
      : `bytes([${Array.from(sig).join(',')}])`;
  const hLiteral = JSON.stringify(h.map(Number));
  const code = program(language, (workspace, helpers) =>
    buildVerify(workspace, helpers, message, sigLiteral, hLiteral, bound),
  );
  if (language === 'javascript') return runJs(code) as boolean;
  return runPy(code, PY_BOOL) as boolean;
}

describe('Sign 契约（Algorithm 10）', () => {
  const { sk, tree, sigma } = findKey('javascript');
  const h = sk.slice(4 * N, 5 * N);

  it('n=4：签名结构为 1 + 40 + slen/8 字节，头字节 = 0x30 | log2(n)', () => {
    const sig = signBytes('javascript', 'hello falcon', sk, tree, sigma);
    expect(sig.length).toBe(1 + 40 + SLEN / 8);
    expect(sig[0]).toBe(0x30 | 2);
  }, 300_000);

  it('n=4：Sign 产出的签名被 falcon_verify 接受（JavaScript）', () => {
    const sig = signBytes('javascript', 'hello falcon', sk, tree, sigma);
    expect(verifyBool('javascript', 'hello falcon', sig, h, BOUND)).toBe(true);
  }, 300_000);

  it('n=4：Python 侧同样能被 JavaScript 的 verify 接受（交叉语言）', () => {
    const { sk: psk, tree: ptree, sigma: psigma } = findKey('python');
    const ph = psk.slice(4 * N, 5 * N);
    const sig = signBytes('python', 'cross language', psk, ptree, psigma);
    expect(sig[0]).toBe(0x30 | 2);
    expect(verifyBool('javascript', 'cross language', sig, ph, BOUND)).toBe(true);
    expect(verifyBool('python', 'cross language', sig, ph, BOUND)).toBe(true);
  }, 600_000);

  it('n=4：同一条流给出同一段签名（确定性），改动消息则签名不同', () => {
    const a = signBytes('javascript', 'same message', sk, tree, sigma);
    const b = signBytes('javascript', 'same message', sk, tree, sigma);
    expect(Array.from(a)).toEqual(Array.from(b));
    const c = signBytes('javascript', 'other message', sk, tree, sigma);
    expect(Array.from(c)).not.toEqual(Array.from(a));
  }, 300_000);

  it('n=4：篡改压缩串后 verify 拒绝', () => {
    const sig = signBytes('javascript', 'tamper me', sk, tree, sigma);
    const tampered = Uint8Array.from(sig);
    tampered[1 + 40 + 3] ^= 0x01;
    expect(verifyBool('javascript', 'tamper me', tampered, h, BOUND)).toBe(false);
  }, 300_000);

  it('n=4：范数界为 0 时重试耗尽并抛错', () => {
    expect(() => signBytes('javascript', 'impossible', sk, tree, sigma, { bound: 0 })).toThrow();
  }, 300_000);

  it('slen 不是 8 的倍数时抛错', () => {
    expect(() => signBytes('javascript', 'bad slen', sk, tree, sigma, { slen: 12 })).toThrow();
  }, 300_000);
});
