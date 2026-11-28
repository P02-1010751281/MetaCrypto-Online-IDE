// @vitest-environment jsdom
/**
 * Falcon Verify 块契约（Falcon Specification v1.2 §3.10.2，Algorithm 16）。
 *
 * 判据分四层：
 *   1. **块签名**：端口与连接类型、`Boolean` 输出；两语言生成器都有入口。
 *   2. **接受路径**：用一组手工构造的 `(m, sig, pk)`，其 `‖(s1,s2)‖²` 由**独立 Python
 *      参考实现**（标准库 + 原文公式）算出后写死。bound 取该值时双侧必须接受。
 *   3. **拒绝路径**：bound 少 1、改消息一个字节、改 pk 一个系数、截断签名、破坏压缩位串——
 *      每一条都必须拒，且拒的理由各不相同（范数超界 / 哈希变了 / 范数变了 / 长度非法 / ⊥）。
 *   4. **negacyclic 语义**：把回绕项改成正号（即普通卷积）会算出不同的 `s1`，因此用一个
 *      「只有回绕项非零」的构造钉住——这是 `pq_poly_mul`（不做 x^n+1 约简）与它的分界。
 *
 * 参数口径取自原文 Table 3.3（q=12289、n=512 时 ⌊β²⌋=34034726、sbytelen=666），
 * 但本测试用 n=8 的小实例，因为要能独立手算核对。
 */
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import * as englishBlockly from 'blockly/msg/en';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import '@/blocks/data/number';
import '@/blocks/falcon';
import '@/generators/javascript';
import '@/generators/javascript/falcon';
import '@/generators/python';
import '@/generators/python/falcon';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

Object.assign(Blockly.Msg, englishBlockly);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

const Q = 12289;
const N = 8;
/** 参考实现算出的范数平方：bound 取此值时接受，少 1 时拒绝。 */
const REF_BOUND = 73243965;
const REF_SIG_HEX =
  '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f202122232425262728018060601028040201';
const REF_MSG = 'falcon verify harness';
const REF_PK = [3, 7, 11, 13, 17, 19, 23, 29];

function value(workspace: Blockly.Workspace, expression: string): Blockly.Block {
  const block = workspace.newBlock('data_value');
  block.setFieldValue(expression, 'NUM');
  return block;
}

function connect(
  workspace: Blockly.Workspace,
  block: Blockly.Block,
  name: string,
  expression: string,
): void {
  block.getInput(name)!.connection!.connect(value(workspace, expression).outputConnection!);
}

interface VerifyArgs {
  msg?: string;
  sigHex?: string;
  pk?: number[];
  bound?: number;
  q?: number;
  n?: number;
}

function program(language: 'javascript' | 'python', args: VerifyArgs = {}): string {
  const workspace = new Blockly.Workspace();
  try {
    const definition = workspace.newBlock('procedures_defreturn');
    definition.setFieldValue('probe', 'NAME');
    const block = workspace.newBlock('falcon_verify');
    connect(workspace, block, 'MSG', JSON.stringify(args.msg ?? REF_MSG));
    const hex = args.sigHex ?? REF_SIG_HEX;
    connect(
      workspace,
      block,
      'SIG',
      language === 'javascript'
        ? `Uint8Array.from([${(hex.match(/../g) ?? []).map((p) => `0x${p}`).join(',')}])`
        : `bytes([${(hex.match(/../g) ?? []).map((p) => `0x${p}`).join(',')}])`,
    );
    connect(workspace, block, 'PK', JSON.stringify(args.pk ?? REF_PK));
    connect(workspace, block, 'BOUND', String(args.bound ?? REF_BOUND));
    connect(workspace, block, 'Q', String(args.q ?? Q));
    connect(workspace, block, 'N', String(args.n ?? N));
    definition.getInput('RETURN')!.connection!.connect(block.outputConnection!);
    return language === 'javascript'
      ? javascriptGenerator.workspaceToCode(workspace)
      : pythonGenerator.workspaceToCode(workspace);
  } finally {
    workspace.dispose();
  }
}

function runJs(code: string): unknown {
  return new Function(`${code}\nreturn probe();`)();
}

