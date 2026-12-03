// @vitest-environment jsdom
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

import '@/blocks/cmac';
import '@/blocks/data/number';
import '@/blocks/symmetric';
import '@/generators/javascript';
import '@/generators/javascript/cmac';
import '@/generators/python';
import '@/generators/python/cmac';

import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

const pythonCommand = process.env.CIPHER_CAT_PYTHON ||
  (process.platform === 'win32' ? 'python' : 'python3');

const key = [
  0x2b, 0x7e, 0x15, 0x16, 0x28, 0xae, 0xd2, 0xa6,
  0xab, 0xf7, 0x15, 0x88, 0x09, 0xcf, 0x4f, 0x3c,
];

const message = [
  0x6b, 0xc1, 0xbe, 0xe2, 0x2e, 0x40, 0x9f, 0x96,
  0xe9, 0x3d, 0x7e, 0x11, 0x73, 0x93, 0x17, 0x2a,
  0xae, 0x2d, 0x8a, 0x57, 0x1e, 0x03, 0xac, 0x9c,
  0x9e, 0xb7, 0x6f, 0xac, 0x45, 0xaf, 0x8e, 0x51,
  0x30, 0xc8, 0x1c, 0x46, 0xa3, 0x5c, 0xe4, 0x11,
  0xe5, 0xfb, 0xc1, 0x19, 0x1a, 0x0a, 0x52, 0xef,
  0xf6, 0x9f, 0x24, 0x45, 0xdf, 0x4f, 0x9b, 0x17,
  0xad, 0x2b, 0x41, 0x7b, 0xe6, 0x6c, 0x37, 0x10,
];

function generate(
  language: 'javascript' | 'python',
  inputKey: number[],
  inputMessage: number[],
  rawMessage?: string,
  cipher: 'aes' | 'sm4' = 'aes',
): string {
  const workspace = new Blockly.Workspace();
  try {
    const cmac = workspace.newBlock('cmac_mac');
    cmac.setFieldValue(cipher, 'CIPHER');

    const keyBlock = workspace.newBlock('data_value');
    keyBlock.setFieldValue(`[${inputKey.join(', ')}]`, 'NUM');
    cmac.getInput('KEY')!.connection!.connect(keyBlock.outputConnection!);

    const messageBlock = workspace.newBlock('data_value');
    // rawMessage 用于模拟 Bytes 类型的真实载体（JS Uint8Array / Python bytes），
    // 而不是数组字面量；两者在生成器里走同一条代码路径，但运行时类型不同。
    messageBlock.setFieldValue(rawMessage ?? `[${inputMessage.join(', ')}]`, 'NUM');
    cmac.getInput('MSG')!.connection!.connect(messageBlock.outputConnection!);

    const generator = language === 'javascript' ? javascriptGenerator : pythonGenerator;
    return generator.workspaceToCode(workspace);
  } finally {
    workspace.dispose();
  }
}

