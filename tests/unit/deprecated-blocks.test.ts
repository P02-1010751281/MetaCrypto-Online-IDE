// @vitest-environment jsdom
import * as Blockly from 'blockly/core';
import 'blockly/blocks';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import '@/blocks/data/number';
import '@/blocks/data/bytes';
import '@/blocks/data/measurement';
import '@/blocks/data/convert';
import '@/blocks/symmetric';
import '@/blocks/ctrl/iterate';
import '@/blocks/cmac/blocks';
import '@/blocks/gcm/blocks';
import '@/blocks/ccm/blocks';
import '@/blocks/xts';
import '@/blocks/ctrl/abort';
import '@/blocks/procedure';
import '@/generators/javascript/symmetric';
import '@/generators/python/symmetric';
import '@/blocks/hkdf/blocks';
import '@/generators/javascript';
import '@/generators/javascript/data/bytes';
import '@/generators/javascript/ctrl/iterate';
import '@/generators/javascript/hash/sha3';
import '@/generators/javascript/hkdf/blocks';
import '@/generators/python';
import '@/generators/python/data/bytes';
import '@/generators/python/ctrl/iterate';
import '@/generators/python/hash/sha3';
import '@/generators/python/hkdf/blocks';

import { DEPRECATED_BLOCKS, DEPRECATED_BLOCK_TYPES } from '@/blocks/deprecated';
import { createToolboxConfig } from '@/utils/toolbox-config';

import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';

// headless 环境没有 i18n：变量字段的选项读 Blockly.Msg，缺了在建 variables_get 时直接抛错。
setLocale(enMessages as unknown as Record<string, string>);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');

interface ToolboxCategory {
  contents?: Array<{ kind?: string; type?: string }>;
}

/** 工具箱静态类目里列出的全部块类型（动态类目没有静态清单，跳过）。 */
function toolboxBlockTypes(): string[] {
  const categories = (createToolboxConfig() as unknown as { contents: ToolboxCategory[] }).contents;
  const types: string[] = [];
  for (const category of categories) {
    for (const item of category.contents ?? []) {
      if (item.kind === 'block' && typeof item.type === 'string') types.push(item.type);
    }
  }
  return types;
}

/** 收集一份工作区 JSON 里出现的全部块类型（含嵌套输入与 next 链）。 */
function workspaceBlockTypes(workspace: unknown): Set<string> {
  const types = new Set<string>();
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (node === null || typeof node !== 'object') return;
    const record = node as { type?: unknown };
    if (typeof record.type === 'string') types.add(record.type);
    Object.values(node as Record<string, unknown>).forEach(walk);
  };
  walk(workspace);
  return types;
}

function withWorkspace<T>(build: (workspace: Blockly.Workspace) => T): T {
  const workspace = new Blockly.Workspace();
  try {
    return build(workspace);
  } finally {
    workspace.dispose();
  }
}

function literal(workspace: Blockly.Workspace, text: string): Blockly.Block {
  const block = workspace.newBlock('data_value');
  block.setFieldValue(text, 'NUM');
  return block;
}

function connect(block: Blockly.Block, input: string, value: Blockly.Block): void {
  const connection = block.getInput(input)?.connection;
  if (!connection) throw new Error(`block ${block.type} 缺少输入 ${input}`);
  connection.connect(value.outputConnection!);
}

interface SinkVector {
  readonly label: string;
  readonly expected: string;
}

interface EquivalenceCase {
  readonly vectors: ReadonlyArray<SinkVector>;
  /** 按 kind 搭出复合块或登记表里写的基元链；vector 用下标定位，避免泛型表带来的断言。 */
  readonly build: (
    workspace: Blockly.Workspace,
    kind: 'deprecated' | 'composition',
    index: number,
  ) => void;
}

const BYTE_0B_22 = `[${Array.from({ length: 22 }, () => '0x0b').join(',')}]`;

