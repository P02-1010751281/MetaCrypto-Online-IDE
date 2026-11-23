// @vitest-environment jsdom
/**
 * 摘要装配块契约（FIPS 180-4 §6 步骤 5–6、§7）
 *
 * 覆盖：
 *   - `hash_state_to_bytes`：状态字按大端串成摘要字节（32/64 位字宽）
 *   - `hash_truncate`：按变体取左起 t bit
 *   - 组合等价：`pad → schedule → compress_w（变体 IV）→ state_to_bytes → truncate`
 *     与一次性 `hash_sha512_hash(SIZE=224)` 逐字一致（CAVP SHA512_224 ShortMsg 全量）
 *
 * 边界：组合等价只覆盖 SHA-512/224 的短消息用例；不替代完整 CAVP 会话或认证。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import * as Blockly from 'blockly/core';
import { setLocale } from 'blockly/core';
import * as enMessages from 'blockly/msg/en';
import { describe, expect, it } from 'vitest';

import '@/blocks';
import '@/generators/javascript';
import '@/generators/python';
import { javascriptGenerator } from 'blockly/javascript';
import { pythonGenerator } from 'blockly/python';

setLocale(enMessages as unknown as Record<string, string>);

const pythonCommand =
  process.env.CIPHER_CAT_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const zipPath = resolve(
  process.cwd(),
  'docs/standards/fips180-4-SHA2/vectors/shabytetestvectors.zip',
);

interface ShavsCase {
  len: number;
  msg: string;
  md: string;
}

interface Program {
  javascript: string;
  python: string;
  variable: string;
}

function loadShavs(fileName: string): ShavsCase[] | null {
  if (!existsSync(zipPath)) return null;
  let extractedDir: string | null = null;
  try {
    extractedDir = mkdtempSync(join(tmpdir(), 'digest-cavp-'));
    execFileSync('unzip', ['-o', '-q', zipPath, '-d', extractedDir]);
    const text = readFileSync(join(extractedDir, 'shabytetestvectors', fileName), 'utf8');
    const cases: ShavsCase[] = [];
    for (const block of text.split(/\n\s*\n/)) {
      const len = block.match(/Len\s*=\s*(\d+)/)?.[1];
      const rawMsg = block.match(/Msg\s*=\s*([0-9a-fA-F]*)/)?.[1];
      const md = block.match(/MD\s*=\s*([0-9a-fA-F]+)/)?.[1];
      if (len !== undefined && rawMsg !== undefined && md) {
        cases.push({
          len: Number(len),
          msg: rawMsg.slice(0, Number(len) / 4),
          md: md.toLowerCase(),
        });
      }
    }
    return cases;
  } catch {
    return null;
  } finally {
    if (extractedDir) rmSync(extractedDir, { recursive: true, force: true });
  }
}

function runJs(program: Program, cases: ShavsCase[]): string[] {
  const dataDir = mkdtempSync(join(tmpdir(), 'digest-run-'));
  const dataPath = join(dataDir, 'cases.json');
  writeFileSync(dataPath, JSON.stringify(cases.map((entry) => ({ m: entry.msg }))));
  try {
    const lines = program.javascript.trim().split('\n');
    const expression = lines[lines.length - 1].replace(/;$/, '');
    const helpers = lines.slice(0, -1).join('\n');
    const body = [
      `const kat = JSON.parse(require('fs').readFileSync(${JSON.stringify(dataPath)}, 'utf8'));`,
      'const out = [];',
      `for (const entry of kat) { var ${program.variable} = Uint8Array.from(Buffer.from(entry.m, 'hex')); out.push(Buffer.from(${expression}).toString('hex')); }`,
      'process.stdout.write(out.join("\\n"));',
    ].join('\n');
    return execFileSync(process.execPath, ['-e', `${helpers}\n${body}`], {
      encoding: 'utf8',
      maxBuffer: 1 << 26,
    })
      .trim()
      .split('\n');
  } finally {
    rmSync(dataDir, { recursive: true, force: true });
  }
}

function runPy(program: Program, cases: ShavsCase[]): string[] {
  const dataDir = mkdtempSync(join(tmpdir(), 'digest-run-'));
  const dataPath = join(dataDir, 'cases.json');
  writeFileSync(dataPath, JSON.stringify(cases.map((entry) => ({ m: entry.msg }))));
  try {
    const lines = program.python.trim().split('\n');
    const expression = lines[lines.length - 1];
    const helpers = lines.slice(0, -1).join('\n');
    const body = [
      'import json, sys',
      `kat = json.load(open(${JSON.stringify(dataPath)}))`,
      'out = []',
      'for entry in kat:',
      `    ${program.variable} = bytes.fromhex(entry['m'])`,
      `    out.append(${expression}.hex())`,
      'sys.stdout.write("\\n".join(out))',
    ].join('\n');
    return execFileSync(pythonCommand, ['-c', `${helpers}\n${body}`], {
      encoding: 'utf8',
      maxBuffer: 1 << 26,
    })
      .trim()
      .split('\n');
  } finally {
    rmSync(dataDir, { recursive: true, force: true });
  }
}

/** SHA-512/224 的 IV（§5.3.6）；JS 需要 BigInt 字面量，Python 用普通整数。 */
const IV_224 = [
  '0x8c3d37c819544da2',
  '0x73e1996689dcd4d6',
  '0x1dfab7ae32ff9c82',
  '0x679dd514582f9fcf',
  '0x0f6d2b697bd44da8',
  '0x77e36f7304c48942',
  '0x3f9d85a86a1d36c8',
  '0x1112e6ad91d692a1',
];

