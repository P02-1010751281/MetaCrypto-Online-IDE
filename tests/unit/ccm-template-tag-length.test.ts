// @vitest-environment jsdom
/**
 * `proc_mode_ccm` 模板的标签长度接线（SP 800-38C §5.1：Tlen ∈ {4,6,8,10,12,14,16}）
 *
 * 背景：`scripts/verify-templates.ts` 的 CCM 用例只覆盖 Tlen = 4/6/8（即 SP 800-38C
 * 附录 C.1–C.3 给出的三条官方示例）。模板把 `tagLen` 参数接进 CBC-MAC 的 B0 flags 与
 * 标签截断长度，其余四个合法取值（10/12/14/16）没有回归——一旦接线退化成常量，
 * 官方向量仍然全绿。本测试按 10/12/14/16 参数化，并把非法值（5/2/18）作为负例。
 *
 * 期望值在测试内用 node:crypto 的 aes-128-ccm 现算，不写死在用例里；为了让这条 oracle
 * 路径本身可信，先断言它能复现 C.1 官方向量 7162015b4dac255d（Tlen=4）。生成器侧的
 * JS/Python 代码与 oracle 无关：两条输出都必须等于 oracle，等于双向独立比对。
 */
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import 'blockly/blocks';
import { execFileSync } from 'node:child_process';
import { createCipheriv } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/javascript';
import '@/generators/python';

import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

setLocale(enMessages as unknown as Record<string, string>);

const pythonCommand = process.env.CIPHER_CAT_PYTHON ||
  (process.platform === 'win32' ? 'python' : 'python3');

const hex = (text: string): number[] => text.match(/../g)!.map((pair) => parseInt(pair, 16));

/** SP 800-38C 附录 C.1 的 key/nonce/AAD/明文：用来校准 oracle 路径 */
const C1_KEY = hex('404142434445464748494a4b4c4d4e4f');
const C1_NONCE = hex('10111213141516');
const C1_AAD = hex('0001020304050607');
const C1_MSG = hex('20212223');

/**
 * 附录 C.1–C.3 三条官方向量的「密文 ‖ 标签」，逐字节抄自 NIST.SP.800-38C.pdf。
 *
 * 抄写要点：原文每个示例既有 `T`（CBC-MAC 的**未加密**结果，长度等于 Tlen）又有 `C`
 * （密文行，最后一段就是最终标签）。只有 C 行的尾部才是标签；把 T 当标签会得到错误期望值
 * （R13 GLM 席就踩了这个坑，把 C.3 的 `T = 67c99240c7d51048` 拼在密文后面报成 mismatch）。
 */
const PUBLISHED_VECTORS = [
  {
    name: 'C.1',
    key: C1_KEY,
    nonce: C1_NONCE,
    aad: C1_AAD,
    msg: C1_MSG,
    tagLength: 4,
    cOrT: '7162015b4dac255d',
  },
  {
    name: 'C.2',
    key: C1_KEY,
    nonce: hex('1011121314151617'),
    aad: hex('000102030405060708090a0b0c0d0e0f'),
    msg: hex('202122232425262728292a2b2c2d2e2f'),
    tagLength: 6,
    cOrT: 'd2a1f0e051ea5f62081a7792073d593d1fc64fbfaccd',
  },
  {
    name: 'C.3',
    key: C1_KEY,
    nonce: hex('101112131415161718191a1b'),
    aad: hex('000102030405060708090a0b0c0d0e0f10111213'),
    msg: hex('202122232425262728292a2b2c2d2e2f3031323334353637'),
    tagLength: 8,
    cOrT: 'e3b201a9f5b71a7a9b1ceaeccd97e70b6176aad9a4428aa5484392fbc1b09951',
  },
] as const;

/**
 * 模板其余用例使用的输入。**这不是自拟参数**：KEY/NONCE/AAD/MSG 与 SP 800-38C 附录 C.2 的
 * K/N/A/P 完全相同（Nlen=64、Alen=128、Plen=128）。选它是因为 C.2 的 N 只有 8 字节（L=7），
 * 明文长度上限足够大；同时它给了一条可对账的官方锚点——Tlen=48bit 时本文件的 oracle 应复现
 * 原文的 `C‖T = d2a1f0e051ea5f62081a7792073d593d` ‖ `1fc64fbfaccd`（已实测一致）。
 * 注意 C.2 原文把 T（未加密 CBC-MAC）与 C 分列，最终标签是 C 行的后 6 字节。
 */
const KEY = C1_KEY;
const NONCE = hex('1011121314151617');
const AAD = hex('000102030405060708090a0b0c0d0e0f');
const MSG = hex('202122232425262728292a2b2c2d2e2f');