const HKDF_VECTORS = [
  {
    label: 'RFC 5869 §A.1（SHA-256，L=42）',
    salt: '[0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x07,0x08,0x09,0x0a,0x0b,0x0c]',
    ikm: BYTE_0B_22,
    info: '[0xf0,0xf1,0xf2,0xf3,0xf4,0xf5,0xf6,0xf7,0xf8,0xf9]',
    len: '42',
    expected: '3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf34007208d5b887185865',
  },
  {
    label: 'RFC 5869 §A.3（空 salt / 空 info，L=32）',
    salt: '[]',
    ikm: BYTE_0B_22,
    info: '[]',
    len: '32',
    expected: '8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d',
  },
] as const;

const SHA3_VECTORS = [
  {
    label: 'FIPS 202 SHA3-256("abc")',
    msg: '[0x61,0x62,0x63]',
    expected: '3a985da74fe225b2045c172d6bd390bd855f086e3e9d525b46bfe24511431532',
  },
  {
    // 135 字节：rate=136 之前恰好少一个字节，专测填充与分块。
    label: 'FIPS 202 SHA3-256(0x00..0x86)（135 字节，rate 边界）',
    msg: `[${Array.from({ length: 135 }, (_, i) => `0x${i.toString(16).padStart(2, '0')}`).join(',')}]`,
    expected: 'fded8fd9d6551c601eeb3b7c6bc5e5cfd8aad1d015b7e9aaa9c9b9475231d5e2',
  },
] as const;

const SP38A_MSG = '[0x6b,0xc1,0xbe,0xe2,0x2e,0x40,0x9f,0x96,0xe9,0x3d,0x7e,0x11,0x73,0x93,0x17,0x2a]';
const SP38A_CT = '[0x3a,0xd7,0x7b,0xb4,0x0d,0x7a,0x36,0x60,0xa8,0x9e,0xca,0xf3,0x24,0x66,0xef,0x97]';
const SP38A_KEY = '[0x2b,0x7e,0x15,0x16,0x28,0xae,0xd2,0xa6,0xab,0xf7,0x15,0x88,0x09,0xcf,0x4f,0x3c]';
const SP38A_IV = '[0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x07,0x08,0x09,0x0a,0x0b,0x0c,0x0d,0x0e,0x0f]';
const SP38A_NONCE = '[0xf0,0xf1,0xf2,0xf3,0xf4,0xf5,0xf6,0xf7,0xf8,0xf9,0xfa,0xfb,0xfc,0xfd,0xfe,0xff]';

const MODE_ECB_VECTORS = [{ label: 'SP 800-38A F.1.1（单分组）', expected: '3ad77bb40d7a3660a89ecaf32466ef97' }] as const;
const MODE_ECB_DECRYPT_VECTORS = [{ label: 'SP 800-38A F.1.2（单分组）', expected: '6bc1bee22e409f96e93d7e117393172a' }] as const;
const MODE_CBC_VECTORS = [{ label: 'SP 800-38A F.2.1（单分组）', expected: '7649abac8119b246cee98e9b12e9197d' }] as const;
const MODE_CTR_VECTORS = [{ label: 'SP 800-38A F.5.1（单分组）', expected: '874d6191b620e3261bef6864990db6ce' }] as const;

/** RFC 4493 §4 的示例密钥与 64 字节消息；四组向量取 msg[:0/16/40/64]。 */
/** GCM 规范 Test Case 13 / 1 / 2（SP 800-38D §7.1 的输入编排）。 */
const GCM_TC13_KEY = 'feffe9928665731c6d6a8f9467308308';
const GCM_TC13_IV = 'cafebabefacedbaddecaf888';
const GCM_TC13_MSG =
  'd9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a72' +
  '1c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b391aafd255';