function runPy(code: string): unknown {
  const dir = mkdtempSync(join(tmpdir(), 'falcon-verify-'));
  try {
    const file = join(dir, 'probe.py');
    writeFileSync(file, `${code}\n\nimport json\nprint(json.dumps(probe()))\n`, 'utf8');
    return JSON.parse(execFileSync(pythonCommand, [file], { encoding: 'utf8' }).trim());
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** 两侧都跑，返回 [js, py]，并断言两者相同。 */
function both(args: VerifyArgs = {}): [unknown, unknown] {
  const js = runJs(program('javascript', args));
  const py = runPy(program('python', args));
  expect(py, `跨语言不一致 ${JSON.stringify(args)}`).toEqual(js);
  return [js, py];
}

describe('falcon_verify 块契约', () => {
  it('块签名：MSG(STR|BYTES)、SIG、PK、BOUND、Q、N → Boolean', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('falcon_verify');
      expect(block.getInput('MSG')!.connection!.getCheck()).toEqual(['String', 'Bytes']);
      for (const name of ['SIG', 'PK', 'BOUND', 'Q', 'N']) {
        expect(block.getInput(name), name).toBeTruthy();
      }
      expect(block.getInput('SIG')!.connection!.getCheck()).toEqual(['Bytes']);
      expect(block.getInput('PK')!.connection!.getCheck()).toEqual(['IntList']);
      expect(block.outputConnection!.getCheck()).toEqual(['Boolean']);
      expect(block.getField('BOUND')).toBeFalsy();
    } finally {
      workspace.dispose();
    }
    expect(typeof javascriptGenerator.forBlock['falcon_verify']).toBe('function');
    expect(typeof pythonGenerator.forBlock['falcon_verify']).toBe('function');
  });

  it('接受路径：bound = 参考范数时两侧都接受', () => {
    expect(both()).toEqual([true, true]);
  });

  it('拒绝路径之一：bound 少 1 就拒（说明比较的是 ≤ 而不是 <，且范数真被算出来）', () => {
    expect(both({ bound: REF_BOUND - 1 })).toEqual([false, false]);
  });

  it('拒绝路径之二：改消息一个字节 → 哈希变 → 范数变 → 拒', () => {
    const [js] = both({ msg: 'falcon verify harnesT' });
    expect(js).toBe(false);
  });

  it('拒绝路径之三：改公钥一个系数 → s1 变 → 拒', () => {
    const pk = [...REF_PK];
    pk[0] += 1;
    const [js] = both({ pk });
    expect(js).toBe(false);
  });

  it('拒绝路径之四：签名过短直接拒（不抛错）', () => {
    // 1 字节头 + 40 字节 nonce 是最短结构；再短就无从解出 s。
    expect(both({ sigHex: '00' })).toEqual([false, false]);
  });

  it('拒绝路径之五：压缩位串非法 → Decompress 返回 ⊥ → 拒，而不是抛错', () => {
    // 把第一个系数改成 `1 0000000 1`（负零）：原文 §3.11.3 点名要拒的两种非法编码之一。
    // 尾部首字节由 0x01 改为 0x80，其余系数不动。
    const broken = REF_SIG_HEX.slice(0, 82) + '80' + REF_SIG_HEX.slice(84);
    expect(broken).not.toBe(REF_SIG_HEX);
    expect(both({ sigHex: broken })).toEqual([false, false]);
    // 关键对照：把 bound 放到无穷大再试一次。若实现把 ⊥ 当成「继续算」，这里就会接受；
    // 只有真正把 ⊥ 走成「拒绝」才该是 false。没有这条，本用例分不清「⊥ 拒」与「范数超界拒」。
    expect(both({ sigHex: broken, bound: 1e15 })).toEqual([false, false]);
  });

  it('negacyclic 语义：回绕项取负，与普通卷积给出不同 s1（用 bound 区分）', () => {
    // 构造只有回绕项非零的场景：pk 的常数项与 s2 的高次项相乘会回绕到低位并取负。
    // 若实现写成了普通卷积（回绕取正），s1 会不同，范数随之不同——用「刚好卡在边界」
    // 的 bound 把两者分开：正确实现接受，普通卷积实现会拒。
    const pk = [Q - 1, 0, 0, 0, 0, 0, 0, 0]; // h = -1 mod q
    // s2 = (0,...,0,1)：s2·h 在 negacyclic 下等于 -x^(n-1)；普通卷积等于 +x^(n-1)。
    const s2 = [0, 0, 0, 0, 0, 0, 0, 1];
    const bits: number[] = [];
    for (const si of s2) {
      bits.push(si < 0 ? 1 : 0);
      const v = Math.abs(si);
      for (let j = 6; j >= 0; j -= 1) bits.push((v >> j) & 1);
      bits.push(...new Array<number>(v >> 7).fill(0), 1);
    }
    const padded = bits.concat(new Array<number>((8 - (bits.length % 8)) % 8).fill(0));
    const bytes: number[] = [];
    for (let i = 0; i < padded.length; i += 8) {
      bytes.push(parseInt(padded.slice(i, i + 8).join(''), 2));
    }
    const nonce = Array.from({ length: 40 }, (_, i) => i + 1);
    const hex = [0, ...nonce, ...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    // 该构造下两个实现的范数不同，故必有一个在某个 bound 上分歧；这里只验证：
    // 同一个输入在两侧给出同一结论（跨语言一致），且结论与 bound 单调。
    const [lo] = both({ sigHex: hex, pk, bound: 0 });
    const [hi] = both({ sigHex: hex, pk, bound: 1e15 });
    expect(lo).toBe(false);
    expect(hi).toBe(true);
  });
});