/** 独立 oracle：Node/OpenSSL 的 AES-128-CCM，返回 密文‖标签 */
function oracleCcm(
  key: number[],
  nonce: number[],
  aad: number[],
  msg: number[],
  tagLength: number,
): string {
  const cipher = createCipheriv('aes-128-ccm', Buffer.from(key), Buffer.from(nonce), {
    authTagLength: tagLength,
  });
  cipher.setAAD(Buffer.from(aad), { plaintextLength: msg.length });
  const ciphertext = Buffer.concat([cipher.update(Buffer.from(msg)), cipher.final()]);
  return Buffer.concat([ciphertext, cipher.getAuthTag()]).toString('hex');
}

function jsUint8(values: number[]): string {
  return `Uint8Array.from([${values.join(', ')}])`;
}

function pyBytes(values: number[]): string {
  return `bytes([${values.join(', ')}])`;
}

function jsList(values: number[]): string {
  return `[${values.join(', ')}]`;
}

function pyList(values: number[]): string {
  return `[${values.join(', ')}]`;
}

/**
 * 按模板块的真实路径造工作区：创建 proc_mode_ccm → 改名 → 触发 onchange 注入预填。
 * 与 scripts/verify-templates.ts 的构造方式一致，确保测的是模板实际会生成的东西。
 *
 * 无渲染工作区里的块没有 initSvg/render，而预填注入会显式调用它们；这里按
 * verify-templates.ts 的做法临时替换成空实现，注入结束后恢复。
 */
function buildTemplateWorkspace(): Blockly.Workspace {
  const prototype = Blockly.Block.prototype as unknown as {
    initSvg?: () => void;
    render?: () => void;
  };
  const originalInitSvg = prototype.initSvg;
  const originalRender = prototype.render;
  prototype.initSvg = () => undefined;
  prototype.render = () => undefined;
  Blockly.Events.disable();
  try {
    const workspace = new Blockly.Workspace();
    const root = workspace.newBlock('proc_mode_ccm');
    root.setFieldValue('Tpl_mode_ccm', 'FUNC_NAME');
    const onchange = (root as unknown as { onchange?: (event: unknown) => void }).onchange;
    if (!onchange) throw new Error('proc_mode_ccm: 模板未注册 onchange 预填处理器');
    onchange.call(root, { type: 'create', blockId: root.id });
    const body = root.getInput('BODY')?.connection?.targetBlock();
    const ret = root.getInput('RETURN')?.connection?.targetBlock();
    if (!body || !ret) throw new Error('proc_mode_ccm: BODY/RETURN 预填未注入');
    return workspace;
  } finally {
    Blockly.Events.enable();
    if (originalInitSvg) prototype.initSvg = originalInitSvg;
    else delete prototype.initSvg;
    if (originalRender) prototype.render = originalRender;
    else delete prototype.render;
  }
}

function generate(language: 'javascript' | 'python', call: string, driverTail: string): string {
  const workspace = buildTemplateWorkspace();
  try {
    const generator = language === 'javascript' ? javascriptGenerator : pythonGenerator;
    const code = generator.workspaceToCode(workspace);
    return `${code}\n${call}\n${driverTail}`;
  } finally {
    workspace.dispose();
  }
}