const byteArray = (hex: string): string => `[${(hex.match(/../g) ?? []).map((pair) => `0x${pair}`).join(',')}]`;
const zeroArray = (length: number): string => `[${Array.from({ length }, () => '0x00').join(',')}]`;
const CCM_KEY = '[0x40,0x41,0x42,0x43,0x44,0x45,0x46,0x47,0x48,0x49,0x4a,0x4b,0x4c,0x4d,0x4e,0x4f]';
const CCM_NONCE = '[0x10,0x11,0x12,0x13,0x14,0x15,0x16]';
const CCM_AAD = '[0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x07]';
/** SP 800-38C 附录 C Example 1：C‖T（Tlen=4）→ 明文 20 21 22 23。 */
const CCM_DECRYPT_VECTORS = [
  {
    label: 'SP 800-38C 附录 C Example 1（Tlen=4）',
    ct: '[0x71,0x62,0x01,0x5b,0x4d,0xac,0x25,0x5d]',
    expected: '20212223',
  },
];
/** SP 800-38C 附录 C 的三组加密向量（t=4/6/8）：期望值是 C‖T。 */
const CCM_MSG1 = '[0x20,0x21,0x22,0x23]';
const CCM_NONCE2 = '[0x10,0x11,0x12,0x13,0x14,0x15,0x16,0x17]';
const CCM_AAD2 =
  '[0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x07,0x08,0x09,0x0a,0x0b,0x0c,0x0d,0x0e,0x0f]';
const CCM_MSG2 =
  '[0x20,0x21,0x22,0x23,0x24,0x25,0x26,0x27,0x28,0x29,0x2a,0x2b,0x2c,0x2d,0x2e,0x2f]';
const CCM_NONCE3 =
  '[0x10,0x11,0x12,0x13,0x14,0x15,0x16,0x17,0x18,0x19,0x1a,0x1b]';
const CCM_AAD3 =
  '[0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x07,0x08,0x09,0x0a,0x0b,0x0c,0x0d,0x0e,0x0f,0x10,0x11,0x12,0x13]';
const CCM_MSG3 =
  '[0x20,0x21,0x22,0x23,0x24,0x25,0x26,0x27,0x28,0x29,0x2a,0x2b,0x2c,0x2d,0x2e,0x2f,0x30,0x31,0x32,0x33,0x34,0x35,0x36,0x37]';
const CCM_ENCRYPT_VECTORS = [
  {
    label: 'SP 800-38C 附录 C.1 Example 1（t=4）',
    tagLen: 4,
    nonce: `${CCM_NONCE}`,
    aad: `${CCM_AAD}`,
    msg: `${CCM_MSG1}`,
    expected: '7162015b4dac255d',
  },
  {
    label: 'SP 800-38C 附录 C.2 Example 2（t=6）',
    tagLen: 6,
    nonce: `${CCM_NONCE2}`,
    aad: `${CCM_AAD2}`,
    msg: `${CCM_MSG2}`,
    expected: 'd2a1f0e051ea5f62081a7792073d593d1fc64fbfaccd',
  },
  {
    label: 'SP 800-38C 附录 C.3 Example 3（t=8）',
    tagLen: 8,
    nonce: `${CCM_NONCE3}`,
    aad: `${CCM_AAD3}`,
    msg: `${CCM_MSG3}`,
    expected: 'e3b201a9f5b71a7a9b1ceaeccd97e70b6176aad9a4428aa5484392fbc1b09951',
  },
] as const;
const XTS_KEY = `[${Array.from({ length: 32 }, (_, i) => `0x${i.toString(16).padStart(2, '0')}`).join(',')}]`;
const xtsData = (length: number): string =>
  `[${Array.from({ length }, (_, i) => `0x${i.toString(16).padStart(2, '0')}`).join(',')}]`;
/** IEEE 1619-2007 向量用的数据单元序号：0^64 ‖ 01..08。 */
const XTS_UNIT_SEQ_TWEAK =
  '[0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x00,0x01,0x02,0x03,0x04,0x05,0x06,0x07,0x08]';
/** XTS-Encrypt 的两组等价向量：整块与 47 字节密文窃取。 */
const XTS_VECTORS = [
  {
    label: 'IEEE 1619-2007 向量（64 字节数据单元）',
    tweak: XTS_UNIT_SEQ_TWEAK,
    msg: xtsData(64),
    expected: '76cbc38d4c92206b50338462cbc8795a74f66940f3300ce2aeb061b81dd5cc7233ecdaf43dc3db2f2a8d7a6e02d2842683914f82d93efbb71032d0116f902d3a',
  },
  {
    label: 'XTS 密文窃取（47 字节数据单元）',
    tweak: zeroArray(16),
    msg: xtsData(47),
    expected: '74a109aabf1937c022d19da4b96cbc40898efc5e89361314f9c89d1766bfb081b8ddc9c0653a7fb0dc8425c7ef276d',
  },
];