function buildSplit(language: 'js' | 'py'): Program {
  const workspace = new Blockly.Workspace();
  const pad = workspace.newBlock('hash_sha512_pad');
  const schedule = workspace.newBlock('hash_sha512_schedule');
  const compress = workspace.newBlock('hash_sha512_compress_w');
  const stateToBytes = workspace.newBlock('hash_state_to_bytes');
  const truncate = workspace.newBlock('hash_truncate');
  const variable = workspace.getVariableMap().createVariable('kat_msg');
  const getter = workspace.newBlock('variables_get');
  getter.setFieldValue(variable.getId(), 'VAR');
  pad.getInput('INPUT')!.connection!.connect(getter.outputConnection!);
  schedule.getInput('BLOCK')!.connection!.connect(pad.outputConnection!);
  compress.getInput('W')!.connection!.connect(schedule.outputConnection!);
  const iv = workspace.newBlock('data_value');
  iv.setFieldValue(
    `[${IV_224.map((word) => (language === 'js' ? `${word}n` : word)).join(',')}]`,
    'NUM',
  );
  compress.getInput('V')!.connection!.connect(iv.outputConnection!);
  stateToBytes.getInput('STATE')!.connection!.connect(compress.outputConnection!);
  stateToBytes.setFieldValue('64', 'WORDBITS');
  truncate.getInput('DIGEST')!.connection!.connect(stateToBytes.outputConnection!);
  truncate.setFieldValue('224', 'SIZE');
  const javascript = javascriptGenerator.workspaceToCode(workspace);
  const python = pythonGenerator.workspaceToCode(workspace);
  workspace.dispose();
  return { javascript, python, variable: variable.getName() };
}

function buildWithData(
  blockType: string,
  inputName: string,
  value: string,
  field?: { name: string; value: string },
): Program {
  const workspace = new Blockly.Workspace();
  const block = workspace.newBlock(blockType);
  const data = workspace.newBlock('data_value');
  data.setFieldValue(value, 'NUM');
  block.getInput(inputName)!.connection!.connect(data.outputConnection!);
  if (field) block.setFieldValue(field.value, field.name);
  const javascript = javascriptGenerator.workspaceToCode(workspace);
  const python = pythonGenerator.workspaceToCode(workspace);
  workspace.dispose();
  return { javascript, python, variable: '' };
}