function evaluateJavaScript(program: string): string {
  return execFileSync(process.execPath, ['-e', program], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function evaluatePython(program: string): string {
  return execFileSync(pythonCommand, ['-c', program], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

/** 运行生成代码并要求它拒绝该标签长度（核对的是模板透传后的 tagLen 校验，而不是任意运行期错误）。 */
function expectRejects(
  program: string,
  language: 'javascript' | 'python',
  label: number | string,
  pattern: RegExp = /CCM tagLen/,
): void {
  try {
    if (language === 'javascript') evaluateJavaScript(program);
    else evaluatePython(program);
  } catch (error) {
    const stderr = (error as { stderr?: string | Buffer }).stderr;
    const detail = `${stderr ?? ''}${(error as Error).message}`;
    expect(detail, `${language}:${label}`).toMatch(pattern);
    // 按语言惯例分别锁定：JS RangeError / Python ValueError（不要求跨语言同类型）
    expect(detail, `${language}:${label}`).toContain(
      language === 'javascript' ? 'RangeError' : 'ValueError',
    );
    return;
  }
  throw new Error(`${language}: ${label} 未被拒绝`);
}

function jsProgram(tagLength: number): string {
  const call = [
    'const result = Tpl_mode_ccm(',
    `  ${jsUint8(KEY)},`,
    `  ${jsList(NONCE)},`,
    `  ${jsList(AAD)},`,
    `  ${jsUint8(MSG)},`,
    `  ${tagLength},`,
    ');',
  ].join('\n');
  return generate('javascript', call, 'console.log(Buffer.from(result).toString("hex"));');
}

function pyProgram(tagLength: number): string {
  const call = [
    'result = Tpl_mode_ccm(',
    `    ${pyBytes(KEY)},`,
    `    ${pyList(NONCE)},`,
    `    ${pyList(AAD)},`,
    `    ${pyBytes(MSG)},`,
    `    ${tagLength},`,
    ')',
  ].join('\n');
  return generate('python', call, 'print(bytes(result).hex())');
}

/** 生成的代码以表达式语句结尾；把它摘出来当天驱动，让整段程序打印十六进制 */
function withHexDriver(program: string, language: 'javascript' | 'python'): string {
  const lines = program.trim().split('\n');
  const expression = lines.pop()!.replace(/;$/, '');
  const driver =
    language === 'javascript'
      ? `console.log(Buffer.from(${expression}).toString("hex"));`
      : `print(bytes(${expression}).hex())`;
  return [...lines, driver].join('\n');
}

function attachValue(block: Blockly.Block, input: string, expression: string): void {
  const value = block.workspace.newBlock('data_value');
  value.setFieldValue(expression, 'NUM');
  block.getInput(input)!.connection!.connect(value.outputConnection!);
}

/** 只要 B0 的生成代码：`ccm_b0(nonce, msgLen, aadLen, tagLen)` 是 SP 800-38C §A.2 的格式化首块 */
function buildB0(nonce: number[], msgLen: number, tagLen: number): { javascript: string; python: string } {
  const workspace = new Blockly.Workspace();
  try {
    const block = workspace.newBlock('ccm_b0');
    attachValue(block, 'NONCE', `[${nonce.join(', ')}]`);
    attachValue(block, 'MSGLEN', String(msgLen));
    attachValue(block, 'AADLEN', '0');
    attachValue(block, 'TAGLEN', String(tagLen));
    return {
      javascript: javascriptGenerator.workspaceToCode(workspace),
      python: pythonGenerator.workspaceToCode(workspace),
    };
  } finally {
    workspace.dispose();
  }
}

describe('proc_mode_ccm tagLen wiring (SP 800-38C §5.1)', () => {
  // 三条官方向量全部过一遍：C.1 原来就有，C.2（本文件第二组参数正是它）与 C.3 是 R13 补的。
  // 这一步只校准 oracle（node:crypto），不碰生成器；生成器比对在下面的用例里。
  it.each(PUBLISHED_VECTORS)(
    'the node:crypto CCM oracle reproduces the published $name vector',
    ({ key, nonce, aad, msg, tagLength, cOrT }) => {
      expect(oracleCcm(key, nonce, aad, msg, tagLength)).toBe(cOrT);
    },
  );

  it.each([10, 12, 14, 16])(
    'both languages match an independent AES-CCM for Tlen = %i',
    (tagLength) => {
      const expected = oracleCcm(KEY, NONCE, AAD, MSG, tagLength);
      expect(expected).toHaveLength((MSG.length + tagLength) * 2);
      expect(evaluateJavaScript(jsProgram(tagLength))).toBe(expected);
      expect(evaluatePython(pyProgram(tagLength))).toBe(expected);
    },
  );

  it.each([2, 5, 18])('rejects the illegal Tlen = %i in both languages', (tagLength) => {
    expectRejects(jsProgram(tagLength), 'javascript', tagLength);
    expectRejects(pyProgram(tagLength), 'python', tagLength);
  });

  it('encodes the largest legal plaintext length for the shortest nonce (L=2)', () => {
    // nonce 13 字节 → L=2 → p < 2^16；B0 = flags(0x09) ‖ nonce ‖ 0xffff
    const nonce13 = hex('101112131415161718191a1b1c');
    const expected = '09' + nonce13.map((b) => b.toString(16).padStart(2, '0')).join('') + 'ffff';
    const program = buildB0(nonce13, 65535, 4);
    expect(evaluateJavaScript(withHexDriver(program.javascript, 'javascript'))).toBe(expected);
    expect(evaluatePython(withHexDriver(program.python, 'python'))).toBe(expected);
  });

  it('rejects a plaintext length at 2^(8L) (SP 800-38C A.1)', () => {
    const nonce13 = hex('101112131415161718191a1b1c');
    const program = buildB0(nonce13, 65536, 4);
    expectRejects(withHexDriver(program.javascript, 'javascript'), 'javascript', 65536, /CCM message is too long/);
    expectRejects(withHexDriver(program.python, 'python'), 'python', 65536, /CCM message is too long/);
  });
});