const GCM_VECTORS = [
  {
    label: 'SP 800-38D §7.1 TC13（空 AAD、64 字节明文）',
    key: byteArray(GCM_TC13_KEY),
    iv: byteArray(GCM_TC13_IV),
    aad: '[]',
    msg: byteArray(GCM_TC13_MSG),
    expected:
      '42831ec2217774244b7221b784d0d49ce3aa212f2c02a4e035c17e2329aca12e' +
      '21d514b25466931c7d8f6a5aac84aa051ba30b396a0aac973d58e091473f5985' +
      '4d5c2af327cd64a62cf35abd2ba6fab4',
  },
  {
    label: 'GCM 规范 TC1（全零输入、空 AAD）',
    key: zeroArray(16),
    iv: zeroArray(12),
    aad: '[]',
    msg: zeroArray(16),
    expected: '0388dace60b6a392f328c2b971b2fe78ab6e47d42cec13bdf53a67b21257bddf',
  },
  {
    label: 'GCM 规范 TC2（全零输入、16 字节 AAD）',
    key: zeroArray(16),
    iv: zeroArray(12),
    aad: zeroArray(16),
    msg: zeroArray(16),
    expected: '0388dace60b6a392f328c2b971b2fe78d24e503a1bb037071c71b35d987b8657',
  },
];

const CMAC_KEY_HEX = '2b7e151628aed2a6abf7158809cf4f3c';
const CMAC_MSG_HEX =
  '6bc1bee22e409f96e93d7e117393172aae2d8a571e03ac9c9eb76fac45af8e51' +
  '30c81c46a35ce411e5fbc1191a0a52eff69f2445df4f9b17ad2b417be66c3710';
const cmacHex = (value: number): string => `0x${value.toString(16).padStart(2, '0')}`;
const cmacKeyLiteral = `[${bytesOf(CMAC_KEY_HEX).map(cmacHex).join(',')}]`;
const cmacMessage = (length: number): string => `[${bytesOf(CMAC_MSG_HEX).slice(0, length).map(cmacHex).join(',')}]`;
const CMAC_VECTORS = [
  { label: 'RFC 4493 §4（空消息）', msg: '[]', expected: 'bb1d6929e95937287fa37d129b756746' },
  { label: 'RFC 4493 §4（16 字节消息）', msg: cmacMessage(16), expected: '070a16b46b4d4144f79bdd9dd04a287c' },
  { label: 'RFC 4493 §4（40 字节消息）', msg: cmacMessage(40), expected: 'dfa66747de9ae63030ca32611497c827' },
  { label: 'RFC 4493 §4（64 字节消息）', msg: cmacMessage(64), expected: '51f0bebf7e3b9d92fc49741779363cfe' },
];

/** 按 XTS 复合块或基元链搭一份工作区；拒绝路径用例也复用它。 */
function buildXtsCase(
  workspace: Blockly.Workspace,
  kind: 'deprecated' | 'composition',
  key: string,
  tweak: string,
  msg: string,
): void {
  if (kind === 'deprecated') {
    const composite = workspace.newBlock('xts_encrypt');
    connect(composite, 'KEY', literal(workspace, key));
    connect(composite, 'TWEAK', literal(workspace, tweak));
    connect(composite, 'MSG', literal(workspace, msg));
    return;
  }
  // 组合侧载入替代演示（XTS_Encrypt 只用基元 + 中止块搭建），再补一次调用。
  Blockly.serialization.workspaces.load(
    JSON.parse(
      readFileSync(resolve(process.cwd(), DEPRECATED_BLOCKS.xts_encrypt.demo), 'utf8'),
    ) as { [key: string]: unknown },
    workspace,
  );
  const call = workspace.newBlock('procedures_callreturn');
  call.setFieldValue('XTS_Encrypt', 'NAME');
  connect(call, 'ARG0', literal(workspace, key));
  connect(call, 'ARG1', literal(workspace, tweak));
  connect(call, 'ARG2', literal(workspace, msg));
  // 演示里两段 procedure 的 y 最大到 2200：调用块必须排在最后，生成代码的末行才是这次调用。
  call.moveBy(0, 4000);
}