function evaluateJavaScript(program: string): string {
  const lines = program.trim().split('\n');
  const expression = lines.pop()!.replace(/;$/, '');
  return execFileSync(process.execPath, ['-e', [
    ...lines,
    `const result = ${expression};`,
    'console.log(Buffer.from(result).toString("hex"));',
  ].join('\n')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function evaluatePython(program: string): string {
  const lines = program.trim().split('\n');
  const expression = lines.pop()!;
  return execFileSync(pythonCommand, ['-c', [
    ...lines,
    `result = ${expression}`,
    'print(bytes(result).hex())',
  ].join('\n')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

describe('CMAC Blockly block contract', () => {
  it.each([
    { length: 0, expected: 'bb1d6929e95937287fa37d129b756746' },
    { length: 16, expected: '070a16b46b4d4144f79bdd9dd04a287c' },
    { length: 40, expected: 'dfa66747de9ae63030ca32611497c827' },
    { length: 64, expected: '51f0bebf7e3b9d92fc49741779363cfe' },
  ])('matches RFC 4493 AES-CMAC for a $length-byte message in both languages', ({ length, expected }) => {
    const inputMessage = message.slice(0, length);
    expect(evaluateJavaScript(generate('javascript', key, inputMessage))).toBe(expected);
    expect(evaluatePython(generate('python', key, inputMessage))).toBe(expected);
  });

  it('handles Bytes-typed message carriers on the padding path in both languages', () => {
    // 回归：JS 生成器曾对 msg.slice() 的结果直接调用 .push(0x80)，
    // 而 Bytes 实际是 Uint8Array（没有 push），任何非整块消息都会在运行时抛错。
    const msg40 = message.slice(0, 40);
    const jsRaw = `Uint8Array.from([${msg40.join(', ')}])`;
    const pyRaw = `bytes([${msg40.join(', ')}])`;
    expect(evaluateJavaScript(generate('javascript', key, msg40, jsRaw))).toBe(
      'dfa66747de9ae63030ca32611497c827',
    );
    expect(evaluatePython(generate('python', key, msg40, pyRaw))).toBe(
      'dfa66747de9ae63030ca32611497c827',
    );
  });

  it.each([15, 17])('rejects a %i-byte AES key in both languages', (length) => {
    const invalidKey = Array(length).fill(0x2b);
    expect(() => evaluateJavaScript(generate('javascript', invalidKey, []))).toThrow();
    expect(() => evaluatePython(generate('python', invalidKey, []))).toThrow();
  });
});

/**
 * CMAC 的 SM4 分支：构造与上面的 AES 分支同构（SP 800-38B §6.2 子密钥 + 末块掩码 + CBC-MAC），
 * 只把分组密码换成 SM4。之前这里只有「空消息返回类型」的契约断言，没有任何向量。
 *
 * **本 describe 里有两组不同性质的期望值，不要混为一谈**：
 *
 * 1. 下面 `it.each` 的 0/16/32/64 字节四条 = **交叉实现复算的参考值**。密钥取 GB/T 32907-2016
 *    附录 A.1，消息取 RFC 4493 的 64 字节序列，标签由三条路径复算并一致：（1）OpenSSL 4.1.0
 *    的 `openssl mac -cipher SM4-CBC ... CMAC`，（2）python-cryptography 的 CMAC(SM4)，
 *    （3）纯 Python 实现 `experiments/ai-helper-2026-11-14/sm4-cmac-independent-check.py`。
 *    前两条共用 OpenSSL 的 CMAC 实现，只有第三条独立于 OpenSSL。
 *
 * 2. 最后一组 `GB/T 15852.1-2020 B 组` = **国标附录 B 的算法 5（CMAC）示例值**，见那里的注释。
 *
 * CMAC 构造的正确性由上面的 RFC 4493 AES 向量锁定；这里锁的是「换用 SM4 后子密钥、
 * 末块掩码与 CBC-MAC 不串味」以及「与国标示例一致」。
 */
describe('CMAC-SM4 block option (GB/T 32907-2016 A.1 key)', () => {
  const sm4Key = [
    0x01, 0x23, 0x45, 0x67, 0x89, 0xab, 0xcd, 0xef,
    0xfe, 0xdc, 0xba, 0x98, 0x76, 0x54, 0x32, 0x10,
  ];

  it.each([
    { length: 0, expected: '29e154322e5c7bd8ee6a25ba549b24bc' },
    { length: 16, expected: '07a0861ededd5cfcead8489011600b9c' },
    { length: 32, expected: '371c30f8106f8ff8750384e92e3e60ae' },
    { length: 64, expected: 'cc8eda3eeed4cd37b55fa09b06c6f630' },
  ])('matches the external SM4-CMAC recomputation for a $length-byte message in both languages', ({ length, expected }) => {
    const inputMessage = message.slice(0, length);
    expect(evaluateJavaScript(generate('javascript', sm4Key, inputMessage, undefined, 'sm4'))).toBe(expected);
    expect(evaluatePython(generate('python', sm4Key, inputMessage, undefined, 'sm4'))).toBe(expected);
  });

  it('matches the external recomputation for a 40-byte Bytes carrier (padding path)', () => {
    const msg40 = message.slice(0, 40);
    const jsRaw = `Uint8Array.from([${msg40.join(', ')}])`;
    const pyRaw = `bytes([${msg40.join(', ')}])`;
    const expected = '67a8e59526f59125b5d91e626d23a37a';
    expect(evaluateJavaScript(generate('javascript', sm4Key, msg40, jsRaw, 'sm4'))).toBe(expected);
    expect(evaluatePython(generate('python', sm4Key, msg40, pyRaw, 'sm4'))).toBe(expected);
  });

  it('rejects a 15-byte SM4 key in both languages', () => {
    const invalidKey = sm4Key.slice(0, 15);
    expect(() => evaluateJavaScript(generate('javascript', invalidKey, [], undefined, 'sm4'))).toThrow();
    expect(() => evaluatePython(generate('python', invalidKey, [], undefined, 'sm4'))).toThrow();
  });

  /**
   * GB/T 15852.1-2020 附录 B 的算法 5（CMAC）示例值 —— **这是国标示例，不是交叉复算参考值**。
   *
   * 来源约束（必须如实记录）：GB/T 15852.1-2020 采用 ISO/IEC 9797-1:2011，国家标准全文公开系统
   * 因版权不提供正文（README 已记）。本轮取得附录 B 表格的途径是第三方仓库
   * `yaoyuanyylyy/CMacTest`（其 `YMacTest.java` 的 `test_GBT15852_2020` 自称逐条对照附录 B），
   * **不是标准原件**。因此这组值的效力是「与一份第三方转录的国标示例一致」，不是「已核对原件」。
   *
   * 之所以敢用它，是因为两条独立路径各自算出了相同的 128 位结果，且前 8 字节正好等于附录值：
   *   （1）OpenSSL 4.1.0 `openssl mac -cipher SM4-CBC ... CMAC`
   *   （2）仓库内纯 Python 实现（不经 OpenSSL）
   * 附录给的是 Tlen=64 的截断值；块本身输出 16 字节，所以断言「前 8 字节相等」。
   *
   * 两条消息分别覆盖两个分支：消息 1 为 32 字节（整块，走 K1 路径），消息 2 为 25 字节
   * （非整块，走 10^j 填充 + K2 路径）。密钥与 GB/T 32907-2016 附录 A.1 相同。
   */
  it.each([
    { label: '32-byte message (whole block, K1 path)', text: 'This is the test message for mac', mac: '692c437100f3b5ee' },
    { label: '25-byte message (padded, K2 path)', text: 'This is the test message ', mac: '4738a6c760b280fc' },
  ])('matches GB/T 15852.1-2020 Annex B algorithm 5 for a $label', ({ text, mac }) => {
    const bytes = [...Buffer.from(text, 'utf8')];
    const fromJs = evaluateJavaScript(generate('javascript', sm4Key, bytes, undefined, 'sm4'));
    const fromPy = evaluatePython(generate('python', sm4Key, bytes, undefined, 'sm4'));
    expect(fromJs.slice(0, 16), 'JS 前 8 字节应等于附录 B 的 Tlen=64 值').toBe(mac);
    expect(fromPy.slice(0, 16), 'Python 前 8 字节应等于附录 B 的 Tlen=64 值').toBe(mac);
    // 两条实现必须给出同一个 128 位标签，而不是只在截断处巧合一致
    expect(fromJs).toBe(fromPy);
  });
});

// RFC 4493 §4 给出的 AES-CMAC 子密钥（与上面的 key 对应）。
// 期望值由独立实现（python cryptography：L=AES_K(0^128), K1=2L, K2=2K1）复算，
// 再用 ECB(mask) 对上 RFC 4493 的空消息 / 16 字节两条官方标签。
const k1 = [
  0xfb, 0xee, 0xd6, 0x18, 0x35, 0x71, 0x33, 0x66,
  0x7c, 0x85, 0xe0, 0x8f, 0x72, 0x36, 0xa8, 0xde,
];
const k2 = [
  0xf7, 0xdd, 0xac, 0x30, 0x6a, 0xe2, 0x66, 0xcc,
  0xf9, 0x0b, 0xc1, 0x1e, 0xe4, 0x6d, 0x51, 0x3b,
];

function bytesExpression(language: 'javascript' | 'python', values: number[]): string {
  return language === 'javascript'
    ? `Uint8Array.from([${values.join(', ')}])`
    : `bytes([${values.join(', ')}])`;
}

function attachBytes(
  workspace: Blockly.Workspace,
  block: Blockly.Block,
  input: string,
  expression: string,
): void {
  const value = workspace.newBlock('data_value');
  value.setFieldValue(expression, 'NUM');
  block.getInput(input)!.connection!.connect(value.outputConnection!);
}

function generateLastMask(
  language: 'javascript' | 'python',
  last: number[],
  subkeys: { k1: number[]; k2: number[] } = { k1, k2 },
): string {
  const workspace = new Blockly.Workspace();
  try {
    const mask = workspace.newBlock('cmac_last_mask');
    attachBytes(workspace, mask, 'LAST', bytesExpression(language, last));
    attachBytes(workspace, mask, 'K1', bytesExpression(language, subkeys.k1));
    attachBytes(workspace, mask, 'K2', bytesExpression(language, subkeys.k2));
    const generator = language === 'javascript' ? javascriptGenerator : pythonGenerator;
    return generator.workspaceToCode(workspace);
  } finally {
    workspace.dispose();
  }
}

/** 组合：mask(最后块) → AES-ECB；空消息与 16 字节消息的链前状态是 0^128，故一步即标签。 */
function generateMaskThenEcb(language: 'javascript' | 'python', last: number[]): string {
  const workspace = new Blockly.Workspace();
  try {
    const ecb = workspace.newBlock('mode_ecb_encrypt');
    const mask = workspace.newBlock('cmac_last_mask');
    attachBytes(workspace, mask, 'LAST', bytesExpression(language, last));
    attachBytes(workspace, mask, 'K1', bytesExpression(language, k1));
    attachBytes(workspace, mask, 'K2', bytesExpression(language, k2));
    ecb.getInput('DATA')!.connection!.connect(mask.outputConnection!);
    attachBytes(workspace, ecb, 'KEY', bytesExpression(language, key));
    const generator = language === 'javascript' ? javascriptGenerator : pythonGenerator;
    return generator.workspaceToCode(workspace);
  } finally {
    workspace.dispose();
  }
}

describe('CMAC last-block mask (SP 800-38B §6.2 步骤 2–4)', () => {
  it('exposes Bytes ports on all three inputs and the output', () => {
    const workspace = new Blockly.Workspace();
    try {
      const block = workspace.newBlock('cmac_last_mask');
      expect(block.outputConnection!.getCheck()).toEqual(['Bytes']);
      expect(block.getInput('LAST')!.connection!.getCheck()).toEqual(['Bytes']);
      expect(block.getInput('K1')!.connection!.getCheck()).toEqual(['Bytes']);
      expect(block.getInput('K2')!.connection!.getCheck()).toEqual(['Bytes']);
    } finally {
      workspace.dispose();
    }
  });

  it.each([
    { name: '空消息', last: [] as number[], expected: '77ddac306ae266ccf90bc11ee46d513b' },
    {
      name: '整块（16 字节）',
      last: message.slice(0, 16),
      expected: '902f68fa1b31acf095b89e9e01a5bff4',
    },
    {
      name: '不完整块（15 字节）',
      last: message.slice(0, 15),
      expected: '9c1c12d244a2f95a1036bf0f97fe46bb',
    },
    {
      name: '不完整块（8 字节）',
      last: message.slice(32, 40),
      expected: 'c715b076c9be82dd790bc11ee46d513b',
    },
  ])('masks $name in both languages', ({ last, expected }) => {
    expect(evaluateJavaScript(generateLastMask('javascript', last))).toBe(expected);
    expect(evaluatePython(generateLastMask('python', last))).toBe(expected);
  });

  it.each([
    { name: '空消息', last: [] as number[], expected: 'bb1d6929e95937287fa37d129b756746' },
    {
      name: '16 字节单块消息',
      last: message.slice(0, 16),
      expected: '070a16b46b4d4144f79bdd9dd04a287c',
    },
  ])('组合 AES-ECB 后复现 RFC 4493 的 $name 标签', ({ last, expected }) => {
    expect(evaluateJavaScript(generateMaskThenEcb('javascript', last))).toBe(expected);
    expect(evaluatePython(generateMaskThenEcb('python', last))).toBe(expected);
  });

  it('rejects an over-long last block and wrong-size subkeys in both languages', () => {
    expect(() => evaluateJavaScript(generateLastMask('javascript', Array(17).fill(0)))).toThrow();
    expect(() => evaluatePython(generateLastMask('python', Array(17).fill(0)))).toThrow();
    expect(() =>
      evaluateJavaScript(generateLastMask('javascript', [], { k1: k1.slice(0, 15), k2 })),
    ).toThrow();
    expect(() =>
      evaluatePython(generateLastMask('python', [], { k1: k1.slice(0, 15), k2 })),
    ).toThrow();
  });
});