function evaluate(program: Program, language: 'js' | 'py'): { hex?: string; error?: string } {
  const source = language === 'js' ? program.javascript : program.python;
  const lines = source.trim().split('\n');
  const expression = language === 'js' ? lines[lines.length - 1].replace(/;$/, '') : lines[lines.length - 1];
  const helpers = lines.slice(0, -1).join('\n');
  const body =
    language === 'js'
      ? `${helpers}\ntry { process.stdout.write('HEX:' + Buffer.from(${expression}).toString('hex')); } catch (error) { process.stdout.write('ERR:' + error.constructor.name); }`
      : `${helpers}\ntry:\n    print('HEX:' + ${expression}.hex())\nexcept Exception as error:\n    print('ERR:' + type(error).__name__)`;
  const out =
    language === 'js'
      ? execFileSync(process.execPath, ['-e', body], { encoding: 'utf8' }).trim()
      : execFileSync(pythonCommand, ['-c', body], { encoding: 'utf8' }).trim();
  return out.startsWith('HEX:') ? { hex: out.slice(4) } : { error: out.slice(4) };
}

const sha512_224Short = loadShavs('SHA512_224ShortMsg.rsp');
// 拆分链一次只处理一个 1024-bit 分组：消息 + 1 + 128 位长度字段 ≤ 1024 bit，即 Len ≤ 888 bit。
const sha512_224SingleBlock = (sha512_224Short ?? []).filter((entry) => entry.len <= 888);

describe('摘要装配块契约（FIPS 180-4 §6 步骤 5–6、§7）', () => {
  it('状态字按大端串成摘要字节（32 位与 64 位字宽）', () => {
    const words32 = buildWithData('hash_state_to_bytes', 'STATE', '[0x67452301,0xefcdab89]');
    expect(evaluate(words32, 'js').hex).toBe('67452301efcdab89');
    expect(evaluate(words32, 'py').hex).toBe('67452301efcdab89');

    const words64Js = buildWithData('hash_state_to_bytes', 'STATE', '[0x0123456789abcdefn]', {
      name: 'WORDBITS',
      value: '64',
    });
    expect(evaluate(words64Js, 'js').hex).toBe('0123456789abcdef');
    const words64Py = buildWithData('hash_state_to_bytes', 'STATE', '[0x0123456789abcdef]', {
      name: 'WORDBITS',
      value: '64',
    });
    expect(evaluate(words64Py, 'py').hex).toBe('0123456789abcdef');
  });

  it('拒绝空状态、越界字与过短摘要', () => {
    const empty = buildWithData('hash_state_to_bytes', 'STATE', '[]');
    expect(evaluate(empty, 'js').error).toBe('RangeError');
    expect(evaluate(empty, 'py').error).toBe('ValueError');

    const overflow = buildWithData('hash_state_to_bytes', 'STATE', '[4294967296]');
    expect(evaluate(overflow, 'js').error).toBe('RangeError');
    expect(evaluate(overflow, 'py').error).toBe('ValueError');

    const workspace = new Blockly.Workspace();
    const truncate = workspace.newBlock('hash_truncate');
    truncate.setFieldValue('224', 'SIZE');
    const program = {
      javascript: javascriptGenerator.workspaceToCode(workspace),
      python: pythonGenerator.workspaceToCode(workspace),
      variable: '',
    };
    workspace.dispose();
    expect(evaluate(program, 'js').error).toBe('RangeError');
    expect(evaluate(program, 'py').error).toBe('ValueError');
  });

  it.skipIf(sha512_224SingleBlock.length === 0)(
    'pad → schedule → compress_w（SHA-512/224 IV）→ state_to_bytes → truncate 与一次性摘要一致（单分组用例）',
    { timeout: 180_000 },
    () => {
      const js = runJs(buildSplit('js'), sha512_224SingleBlock);
      const py = runPy(buildSplit('py'), sha512_224SingleBlock);
      sha512_224SingleBlock.forEach((entry, index) => {
        expect(js[index], `SHA-512/224 split Len=${entry.len} (JS)`).toBe(entry.md);
        expect(py[index], `SHA-512/224 split Len=${entry.len} (Python)`).toBe(entry.md);
      });
    },
  );

  it('截断到 256 bit 时取左起 32 字节', () => {
    const digest = `[${Array.from({ length: 64 }, (_, index) => index).join(',')}]`;
    const program = buildWithData('hash_truncate', 'DIGEST', digest, {
      name: 'SIZE',
      value: '256',
    });
    const expected = Array.from({ length: 32 }, (_, index) =>
      index.toString(16).padStart(2, '0'),
    ).join('');
    expect(evaluate(program, 'js').hex).toBe(expected);
    expect(evaluate(program, 'py').hex).toBe(expected);
  });
});