/** 每个降格条目都必须有一组等价用例：登记表与用例表互相钉死。 */
const EQUIVALENCE: Readonly<Record<string, EquivalenceCase>> = {
  hkdf: {
    vectors: HKDF_VECTORS,
    build: (workspace, kind, index) => {
      const vector = HKDF_VECTORS[index];
      if (kind === 'deprecated') {
        const composite = workspace.newBlock('hkdf');
        connect(composite, 'SALT', literal(workspace, vector.salt));
        connect(composite, 'IKM', literal(workspace, vector.ikm));
        connect(composite, 'INFO', literal(workspace, vector.info));
        connect(composite, 'LEN', literal(workspace, vector.len));
        return;
      }
      const expand = workspace.newBlock('hkdf_expand');
      connect(expand, 'INFO', literal(workspace, vector.info));
      connect(expand, 'LEN', literal(workspace, vector.len));
      const extract = workspace.newBlock('hkdf_extract');
      connect(extract, 'SALT', literal(workspace, vector.salt));
      connect(extract, 'IKM', literal(workspace, vector.ikm));
      connect(expand, 'PRK', extract);
    },
  },
  mode_ecb_encrypt: {
    vectors: MODE_ECB_VECTORS,
    build: (workspace, kind) => {
      if (kind === 'deprecated') {
        const composite = workspace.newBlock('mode_ecb_encrypt');
        connect(composite, 'DATA', literal(workspace, SP38A_MSG));
        connect(composite, 'KEY', literal(workspace, SP38A_KEY));
        return;
      }
      // 单分组 ECB = 一次 AES-128 整块加密（零填充对整块是恒等）。
      const encrypt = workspace.newBlock('aes_encrypt_block');
      connect(encrypt, 'STATE', literal(workspace, SP38A_MSG));
      connect(encrypt, 'KEY', literal(workspace, SP38A_KEY));
    },
  },
  mode_ecb_decrypt: {
    vectors: MODE_ECB_DECRYPT_VECTORS,
    build: (workspace, kind) => {
      if (kind === 'deprecated') {
        const composite = workspace.newBlock('mode_ecb_decrypt');
        connect(composite, 'DATA', literal(workspace, SP38A_CT));
        connect(composite, 'KEY', literal(workspace, SP38A_KEY));
        return;
      }
      const decrypt = workspace.newBlock('aes_decrypt_block');
      connect(decrypt, 'STATE', literal(workspace, SP38A_CT));
      connect(decrypt, 'KEY', literal(workspace, SP38A_KEY));
    },
  },
  mode_cbc_encrypt: {
    vectors: MODE_CBC_VECTORS,
    build: (workspace, kind) => {
      if (kind === 'deprecated') {
        const composite = workspace.newBlock('mode_cbc_encrypt');
        connect(composite, 'DATA', literal(workspace, SP38A_MSG));
        connect(composite, 'KEY', literal(workspace, SP38A_KEY));
        connect(composite, 'IV', literal(workspace, SP38A_IV));
        return;
      }
      // 单分组 CBC：C_1 = E_K(P_1 ⊕ IV)。
      const encrypt = workspace.newBlock('aes_encrypt_block');
      connect(encrypt, 'KEY', literal(workspace, SP38A_KEY));
      const xor = workspace.newBlock('data_bytes_xor');
      connect(xor, 'A', literal(workspace, SP38A_MSG));
      connect(xor, 'B', literal(workspace, SP38A_IV));
      connect(encrypt, 'STATE', xor);
    },
  },
  mode_ctr_encrypt: {
    vectors: MODE_CTR_VECTORS,
    build: (workspace, kind) => {
      if (kind === 'deprecated') {
        const composite = workspace.newBlock('mode_ctr_encrypt');
        connect(composite, 'DATA', literal(workspace, SP38A_MSG));
        connect(composite, 'KEY', literal(workspace, SP38A_KEY));
        connect(composite, 'NONCE', literal(workspace, SP38A_NONCE));
        return;
      }
      // 单分组 CTR：C_1 = P_1 ⊕ E_K(T_1)，T_1 就是初始计数器块。
      const encrypt = workspace.newBlock('aes_encrypt_block');
      connect(encrypt, 'STATE', literal(workspace, SP38A_NONCE));
      connect(encrypt, 'KEY', literal(workspace, SP38A_KEY));
      const xor = workspace.newBlock('data_bytes_xor');
      connect(xor, 'A', literal(workspace, SP38A_MSG));
      connect(xor, 'B', encrypt);
    },
  },
  ccm_decrypt: {
    vectors: CCM_DECRYPT_VECTORS,
    build: (workspace, kind, index) => {
      const vector = CCM_DECRYPT_VECTORS[index];
      if (kind === 'deprecated') {
        const composite = workspace.newBlock('ccm_decrypt');
        composite.setFieldValue('4', 'TAGLEN');
        connect(composite, 'KEY', literal(workspace, CCM_KEY));
        connect(composite, 'NONCE', literal(workspace, CCM_NONCE));
        connect(composite, 'AAD', literal(workspace, CCM_AAD));
        connect(composite, 'CT', literal(workspace, vector.ct));
        return;
      }
      // 组合侧载入替代演示（CCM_Decrypt 只用基元 + 中止块搭建），再补一次调用。
      Blockly.serialization.workspaces.load(
        JSON.parse(
          readFileSync(resolve(process.cwd(), DEPRECATED_BLOCKS.ccm_decrypt.demo), 'utf8'),
        ) as { [key: string]: unknown },
        workspace,
      );
      const call = workspace.newBlock('procedures_callreturn');
      call.setFieldValue('CCM_Decrypt', 'NAME');
      connect(call, 'ARG0', literal(workspace, CCM_KEY));
      connect(call, 'ARG1', literal(workspace, CCM_NONCE));
      connect(call, 'ARG2', literal(workspace, CCM_AAD));
      connect(call, 'ARG3', literal(workspace, vector.ct));
      // CCM_Decrypt 下沉后 tagLen 是第 5 个参数（值输入）：Example 1 用 t=4。
      connect(call, 'ARG4', literal(workspace, '4'));
      // 演示里有 7 段 procedure（y 最大到 1800）：调用块必须排在最后，生成代码的末行才是这次调用。
      call.moveBy(0, 4000);
    },
  },
  ccm_encrypt: {
    vectors: CCM_ENCRYPT_VECTORS,
    build: (workspace, kind, index) => {
      const vector = CCM_ENCRYPT_VECTORS[index];
      if (kind === 'deprecated') {
        const composite = workspace.newBlock('ccm_encrypt');
        composite.setFieldValue(String(vector.tagLen), 'TAGLEN');
        connect(composite, 'KEY', literal(workspace, CCM_KEY));
        connect(composite, 'NONCE', literal(workspace, vector.nonce));
        connect(composite, 'AAD', literal(workspace, vector.aad));
        connect(composite, 'MSG', literal(workspace, vector.msg));
        return;
      }
      Blockly.serialization.workspaces.load(
        JSON.parse(
          readFileSync(resolve(process.cwd(), DEPRECATED_BLOCKS.ccm_encrypt.demo), 'utf8'),
        ) as { [key: string]: unknown },
        workspace,
      );
      const call = workspace.newBlock('procedures_callreturn');
      call.setFieldValue('CCM_Encrypt', 'NAME');
      connect(call, 'ARG0', literal(workspace, CCM_KEY));
      connect(call, 'ARG1', literal(workspace, vector.nonce));
      connect(call, 'ARG2', literal(workspace, vector.aad));
      connect(call, 'ARG3', literal(workspace, vector.msg));
      connect(call, 'ARG4', literal(workspace, String(vector.tagLen)));
      call.moveBy(0, 6000);
    },
  },
  xts_encrypt: {
    vectors: XTS_VECTORS,
    build: (workspace, kind, index) => {
      const vector = XTS_VECTORS[index];
      buildXtsCase(workspace, kind, XTS_KEY, vector.tweak, vector.msg);
    },
  },
  gcm_encrypt: {
    vectors: GCM_VECTORS,
    build: (workspace, kind, index) => {
      const vector = GCM_VECTORS[index];
      if (kind === 'deprecated') {
        const composite = workspace.newBlock('gcm_encrypt');
        connect(composite, 'KEY', literal(workspace, vector.key));
        connect(composite, 'IV', literal(workspace, vector.iv));
        connect(composite, 'AAD', literal(workspace, vector.aad));
        connect(composite, 'MSG', literal(workspace, vector.msg));
        return;
      }
      // 组合侧载入替代演示（GCM_Encrypt 只用基元搭建），再对当前向量补一次调用。
      Blockly.serialization.workspaces.load(
        JSON.parse(
          readFileSync(resolve(process.cwd(), DEPRECATED_BLOCKS.gcm_encrypt.demo), 'utf8'),
        ) as { [key: string]: unknown },
        workspace,
      );
      const call = workspace.newBlock('procedures_callreturn');
      call.setFieldValue('GCM_Encrypt', 'NAME');
      connect(call, 'ARG0', literal(workspace, vector.key));
      connect(call, 'ARG1', literal(workspace, vector.iv));
      connect(call, 'ARG2', literal(workspace, vector.aad));
      connect(call, 'ARG3', literal(workspace, vector.msg));
      call.moveBy(0, 800);
    },
  },
  cmac_mac: {
    vectors: CMAC_VECTORS,
    build: (workspace, kind, index) => {
      const vector = CMAC_VECTORS[index];
      if (kind === 'deprecated') {
        const composite = workspace.newBlock('cmac_mac');
        connect(composite, 'KEY', literal(workspace, cmacKeyLiteral));
        connect(composite, 'MSG', literal(workspace, vector.msg));
        return;
      }
      // 组合侧直接载入替代演示（CMAC_AES 只用基元搭建），再对当前向量补一次调用；
      // 演示自身的期望值由 `npm run verify:demos` 按同一组 RFC 4493 向量核对。
      Blockly.serialization.workspaces.load(
        JSON.parse(
          readFileSync(resolve(process.cwd(), DEPRECATED_BLOCKS.cmac_mac.demo), 'utf8'),
        ) as { [key: string]: unknown },
        workspace,
      );
      const call = workspace.newBlock('procedures_callreturn');
      call.setFieldValue('CMAC_AES', 'NAME');
      connect(call, 'ARG0', literal(workspace, cmacKeyLiteral));
      connect(call, 'ARG1', literal(workspace, vector.msg));
      call.moveBy(0, 800);
    },
  },
  sha3_hash: {
    vectors: SHA3_VECTORS,
    build: (workspace, kind, index) => {
      const vector = SHA3_VECTORS[index];
      if (kind === 'deprecated') {
        const composite = workspace.newBlock('sha3_hash');
        composite.setFieldValue('256', 'SIZE');
        connect(composite, 'MSG', literal(workspace, vector.msg));
        return;
      }
      const squeeze = workspace.newBlock('sponge_squeeze');
      squeeze.setFieldValue('1088', 'RATE');
      connect(squeeze, 'OUTLEN', literal(workspace, '32'));
      const absorb = workspace.newBlock('sponge_absorb');
      absorb.setFieldValue('1088', 'RATE');
      connect(squeeze, 'STATE', absorb);
      connect(absorb, 'STATE', workspace.newBlock('keccak_state_init'));
      const pad = workspace.newBlock('sponge_pad');
      pad.setFieldValue('1088', 'RATE');
      pad.setFieldValue('0x06', 'SUFFIX');
      connect(pad, 'INPUT', literal(workspace, vector.msg));
      connect(absorb, 'BLOCK', pad);
    },
  },
};

function generate(caseSpec: EquivalenceCase, kind: 'deprecated' | 'composition', index: number) {
  return withWorkspace((workspace) => {
    caseSpec.build(workspace, kind, index);
    return {
      javascript: javascriptGenerator.workspaceToCode(workspace),
      python: pythonGenerator.workspaceToCode(workspace),
    };
  });
}

function runJavaScript(program: string): number[] {
  const lines = program.trim().split('\n');
  const expression = lines.pop()!.replace(/;$/, '');
  return new Function([...lines, `return Array.from(${expression});`].join('\n'))() as number[];
}

function runPython(program: string): number[] {
  const lines = program.trim().split('\n');
  const expression = lines.pop()!;
  const output = execFileSync(
    pythonCommand,
    ['-c', [...lines, `print(__import__("json").dumps(list(${expression})))`].join('\n')],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  );
  return JSON.parse(output.trim()) as number[];
}

function bytesOf(hex: string): number[] {
  return hex.match(/.{2}/g)!.map((pair) => Number.parseInt(pair, 16));
}

describe('deprecated block registry', () => {
  it('keeps every deprecated block out of the static toolbox', () => {
    const listed = toolboxBlockTypes();
    for (const type of DEPRECATED_BLOCK_TYPES) {
      expect(listed, `${type} 仍列在工具箱里`).not.toContain(type);
    }
  });

  it('keeps every deprecated block registered so old workspaces still load', () => {
    for (const type of DEPRECATED_BLOCK_TYPES) {
      expect(typeof Blockly.Blocks[type], `${type} 已不再注册`).toBe('object');
    }
  });

  it('names registered blocks as the replacement chain', () => {
    for (const [type, entry] of Object.entries(DEPRECATED_BLOCKS)) {
      const names = entry.replacement.match(/[a-z][a-z0-9_]+/g) ?? [];
      expect(names.length, `${type} 的替代链没有块名`).toBeGreaterThan(0);
      for (const name of names) {
        expect(typeof Blockly.Blocks[name], `${type} 的替代链引用了未注册块 ${name}`).toBe('object');
      }
      expect(entry.basis.length, `${type} 缺少降格依据`).toBeGreaterThan(0);
    }
  });

  it('ships a replacement demo that no longer contains any deprecated block', () => {
    for (const [type, entry] of Object.entries(DEPRECATED_BLOCKS)) {
      const file = resolve(process.cwd(), entry.demo);
      expect(existsSync(file), `${type} 的替代演示不存在：${entry.demo}`).toBe(true);
      const used = workspaceBlockTypes(JSON.parse(readFileSync(file, 'utf8')));
      for (const deprecated of DEPRECATED_BLOCK_TYPES) {
        expect(used.has(deprecated), `${entry.demo} 仍含已降格块 ${deprecated}`).toBe(false);
      }
    }
  });

  it('has an equivalence case for every deprecated block', () => {
    expect(Object.keys(EQUIVALENCE).sort()).toEqual(Object.keys(DEPRECATED_BLOCKS).sort());
  });

  it('generates the same bytes as the documented composition', () => {
    for (const [type, caseSpec] of Object.entries(EQUIVALENCE)) {
      caseSpec.vectors.forEach((vector, index) => {
        const expected = bytesOf(vector.expected);
        const label = `${type} / ${vector.label}`;
        const deprecated = generate(caseSpec, 'deprecated', index);
        const composition = generate(caseSpec, 'composition', index);
        expect(runJavaScript(deprecated.javascript), `${label} / JS 复合块`).toEqual(expected);
        expect(runJavaScript(composition.javascript), `${label} / JS 基元链`).toEqual(expected);
        expect(runPython(deprecated.python), `${label} / Python 复合块`).toEqual(expected);
        expect(runPython(composition.python), `${label} / Python 基元链`).toEqual(expected);
      });
    }
  });

  it('rejects the same invalid XTS inputs on both paths', () => {
    const invalid = [
      { label: 'K1 == K2', key: zeroArray(32), tweak: zeroArray(16), msg: zeroArray(16) },
      { label: '数据单元短于一个分组', key: XTS_KEY, tweak: zeroArray(16), msg: '[0x00]' },
    ];
    for (const testCase of invalid) {
      for (const kind of ['deprecated', 'composition'] as const) {
        const program = withWorkspace((workspace) => {
          buildXtsCase(workspace, kind, testCase.key, testCase.tweak, testCase.msg);
          return {
            javascript: javascriptGenerator.workspaceToCode(workspace),
            python: pythonGenerator.workspaceToCode(workspace),
          };
        });
        const label = `${testCase.label} / ${kind}`;
        expect(() => runJavaScript(program.javascript), `${label} / JS 未拒绝`).toThrow();
        expect(() => runPython(program.python), `${label} / Python 未拒绝`).toThrow();
      }
    }
  });
});
